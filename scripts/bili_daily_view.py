"""A focused daily presentation of read-only history, not a shrunk monthly report."""
from collections import defaultdict
import re
from bili_narrative import snippet
from bili_editorial import title_series

def day_evidence(rows,times,report,meta=()):
    by_slot=defaultdict(list)
    for row,t in sorted(zip(rows,times),key=lambda piece:piece[1]):
        by_slot[t.hour//2].append((row,t))
    order=sorted(by_slot,key=lambda index:(-len(by_slot[index]),index))
    spotlight=[]
    chosen=sorted(order[:4])
    series=title_series(by_slot,chosen)
    for key in chosen:
        unique={}
        for r,t in by_slot[key]:
            title=snippet(r.get("title"),43)
            if title and title not in unique:
                unique[title]={"time":t.strftime("%H:%M"),"title":title}
        values=list(unique.values())
        spotlight.append({"range":f"{key*2:02d}:00–{key*2+2:02d}:00","count":len(by_slot[key]),
                          "picks":values if len(values)<3 else [values[0],values[-1]]})
    def metrics(m):
        p=m.get("site_progress");d=m.get("site_duration")
        duration=d if type(d) is int and 0<d<=86400 else None
        position=p if type(p) is int and 0<=p<=86400 and (duration is None or p<=duration) else None
        return position,duration
    meta_index={(m.get("bvid"),m.get("viewed_at")):m for m in meta}
    eligible={}; positions=[]
    for row,t in sorted(zip(rows,times),key=lambda pair:pair[1],reverse=True):
        bv=str(row.get("bvid") or "")
        raw=meta_index.get((row.get("bvid"),row.get("viewed_at")),{})
        p,d=metrics(raw)
        title=snippet(row.get("title"),65)
        if p is not None:
            positions.append({"bvid":bv,"title":title,"position":p,"duration":d})
        if title and re.fullmatch(r"BV[0-9A-Za-z]{10}",bv) and bv not in eligible:
            eligible[bv]={"bvid":bv,"title":title,"time":t.strftime("%H:%M"),"position":p,"duration":d,
                          "author":snippet(row.get("author"),30)}
    furthest=max(positions,key=lambda p:p["position"],default=None)
    recent=list(eligible.values())
    leaders=sorted(recent,key=lambda v:(v["position"] or 0),reverse=True)[:8]
    review_candidates=list({p["bvid"]:p for p in leaders+recent[:32]}.values())
    lengths=[m["site_duration"] for m in meta if type(m.get("site_duration")) is int and 0<m["site_duration"]<=86400]
    buckets=[sum(1 for n in lengths if n<180),sum(1 for n in lengths if 180<=n<600),
             sum(1 for n in lengths if 600<=n<1200),sum(1 for n in lengths if n>=1200)]
    return {"spotlight":spotlight,"series":series,"review_candidates":review_candidates,
            "progress_summary":{"available":len(positions),"furthest":furthest},"lengths":{"sample":len(lengths),"buckets":buckets} if lengths else None,
            "midnight_crossed":bool(report.get("sources",{}).get("view_history",{}).get("paging_crossed_start"))}
