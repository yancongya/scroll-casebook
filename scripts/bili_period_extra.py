from bili_activity_diff import activity
"""Extra period lenses. No network calls or time-spent inference."""
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta

def positive(n):
    return type(n) is int and 0<n<=86400

def period_key(d,period,start,end):
    if period in ("日","周"): return d.strftime("%m.%d")
    if period=="月":
        monday=d-timedelta(days=d.weekday())
        begin=max(monday,start); finish=min(monday+timedelta(days=6),end-timedelta(days=1))
        return f"{begin:%m.%d}–{finish:%m.%d}"
    if period=="季":return f"{d.month:02d} 月"
    return f"Q{(d.month-1)//3+1}"

def parse_ts(value):
    try:
        t=datetime.fromisoformat(value)
        return t if t.tzinfo is not None else None
    except (ValueError,TypeError):
        return None

def lists(raw,op_start,op_end):
    result={"favorites":None,"queue":None,"favorites_added":None}
    snaps=raw.get("period_list_snapshots") or []
    for kind in ("favorites","queue"):
        def at(when):
            for s in snaps:
                if s.get("kind")!=kind or s.get("complete") is not True or parse_ts(s.get("at"))!=when:
                    continue
                items=s.get("items")
                if not isinstance(items,list) or not all(isinstance(v,dict) and v.get("id") and isinstance(v["id"],str) for v in items):
                    continue
                if len(set(v["id"] for v in items))!=len(items):
                    continue
                return s.get("scope"), {v["id"]:v.get("state") for v in items}
        end=at(op_end)
        if not end or not end[0]:continue
        values=end[1]
        if kind=="queue":
            initial=at(op_start)
            if not initial or op_start>=op_end or initial[0]!=end[0]:continue
            values={k:v for k,v in values.items() if k not in initial[1]}
        if kind=="favorites":
            initial=at(op_start)
            if initial and op_start<op_end and initial[0]==end[0]:
                result["favorites_added"]=len(values.keys()-initial[1].keys())
        c=Counter(v if v in ("unfinished","complete") else "unknown" for v in values.values())
        result[kind]={"total":len(values),"unfinished":c["unfinished"],"complete":c["complete"],"unknown":c["unknown"]}
    return result

def build_extra(period,start,end,asof,rows,times,meta,raw):
    def edge(d):
        return datetime.combine(d,time.min,asof.tzinfo)
    interval=raw.get("verified_history_interval") or {}
    first,last=[parse_ts(interval.get(k)) for k in ("start","end_exclusive")]
    checked=first is not None and last is not None and first<last<=asof
    localdays=Counter(t.date() for t in times)
    calendar=[]
    for i in range((end-start).days):
        d=start+timedelta(days=i)
        known=checked and first<=edge(d) and edge(d+timedelta(days=1))<=last
        calendar.append(localdays[d] if localdays[d] or known else None)
    lookup={(a.get("bvid"),a.get("viewed_at")):a for a in meta}
    durations={}; prog={}; buckets=defaultdict(dict); tags={}; tag_days=defaultdict(set); bv_counts=Counter()
    day_vids=defaultdict(set); day_tags=defaultdict(Counter)
    for t,r in sorted(zip(times,rows),key=lambda x:x[0]):
        b=r.get("bvid")
        if not b:continue
        bv_counts[b]+=1
        m=lookup.get((b,r.get("viewed_at")),{})
        v=m.get("site_duration"); p=m.get("site_progress")
        if positive(v):durations[b]=v
        day_vids[t.date()].add(b)
        if m.get("site_tag"):
            day_tags[t.date()][m["site_tag"]]+=1
            tags[b]=m["site_tag"];tag_days[m["site_tag"]].add(t.date())
        if not positive(v):continue
        if p==-1 and type(p) is int:p=v
        if positive(p) and p<=v:
            prog[b]=p; buckets[period_key(t.date(),period,start,end)][b]=p
    top=sorted(((k,sum(v.values()),len(v)) for k,v in buckets.items()),key=lambda x:(-x[1],x[0]))[:3]
    streak=run=0
    for v in calendar:
        run=run+1 if v else 0;streak=max(streak,run)
    by_date=[]
    for i,count in enumerate(calendar):
        day=start+timedelta(days=i)
        by_date.append({"date":day.isoformat(),"records":count,
                        "unique":len(day_vids[day]) if count is not None else None,
                        "tagged_records":dict(day_tags[day])})
    return {"by_date":by_date,"checkins":{"records":len(rows),"unique":len(bv_counts),"revisits":sum(n-1 for n in bv_counts.values()),
                        "active_days":len(localdays),"streak":streak,
                        "tags":sorted(((k,len(v)) for k,v in tag_days.items()),key=lambda x:(-x[1],x[0]))[:3]},
            "calendar":calendar,"offset":start.weekday(),
            "top_progress":top,"progress_seconds":sum(prog.values()),"progress_count":len(prog),
            "runtime":sum(durations.values()),"duration_count":len(durations),
            "categories":sorted(Counter(tags.values()).items(),key=lambda kv:(-kv[1],kv[0]))[:6],
            "category_total":len(tags),"lists":lists(raw,edge(start),min(edge(end),asof)),
            "activity_changes":activity(raw,edge(start),min(edge(end),asof))}
