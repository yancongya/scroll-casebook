"""Private period runner for a host scheduler. No transport or shell commands in config."""
import argparse
import datetime as dt
import json
import os
import re
import tempfile
import time
from pathlib import Path
from zoneinfo import ZoneInfo
from steward import Bili,SNAP,Stop,emit_report
from report_core import load_profile,natural_window

TZ=ZoneInfo("Asia/Shanghai")
PERIODS=dict(zip("日周月季年",("daily","weekly","monthly","quarterly","yearly")))
FORMATS=("png","html","md","json")
DEFAULT={"schema":"bili-cron/v1","paused":False,"timezone":"Asia/Shanghai","wake_hint":"08:30",
         "periods":["日"],"deliver":["png"],"channel":"chatgpt-private"}
ID=re.compile(r"(?:daily|weekly|monthly|quarterly|yearly)-\d{4}-\d{2}-\d{2}\Z")

def atomic(path,value):
    path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    with tempfile.NamedTemporaryFile(mode="w",encoding="utf8",dir=path.parent,delete=False) as f:
        q=Path(f.name);json.dump(value,f,ensure_ascii=False,indent=2);f.write("\n")
    try:q.replace(path)
    finally:q.unlink(missing_ok=True)

def read(path):
    return json.loads(path.read_text(encoding="utf8"))

