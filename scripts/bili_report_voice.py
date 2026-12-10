"""Bounded, evidence-led fallback copy; facts remain owned by the report model."""
from bili_narrative import snippet

def video_ref(value, limit=23):
    title=snippet(value,limit).replace("《","").replace("》","")
    return "《"+title+"》" if title else ""

def daily_opening(model):
    focus=model["daily_focus"]
    scenes=sorted(focus.get("spotlight") or [],key=lambda s:s["range"])
    notes=[]
    if len(scenes)>1 and scenes[0]["picks"] and scenes[-1]["picks"]:
        a,b=scenes[0]["picks"][0],scenes[-1]["picks"][0]
        if a["title"]!=b["title"]:
            notes.append(f"把今天的记录翻到两头：{a['time']} 是{video_ref(a['title'])}，"
                         f"{b['time']} 已经换到{video_ref(b['title'])}。")
    e=model["agent_evidence"]
    tags=e["category_leaders"]["names"]
    if len(tags)==1:
        notes.append(f"有官方分区的留痕里，「{tags[0]}」最多（{e['category_leaders']['count']} 条）。")
    elif tags:
        notes.append(f"「{'」和「'.join(tags[:2])}」并列，各 {e['category_leaders']['count']} 条留痕。")
    return notes or (["今天留下的记录不多，先记下足迹，不急着下结论。"] if e["count"]
                     else ["没有可用记录，先不替今天编一个故事。"])

def compare_day(model, previous):
    if not isinstance(previous,dict) or not model["charts"]["full_window_verified"]:
        return None
    from datetime import date,timedelta
    day=str(date.fromisoformat(model["start"])-timedelta(days=1))
    if previous.get("schema")!="bili-cron-day/v1" or previous.get("date")!=day or previous.get("complete") is not True:
        return None
    rows=previous.get("items")
    if not isinstance(rows,list) or not all(isinstance(r,dict) and r.get("viewed_at") and r.get("bvid") for r in rows):
        return None
    today=model["agent_evidence"]["count"]
    before=len({(r["bvid"],r["viewed_at"]) for r in rows})
    return {"date":day,"previous_records":before,"records":today,"delta":today-before}

def comparison_line(c):
    if not c:return ""
    change=c["delta"]
    if not change:return f"和前一天一样，都留下 {c['records']} 条。"
    return f"前一天 {c['previous_records']} 条，今天{('多' if change>0 else '少')}了 {abs(change)} 条。"
