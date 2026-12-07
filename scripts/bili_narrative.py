"""Bounded Bilibili evidence and replaceable, fact-based report copy."""
import re
from collections import Counter, defaultdict

# Only title matches, never official taxonomy or a person's inferred interests.
DEFAULT_KEYWORDS = {
    "Blender": r"(?<![a-z0-9])blender(?![a-z0-9])", "AE": r"(?<![a-z0-9])(?:ae|after effects)(?![a-z0-9])",
    "Premiere": r"(?<![a-z0-9])premiere(?![a-z0-9])", "DaVinci": r"(?<![a-z0-9])davinci(?![a-z0-9])|达芬奇",
    "Qwen Image": r"qwen[\s-]*image", "三渲二": r"三渲二|\bnpr\b",
    "建模": r"建模", "渲染": r"渲染", "调色": r"调色",
    "抠图": r"抠图", "货币": r"美元|货币|钞票|美分",
    "历史": r"历史|清史", "动画": r"动画|番剧",
    "《痴迷》": r"痴迷",
}

def snippet(value, size=34):
    return " ".join(str(value or "").split())[:size]

def rank(counts, limit):
    return sorted(counts.items(), key=lambda pair: (-pair[1], pair[0]))[:limit]

def leaders(counts, limit=3):
    top = max(counts.values(), default=0)
    if not top:
        return {"names": [], "count": 0, "ties": 0}
    names = sorted(k for k, v in counts.items() if v == top)
    return {"names": [snippet(k, 24) for k in names[:limit]], "count": top, "ties": len(names)}

def enrich(rows, times, authors, tags, report, rules, period):
    patterns = [(str(name), re.compile(regex, re.I)) for name, regex in (rules or {}).items()]
    days = defaultdict(Counter)
    example_titles = defaultdict(dict)
    matched_examples = defaultdict(dict)
    slots = Counter()
    slots_by_day = defaultdict(set)
    keywords, videos, groups = Counter(), Counter(), Counter()
    keyword_videos = defaultdict(set)
    video_titles = {}
    first, last = min(times, default=None), max(times, default=None)
    actual_dates={t.date() for t in times}
    # Sparse long-period replays are more useful as a clearly labeled day-by-day recap.
    per_day=period in ("日","周") or (2<=len(actual_dates)<=3 and (last.date()-first.date()).days<=7)
    for row, when in zip(rows, times):
        day, hour = when.date().isoformat(), when.hour // 2 * 2
        label = (day if per_day else
                 f"{when.month:02d}月第{(when.day-1)//7+1}段" if period=="月" else day[:7])
        groups[label] += 1
        slots[(day, hour)] += 1
        slots_by_day[hour].add(day)
        title = str(row.get("title") or "")
        for name, pattern in patterns:
            if pattern.search(title[:300]):
                keywords[name] += 1
                if row.get("bvid"): keyword_videos[name].add(row["bvid"])
                days[label][name] += 1
                previous_match = matched_examples[label].get(name)
                if previous_match is None or when < previous_match[0]:
                    matched_examples[label][name] = (when, snippet(title))
        if title:  # save only the earliest named examples per date
            identity = row.get("bvid") or title
            sample = example_titles[label]
            if identity in sample:
                if when < sample[identity][0]:
                    sample[identity] = (when, snippet(title))
            elif len(sample) < 2:
                sample[identity] = (when, snippet(title))
            else:
                latest = max(sample, key=lambda k: sample[k][0])
                if when < sample[latest][0]:
                    del sample[latest]
                    sample[identity] = (when, snippet(title))
        if row.get("bvid"):
            videos[row["bvid"]] += 1
            if title:
                video_titles[row["bvid"]] = snippet(title)
    by_day = Counter(t.date().isoformat() for t in times)
    selected = sorted(day for day, _ in rank(groups, 3))
    periods = []
    already_featured = set()
    shown_titles = set()
    for day in selected:
        ranked = rank(days[day], 4)
        fresh = [pair for pair in ranked if pair[0] not in already_featured and pair[1] >= 2]
        terms = (fresh + [pair for pair in ranked if pair not in fresh])[:2]
        already_featured.update(k for k, _ in terms)
        examples = list(dict.fromkeys(matched_examples[day][name][1] for name, _ in terms))
        examples = [v for v in (examples + [v[1] for v in sorted(example_titles[day].values())]) if v not in shown_titles]
        examples = list(dict.fromkeys(examples))[:2]
        shown_titles.update(examples)
        periods.append({"day":day,"label":day[5:].replace("-","/") if per_day else day,
                        "count":groups[day],"keywords":terms,"examples":examples})
    hottest = rank(slots, 1)
    hot = ({"day": hottest[0][0][0], "hour": hottest[0][0][1], "count": hottest[0][1],
            "ties": sum(n == hottest[0][1] for n in slots.values())} if hottest else None)
    recurring = max(slots_by_day, key=lambda k: (len(slots_by_day[k]), -k), default=None)
    recurrent = ({"hour": recurring, "days": len(slots_by_day[recurring]),
                  "ties": sum(len(v) == len(slots_by_day[recurring]) for v in slots_by_day.values())}
                 if recurring is not None and len(slots_by_day[recurring]) > 1 else None)
    top_video = rank(videos, 1)
    list_folders = report.get("folder_counts")
    if list_folders is None:
        list_folders = report.get("folders")
    queue = report.get("queue")
    previous = report.get("previous_queue")
    delta = (queue - previous if report.get("validated_start_snapshot")
             and type(queue) is int and type(previous) is int else None)
    return {
        "sample": {"start": first.isoformat() if first else None, "end": last.isoformat() if last else None,
                   "days": len(by_day), "history_state": report.get("sources", {}).get("view_history", {}).get("state", "unknown")},
        "date_focus": periods, "group_count":len(groups), "keyword_details":[{"name":k,"records":n,"videos":len(keyword_videos[k])} for k,n in rank(keywords,6)],
        "video_leaders":[{"title":video_titles.get(k,"未命名视频"),"records":n} for k,n in rank(videos,3) if n>1], "peak_two_hours": hot, "recurring_slot": recurrent, "keywords": rank(keywords, 6),
        "creator_leaders": leaders(authors), "category_leaders": leaders(tags),
        "repeat": {"distinct_videos": len(videos), "most": top_video[0][1] if top_video else 0,
                   "example": video_titles.get(top_video[0][0]) if top_video else None},
        "operations": {"queue": queue, "queue_net_change": delta,
                       "favorite_folders": len(list_folders) if isinstance(list_folders, list) else None},
    }

