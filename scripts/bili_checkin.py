"""Validate private state snapshots and assemble bounded daily radar/operations."""
from datetime import datetime
import re
from bili_narrative import snippet

BV=re.compile(r"BV[0-9A-Za-z]{10}")

def valid_snapshot(snapshot):
    if not isinstance(snapshot,dict) or snapshot.get("complete") is not True:return False
    items=snapshot.get("items"); total=snapshot.get("total")
    return (snapshot.get("scope")=="watch-later-default-v1" and isinstance(items,dict)
            and type(total) is int and total==len(items) and all(BV.fullmatch(k) for k in items))

def list_diff(current,before):
    if not valid_snapshot(current) or not valid_snapshot(before):return None
    try:
        a=datetime.fromisoformat(before["observed_at"]);b=datetime.fromisoformat(current["observed_at"])
        if a.tzinfo is None or b.tzinfo is None or a>=b:return None
    except (ValueError,KeyError,TypeError):return None
    old=set(before["items"]);new=set(current["items"])
    return {"from":a.isoformat(),"to":b.isoformat(),"added":len(new-old),"removed":len(old-new)}

def assemble(report,rows,asof,day=None):
    day=day or asof.date()
    feed=report.get("daily_following") or {}
    state=feed.get("state","unavailable")
    actual=[];seen=set();seen_video={x.get("bvid") for x in rows if x.get("bvid")}
    for item in feed.get("items",[]):
        ident=item.get("bvid","")
        if item.get("type")!="video_post" or not isinstance(ident,str) or not BV.fullmatch(ident) or ident in seen:
            continue
        try:
            date=datetime.fromisoformat(item["published_at"]).astimezone(asof.tzinfo)
        except (ValueError,KeyError,TypeError):continue
        if date.date()!=day or date>asof:continue
        runtime=item.get("video_duration")
        runtime=runtime if type(runtime) is int and 0<runtime<=86400 else None
        actual.append({"bvid":ident,"duration":runtime,"time":date.strftime("%H:%M"),"title":snippet(item.get("title"),66),
                       "author":snippet(item.get("author"),28),"seen_in_today_history":ident in seen_video})
        seen.add(ident)
    actual.sort(key=lambda x:(x["time"],x["bvid"]),reverse=True)
    current=report.get("operation_baseline") or {}; earlier=report.get("operation_comparison")
    known=valid_snapshot(current)
    favorites=[f["count"] for f in current.get("favorite_folders",[]) if type(f.get("count")) is int and f["count"]>=0]
    source_sub=report.get("daily_subscription") or {}
    return {"following":{"state":state,"observed_at":feed.get("observed_at"),"pages":feed.get("pages",0),"crossed_start":feed.get("crossed_start") is True,
                         "count":len(actual),"items":actual[:4],"review_candidates":actual[:24]},
            "subscription":{"state":source_sub.get("state","unavailable"),"local_rules":source_sub.get("local_rules")},
            "operations":{"queue_snapshot_complete":known, "queue_snapshot_observed_at":current.get("observed_at"),
                          "history_overlap":len(seen_video & set(current.get("items",{}))) if known else None,
                          "diff":list_diff(current,earlier),"favorite_entries":sum(favorites) if favorites else None,
                          "favorite_folders":len(favorites) if favorites else None}}
