"""Read-only extensions for a same-day Bilibili snapshot, with bounded paging."""
import argparse,datetime as dt,json,os,subprocess,time
from pathlib import Path

from bili_checkin import BV, valid_snapshot
from steward import SNAP,read,write_json

TZ=dt.timezone(dt.timedelta(hours=8))

def query(binary,home,*argv):
    if not (home.is_dir() and str(binary).startswith("/")):
        return None
    env=dict(os.environ,HOME=str(home),XDG_CONFIG_HOME=str(home))
    try:
        p=subprocess.run([str(binary),*argv,"--json"],env=env,capture_output=True,text=True,timeout=18)
        response=json.loads(p.stdout)
        return response.get("data") if p.returncode==0 and response.get("ok") is True else None
    except (subprocess.TimeoutExpired,OSError,ValueError,TypeError):
        return None

def following(get,now,pause=time.sleep,day=None):
    day=day or now.date()
    args=["me","feed"];cursor=set(); found={}; crossed=False;pages=0;typed=False
    for _ in range(8):
        data=get(*args)
        if not isinstance(data,dict) or not isinstance(data.get("items"),list):break
        pages+=1
        for v in data["items"]:
            if not isinstance(v,dict):continue
            ident=v.get("video_bvid")
            typed |= "dynamic_type" in v
            try:
                d=dt.datetime.fromisoformat(v["published_at"])
                if d.tzinfo is None:continue
                d=d.astimezone(TZ)
            except (ValueError,TypeError,KeyError):continue
            if d.date()<day:crossed=True
            if d.date()==day and d<=now and v.get("dynamic_type")=="DYNAMIC_TYPE_AV" and BV.fullmatch(str(ident)):
                found[ident]={"bvid":ident,"title":str(v.get("title") or "")[:150],
                    "author":str(v["author"].get("name") or "")[:50] if isinstance(v.get("author"),dict) else "",
                    "published_at":d.isoformat(),"type":"video_post"}
        off=str(data.get("next_offset") or "")
        if crossed or off in cursor or not off.isdigit():break
        cursor.add(off);args=["me","feed","--offset",off];pause(.7)
    return {"state":"sample" if pages and typed else "unavailable","crossed_start":crossed,
            "observed_at":now.isoformat(timespec="seconds"),"pages":pages,"items":list(found.values())}

def operation_snapshot(get,folders,now,pause=time.sleep):
    seen={}; total=None; first=[]; pages=0; consistent=True
    def page(n):return get("video","watch-later","--page",str(n),"--page-size","50")
    for n in range(1,11):
        v=page(n)
        if not isinstance(v,dict) or not isinstance(v.get("items"),list):
            consistent=False;break
        if n==1: total=v.get("count");first=[entry.get("bvid") for entry in v["items"]]
        if type(total) is not int or v.get("count")!=total:
            consistent=False;break
        pages+=1
        for row in v["items"]:
            ident=row.get("bvid")
            if not BV.fullmatch(str(ident)) or ident in seen:consistent=False
            else:seen[ident]=str(row.get("title") or "")[:100]
        if not consistent or len(seen)>=total or not v["items"]:break
        pause(.7)
    if pages>1 and consistent and len(seen)==total:
        last=page(1)
        consistent=(isinstance(last,dict) and last.get("count")==total
                    and [i.get("bvid") for i in last.get("items",[])]==first)
    return {"scope":"watch-later-default-v1","observed_at":now.isoformat(timespec="seconds"),"total":total,
            "complete":consistent and len(seen)==total,"items":seen,"pages":pages,
            "favorite_folders":[{"id":x.get("id"),"count":x.get("media_count")} for x in (folders or [])]}

def main():
    p=argparse.ArgumentParser()
    for k in ("snapshot","out","auth-home","feed-bin","queue-bin","ledger"):
        p.add_argument("--"+k,type=Path,required=True)
    a=p.parse_args();os.umask(0o077)
    raw=read(a.snapshot);now=dt.datetime.now(TZ)
    if raw.get("schema")!=SNAP or dt.datetime.fromisoformat(raw["as_of"]).astimezone(TZ).date()!=now.date():
        p.error("the input must be a fresh same-day snapshot")
    feed=lambda *args:query(a.feed_bin.resolve(),a.auth_home.resolve(),*args)
    queue=lambda *args:query(a.queue_bin.resolve(),a.auth_home.resolve(),*args)
    raw["daily_following"]=following(feed,now)
    rules=feed("watch","list")
    raw["daily_subscription"]={"state":"local_only","local_rules":rules.get("count")} if isinstance(rules,dict) else {"state":"unavailable"}
    folders=feed("me","fav")
    ops=operation_snapshot(queue,folders if isinstance(folders,list) else [],now)
    ops["observed_at"]=dt.datetime.now(TZ).isoformat(timespec="seconds")
    raw["operation_baseline"]=ops
    if type(ops.get("total")) is int:raw["queue"]=ops["total"]
    if isinstance(folders,list):raw["folder_counts"]=ops["favorite_folders"]
    key=a.ledger/f"{now:%Y-%m-%d}.json"
    prior=a.ledger/f"{now.date()-dt.timedelta(days=1)}.json"
    for src in (prior,key):
        if src.is_file():
            record=read(src)
            if valid_snapshot(record):
                raw["operation_comparison"]=record
                break
    write_json(raw,a.out)
    if valid_snapshot(ops) and not key.exists():write_json(ops,key)
if __name__=="__main__":main()
