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
# Independent supplemental-read budgets (seconds); there is also the history stage.
# Keep these bounded so a single slow source cannot hold delivery indefinitely.
SOURCE_REQUEST=18
SOURCE_BUDGET={"profile":45,"following":120,"favorites":150,"queue":130}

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
            for f in ("site_progress","site_duration","site_cid"):
                if type(row.get(f)) is int:data_row[f]=row[f]
            meta[(k,data_row.get("site_cid"))]=data_row
        cursor=data.get("cursor") or {}
        a,b,c=(cursor.get(k) for k in ("max","view_at","business"))
        if plausible and (earlier or not rows and a==0 and b==0):
            complete=True;break
        if not plausible or type(a) is not int or type(b) is not int or min(a,b)<0 or not (a or b) or not isinstance(c,str) or len(c)>45 or (a,b,c) in seen:
            break
        seen.add((a,b,c));args=["--cursor-max",str(a),"--cursor-view-at",str(b),"--cursor-business",c]
        pause(.65)
    return {"schema":"bili-cron-day/v1","date":str(day),"complete":complete,"items":list(out.values()),"meta":list(meta.values()),"pages":pages,
            "captured_at":dt.datetime.now(TZ).isoformat()}

def bounded_query(reader,budget,per_request):
    deadline=time.monotonic()+budget
    def query(args):
        remaining=deadline-time.monotonic()
        if remaining<0.5:raise Stop("source budget exhausted")
        return reader.query(args,timeout=min(per_request,remaining))
    return query

def recent_followers(state,subject,day,now):
    if not subject:return None
    # Never carry a count across accounts or silently give it today's timestamp.
    for offset in range(8):
        path=state/"daily-context"/(str(day-dt.timedelta(days=offset))+".json")
        saved=read(path) if path.is_file() else {}
        profile=saved.get("account_profile") or {}
        when=ts(profile.get("followers_as_of") or profile.get("as_of"))
        if (saved.get("profile_subject")==subject and type(profile.get("followers")) is int
                and when and dt.timedelta(0)<=now-when<=dt.timedelta(days=7)):
            return profile["followers"],when.isoformat()
    return None

def collect_daily_context(state,query,day,now,feed_query=None):
    from bili_read_checkin import following
    from bili_account_card import read_current
    path=state/"daily-context"/(str(day)+".json")
    existing=read(path) if path.is_file() else {}
    def feed(*args):
        try:return (feed_query or query)(list(args))
        except Stop:return None
    dynamic=following(feed,now,day=day)
    prior=existing.get("daily_following") or {}
    if dynamic.get("state")=="sample":
        joined={p["bvid"]:p for p in prior.get("items",[]) if isinstance(p,dict) and "bvid" in p}
        joined.update((p["bvid"],p) for p in dynamic["items"])
        dynamic["items"]=list(joined.values())
        dynamic["crossed_start"]=bool(prior.get("crossed_start") or dynamic["crossed_start"])
    else: dynamic=prior or dynamic
    atomic(path,{**existing,"daily_following":dynamic})
    from bili_profile_assets import fetch_total,save_avatar
    subject=[]
    avatar=path.with_suffix(".avatar.png")
    refreshed=False
    def capture_avatar(url):
        nonlocal refreshed
        refreshed=save_avatar(url,avatar)
        return refreshed
    try:profile=read_current(query,now.isoformat(),Stop,fetch_total=fetch_total,
                             save_avatar=capture_avatar,identify=subject.append)
    except Stop:profile={}
    old=existing.get("account_profile") or {}
    uid=subject[0] if subject else None
    if not uid and not profile.get("as_of") and old:
        uid=existing.get("profile_subject")
        profile=old
    if profile.get("followers") is None and (recent:=recent_followers(state,uid,day,now)):
        profile.update(followers=recent[0],followers_as_of=recent[1])
    avatar_source=("refreshed" if refreshed else "cached" if uid and uid==existing.get("profile_subject")
                   and existing.get("avatar_source")!="unavailable" and avatar.is_file() else "unavailable")
    atomic(path,{"daily_following":dynamic,"account_profile":profile,"profile_subject":uid,
                 "avatar_source":avatar_source})

