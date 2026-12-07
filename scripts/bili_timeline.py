"""Chart-friendly bins with explicit data coverage."""
from collections import Counter
from datetime import timedelta

def chart_timeline(mode, start, end, asof, times, report):
    # A verified interval means the collector explicitly attests complete history.
    # Today's limited/paginated snapshot does not set this field.
    interval = report.get("verified_history_interval") or {}
    from datetime import datetime
    try:
        first = datetime.fromisoformat(interval["start"])
        last = datetime.fromisoformat(interval["end_exclusive"])
        if first.tzinfo is None or last.tzinfo is None or first>=last or last>asof:
            first=last=None
    except (KeyError, ValueError, TypeError):
        first=last=None
    day0=asof.replace(year=start.year,month=start.month,day=start.day,hour=0,minute=0,second=0,microsecond=0)
    def key(t):
        if mode=="日":return t.hour//2
        if mode=="周":return (t.date()-start).days
        if mode=="月":return (t.day-1)//7
        return (t.year-start.year)*12+t.month-start.month
    counts=Counter(key(t) for t in times)
    hours=Counter(t.hour//2 for t in times)
    if mode=="日":
        edges=[day0+timedelta(hours=2*i) for i in range(13)]
        labels=[f"{2*i:02d}" for i in range(12)]
    elif mode=="周":
        edges=[day0+timedelta(days=i) for i in range(8)]
        labels=[d.strftime("%m/%d") for d in edges[:-1]]
    elif mode=="月":
        days=(end-start).days
        edges=[day0+timedelta(days=i) for i in range(0,days,7)]+[day0+timedelta(days=days)]
        labels=[f"{a.day}–{(b-timedelta(days=1)).day}" for a,b in zip(edges,edges[1:])]
    else:
        size=3 if mode=="季" else 12
        edges=[day0.replace(year=start.year+(start.month+i-1)//12,month=(start.month+i-1)%12+1) for i in range(size+1)]
        labels=[f"{d.month:02d}月" for d in edges[:-1]]
    timeline=[]
    for i,(a,b,label) in enumerate(zip(edges,edges[1:],labels)):
        n=counts[i]
        verified=first is not None and first<=a and b<=last
        state=("verified" if verified else "sample" if n else
               "future" if a>asof else "unknown")
        timeline.append({"label":label,"count":n if n or verified else None,"state":state})
    daily=[]
    if mode=="月":
        by_date=Counter(t.date() for t in times)
        for i in range((end-start).days):
            a=day0+timedelta(days=i)
            n=by_date[a.date()]
            verified=first is not None and first<=a and a+timedelta(days=1)<=last
            daily.append({"label":f"{a.day:02d}","count":n if n or verified else None,
                          "state":"verified" if verified else "sample" if n else "future" if a>asof else "unknown"})
    full=bool(first and first<=edges[0] and edges[-1]<=last)
    return {"timeline":timeline,"daily":daily,"hours":[hours[i] if hours[i] or full else None for i in range(12)],
            "unit":{"日":"两小时","周":"日","月":"周段","季":"月","年":"月"}[mode],
            "full_window_verified": full}