def fallback(e):
    focus = []
    for day in e["date_focus"]:
        terms = "、".join(k for k, _ in day["keywords"])
        titles = "、".join("「" + title + "」" for title in day["examples"][:1])
        detail = "，".join(filter(None, [f"标题涉及{terms}" if terms else "", f"如{titles}" if titles else ""]))
        if detail:
            focus.append(f"{day.get('label',day['day'][5:])}（{day['count']} 条）：{detail}")
    watch = "；".join(focus) or "没有足够的标题样本可提炼主题"
    if focus and e.get("group_count",e["sample"]["days"]) > len(e["date_focus"]):
        watch = "选取记录较多的时段：" + watch
    up = e["creator_leaders"]
    if up["count"] > 1 or (up["count"] == 1 and up["ties"] == 1):
        names = "、".join(up["names"])
        more = f"等 {up['ties']} 位" if up["ties"] > 3 else ""
        watch += f"。{names}{more}{'并列最多，各' if up['ties'] > 1 else '最多，'} {up['count']} 条"
    op = e["operations"]
    snapshots = []
    if op["favorite_folders"] is not None:
        snapshots.append(f"{op['favorite_folders']} 个收藏夹")
    if type(op["queue"]) is int:
        snapshots.append(f"{op['queue']} 条待看")
    action = ("采集时快照：" + "、".join(snapshots) + "。") if snapshots else ""
    action += (f"待看净变化 {op['queue_net_change']:+d} 条，不能拆成新增和移出"
               if op["queue_net_change"] is not None else "缺可比快照，无法确认待看增减")
    action += "；收藏增减未知"
    if e["repeat"]["most"] > 1:
        action += f"。同一视频最多留下 {e['repeat']['most']} 条历史，不等于播放次数"
    peak = e["peak_two_hours"]
    def hh(h): return f"{h:02d}:00–{h+2:02d}:00"
    when = (f"{peak['day'][5:]} {hh(peak['hour'])} 有 {peak['count']} 条"
            + (f"（共 {peak['ties']} 段并列）" if peak["ties"] > 1 else "，样本中最密集")
            if peak else "未取得可比较的活动时段")
    recur = e["recurring_slot"]
    if peak and peak["ties"] == 1:
        when += f"，占本期样本 {peak['count']/e['count']:.0%}"
    if recur:
        if recur["ties"] > 1:
            when += f"；有 {recur['ties']} 个时段都出现在 {recur['days']} 天，不判单一常看时段"
        else:
            when += f"；{hh(recur['hour'])} 在 {recur['days']} 个有记录日期出现"
    top = e["category_leaders"]
    if top["count"]:
        text = "、".join(top["names"])
        if top["ties"] > 3: text += f"等 {top['ties']} 个"
        category = f"{text}{'并列，均为' if top['ties'] > 1 else '：'}{top['count']} 条；{e['top_tags_labelled']}/{e['count']} 条记录有平台分区"
    else:
        category = "未取得平台分区，不用标题标签充当官方分区"
    keywords = "、".join(f"{k} ×{n}" for k, n in e["keywords"])
    return {"watch_focus":watch,"action_note":action,"peak":when,"top_tag":category,
            "keywords":f"标题命中：{keywords}（同一标题可命中多个）" if keywords else "未命中已配置的标题词，不代表没有相关内容"}
