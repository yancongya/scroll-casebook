"""Only show evidence-backed operation changes; no level counts masquerading as events."""
import datetime as dt
import re
from bili_checkin import valid_snapshot

LABELS={"favorites":"收藏","queue":"稍后再看","likes":"点赞"}
ID=re.compile(r"[A-Za-z0-9_-]{1,80}\Z")

def timepoint(v):
    try:
        t=dt.datetime.fromisoformat(v)
        return t if t.tzinfo else None
    except (TypeError,ValueError):return None

def title(v):return " ".join(str(v or "").split())[:90]

def snapshot(s):
    if not isinstance(s,dict) or s.get("complete") is not True:return None
    if not isinstance(s.get("scope"),str) or not s["scope"] or not timepoint(s.get("at")):return None
    items=s.get("items")
    if not isinstance(items,list):return None
    r={}
    for v in items:
        if not isinstance(v,dict) or not isinstance(v.get("id"),str) or not ID.fullmatch(v["id"]) or v["id"] in r:return None
        r[v["id"]]=title(v.get("title"))
    return r

def compare(kind,before,after):
    a,b=snapshot(before),snapshot(after)
    if a is None or b is None or before["scope"]!=after["scope"] or timepoint(before["at"])>=timepoint(after["at"]):return None
    positive,negative=b.keys()-a.keys(),a.keys()-b.keys()
    if not positive and not negative:return None
    return {"kind":kind,"label":LABELS[kind],"method":"snapshot","from":before["at"],"to":after["at"],
            "added":len(positive),"removed":len(negative),
            "examples":[b[k] for k in sorted(positive) if b[k]][:3]}

def legacy_queue(s):
    if not valid_snapshot(s):return None
    return {"complete":True,"scope":s["scope"],"at":s["observed_at"],
            "items":[{"id":k,"title":v} for k,v in s["items"].items()]}

def favorite_events(batches,lo,hi):
    matches={};known=[]
    for batch in batches:
        first,last=[timepoint(batch.get(k)) for k in ("from","to")]
        if first is None or last is None or not lo<=first<last<=hi:continue
        known.append((first,last,batch.get("state")=="verified"))
        for v in batch.get("items",[]):
            t=timepoint(v.get("at")); ident=v.get("id")
            if t is not None and first<=t<last and isinstance(ident,str) and ID.fullmatch(ident):
                matches[ident]=title(v.get("title"))
    if not matches:return None
    spans=sorted(known)
    fully=bool(spans and spans[0][0]==lo and spans[-1][1]==hi and all(row[2] for row in spans)
               and all(a[1]==b[0] for a,b in zip(spans,spans[1:])))
    return {"kind":"favorites","label":LABELS["favorites"],"method":"timestamp","from":min(x[0] for x in known).isoformat(),
            "to":max(x[1] for x in known).isoformat(),"added":len(matches),"examples":[x for x in matches.values() if x][:3],
            "partial":not fully}

def activity(raw,lo,hi):
    out={}
    listed=raw.get("period_list_snapshots") or []
    candidates=raw.get("activity_compares") or {}
    for kind in LABELS:
        pair=candidates.get(kind) or []
        if not pair:
            candidates0=[s for s in listed if s.get("kind")==kind]
            pair=[next((s for s in candidates0 if timepoint(s.get("at"))==x),None) for x in (lo,hi)]
        if isinstance(pair,list) and len(pair)==2:
            result=compare(kind,*pair)
            if result:out[kind]=result
    if "queue" not in out:
        a,b=[legacy_queue(raw.get(key)) for key in ("operation_comparison","operation_baseline")]
        # Same-day manual comparison can happen shortly after history was downloaded.
        if a and b and lo<=timepoint(a["at"])<timepoint(b["at"])<=hi+dt.timedelta(minutes=10):
            if delta:=compare("queue",a,b):out["queue"]=delta
    if "favorites" not in out:
        if delta:=favorite_events(raw.get("favorite_activity") or [],lo,hi):out["favorites"]=delta
    return [out[k] for k in LABELS if k in out]

def summary(row):
    added=row["added"]; removed=row.get("removed")
    verb={"favorites":"新收藏","likes":"新点赞","queue":"新加入"}[row["kind"]]
    undo={"favorites":"取消收藏","likes":"取消点赞","queue":"移出"}[row["kind"]]
    return " · ".join([f"{verb} {added} 部"]*(added>0)+[f"{undo} {removed} 部"]*(bool(removed)))

def window_label(row):
    a,b=[timepoint(row[key]) for key in ("from","to")]
    return f"{a:%m/%d %H:%M} → {b:%m/%d %H:%M}"+(" · 已核实样本" if row.get("partial") else "")
