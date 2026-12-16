"""One snapshot, four local artifacts. HTML has no network requests."""
import json
from hashlib import sha256
from pathlib import Path

from draw_repo_footer import REPO,REPO_URL
from bili_activity_diff import summary,window_label
from bili_account_card import account

PIPELINE_VERSION="unified-report-v2"

def source_fingerprint(model):
    # Ignore the time the report was rendered; keep actual data observation times.
    keys=("account_profile","source_status","progress_delta","daily_checkin","agent_evidence")
    payload={k:model.get(k) for k in keys}
    payload["operations"]=(model.get("period_extra") or {}).get("activity_changes",[])
    return sha256(json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()).hexdigest()

def normalized(model):
    ext=model["period_extra"]; c=ext["checkins"]
    return {"schema":"bili-export/v1","pipeline_version":PIPELINE_VERSION,"source_fingerprint":source_fingerprint(model),"source":"bilibili","synthetic":model.get("synthetic",False),
            "period":{"name":model["period"],"start":model["start"],"end_exclusive":model["end_exclusive"],"as_of":model["source_as_of"],"full_history_verified":model["charts"]["full_window_verified"]},
            "repository":{"name":REPO,"url":REPO_URL},"account_profile":account(model.get("account_profile")),
            "summary":c,"source_status":model.get("source_status",{}),"progress_delta":model["progress_delta"],"duration":{"video_length_seconds":ext["runtime"] if ext["duration_count"] else None,
               "videos_with_length":ext["duration_count"],
               "saved_progress_rank":ext["top_progress"],"actual_watch_seconds":None},
            "partitions":{"unit":"unique_videos","labeled_videos":ext["category_total"],"top":[{"label":k,"videos":v} for k,v in ext["categories"]]},
            "title_keywords":model["agent_evidence"].get("keyword_details",[]),
            "operations":{**ext["lists"],"changes":ext.get("activity_changes",[])},"by_date":ext["by_date"]}

def safe_md(v):
    return str(v).replace("\\","\\\\").replace("|","\\|").replace("<","&lt;").replace(">","&gt;").replace("\n"," ").replace("\r"," ")

def md(data):
    p=data["period"]; s=data["summary"]; q=data["operations"]
    delta=data["progress_delta"]; seconds=delta["positive_seconds"]
    progress="暂无可比快照" if seconds is None else f'+{seconds//60} 分 {seconds%60:02d} 秒（{delta["days_compared"]} 天有可比样本）'
    def show(v):return "未知" if v is None else str(v)
    lines=[f'# B 站{p["name"]}度手账',f'{p["start"]} 起 · {p["end_exclusive"]} 止（不含）',
           "合成演示，不代表个人记录。" if data["synthetic"] else "私人报告，请核对分享范围。",
           "", "## 汇总",f'- 历史留痕 {s["records"]} 条；独立视频 {s["unique"]} 部；重复留痕 {s["revisits"]} 条（不是播放次数）。',
           f'- 活跃打卡 {s["active_days"]} 天；最长连续留痕 {s["streak"]} 天。',
           f'- 保存进度变化：{progress}；不等于实际观看时间。',
           f'- 新入收藏：{show(q["favorites_added"])}；新入待看：{show(q["queue"]["total"] if q["queue"] else None)}（仅期末仍在表）。',
           f'- 收藏未看完：{show(q["favorites"]["unfinished"] if q["favorites"] else None)}；新增待看未完：{show(q["queue"]["unfinished"] if q["queue"] else None)}。',
           "", "## 分区与关键词"]
    if p["name"]=="日":
        profile=data.get("account_profile") or {}
        if profile.get("followers") is not None and profile.get("followers_as_of"):
            lines.insert(3,f'- 粉丝数 {profile["followers"]:,}（采于 {profile["followers_as_of"][:16].replace("T"," ")}）。')
    if q.get("changes"):
        i=lines.index("## 分区与关键词")
        lines[i:i]=["## 可核实的操作变化",*[f'- {x["label"]}：{summary(x)}。对照范围 {window_label(x)}。' for x in q["changes"]],""]
    sources=data.get("source_status",{})
    if p["name"]=="日":
        source_label={"sample":"有数据","partial":"部分字段缺失","unavailable":"未取得"}
        health="；".join(label+"："+source_label.get((sources.get(key) or {}).get("state"),"未核实")
            for key,label in (("profile","个人资料"),("following","关注投稿"),("activity","操作采集")))
        lines[6:6]=["- 数据来源："+health+"。"]
    lines += ["- 官方分区（独立视频数）："+"、".join(f'{safe_md(x["label"])} {x["videos"]} 部' for x in data["partitions"]["top"]),
              "- 标题关键词（命中独立视频数）："+"、".join(f'{safe_md(x["name"])} {x["videos"]} 部' for x in data["title_keywords"]),
              "", "## 按日期", "| 日期 | 留痕 | 独立视频 | 已知分区留痕 |","|---|---:|---:|---|"]
    for row in data["by_date"]:
        tag="、".join(f"{safe_md(k)} {v}" for k,v in sorted(row["tagged_records"].items(),key=lambda x:(-x[1],x[0])))
        lines.append(f'| {row["date"]} | {show(row["records"])} | {show(row["unique"])} | {tag or "—"} |')
    return "\n".join(lines)+"\n"

def write_bundle(model,out,cover=None,avatar=None,label=None):
    from draw_ticket import render_ticket
    from draw_web_ticket import page_from_sections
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