def profile_context(state,start,end):
    base=state/"daily-context"
    for offset in range((end-start).days-1,-1,-1):
        f=base/(str(start+dt.timedelta(days=offset))+".json")
        if not f.is_file():continue
        context=read(f)
        account=context.get("account_profile") or {}
        avatar=f.with_suffix(".avatar.png")
        usable=avatar.is_file() and context.get("avatar_source")!="unavailable"
        if account.get("as_of") and (usable or any(account.get(k) is not None for k in ("bio","followers","published_videos"))):
            return account,avatar if usable else None
    return {},None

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
    from bili_progress_delta import summarize
    v["progress_delta"]=summarize(state,shards,start,end,now,read)
    v["sources"]={"view_history":{"state":"sample","paging_crossed_start":bool(dates)}}
    account,avatar=profile_context(state,start,end)
    if account:v["account_profile"]=account
    missing=[k for k in ("bio","followers","published_videos") if account.get(k) is None]
    v["sources"]["profile"]={"state":"unavailable" if not account else ("partial" if missing or not (avatar and avatar.is_file()) else "sample"),
        "missing_fields":missing,"observed_at":account.get("as_of"),"followers_observed_at":account.get("followers_as_of") or (account.get("as_of") if account.get("followers") is not None else None),"avatar_available":bool(avatar and avatar.is_file()),
        "avatar_source":(read(avatar.with_name(avatar.name.removesuffix(".avatar.png")+".json")).get("avatar_source") or "cached") if avatar else "unavailable"}
    if period=="日":
        context=state/"daily-context"/(str(day)+".json")
        feed=(read(context).get("daily_following") or {}) if context.is_file() else {}
        if feed:v["daily_following"]=feed
        v["sources"]["following"]={"state":feed.get("state","unavailable"),
            "scope_date":str(day),"observed_at":feed.get("observed_at"),"covered_start":bool(feed.get("crossed_start"))}
    if dates and len(dates)==(dates[-1]-dates[0]).days+1:
        v["verified_history_interval"]={"start":midnight(dates[0]).isoformat(),
            "end_exclusive":midnight(dates[-1]+dt.timedelta(days=1)).isoformat()}
    ops=state/"activity-history"
    favorites=[]; snapshots={}
    day1=start-dt.timedelta(days=1)
    observed=[]
    for i in range((end-day1).days):
        on=day1+dt.timedelta(days=i)
        f=ops/(str(on)+".json")
        if not f.is_file():continue
        point=read(f)
        if on>=start and isinstance(point.get("favorites"),dict):favorites.append(point["favorites"])
        if on>=start:observed.append(point)
        if isinstance(point.get("queue"),dict):snapshots[on]=point["queue"]
    v["favorite_activity"]=favorites
    before=snapshots.get(day1); after=snapshots.get(end-dt.timedelta(days=1))
    if before is None and (seed:=ops/"initial-queue.json").is_file():
        early=read(seed); mark=ts(early.get("at"))
        if mark and midnight(start)-dt.timedelta(hours=6)<=mark<midnight(start):
            before=early
    from bili_activity_diff import snapshot
    ta,tb=(ts((v or {}).get("at")) for v in (before,after))
    def near(mark,edge):
        return midnight(edge)-dt.timedelta(hours=6)<=mark<=midnight(edge)+dt.timedelta(hours=12)
    queue_pair=(ta and tb and ta<tb and near(ta,start) and near(tb,end) and before["scope"]==after["scope"]
                and snapshot(before) is not None and snapshot(after) is not None)
    if queue_pair:v["activity_compares"]={"queue":[before,after]}
    v.setdefault("sources",{})["activity"]={"state":("sample" if any(f.get("state") in {"sample","verified"} for f in favorites) or after else "unavailable"),
        "favorites":favorites[-1].get("state","unavailable") if favorites else "unavailable",
        "queue":("comparable" if queue_pair else "snapshot" if after else "unavailable"),
        "days_collected":len(observed)}
    return v

def collect_activity(state,reader,day,now):
    from bili_activity_collect import capture
    path=state/"activity-history"/(str(day)+".json")
    old=read(path) if path.is_file() else {}
    from bili_activity_diff import snapshot
    have_favorites=(old.get("favorites") or {}).get("state")=="verified"
    have_queue=snapshot(old.get("queue")) is not None
    if have_favorites and have_queue:return
    def budget(seconds):
        deadline=time.monotonic()+seconds
        def query(args):
            remaining=deadline-time.monotonic()
            if remaining<0.5:return None
            return reader.query(args,timeout=min(SOURCE_REQUEST,remaining))
        return query
    # Persist each finished phase before starting the next one. A restarted job
    # must not lose a verified favorites sweep if watch-later was interrupted.
    current={**old}
    errors=dict(old.get("source_errors") or {})
    blocked=False
    if not have_favorites:
        part=capture(budget(SOURCE_BUDGET["favorites"]),midnight(day),midnight(day+dt.timedelta(days=1)),now,
                     skip_queue=True)
        fresh=part["favorites"]
        old_f=old.get("favorites") or {}
        if old_f.get("state")=="sample" and old_f.get("from")==fresh.get("from") and old_f.get("to")==fresh.get("to"):
            items={v["id"]:v for group in (old_f,fresh) for v in group.get("items",[]) if "id" in v}
            fresh["items"]=list(items.values())
            if fresh.get("state")=="unavailable":fresh["state"]="sample"
        errors.pop("favorites",None);errors.update(part["source_errors"])
        blocked=part["access_blocked"]
        current.update(favorites=fresh,source_errors=errors.copy(),access_blocked=blocked)
        atomic(path,current)
    if not have_queue and not blocked:
        part=capture(budget(SOURCE_BUDGET["queue"]),midnight(day),midnight(day+dt.timedelta(days=1)),now,
                     skip_favorites=True)
        errors.pop("queue",None);errors.update(part["source_errors"])
        current.update(queue=part["queue"],queue_scan=part["queue_scan"],source_errors=errors,
                       access_blocked=part["access_blocked"])
        atomic(path,current)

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

