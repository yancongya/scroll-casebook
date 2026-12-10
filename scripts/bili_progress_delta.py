"""Saved player-position deltas, never watch time."""
from datetime import date, datetime, timedelta
import re

def timestamp(value):
    try:
        t=datetime.fromisoformat(value)
        return t if t.tzinfo is not None else None
    except (TypeError, ValueError):
        return None

def latest(shard,day,tz):
    positions={}
    for row in shard.get("meta",[]):
        if not isinstance(row,dict):continue
        bv,cid,p=row.get("bvid"),row.get("site_cid"),row.get("site_progress")
        t=timestamp(row.get("viewed_at"))
        if (not isinstance(bv,str) or not re.fullmatch(r"BV[0-9A-Za-z]{10}",bv)
            or type(cid) is not int or cid<=0 or type(p) is not int or p< -1 or p>86400
            or t is None or t.astimezone(tz).date()!=day):
            continue
        duration=row.get("site_duration")
        if type(duration) is int and duration>0 and p>duration:continue
        key=(bv,cid)
        if key not in positions or t>positions[key][0]:
            positions[key]=(t,p)
    return positions

def daily(previous,current,day,tz):
    today=latest(current,day,tz)
    completed=sum(p==-1 for t,p in today.values())
    result={"comparable_parts":0,"advanced_keys":[],"positive_seconds":None,
            "completed_markers":completed if today else None,"positions_with_part_id":len(today)}
    if not previous.get("complete") or not current.get("complete"):return result
    older,newer=(timestamp(x.get("captured_at")) for x in (previous,current))
    if not older or not newer or newer<=older:return result
    before=latest(previous,day-timedelta(days=1),tz)
    positives=[]
    for key,(when,p) in today.items():
        prev=before.get(key)
        if prev is None or prev[0]>older or not older<when<=newer or min(prev[1],p)<0:continue
        result["comparable_parts"]+=1
        if p>prev[1]:positives.append((key,p-prev[1]))
    if result["comparable_parts"]:
        result["positive_seconds"]=sum(n for k,n in positives)
        result["advanced_keys"]=[k for k,n in positives]
    return result

def summarize(state,shards,start,end,now,read):
    prior_day=start-timedelta(days=1)
    path=state/"history"/(str(prior_day)+".json")
    prior=read(path) if path.is_file() else {}
    if prior.get("date")!=str(prior_day):prior={}
    included=[]
    for offset in range((end-start).days):
        day=start+timedelta(days=offset)
        if day>now.date():break
        current=shards.get(day)
        if current is not None:
            included.append(daily(prior,current,day,now.tzinfo))
        prior=current or {}
    valid=[r for r in included if r["positive_seconds"] is not None]
    marks=[r["completed_markers"] for r in included if r["completed_markers"] is not None]
    return {"state":"sample" if valid else "needs_baseline",
            "days_compared":len(valid),
            "comparable_parts":sum(r["comparable_parts"] for r in valid),
            "advanced_videos":len({key[0] for r in valid for key in r["advanced_keys"]}) if valid else None,
            "positive_seconds":sum(r["positive_seconds"] for r in valid) if valid else None,
            "completed_markers":sum(marks) if marks else None}
