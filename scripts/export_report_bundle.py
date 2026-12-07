"""One snapshot, four local artifacts. HTML has no network requests."""
import json
from pathlib import Path

from draw_badge_album import equivalence
from draw_repo_footer import REPO,REPO_URL
from bili_account_card import account
from draw_web_ticket import page_from_sections

def normalized(model):
    ext=model["period_extra"]; c=ext["checkins"]
    return {"schema":"bili-export/v1","source":"bilibili","synthetic":model.get("synthetic",False),
            "period":{"name":model["period"],"start":model["start"],"end_exclusive":model["end_exclusive"],"as_of":model["source_as_of"],"full_history_verified":model["charts"]["full_window_verified"]},
            "repository":{"name":REPO,"url":REPO_URL},"account_profile":account(model.get("account_profile")),
            "summary":c,"duration":{"video_length_seconds":ext["runtime"] if ext["duration_count"] else None,
               "videos_with_length":ext["duration_count"],"equivalents":equivalence(ext["runtime"]) if ext["duration_count"] else [],
               "saved_progress_rank":ext["top_progress"],"actual_watch_seconds":None},
            "partitions":{"unit":"unique_videos","labeled_videos":ext["category_total"],"top":[{"label":k,"videos":v} for k,v in ext["categories"]]},
            "title_keywords":model["agent_evidence"].get("keyword_details",[]),
            "operations":ext["lists"],"by_date":ext["by_date"]}

def safe_md(v):
    return str(v).replace("\\","\\\\").replace("|","\\|").replace("<","&lt;").replace(">","&gt;").replace("\n"," ").replace("\r"," ")

def md(data):
    p=data["period"]; s=data["summary"]; q=data["operations"]
    f=data["duration"]; eq=" / ".join(f'{i["name"]} {i["value"]:g} {i["unit"]}（{i["minutes"]} 分钟每{ i["unit"] }）' for i in f["equivalents"]) or "未取得"
    def show(v):return "未知" if v is None else str(v)
    total=f["video_length_seconds"]
    fmt=f"{total//3600} 小时 {total%3600//60:02} 分" if total is not None else "未知"
    lines=[f'# B 站{p["name"]}度手账',f'{p["start"]} 起 · {p["end_exclusive"]} 止（不含）',
           "合成演示，不代表个人记录。" if data["synthetic"] else "私人报告，请核对分享范围。",
           "", "## 汇总",f'- 历史留痕 {s["records"]} 条；独立视频 {s["unique"]} 部；重复留痕 {s["revisits"]} 条（不是播放次数）。',
           f'- 活跃打卡 {s["active_days"]} 天；最长连续留痕 {s["streak"]} 天。',
           f'- 视频片长合计：{fmt}。片长折算：{eq}；不等于实际观看时间。',
           f'- 新入收藏：{show(q["favorites_added"])}；新入待看：{show(q["queue"]["total"] if q["queue"] else None)}（仅期末仍在表）。',
           f'- 收藏未看完：{show(q["favorites"]["unfinished"] if q["favorites"] else None)}；新增待看未完：{show(q["queue"]["unfinished"] if q["queue"] else None)}。',
           "", "## 分区与关键词"]
    lines += ["- 官方分区（独立视频数）："+"、".join(f'{safe_md(x["label"])} {x["videos"]} 部' for x in data["partitions"]["top"]),
              "- 标题关键词（命中独立视频数）："+"、".join(f'{safe_md(x["name"])} {x["videos"]} 部' for x in data["title_keywords"]),
              "", "## 按日期", "| 日期 | 留痕 | 独立视频 | 已知分区留痕 |","|---|---:|---:|---|"]
    for row in data["by_date"]:
        tag="、".join(f"{safe_md(k)} {v}" for k,v in sorted(row["tagged_records"].items(),key=lambda x:(-x[1],x[0])))
        lines.append(f'| {row["date"]} | {show(row["records"])} | {show(row["unique"])} | {tag or "—"} |')
    return "\n".join(lines)+"\n"

def write_bundle(model,out,cover=None,avatar=None,label=None):
    from draw_ticket import render_ticket
    from tempfile import TemporaryDirectory
    out=Path(out)
    if out.exists():raise ValueError("choose a new output directory")
    out.parent.mkdir(parents=True,exist_ok=True)
    data=normalized(model)
    with TemporaryDirectory(dir=out.parent) as tmp:
        build=Path(tmp)/"report";build.mkdir()
        png=build/"report.png"
        regions=[]
        render_ticket(model,png,cover,avatar,label,regions)
        value=json.dumps(data,ensure_ascii=False,indent=2)
        (build/"report.json").write_text(value+"\n",encoding="utf8")
        (build/"report.md").write_text(md(data),encoding="utf8")
        if any(kind.startswith("live-") for _,_,kind in regions):
            web=Path(tmp)/"web-base.png"
            render_ticket(model,web,cover,avatar,label,live_base=True)
        else:web=png
        (build/"report.html").write_text(page_from_sections(data,web,regions),encoding="utf8")
        build.rename(out)