def validate(c):
    if not isinstance(c,dict) or set(c)!=set(DEFAULT):raise ValueError("invalid report schedule fields")
    for k in ("schema","timezone","channel"):
        if c[k]!=DEFAULT[k]:raise ValueError("this runner only supports its saved private schedule route")
    if type(c["paused"]) is not bool or not isinstance(c["wake_hint"],str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d",c["wake_hint"]):
        raise ValueError("expected a valid local HH:MM and pause state")
    for k,allowed in (("periods",PERIODS),("deliver",FORMATS)):
        v=c[k]
        if not isinstance(v,list) or not v or any(not isinstance(n,str) or n not in allowed for n in v) or len(set(v))!=len(v):
            raise ValueError(f"invalid {k}")
    return c

def due(config,now):
    if config["paused"]:return []
    today=now.astimezone(TZ).date()
    y=today-dt.timedelta(days=1)
    due_today={"日":True,"周":today.weekday()==0,"月":today.day==1,
               "季":today.day==1 and today.month in (1,4,7,10),"年":today.day==1 and today.month==1}
    return [{"id":PERIODS[m]+"-"+str(y),"period":m,"on":str(y)} for m in config["periods"] if due_today[m]]

def midnight(d):return dt.datetime.combine(d,dt.time.min,TZ)

def ts(value):
    try:
        v=dt.datetime.fromisoformat(value)
        return v.astimezone(TZ) if v.tzinfo else None
    except (ValueError,TypeError):return None

def collect(query,day,pause=time.sleep,max_pages=14):
    lo=midnight(day); hi=lo+dt.timedelta(days=1)
    args=[]; seen=set(); out={}; meta={}; complete=False; pages=0
    for _ in range(max_pages):
        try: data=query(["me","history","--max","30",*args])
        except Stop:
            if pages:break
            raise
        if not isinstance(data,dict) or not isinstance(data.get("items"),list):raise Stop("history shape unavailable")
        pages+=1
        rows=data["items"]; earlier=False
        plausible=all(isinstance(r,dict) and ts(r.get("viewed_at")) is not None for r in rows)
        for row in rows:
            if not isinstance(row,dict):continue
            when=ts(row.get("viewed_at"))
            if when is None:continue
            earlier|=when<lo
            if not lo<=when<hi:continue
            ident=row.get("bvid")
            if not isinstance(ident,str) or not ident or len(ident)>64:continue
            k=(ident,when.isoformat())
            out[k]={"bvid":ident,"viewed_at":k[1],"title":str(row.get("title") or "")[:160],
                    "author":str(row.get("author") or "")[:65]}
            data_row={"bvid":ident,"viewed_at":k[1]}
            if isinstance(row.get("site_tag"),str):data_row["site_tag"]=row["site_tag"][:80]
            for f in ("site_progress","site_duration"):
                if type(row.get(f)) is int:data_row[f]=row[f]
            meta[k]=data_row
        cursor=data.get("cursor") or {}
        a,b,c=(cursor.get(k) for k in ("max","view_at","business"))
        if plausible and (earlier or not rows and a==0 and b==0):
            complete=True;break
        if not plausible or type(a) is not int or type(b) is not int or min(a,b)<0 or not (a or b) or not isinstance(c,str) or len(c)>45 or (a,b,c) in seen:
            break
        seen.add((a,b,c));args=["--cursor-max",str(a),"--cursor-view-at",str(b),"--cursor-business",c]
        pause(.65)
    return {"schema":"bili-cron-day/v1","date":str(day),"complete":complete,"items":list(out.values()),"meta":list(meta.values()),"pages":pages}

def aggregate(state,period,day,now):
    start,end=natural_window(period,str(day))
    t=start; shards={}
    while t<end:
        f=state/"history"/(str(t)+".json")
        if f.is_file():
            z=read(f)
            if z.get("schema")=="bili-cron-day/v1" and z.get("date")==str(t):shards[t]=z
        t+=dt.timedelta(days=1)
    if not shards:raise Stop("no saved observations for this period")
    dates=sorted(t for t,z in shards.items() if z["complete"])
    v={"schema":SNAP,"source":"bilibili","as_of":now.astimezone(TZ).isoformat(),"coverage":"过去周期可读历史记录；不等于播放事件",
       "items":[r for p in shards.values() for r in p["items"]],"meta":[r for p in shards.values() for r in p["meta"]]}
    if period=="日":
        v["sources"]={"view_history":{"state":"sample","paging_crossed_start":bool(dates)}}
    if dates and len(dates)==(dates[-1]-dates[0]).days+1:
        v["verified_history_interval"]={"start":midnight(dates[0]).isoformat(),
            "end_exclusive":midnight(dates[-1]+dt.timedelta(days=1)).isoformat()}
    return v

def receipt_path(state,ident):
    if not ID.fullmatch(ident):raise ValueError("invalid job id")
    return state/"receipts"/(ident+".json")

def choose(config,state,now,only=None):
    return [job for job in due(config,now)
            if (only is None or job["period"]==only) and not receipt_path(state,job["id"]).exists()]

def claim(state,ident):
    p=receipt_path(state,ident)
    p.parent.mkdir(parents=True,exist_ok=True)
    try:
        with p.open("x",encoding="utf8") as f:
            json.dump({"status":"claimed","at":dt.datetime.now(TZ).isoformat()},f)
    except FileExistsError:return False
    return True

def close(state,ident,action):
    p=receipt_path(state,ident)
    current=read(p) if p.is_file() else {}
    if current.get("status")!="claimed":raise ValueError("job is not claimed")
    if action=="commit":atomic(p,{"status":"accepted","at":dt.datetime.now(TZ).isoformat()})
    elif action=="release":p.unlink()
    else:raise ValueError("unknown receipt action")

def render_private(model,dest,assets):
    from export_report_bundle import write_bundle
    cover=assets/"bili-ticket-cover.png";avatar=assets/"bili-ticket-avatar.png";nick=assets/"bili-ticket-avatar-name.txt"
    write_bundle(model,dest,cover if cover.is_file() else None,avatar if avatar.is_file() else None,
                 nick.read_text(encoding="utf8")[:32].strip() if nick.is_file() else None)

def save_editorial(state,job,model):
    home=state/"editorial"/job
    atomic(home/"model.json",model)
    focus=model.get("daily_focus") or {}; ev=model.get("agent_evidence") or {}
    facts={"date":model["start"],"coverage":model["coverage"],"count":ev.get("count",0),
           "tags":ev.get("tags",[])[:5],"keywords":ev.get("keyword_details",[])[:4],
           "rhythm":model["charts"]["timeline"],"scenes":focus.get("spotlight",[]),
           "candidates":focus.get("review_candidates",[])[:14],"series":focus.get("series",[])}
    atomic(home/"facts.json",facts)
    return str(home/"facts.json")

def polish(state,job,draft,assets):
    from bili_editorial import editorial_copy
    if not ID.fullmatch(job) or not job.startswith("daily-"):raise ValueError("a daily job is required")
    if receipt_path(state,job).exists():raise ValueError("already claimed; not an editable report")
    raw=draft.read_bytes()
    if len(raw)>64*1024:raise ValueError("editorial draft exceeds size limit")
    model=read(state/"editorial"/job/"model.json")
    if model.get("start")!=job[-10:]:raise ValueError("editorial model is for a different day")
    edited=editorial_copy(model,json.loads(raw))
    if not edited.get("title") or not edited.get("notes"):raise ValueError("editorial title and notes required")
    model["daily_editorial"]=edited
    dest=state/"reports"/job
    if not dest.is_dir():raise ValueError("run the period job first")
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        output=Path(tmp)/"polished"
        render_private(model,output,assets)
        if receipt_path(state,job).exists():raise ValueError("job was claimed while rendering")
        for p in output.iterdir():p.replace(dest/p.name)
    return {"polished":True,"job":job}

def make_reports(jobs,state,current,config,assets):
    finished=[]
    for job in jobs:
        on=dt.date.fromisoformat(job["on"])
        dest=state/"reports"/job["id"]
        s=aggregate(state,job["period"],on,current)
        m=emit_report(s,load_profile(),job["period"],job["on"])
        if not dest.exists():render_private(m,dest,assets)
        result={"id":job["id"],"period":job["period"],"on":job["on"],"records":m["agent_evidence"]["count"],
                "full_history_verified":m["charts"]["full_window_verified"],
                "files":[str(dest/("report."+f)) for f in config["deliver"]]}
        if job["period"]=="日" and m["agent_evidence"]["count"]:
            result["editorial_facts"]=save_editorial(state,job["id"],m)
        if not all(Path(p).is_file() for p in result["files"]):raise Stop("output attachment missing")
        finished.append(result)
    return finished

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--state",required=True,type=Path)
    p.add_argument("--binary",type=Path);p.add_argument("--auth-home",type=Path)
    sub=p.add_subparsers(dest="cmd",required=True)
    s=sub.add_parser("set")
    s.add_argument("--periods",nargs="+",choices=PERIODS)
    s.add_argument("--deliver",nargs="+",choices=FORMATS)
    s.add_argument("--wake-hint")
    s.add_argument("--pause",dest="paused",action="store_true",default=None)
    s.add_argument("--resume",dest="paused",action="store_false")
    for k in ("show","probe"):sub.add_parser(k)
    for k in ("plan","run"):
        s=sub.add_parser(k);s.add_argument("--only",choices=PERIODS,default="日" if k=="run" else None)
    for k in ("claim","commit","release"):
        s=sub.add_parser(k);s.add_argument("job")
    s=sub.add_parser("polish");s.add_argument("job");s.add_argument("--draft",required=True,type=Path)
    a=p.parse_args();os.umask(0o077)
    state=a.state.resolve(); f=state/"config.json"; now=dt.datetime.now(TZ)
    config=validate(read(f)) if f.is_file() else dict(DEFAULT)
    if a.cmd=="set":
        for k in ("periods","deliver","wake_hint","paused"):
            v=getattr(a,k)
            if v is not None:config[k]=v
        atomic(f,validate(config)); result=config
    elif a.cmd=="show":result=config
    elif a.cmd=="plan":result=choose(config,state,now,a.only)
    elif a.cmd=="claim":result={"claimed":claim(state,a.job)}
    elif a.cmd in ("commit","release"):close(state,a.job,a.cmd); result={"status":a.cmd}
    elif a.cmd=="polish":result=polish(state,a.job,a.draft,Path(__file__).resolve().parents[1]/"assets")
    elif a.cmd in ("run","probe"):
        b=None
        if (a.cmd=="probe" or a.only=="日") and not config["paused"]:
            if not a.binary or not a.auth_home:raise ValueError("trusted local CLI and auth home required")
            b=Bili(state,a.binary.resolve(),a.auth_home.resolve())
        if a.cmd=="probe":
            if b is None:raise ValueError("schedule paused")
            data=b.query(["me","history","--max","3"])
            if not isinstance(data,dict) or not isinstance(data.get("items"),list) or not isinstance(data.get("cursor"),dict):
                raise Stop("read-only history validation failed")
            result={"history_readable":True,"cursor_supported":True}
        else:
            jobs=choose(config,state,now,a.only)
            day=now.date()-dt.timedelta(days=1)
            # Even long-period-only rules collect a daily snapshot so the next long period has a ledger.
            if a.only=="日" and not config["paused"]:
                item=state/"history"/(str(day)+".json")
                if not item.is_file() or not read(item).get("complete"):
                    evidence=collect(b.query,day)
                    if evidence["items"] or evidence["complete"] or not item.exists():
                        atomic(item,evidence)
            result=make_reports(jobs,state,now,config,Path(__file__).resolve().parents[1]/"assets") if jobs else []
    print(json.dumps(result,ensure_ascii=False))

if __name__=="__main__":
    try:main()
    except (ValueError,OSError,Stop) as e:raise SystemExit(str(e)) from None
