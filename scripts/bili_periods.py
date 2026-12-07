"""Period-specific evidence. Consume validated, deduplicated local history only."""
from collections import Counter, defaultdict
from datetime import timedelta

HOURS = ["00–04", "04–08", "08–12", "12–16", "16–20", "20–24"]
WEEKDAYS = list("一二三四五六日")
TITLES = {"周":"一周观影切片", "月":"每月兴趣手账", "季":"季度兴趣迁移", "年":"年度观看回忆录"}

def top_counts(groups, limit=5):
    return sorted(groups.items(), key=lambda kv: (-kv[1], kv[0]))[:limit]

def compile_period(period, rows, times, metadata, charts, raw):
    by_video = defaultdict(set)
    creators = defaultdict(set)
    titles = {}
    by_month = defaultdict(Counter)
    by_month_video = defaultdict(Counter)
    by_month_tag = {}
    all_tags = Counter()
    records = sorted(zip(times, rows), key=lambda item: item[0])
    meta = {(m.get("bvid"),m.get("viewed_at")):m for m in metadata}
    active_days = {t.date() for t in times}
    for t,r in records:
        m = t.month
        bv, author = r.get("bvid"), r.get("author")
        if bv:
            by_video[bv].add(t.date())
            titles[bv] = (r.get("title") or "未取得标题")[:100]
            by_month_video[m][bv] += 1
        if author:
            creators[author[:80]].add(t.date())
        tag = meta.get((bv,r.get("viewed_at")),{}).get("site_tag")
        if tag:
            all_tags[tag] += 1
            by_month[m][tag] += 1
            if bv:
                by_month_tag[(m,bv)] = tag
    out = {"title":TITLES[period],"example":raw.get("synthetic") is True,
           "records":len(rows),"active":len(active_days),"unique":len(by_video),
           "complete":charts["full_window_verified"],"labelled":sum(all_tags.values())}
    if period=="周":
        grid = [[0]*6 for _ in range(7)]
        for t in times: grid[t.weekday()][t.hour//4] += 1
        groups = []
        for t,r in records:
            if not groups or t.date()!=groups[-1][-1][0].date() or t-groups[-1][-1][0]>timedelta(minutes=30):
                groups.append([])
            groups[-1].append((t,r))
        largest = sorted(groups,key=lambda g: (-len(g),g[0][0]))[:4]
        segments = []
        for g in largest:
            names = list(dict.fromkeys((r.get("title") or "未取得标题")[:36] for _,r in g))
            segments.append({"start":g[0][0].strftime("%m.%d %H:%M"),"end":g[-1][0].strftime("%H:%M"),"records":len(g),"examples":names[:2]})
        out.update(grid=[[v if v or charts["timeline"][i]["state"]=="verified" else None for v in rr] for i,rr in enumerate(grid)],
                   segments=segments,session_count=len(groups))
        best = max((n for rr in grid for n in rr),default=0)
        peaks=[f"周{WEEKDAYS[i]} {HOURS[j]} 时" for i,row in enumerate(grid) for j,n in enumerate(row) if best and n==best]
        out["lead"] = (f"本周最密的时段是{'、'.join(peaks[:2])}，各 {best} 条留痕。"
                       if best else "这一周没有可用于识别节奏的历史留痕。") + f"按 30 分钟间隔共切出 {len(groups)} 段；这些片段是在回看记录，不是在给观看计时。"
    elif period=="月":
        leader = top_counts({a:len(dd) for a,dd in creators.items()},5)
        repeats = sorted(((titles[k],len(dd)) for k,dd in by_video.items() if len(dd)>1),key=lambda x:(-x[1],x[0]))[:5]
        out.update(calendar=charts["daily"],creator_days=leader,revisit_days=repeats,
                   recurrent_creators=sum(len(ds)>1 for ds in creators.values()))
        out["lead"] = f"这个月有 {len(active_days)} 天留痕。比起谁在一天内刷屏，更值得看的是跨天反复遇见的内容：有 {out['recurrent_creators']} 位 UP 在不止一天出现。"
        if leader and leader[0][1]>1:
            out["lead"] += f"「{leader[0][0]}」出现在其中 {leader[0][1]} 天（并列见排行）。"
    elif period=="季":
        months = [int(t["label"][:2]) for t in charts["timeline"]]
        tag_totals = Counter()
        tag_totals.update(by_month_tag.values())
        top = [tag for tag,_ in top_counts(tag_totals,4)]
        matrix = []
        for i,m in enumerate(months):
            pairs = Counter(tag for (mm,_),tag in by_month_tag.items() if mm==m)
            den=sum(pairs.values())
            matrix.append({"month":m,"state":charts["timeline"][i]["state"],"total":den,
                           "parts":[pairs.get(tag,0) for tag in top]+[den-sum(pairs.get(tag,0) for tag in top)],
                           "identified":len(by_month_video[m])})
        out.update(month_mix=matrix,tags=top+["其余分区"],shift=None)
        a,b=matrix[0],matrix[-1]
        if all(q["state"]=="verified" and q["total"]>0 for q in (a,b)):
            deltas=[b["parts"][i]*100/b["total"]-a["parts"][i]*100/a["total"] for i in range(len(top))]
            if deltas:
                i=max(range(len(deltas)),key=lambda i:abs(deltas[i]))
                out["shift"] = [top[i],round(deltas[i],1)]
        s=out["shift"]
        out["lead"] = (f"从首月到末月，「{s[0]}」在有平台标签的独立视频中，占比净变动 {s[1]:+.1f} 个百分点。"
                       if s else "先并排看三个月的分区构成。首末月缺少可核实的对照时，只展示样本，不判定兴趣转向。")
    else:
        chapters=[]
        for q in range(4):
            months=range(q*3+1,q*3+4)
            tags=Counter()
            for m in months: tags.update(by_month[m])
            video_set=set().union(*(set(by_month_video[m]) for m in months))
            cs=charts["timeline"][q*3:q*3+3]
            state="verified" if all(v["state"]=="verified" for v in cs) else "sample" if any(v["count"] for v in cs) else "unknown"
            chapters.append({"number":q+1,"lead_tag":(top_counts(tags,1)[0][0] if tags else None),
                             "unique":len(video_set) if state!="unknown" else None,"state":state})
        spans=[dict(t,unique=len(by_month_video[i]) if t["count"] is not None else None) for i,t in enumerate(charts["timeline"],1)]
        recurring=sorted(((titles[k],len({d.month for d in dd})) for k,dd in by_video.items()),key=lambda x:(-x[1],x[0]))
        recurring=[x for x in recurring if x[1]>1][:4]
        out.update(chapters=chapters,month_span=spans,rediscovered=recurring)
        known=sum(t["state"]=="verified" for t in spans)
        out["lead"]=f"一年拆成四章，再从 12 个月的留痕看节奏。当前有 {known}/12 个月完整覆盖。"
        if recurring: out["lead"]+=f"「{recurring[0][0]}」在 {recurring[0][1]} 个不同月份留下记录（不等于播放次数）。"
    return out