def refresh_bundle(model,dest,assets,profile_avatar,state,job):
    from export_report_bundle import PIPELINE_VERSION,source_fingerprint
    if receipt_path(state,job).exists():raise Stop("report already claimed or accepted")
    if not dest.exists():
        render_private(model,dest,assets,profile_avatar)
        return
    try:
        current=read(dest/"report.json")
    except (ValueError,OSError):
        current={}
    if (current.get("pipeline_version")==PIPELINE_VERSION
            and current.get("source_fingerprint")==source_fingerprint(model)):return
    # Rebuild stale, unsent output only; never touch a claimed or accepted report.
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
        staged=Path(temp)/"report"
        render_private(model,staged,assets,profile_avatar)
        if receipt_path(state,job).exists():raise Stop("report was claimed during upgrade")
        for name in ("report.png","report.html","report.md","report.json"):
            (staged/name).replace(dest/name)

def render_private(model,dest,assets,profile_avatar=None):
    from export_report_bundle import write_bundle
    cover=assets/"bili-ticket-cover.png";avatar=assets/"bili-ticket-avatar.png";nick=assets/"bili-ticket-avatar-name.txt"
    if profile_avatar and profile_avatar.is_file():avatar=profile_avatar
    write_bundle(model,dest,cover if cover.is_file() else None,avatar if avatar.is_file() else None,
                 nick.read_text(encoding="utf8")[:32].strip() if nick.is_file() else None)

def save_editorial(state,job,model):
    home=state/"editorial"/job
    atomic(home/"model.json",model)
    focus=model.get("daily_focus") or {}; ev=model.get("agent_evidence") or {}
    facts={"date":model["start"],"coverage":model["coverage"],"count":ev.get("count",0),
           "tags":ev.get("tags",[])[:5],"keywords":ev.get("keyword_details",[])[:4],
           "rhythm":model["charts"]["timeline"],"scenes":focus.get("spotlight",[]),
           "candidates":focus.get("review_candidates",[])[:14],"series":focus.get("series",[]),
           "following":(model.get("daily_checkin") or {}).get("following",{})}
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
        day=dt.date.fromisoformat(model["start"])
        _,avatar=profile_context(state,day,day+dt.timedelta(days=1))
        render_private(model,output,assets,avatar)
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
        if job["period"]=="日":
            from bili_report_voice import compare_day
            prior=state/"history"/(str(on-dt.timedelta(days=1))+".json")
            if prior.is_file():
                m["day_comparison"]=compare_day(m,read(prior))
        if m.get("start")!=str(natural_window(job["period"],job["on"])[0]) or m.get("period")!=job["period"]:
            raise Stop("report window does not match requested cycle")
        _,avatar=profile_context(state,*natural_window(job["period"],job["on"]))
        refresh_bundle(m,dest,assets,avatar,state,job["id"])
        result={"id":job["id"],"period":job["period"],"on":job["on"],"records":m["agent_evidence"]["count"],
                "full_history_verified":m["charts"]["full_window_verified"],"source_status":m["source_status"],
                "progress_coverage":{k:m["progress_delta"][k] for k in ("state","days_compared","comparable_parts")},
                "files":[str(dest/("report."+f)) for f in config["deliver"]]}
        if job["period"]=="日" and m["agent_evidence"]["count"]:
            result["editorial_facts"]=save_editorial(state,job["id"],m)
        if not all(Path(p).is_file() for p in result["files"]):raise Stop("output attachment missing")
        finished.append(result)
    return finished

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--state",required=True,type=Path)
    p.add_argument("--binary",type=Path);p.add_argument("--auth-home",type=Path);p.add_argument("--activity-binary",type=Path)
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
                    cid_bin=b.bin.with_name("bili-history-cid")
                    reader=Bili(state,cid_bin,b.home).query if cid_bin.is_file() else b.query
                    evidence=collect(reader,day)
                    if evidence["items"] or evidence["complete"] or not item.exists():
                        atomic(item,evidence)
            if b and any(j["period"]=="日" and j["on"]==str(day) for j in jobs):
                feed_bin=b.bin.with_name("bili-feed-read")
                feeder=Bili(state,feed_bin,b.home) if feed_bin.is_file() else b
                feed_query=bounded_query(feeder,SOURCE_BUDGET["following"],SOURCE_REQUEST)
                profile_query=None
                def profile(args):
                    nonlocal profile_query
                    if profile_query is None:profile_query=bounded_query(b,SOURCE_BUDGET["profile"],SOURCE_REQUEST)
                    return profile_query(args)
                collect_daily_context(state,profile,day,now,feed_query)
                if a.activity_binary:
                    collect_activity(state,Bili(state,a.activity_binary.resolve(),a.auth_home.resolve()),day,now)
            result=make_reports(jobs,state,now,config,Path(__file__).resolve().parents[1]/"assets") if jobs else []
    print(json.dumps(result,ensure_ascii=False))

if __name__=="__main__":
    try:main()
    except (ValueError,OSError,Stop) as e:raise SystemExit(str(e)) from None
