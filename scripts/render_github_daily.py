"""Shared GitHub Daily template & JSON/MD/HTML renderer backed by presets/github-daily-fixture.json."""
from __future__ import annotations

from html import escape
import argparse
import base64
import io
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from urllib.parse import urlsplit
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO_URL = "https://github.com/yancongya/scroll-casebook"
HEAT_COLORS = ("#26362d", "#0e4429", "#006d32", "#26a641", "#39d353")

FOCUS_LABELS = {
    "auto": ("自主巡检", "Auto Triage"),
    "inbox": ("收件箱与PR", "Inbox & PRs"),
    "activity": ("昨日活动", "Activity"),
    "radar": ("Feed · 关注动态", "Feed · Watched Activity"),
    "trending": ("热榜与精选", "Trending & Picks"),
}


def load_fixture(path: Path | None = None) -> dict:
    src = path or (ROOT / "presets" / "github-daily-fixture.json")
    return json.loads(src.read_text(encoding="utf-8"))


def build_heatmap_levels() -> list[int]:
    cells: list[int] = []
    for i in range(364):
        if i < 2:
            cells.append(-1)
        elif i == 363:
            cells.append(4)
        else:
            mod = (i * 11 + (i % 7) * 5) % 17
            cells.append(
                4
                if mod in (0, 6)
                else 3
                if mod in (2, 11)
                else 2
                if mod in (4, 14)
                else 1
                if mod == 8
                else 0
            )
    return cells


def build_repo_qr_svg(fg: str, bg: str, size: int = 68) -> str:
    from draw_repo_footer import QR_MATRIX

    pad = 4
    cell = 3
    vb = (len(QR_MATRIX) + pad * 2) * cell
    rects = [
        f'<rect x="{(c + pad) * cell}" y="{(r + pad) * cell}" width="{cell}" height="{cell}"/>'
        for r, row in enumerate(QR_MATRIX)
        for c, bit in enumerate(row)
        if bit == "1"
    ]
    return (
        f'<svg width="{size}" height="{size}" viewBox="0 0 {vb} {vb}" '
        f'xmlns="http://www.w3.org/2000/svg" role="img" aria-label="scroll-casebook QR">'
        f'<rect width="{vb}" height="{vb}" rx="4" fill="{bg}"/>'
        f'<g fill="{fg}">{"".join(rects)}</g></svg>'
    )


def esc(value):
    return escape(str("未采集" if value is None else value), quote=True)


def display_time(value, full=False):
    if value is None or value == "":
        return "未采集"
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        if parsed.tzinfo is not None:
            parsed = parsed.astimezone(timezone(timedelta(hours=8)))
            return parsed.strftime("%Y-%m-%d %H:%M" if full else "%m-%d %H:%M")
    except ValueError:
        pass
    return str(value)


def safe_url(value):
    try:
        u = urlsplit(str(value or ""))
        if u.scheme == "https" and u.hostname in {"github.com", "avatars.githubusercontent.com"} and not u.username and not u.password and not u.port:
            return str(value)
    except ValueError:
        pass
    return ""


def repo_url(repo):
    match = re.fullmatch(r"([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)(?: #([0-9]+))?", str(repo))
    if not match:
        return ""
    return "https://github.com/" + match[1] + ("/pull/" + match[2] if match[2] else "")


def link(label, url):
    href = safe_url(url)
    return f'<a href="{esc(href)}" target="_blank" rel="noopener noreferrer">{esc(label)}</a>' if href else esc(label)


EVENT_LABELS = {"PushEvent":"推送","PullRequestEvent":"PR","IssuesEvent":"Issue","IssueCommentEvent":"Issue 评论","PullRequestReviewEvent":"PR 评审","PullRequestReviewCommentEvent":"PR 评论","CreateEvent":"创建","DeleteEvent":"删除","WatchEvent":"星标","ForkEvent":"派生","ReleaseEvent":"发布","CommitCommentEvent":"提交评论","PublicEvent":"公开","MemberEvent":"成员"}

def official_trending_rows(live):
    # New snapshots retain the whole official board. A present-but-empty canonical
    # field is authoritative; only old snapshots fall back to the legacy Top 5.
    rows=live.get("trending") if "trending" in live else live.get("trending_top_5")
    if rows is None:
        return []
    if not isinstance(rows,list) or len(rows)>50:
        raise ValueError("Official Trending board exceeds supported bound of 50 rows")
    return rows


def live_to_fixture(live):
    # The adapter never falls back to synthetic data for missing live fields.
    if live.get("schema") != "scroll.github-daily.live/v1" or live.get("synthetic") is not False:
        raise ValueError("Expected a non-synthetic live snapshot")
    d = live["edition_date"]
    date.fromisoformat(d)
    a = live.get("account") or {}
    def both(name, en, value, sub=""):
        return {"labelZh":name,"labelEn":en,"value":value,"subZh":sub,"subEn":sub}
    stats = [both("全部仓库", "Repositories", a.get("owned_repos"), "公开 " + str(a.get("public_repos", "未采集"))),
             both("粉丝", "Followers", a.get("followers")), both("关注", "Following", a.get("following")),
             both("收藏项目", "Starred", a.get("starred_repos"))]
    # Only display an alert as fact if the observed state is explicit.
    i = live.get("inbox") or {}
    prs = i.get("open_prs") or []
    def pr(p):
        repo = str(p.get("repo") or "")
        if p.get("number") is not None:
            repo += " #" + str(p["number"])
        status = " · ".join(str(p[k]) for k in ("mergeable", "merge_state", "review_decision", "checks_state") if p.get(k))
        if p.get("draft"):
            status = ("草稿 · " + status).rstrip(" ·")
        return {"repo":repo,"repoEn":repo,"titleZh":p.get("title") or "未采集","titleEn":p.get("title") or "Unavailable","noteZh":status or "未采集审核状态","noteEn":status or "Review state unavailable","url":p.get("url")}
    alerts = [p for p in prs if (p.get("mergeable") is False or p.get("mergeable") in ("CONFLICTING","DIRTY") or p.get("merge_state") in ("dirty","DIRTY")) or p.get("review_decision") == "CHANGES_REQUESTED" or p.get("checks_state") in ("FAILURE","ERROR")]
    if alerts:
        priority = pr(alerts[0])
    else:
        priority = {"repo":"暂无已核实阻塞" if prs else "无已取得 PR 记录","repoEn":"No verified blockers","titleZh":"请核对采集范围","titleEn":"Check data coverage","noteZh":"没有记录不代表没有待办。","noteEn":"No observed records does not establish absence."}
    counts = (live.get("activity") or {}).get("counts") or {}
    projects = (live.get("activity") or {}).get("projects") or []
    by_type = counts.get("by_type") or {}
    palette = ["#76dc8f","#a2baf6","#c4a7ed","#ecbb72","#9daaa7","#8acdcf"]
    segments = [{"key":k,"labelZh":EVENT_LABELS.get(k,k),"labelEn":k,"color":palette[n%len(palette)],"count":v} for n,(k,v) in enumerate(by_type.items()) if type(v) is int and v >= 0]
    stories = [{"repo":str(p.get("repo") or ""),"detail":" · ".join(["可见事件 "+str(p.get("event_count","未采集")),"推送 "+str(p.get("push_count","未采集"))]),"url":p.get("url")} for p in projects]
    def radar(r):
        desc = " / ".join(f"{label} {r.get(k)}" for label,k in (("基线","baseline"),("领先","ahead_by"),("落后","behind_by"),("最新提交","latest_sha")) if r.get(k) is not None)
        status = "已归档" if r.get("archived") else {"unknown_baseline":"未建基线","identical":"一致","ahead":"上游领先","behind":"上游落后","diverged":"已分叉","unavailable":"未取得","unknown":"待核对"}.get(r.get("status"), str(r.get("status") or "未采集"))
        return {"repo":r.get("repo") or "未知仓库","statusZh":status,"statusEn":status,"descZh":desc or "无可核实比较数据","descEn":desc or "No comparable data","tone":"neutral","url":r.get("url")}
    def picks(items):
        return [{"rankLabel":f"#{q.get('rank') if type(q.get('rank')) is int else n+1:02d}","name": q.get("repo") or "未知仓库","url":q.get("url"),
                 "categoryZh":q.get("category") or q.get("language") or "分类未采集", "categoryEn":q.get("category") or q.get("language") or "Unavailable",
                 "whatZh":q.get("description") or "暂无说明","whatEn":q.get("description") or "No description",
                 "whyZh":q.get("reason") or q.get("why") or "未提供适配理由","whyEn":q.get("reason") or q.get("why") or "No fit assessment provided",
                 "stars":str(q["stars"]) if q.get("stars") is not None else "未采集","forks":str(q["forks"]) if q.get("forks") is not None else "未采集",
                 "lang":q.get("language") or "未采集","pushedAt":display_time(q.get("pushed_at")), "starsToday":q.get("stars_today")} for n,q in enumerate(items or [])]
    total = counts.get("total")
    summary = live.get("summary") or {}
    title = summary.get("headline") or ("优先核对 PR 阻塞与项目健康" if alerts else "核对昨日开发活动与项目健康")
    desc = summary.get("description") or f"已取得可见事件 {total if total is not None else '未采集'} 条。贡献、推送事件与实际提交分别统计；未采集的数据不计为零。"
    return {"dateLabel":d,"dateChinese":f"{d} · 北京时间 · 采集于 {display_time(live.get('captured_at'),full=True)}","dateEnglish":f"{d} · GitHub observed snapshot",
            "account":{"displayNameZh":a.get("name") or a.get("login") or "未采集","displayNameEn":a.get("name") or a.get("login") or "Unavailable","handle":a.get("login") or "未采集","locationZh":a.get("location") or "","locationEn":a.get("location") or "","bioZh":a.get("bio") or "","bioEn":a.get("bio") or "","stats":stats,"focusDayCount":a.get("edition_contributions"),"avatar_url":a.get("avatar_url")},
            "summary":{"eyebrowZh":"今日晨读","eyebrowEn":"Morning Read","headlineZh":title,"headlineEn":title,"descZh":desc,"descEn":desc},
            "inbox":{"unreadNotifications":(i.get("notifications") or {}).get("unread"),"priority":priority,"waitingUpstream":[pr(p) for p in prs if p not in alerts and not p.get("draft")],"trackedOutbound":[pr(p) for p in prs if p.get("draft")]+[pr(p) for p in alerts[1:]]},
            "activity":{"totalEvents":total,"segments":segments,"storiesZh":stories,"storiesEn":stories},
            "radar":[radar(r) for r in (live.get("radar") or [])],"trending":picks(official_trending_rows(live)),"picks":picks(live.get("curated_picks"))}


def heat_markup(fx, heat_levels, live, zh):
    end = date.fromisoformat(fx["dateLabel"])
    start = end - timedelta(days=364)
    calendar = ((live.get("account") or {}).get("calendar") or {}) if live else {}
    rows = {day["date"]:day for day in calendar.get("days") or [] if isinstance(day,dict) and day.get("date")}
    start_pad = (start.weekday()+1)%7
    cells = [None]*start_pad
    for n in range(365):
        day = start+timedelta(days=n)
        if live:
            row = rows.get(day.isoformat(), {})
            value = row.get("count")
            level = row.get("level")
            if isinstance(level, str):
                level = {"NONE":0,"FIRST_QUARTILE":1,"SECOND_QUARTILE":2,"THIRD_QUARTILE":3,"FOURTH_QUARTILE":4}.get(level)
            if type(level) is not int:
                level = 0 if value == 0 else min(4,1+int(value)//3) if type(value) is int and value > 0 else None
        else:
            level = max(0,heat_levels[min(n,len(heat_levels)-1)])
            value = fx["account"]["focusDayCount"] if day == end else 0 if level == 0 else level*2 + n%3
        cells.append((day, value, level))
    cells.extend([None]*((-len(cells))%7))
    weeks=len(cells)//7
    def grid(first,last,tag):
        month_labels=[]; cell_html=[]; previous=None
        for index,row in enumerate(cells[first*7:last*7]):
            if row is None:
                cell_html.append('<i class="pad"></i>'); continue
            day,value,level=row
            if day.month!=previous:
                month_labels.append(f'<span style="grid-column:{(index//7)+1}">{day.month}月</span>' if zh else f'<span style="grid-column:{(index//7)+1}">{day.strftime("%b")}</span>')
                previous=day.month
            unknown=type(value) is not int or value<0 or type(level) is not int
            cls=("unknown" if unknown else "")+(" focus" if day==end else "")
            color=HEAT_COLORS[0 if unknown else min(4,max(0,level))]
            label=f"{day.isoformat()} · {value if not unknown else '未采集'}"+(" 次" if not unknown else "")
            cell_html.append(f'<i class="{cls}" style="--color:{color}" title="{esc(label)}"></i>')
        return f'<div class="heat-block {tag}" style="--weeks:{last-first}"><div class="months">{"".join(month_labels)}</div><div class="heat">{"".join(cell_html)}</div></div>'
    split=weeks//2
    return grid(0,weeks,"year-grid")+grid(0,split,"half-grid")+grid(split,weeks,"half-grid")


def badge_text(label,tone="muted"):
    return f'<b class="mini-badge {tone}">{esc(label)}</b>'


def edit_note(editorial,key,live):
    if live is None:
        return '<p class="note no-edit">合成演示 · 此栏不包含真实 Agent 解读。</p>'
    part=((editorial or {}).get("sections") or {}).get(key) or {}
    paragraphs=part.get("paragraphs") or []
    if not paragraphs:
        return '<p class="note no-edit">本栏未提供 Agent 解读。</p>'
    def paragraph(p):
        title, sep, text=p.partition("｜")
        return f'<p><strong>{esc(title)}</strong> {esc(text)}</p>' if sep else f'<p>{esc(p)}</p>'
    return ('<div class="editor-note editorial-'+esc(key)+'"><p class="editor-label">✦ Agent 解读</p>'+"".join(paragraph(p) for p in paragraphs)+
        ('<p class="note proof">证据 · '+" · ".join(link(f"#{i+1}",e) for i,e in enumerate(part.get("evidence") or []))+'</p>' if part.get("evidence") else "")+'</div>')


def visual_inbox(live,fx,editorial,include_editorial=True):
    rows=[]
    if live is not None:
        i=live.get("inbox") or {}
        prs=i.get("open_prs") or []
        for p in prs:
            tags=[]
            if p.get("mergeable") is False or str(p.get("mergeable")).upper() in ("CONFLICTING","DIRTY") or str(p.get("merge_state")).lower()=="dirty":
                tags.append(("冲突","error"))
            if p.get("review_decision")=="CHANGES_REQUESTED":
                tags.append(("需修改","error"))
            if p.get("checks_state") in ("FAILURE","ERROR"):
                tags.append(("检查失败","error"))
            if p.get("draft"):
                tags.append(("草稿","muted"))
            if not tags:
                tags.append(("待评审" if p.get("review_decision")=="REVIEW_REQUIRED" else "开放 PR","info"))
            repo=str(p.get("repo") or "未知仓库")
            label=repo+(f" #{p['number']}" if p.get("number") is not None else "")
            rows.append((0 if any(t[1]=="error" for t in tags) else 1,label,p.get("url"),tags))
        rows.sort(key=lambda r:r[0])
        changes=i.get("changes") or []
        actions={"opened":"新建","closed":"关闭","merged":"合并","commented":"评论","reviewed":"评审"}
        change_rows=[]
        for p in changes[:6]:
            repo=str(p.get("repo") or "未知仓库")
            label=repo+(f" #{p['number']}" if p.get("number") is not None else "")
            kind="Issue" if str(p.get("kind")).lower()=="issue" else "PR"
            action=actions.get(p.get("action"),p.get("action") or "活动")
            change_rows.append((0,label,p.get("url"),[(kind+" "+str(action),"ok" if action=="合并" else "info")]))
        total=len(prs)
        unread=(i.get("notifications") or {}).get("unread")
    else:
        inbox=fx["inbox"];total=1+len(inbox.get("waitingUpstream") or [])+len(inbox.get("trackedOutbound") or [])
        unread=inbox.get("unreadNotifications")
        for p,tone,tag in [(inbox["priority"],"error","需核对")]+[(p,"info","开放 PR") for p in inbox.get("waitingUpstream") or []]+[(p,"muted","其他 PR") for p in inbox.get("trackedOutbound") or []]:
            rows.append((0,p["repo"],repo_url(p["repo"]),[(tag,tone)]))
        changes=[];change_rows=[]
    def tokens(items):
        return '<div class="desk-token-flow">'+"".join(f'<span class="desk-token {"blocking" if level==0 and any(t[1]=="error" for t in tags) else ""}">{link(label,url)}<span class="desk-token-tags">{"".join(badge_text(t,tone) for t,tone in tags)}</span></span>' for level,label,url,tags in items)+'</div>' if items else ""
    critical=[r for r in rows if any(t[1]=="error" for t in r[3])]
    ordinary=[r for r in rows if r not in critical]
    out=f'<div class="digest-table desk-compact"><div class="desk-counts"><div><strong>{esc(unread)}</strong><span>未读通知</span></div><div><strong>{total}</strong><span>已取得开放 PR</span></div><div class="desk-alert-count"><strong>{len(critical)}</strong><span>需核对</span></div></div>'
    if critical:
        out+='<div class="desk-lane">优先处理</div>'+tokens(critical[:10])
    if ordinary and len(critical)<10:
        out+='<div class="desk-lane">其他开放 PR</div>'+tokens(ordinary[:max(0,10-len(critical))])
    if not rows:
        out+='<p class="note">无已取得开放 PR 记录；采集不完整不等于零。</p>'
    if len(rows)>10:
        out+=f'<p class="note">另 {len(rows)-10} 条，完整队列见 JSON。</p>'
    if live is not None:
        out+=f'<div class="desk-lane desk-separator">昨日 PR / Issue · 已取得 {len(changes)} 条</div>'+(tokens(change_rows) or '<p class="note">没有已取得的变化；核对来源覆盖。</p>')
        if len(changes)>6:
            out+=f'<p class="note">另 {len(changes)-6} 条见 JSON。</p>'
    return out+'</div>'+(edit_note(editorial,"inbox",live) if include_editorial else "")


def merged_activity_editorial(editorial,live):
    if live is None:
        return '<p class="note no-edit">合成演示 · 此栏不包含真实 Agent 解读。</p>'
    parts=(editorial or {}).get("sections") or {}
    items=[]
    for key,title in (("activity","开发进展"),("inbox","待处理事项")):
        section=parts.get(key) or {}
        ps=section.get("paragraphs") or []
        if not ps:
            items.append(f'<div class="activity-insight"><b>{title}</b><p class="note">本栏未提供 Agent 解读。</p></div>')
            continue
        text="".join(f'<p>{esc(para)}</p>' for para in ps)
        proof=section.get("evidence") or []
        evidence=('<p class="note proof">证据 · '+" · ".join(link(f"#{i+1}",url) for i,url in enumerate(proof))+'</p>') if proof else ""
        items.append(f'<div class="activity-insight"><b>{title}</b>{text}{evidence}</div>')
    return '<div class="editor-note editorial-activity merged-activity-editorial"><p class="editor-label">✦ Agent 解读</p>'+"".join(items)+'</div>'


def health_problems(live):
    if not live:
        return []
    h=live.get("project_health") or {}
    owner=str((live.get("account") or {}).get("login") or "").lower()
    bad={"failure","error","timed_out","action_required","startup_failure"}
    output=[]
    date_key=str(live.get("edition_date") or "")
    for key,kind,field,flag in (("workflows","CI","name","latest_for_branch"),("deployments","部署","environment","latest_for_environment")):
        owned=[r for r in h.get(key) or [] if owner and str(r.get("repo") or "").split("/")[0].lower()==owner]
        groups={}
        def identity(r):
            return (r.get("repo"),r.get("workflow_id") or r.get(field),r.get("branch") or r.get("ref") if key=="workflows" else r.get(field))
        for row in owned:
            groups.setdefault(identity(row),[]).append(row)
        for group in groups.values():
            row=max((r for r in group if r.get(flag) is True),key=lambda r:str(r.get('updated_at') or r.get('created_at') or ''),default=None)
            if row is None:
                # Collector may explicitly classify every observed record as historical.
                if any(flag in r for r in group): continue
                row=max(group,key=lambda r:str(r.get("updated_at") or r.get("created_at") or ""))
            state=str(row.get("conclusion") or row.get("state") or row.get("status") or "").lower()
            if row.get("health_state") in {"recovered","failed_historical","passing_current"}: continue
            if state not in bad and row.get("health_state")!="failing_current": continue
            branch=row.get("branch") or row.get("ref")
            recent=bool(row.get("in_edition"))
            if not recent:
                try:
                    when=datetime.fromisoformat(str(row.get("updated_at") or row.get("created_at")).replace("Z","+00:00"))
                    recent=when.tzinfo is not None and when.astimezone(timezone(timedelta(hours=8))).date().isoformat()==date_key
                except (ValueError,TypeError):
                    pass
            if not recent and branch not in ("main","master","refs/heads/main","refs/heads/master"): continue
            label="当前失败" if recent else "未解决历史问题"
            ts=display_time(row.get("updated_at") or row.get("created_at"))
            failure=row.get("failed_job") or {}
            detail=" / ".join(str(x) for x in (failure.get("name"),failure.get("step")) if x)
            desc=str(row.get(field) or "未命名")+(f" · {branch}" if branch else "")+f" · {ts}"
            output.append((0 if recent else 1, row.get("repo"), row.get("url"),kind,label,desc,detail,failure.get("url"),state))
    # CI run and its Pages deployment often report the same incident. Collapse
    # only an exact run-ID match on the same owned repository, not fuzzy titles.
    incidents={}
    for row in output:
        _,repo,url,kind,*_=row
        match=re.search(r"/actions/runs/(\d+)",str(url or ""))
        key=(repo,match.group(1)) if match else (repo,kind,url)
        old=incidents.get(key)
        if old and old[3]!=kind:
            preferred=old if old[3]=="CI" else row
            incidents[key]=(min(old[0],row[0]),*preferred[1:3],"CI + 部署",*preferred[4:])
        elif old is None:
            incidents[key]=row
    output=list(incidents.values())
    output.sort(key=lambda x:x[0])
    return output


def visual_health(live,editorial=None):
    if not live:
        return '<p class="note no-edit">合成演示：无真实 CI / 部署 / Release 采集记录。</p>'
    output=health_problems(live)
    out=f'<p class="note">仅本人仓库的当前问题 · 已核实 {len(output)} 项；成功及已恢复不列。</p><div class="health-digest health-incident-board{" has-incidents" if output else " no-incidents"}">'
    for priority,repo,url,kind,label,desc,detail,detail_url,state in output[:8]:
        out+=f'<div class="incident-line"><span class="incident-dot {"recent" if priority==0 else "older"}"></span><span class="incident-name">{link(repo,url)}</span><span class="incident-tag">{esc(kind)}</span><span class="incident-status">{esc(label)}</span></div>'
    if not output:
        out+='<div class="incident-clear"><b>✓</b><span>未核实到需处理的本人仓库问题</span></div><p class="note">缺测情况见来源覆盖。</p>'
    if len(output)>8:
        out+=f'<p class="note">另 {len(output)-8} 项见 JSON。</p>'
    return out+'</div>'+edit_note(editorial,"health",live)


def received_feed_rows(live):
    feed=(live or {}).get("feed") or {}
    rows=feed.get("highlights") or []
    # canonical ordered recent items are already filtered; defensive stable time order.
    return sorted((r for r in rows if isinstance(r,dict) and r.get("repo") and r.get("occurred_at")),
                  key=lambda r:str(r.get("occurred_at")),reverse=True)[:8]


def visual_received_feed(live,editorial):
    feed=live.get("feed") or {}
    highlights=received_feed_rows(live)
    part=(((editorial or {}).get("sections") or {}).get("radar") or {})
    captions={str(r.get("event_id")):r.get("description") for r in part.get("items") or []}
    kinds={"pr_opened":"新 PR","pr_merged":"PR 合并","pr_closed":"PR 关闭","pr_reopened":"PR 重开",
           "issue_opened":"新 Issue","issue_closed":"Issue 关闭","issue_reopened":"Issue 重开",
           "release":"发布","push":"推送","commit":"提交","create":"新建","star":"星标","fork":"Fork"}
    def label(row):
        kind=str(row.get("kind") or "")
        if kind in kinds:return kinds[kind]
        key=str(row.get("event_type") or "")
        action=row.get("action")
        if key=="PullRequestEvent":return {"opened":"新 PR","merged":"PR 合并","closed":"PR 关闭","reopened":"PR 重开"}.get(action,"PR 动态")
        if key=="IssuesEvent":return {"opened":"新 Issue","closed":"Issue 关闭","reopened":"Issue 重开"}.get(action,"Issue 动态")
        if key=="ReleaseEvent":return "发布"
        if key=="PushEvent":return "推送"
        return "收到动态"
    timestamp=display_time(feed.get("captured_at"))
    state=feed.get("status") or "unavailable"
    out=f'<p class="note">未取得登录首页 Feed；以下为 GitHub REST 接收事件（非首页） · 采集于 {esc(timestamp)} · {"有界／可能延迟" if state in ("ok","partial") else "暂未取得"}</p>'
    out+='<div class="digest-table radar-digest">'
    for r in highlights:
        desc=captions.get(str(r.get("id"))) or ""
        who=r.get("actor")
        lines=f'<b>{link(r.get("repo"),r.get("url"))}</b>'
        if desc: lines+=f'<small>{esc(desc)}</small>'
        if who: lines+=f'<small>{esc(who)}</small>'
        when=display_time(r.get("occurred_at"))
        period="今日" if r.get("period")=="capture_day" else "昨日"
        out+=f'<div class="digest-row radar-update"><div>{lines}</div><div class="digest-badges">{badge_text(period+" · "+label(r),"ok")}<small>{link(when,r.get("url"))}</small></div></div>'
    if not highlights:
        out+='<p class="note">未取得该窗口重要接收动态；不表示全部关注内容没有变化。</p>'
    out+='</div>'
    engagement=[r for r in feed.get("engagement") or [] if r.get("period")=="capture_day"]
    if engagement:
        highlights_eng=sorted(engagement,key=lambda r:(r.get("stars") or 0)+(r.get("forks") or 0),reverse=True)[:2]
        labels=[f'{esc(r.get("repo"))}（★ {esc(r.get("stars") or 0)} / Fork {esc(r.get("forks") or 0)}）' for r in highlights_eng]
        out+='<p class="note">今日已见互动：'+" · ".join(labels)+'。不代表代码更新。</p>'
    # Repository scans are supplementary, not a substitute for account-received events.
    # Only surface one notable release or merge per repository; omit stale raw counts.
    seen={str(r.get("repo")).lower() for r in highlights}
    supplement=[]
    for r in live.get("radar") or []:
        if str(r.get("repo")).lower() in seen:continue
        updates=[u for u in r.get("updates") or [] if u.get("period")=="capture_day" and u.get("kind") in ("release","pr_merged")]
        if updates:
            latest=max(updates,key=lambda u:str(u.get("occurred_at") or ""))
            supplement.append((r,latest))
    supplement.sort(key=lambda x:str(x[1].get("occurred_at") or ""),reverse=True)
    if supplement and len(highlights)>=6:
        out+=f'<p class="note">另有 {len(supplement)} 个收藏／指定仓库的已核实发布或合并，见完整 JSON（该来源采集：{esc(display_time(((live.get("sources") or {}).get("radar") or {}).get("captured_at")))}）。</p>'
    elif supplement:
        out+='<h3 class="subhead">收藏／指定仓库补充</h3><p class="note">该来源采集：'+esc(display_time(((live.get("sources") or {}).get("radar") or {}).get("captured_at")))+'</p><div class="digest-table radar-digest">'
        for r,u in supplement[:3]:
            out+=f'<div class="digest-row radar-update"><div><b>{link(r.get("repo"),u.get("url") or r.get("url"))}</b></div><div class="digest-badges">{badge_text("发布" if u.get("kind")=="release" else "合并","info")}<small>{esc(display_time(u.get("occurred_at")))}</small></div></div>'
        out+='</div>'
    return out+'<p class="note">接收事件来自 GitHub REST 接口，未重建首页推荐算法；活动流有数量上限及延迟。普通星标、Fork 与机器标签不占主要条目。</p>'+edit_note(editorial,"radar",live)


def home_feed_rows(live):
    return ((live or {}).get("home_feed") or {}).get("items") or []


def visual_home_feed(live,editorial):
    home=live["home_feed"]
    part=(((editorial or {}).get("sections") or {}).get("radar") or {})
    labels={"release":"发布","trending":"首页热门","recommended":"推荐","activity":"动态","discussion":"讨论","star":"收到 Star","fork":"Fork","push":"推送","pull_request":"PR","issue":"Issue"}
    rows=home_feed_rows(live)
    # Compact display only: all original cards, times, and Agent per-record
    # interpretations remain in the private JSON. Preserve first appearance
    # within each group; never collapse distinct versions into one event.
    grouped={}
    for row in rows:
        grouped.setdefault(row["repo"].casefold(),[]).append(row)
    discovered=[]; changes=[]
    for group in grouped.values():
        (discovered if all(r["kind"] in {"trending","recommended"} for r in group) else changes).append(group)
    cov=home.get("coverage") or {}
    count= sum(r.get("occurrences",1) for r in rows)
    coverage_text=(f'{cov.get("cards_observed")} 张原卡片 · {count} 条原始记录' if home.get("scope")=="expanded_visible_pages" else "仅首次加载")
    def card(group):
        repo=group[0]["repo"]
        owner,name=repo.split("/",1)
        display_name=repo if name.casefold() in {"plugins","docs","tools","examples","core","app","demo"} else name
        if name.startswith("QuickLook.Plugin."):
            display_name="QuickLook/"+name.rsplit(".",1)[-1]
        records={}
        for r in group:
            key=(r.get("card_position"),r["kind"],r["url"],r.get("caption"),r.get("actor"),r.get("version"),r.get("occurred_at"))
            if key in records:
                records[key][1]+=1
            else:
                records[key]=[r,r.get("occurrences",1)]
        releases={}
        events={}
        for r,n in records.values():
            if r["kind"]=="release":
                if r["url"] not in releases:
                    releases[r["url"]]=[r,n]
                else:
                    releases[r["url"]][1]+=n
            else:
                events.setdefault(r["kind"],[]).append((r,n))
        tags=[]
        if releases:
            first,n=next(iter(releases.values()))
            tag=first["url"].split("/releases/tag/",1)[-1] if "/releases/tag/" in first["url"] else first.get("version","")
            if len(tag)>16:
                m=re.search(r"\bv?\d+\.\d+\.\d+(?:[-.][A-Za-z0-9.-]+)?",str(first.get("version","")))
                tag=m.group(0) if m else tag[:13]+"…"
            label=tag or "发布"
            if len(releases)>1:label+=" +"+str(len(releases)-1)
            if n>1:label+=" ×"+str(n)
            all_versions=" / ".join(v[0].get("version") or k.rsplit("/",1)[-1] for k,v in releases.items())
            tags.append(f'<span class="home-tag release" title="{esc(all_versions)}">{link(label,first["url"])}</span>')
        for kind,items in events.items():
            r=items[0][0]; n=sum(v[1] for v in items)
            label={"trending":"热门","recommended":"推荐","star":"★","discussion":"讨论"}.get(kind,labels.get(kind,"动态"))
            if n>1:label+=" ×"+str(n)
            tone="discover" if kind in {"trending","recommended"} else "event"
            tags.append(f'<span class="home-tag {tone}">{link(label,r["url"])}</span>')
        return f'<span class="home-repo" title="{esc(repo)}"><span class="home-repo-name">{link(display_name,"https://github.com/"+repo)}</span><span class="home-tags">{"".join(tags)}</span></span>'
    dates=sorted({display_time(r["occurred_at"],full=True)[:10] for r in rows if r.get("occurred_at")})
    span=(" · "+dates[0][5:]+" 至 "+dates[-1][5:]) if len(dates)>1 else (" · "+dates[0][5:] if dates else "")
    out=f'<p class="note home-source">GitHub Home · {esc(display_time(home["captured_at"]))} 采集<br>{esc(coverage_text)} · {len(grouped)} 个仓库{esc(span)}</p>'
    out+='<div class="home-feed-compact">'
    if changes:
        out+=f'<div class="home-section-label"><strong>动态仓库</strong><span>{len(changes)} 个</span></div><div class="home-grid">'+''.join(card(g) for g in changes)+'</div>'
    if discovered:
        out+=f'<div class="home-section-label home-section-next"><strong>首页发现</strong><span>{len(discovered)} 个</span></div><div class="home-grid">'+''.join(card(g) for g in discovered)+'</div>'
    out+='</div>'
    paragraphs=part.get("paragraphs") or []
    if paragraphs:
        out+='<section class="home-agent"><div class="home-agent-heading">✦ Agent 解读 <span>有哪些变化、为什么值得关注</span></div>'
        for i,para in enumerate(paragraphs,1):
            # Optional editorial topic prefix keeps independent findings scannable.
            title, sep, body=para.partition("｜")
            if not sep:
                title="要点 "+str(i);body=para
            out+=f'<div class="home-insight"><b>{esc(title)}</b><p>{esc(body)}</p></div>'
        if part.get("evidence"):
            out+='<p class="note proof">证据 · '+" · ".join(link(f"#{i+1}",v) for i,v in enumerate(part["evidence"]))+'</p>'
        out+='</section>'
    else:
        out+='<p class="note no-edit">本栏未提供 Agent 解读；完整原始内容见 JSON。</p>'
    return out+'<p class="note home-scope">已展开首页可见范围；+N 表示另 N 个版本，×N 表示重复展示；完整版本、动态、时间及解读保留在 JSON。首页推荐不等于全站榜单。</p>'


def visual_radar(live,fx,editorial):
    if live is None:
        return '<div class="digest-table">'+ "".join(f'<div class="digest-row"><span>{link(r["repo"],repo_url(r["repo"]))}</span>{badge_text(r["statusZh"],"info")}</div>' for r in fx.get("radar") or [])+'</div><p class="note no-edit">合成示例没有实际当天动态。</p>'
    if "home_feed" in live:
        return visual_home_feed(live,editorial)
    if "feed" in live:
        return visual_received_feed(live,editorial)
    rows=live.get("radar") or []
    active=[];quiet=[];unknown=[]
    period_label={"edition":"日报日","capture_day":"今日"}
    kind_labels={"commit":"提交","release":"发布","push":"推送","issue":"Issue","pull_request":"PR","tag":"标签"}
    for r in rows:
        updates=[u for u in r.get("updates") or [] if u.get("period") in period_label]
        if updates:
            active.append((r,updates))
        elif r.get("updates_status")=="ok" and r.get("edition_update_count")==0 and r.get("capture_day_update_count")==0:
            quiet.append(r)
        else:
            unknown.append(r)
    out=f'<div class="digest-key radar-key"><span>有新动态 <strong>{len(active)}</strong></span><span>无新动态 <strong>{len(quiet)}</strong></span><span>未知 <strong>{len(unknown)}</strong></span></div>'
    out+='<div class="digest-table radar-digest">'
    active.sort(key=lambda item:max(str(u.get("occurred_at") or "") for u in item[1]),reverse=True)
    for r,updates in active[:6]:
        source_labels={"explicit":"指定","subscribed":"订阅","starred":"收藏"}
        origin=" / ".join(source_labels.get(x,x) for x in r.get("watch_sources") or [])
        counts={k:sum(u.get("period")==k for u in updates) for k in ("edition","capture_day")}
        types={"release":"发布","pr_merged":"合并","pr_opened":"新 PR","pr_closed":"关闭 PR","push":"推送","commit":"提交","tag":"标签"}
        meaningful=sorted(updates,key=lambda u:(u.get("period")=="capture_day",
            {"release":3,"pr_merged":2,"push":1}.get(u.get("kind"),0),str(u.get("occurred_at") or "")),reverse=True)[0]
        update_kind=types.get(meaningful.get("kind"),"动态")
        scope="今日" if meaningful.get("period")=="capture_day" else "昨日"
        state="已见" if r.get("updates_status")!="ok" else ""
        time_label=display_time(meaningful.get("occurred_at"))
        out+=f'<div class="digest-row radar-update"><div><b>{link(r.get("repo"),r.get("url"))}</b><small>{esc(origin)} · 昨日 {state}{counts["edition"]} · 今日 {state}{counts["capture_day"]}</small></div><div class="digest-badges">{badge_text(scope+" · "+update_kind,"ok")}<small>{link(time_label,meaningful.get("url"))}</small></div></div>'
    if len(active)>6:
        out+=f'<p class="note">另 {len(active)-6} 个活跃仓库见 JSON。</p>'
    if not active:
        out+='<p class="note">没有取得日报日或采集当日的新动态。</p>'
    if quiet:
        out+='<p class="note">平稳：'+ "、".join(esc(r.get("repo")) for r in quiet[:4])+(" 等" if len(quiet)>4 else "")+'</p>'
    if unknown:
        out+='<p class="note">数据未确认：'+ "、".join(esc(r.get("repo")) for r in unknown[:4])+(" 等" if len(unknown)>4 else "")+'</p>'
    return out+'</div><p class="note">来源：Watch 订阅、Star 收藏与指定仓库（有界采样）。</p>'+edit_note(editorial,"radar",live)


def ranking_html(items,live,editorial,key,zh):
    sections=(editorial or {}).get("sections") or {}
    edits={v["repo"]:v for v in sections.get(key) or []}
    output=[]
    displayed=items if live is not None and key=="trending" else items[:5]
    # Official page rank is authoritative; star magnitude is visualized but never used to reorder it.
    peak=max([r.get("starsToday") for r in displayed if type(r.get("starsToday")) is int]+[1])
    raw_picks={r.get("repo"):r for r in (live or {}).get("curated_picks",[])}
    topic_names={"ae":"AE","blender":"Blender","agent-skills":"Agent / Skills","motion":"动效","design":"设计","dev":"开发"}
    for n,row in enumerate(displayed):
        name=row["name"]; ed=edits.get(name,{})
        desc=ed.get("description") if live is not None else row.get("whatZh" if zh else "whatEn")
        reason=ed.get("reason") if live is not None else row.get("whyZh" if zh else "whyEn")
        title=link(name,row.get("url") or repo_url(name))
        if key=="trending":
            rank=row.get("rankLabel","").lstrip("#")
            display_rank=rank if rank.isdigit() else f"{n+1:02d}"
            today=row.get("starsToday")
            metric=f"+{today}" if type(today) is int else "—"
            bar=f'<i style="width:{100*max(0,today)/peak:.2f}%"></i>' if type(today) is int else ""
            output.append(f'<li class="project rank-row trend-strip"><span class="rank">{esc(display_rank)}</span><div class="rank-main"><div class="trend-head"><b>{title}</b><span class="trend-gain" title="今日 ★ {esc(metric)}">{esc(metric)}</span></div><div class="trend-meter">{bar}</div>'+
                 (f'<p class="trend-explain agent-desc">{esc(desc)}</p>' if desc else '')+
                 (f'<p class="trend-explain agent-reason">{esc(reason)}</p>' if reason else '')+'</div></li>')
        else:
            raw=raw_picks.get(name,{})
            topic=str(raw.get("topic") or row.get("categoryZh" if zh else "categoryEn") or "未分类")
            topic=topic_names.get(topic,topic)
            output.append(f'<li class="project pick-ticket"><div class="pick-ticket-head"><span class="pick-topic">{esc(topic)}</span><b>{title}</b></div>'+
                (f'<p class="pick-copy agent-desc">{esc(desc)}</p>' if desc else '')+
                (f'<p class="pick-fit agent-reason"><b>为什么适合</b> {esc(reason)}</p>' if reason else '')+'</li>')
    if live is not None and any(not edits.get(row["name"],{}).get("description") for row in displayed) and output:
        output.insert(0,'<li class="note no-edit">部分或全部条目未提供 Agent 解读；不以仓库原文冒充总结。</li>')
    return "".join(output)


def visual_activity(live):
    if not live:
        return '<article class="subcard empty-card"><p class="note">演示数据未提供原始时间戳，分时与仓库排行不以虚构事件补齐。</p></article>'
    a=live.get("activity") or {}
    rows=a.get("events") or []
    bins=[Counter() for _ in range(24)]
    tz=timezone(timedelta(hours=8))
    for row in rows:
        try:
            t=datetime.fromisoformat(str(row.get("occurred_at")).replace("Z","+00:00"))
            if t.tzinfo is None:
                continue
            t=t.astimezone(tz)
            if t.date().isoformat()==live["edition_date"]:
                bins[t.hour][str(row.get("type") or "未知")]+=1
        except (ValueError,TypeError):
            continue
    palette=["#76dc8f","#a2baf6","#c4a7ed","#ecbb72","#9daaa7","#8acdcf"]
    types=list(dict.fromkeys(k for b in bins for k in b))
    colors={k:palette[i%len(palette)] for i,k in enumerate(types)}
    maxcount=max([sum(b.values()) for b in bins]+[1])
    bars=[]
    for i,b in enumerate(bins):
        total=sum(b.values())
        segments="".join(f'<i style="height:{100*n/maxcount:.2f}%;background:{colors[k]}"></i>' for k,n in b.items())
        bars.append(f'<div class="hour" title="{i:02d}:00 · {total} 条已见事件">{segments}</div>')
    legend="".join(f'<span style="--c:{colors[k]}">{esc(EVENT_LABELS.get(k,k))}</span>' for k in types)
    out=[f'<article class="subcard hourly-card"><h3 class="subhead">分时活动 <span>北京时间</span></h3><div class="hours">{"".join(bars)}</div><div class="axis"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div><div class="hour-legend">{legend}</div><p class="note">只统计有效时间戳；无柱表示未见事件，非完整采集则不代表零。</p></article>']
    if not any(bins):
        out=['<article class="subcard hourly-card"><h3 class="subhead">分时活动 <span>北京时间</span></h3><p class="note">没有已取得且匹配日报日的有效事件时间戳，分时图不作零值填充。</p></article>']
    projects=sorted(a.get("projects") or [], key=lambda p:p.get("event_count") or 0, reverse=True)
    selected=[p for p in projects if type(p.get("event_count")) is int and p["event_count"] >=0][:5]
    if selected:
        mx=max([p["event_count"] for p in selected]+[1])
        out.append('<article class="subcard repo-card"><h3 class="subhead">仓库活动 <span>Top 5</span></h3><div class="chart-key"><span>推送</span><span>其他已见事件</span></div>')
        for p in selected:
            n=p["event_count"]
            pushes=p.get("push_count")
            if type(pushes) is int and 0<=pushes<=n:
                bars=f'<i class="repo-push" style="width:{100*pushes/mx:.2f}%"></i><i class="repo-other" style="width:{100*(n-pushes)/mx:.2f}%"></i>'
            else:
                bars=f'<i class="repo-other" style="width:{100*n/mx:.2f}%"></i>'
            out.append(f'<div class="repo-progress"><div>{link(p.get("repo"),p.get("url"))}<b>{n}</b></div><div class="track">{bars}</div></div>')
        out.append("</article>")
    return '<div class="activity-analytics">'+"".join(out)+'</div>'


def validate_editorial(editorial, live, require_sections=False):
    if not live or not isinstance(editorial,dict) or editorial.get("edition_date") != live.get("edition_date"):
        raise ValueError("Editorial edition must match a live snapshot")
    def urls(obj):
        if isinstance(obj,dict):
            for key,value in obj.items():
                if key in {"url","source_url","selection_evidence"} and isinstance(value,str) and safe_url(value):
                    yield value
                elif isinstance(value,(dict,list)):
                    yield from urls(value)
        elif isinstance(obj,list):
            for item in obj:
                yield from urls(item)
    records={k:live.get(k) for k in ("activity","inbox","project_health","radar","curated_picks")}
    records["trending"]=official_trending_rows(live)
    records["feed"]=live.get("feed")
    records["home_feed"]=live.get("home_feed")
    all_urls=set(urls(records))
    def proof(value,allowed,required):
        if not isinstance(value,list) or len(value)>12 or (required and not value) or any(not isinstance(v,str) or not safe_url(v) for v in value):
            raise ValueError("Editorial evidence must use valid GitHub evidence URLs")
        if not set(value).issubset(allowed):
            raise ValueError("Editorial evidence must refer to a row in the same snapshot")
        return list(dict.fromkeys(value))
    def paras(value,required=False):
        if not isinstance(value,list) or len(value)>5 or (required and not value) or any(not isinstance(v,str) or not 1<=len(v.strip())<=600 for v in value):
            raise ValueError("Editorial requires at most five nonempty paragraphs, each ≤600 characters")
        return [v.strip() for v in value]
    headline=editorial.get("headline")
    if not isinstance(headline,str) or not 1<=len(headline.strip())<=160:
        raise ValueError("Editorial headline must have 1–160 characters")
    result={"edition_date":live["edition_date"],"headline":headline.strip(),"paragraphs":paras(editorial.get("paragraphs"),True),"evidence":proof(editorial.get("evidence"),all_urls,True)}
    digest=editorial.get("snapshot_sha256")
    if isinstance(digest,str) and re.fullmatch(r"[0-9a-fA-F]{64}",digest):
        result["snapshot_sha256"]=digest.lower()
    sections=editorial.get("sections")
    if sections is None:
        if require_sections: raise ValueError("Complete Agent editorial sections required")
        return result
    if not isinstance(sections,dict): raise ValueError("Editorial sections must be an object")
    expected={"inbox":"inbox","health":"project_health","activity":"activity","radar":"radar"}
    required_text={
        "inbox":bool((records["inbox"] or {}).get("open_prs") or (records["inbox"] or {}).get("changes")),
        "health":bool(health_problems(live)),
        "activity":bool((records["activity"] or {}).get("events") or (records["activity"] or {}).get("projects")),
        "radar":bool(home_feed_rows(live)) or bool(received_feed_rows(live)) or any(r.get("updates") for r in records["radar"] or [])
    }
    normalized={}
    for key,source in expected.items():
        item=sections.get(key)
        if item is None and not require_sections: continue
        if not isinstance(item,dict): raise ValueError("Missing editorial section: "+key)
        p=paras(item.get("paragraphs"),require_sections and required_text[key])
        allowed=set(urls(records[source]))
        if key=="radar":
            allowed.update(urls(records["home_feed"] if "home_feed" in live else records["feed"]))
        normalized[key]={"paragraphs":p,"evidence":proof(item.get("evidence"),allowed,bool(p))}
        if key=="radar" and ("home_feed" in live or "feed" in live):
            rows={str(r["id"]):r for r in (home_feed_rows(live) if "home_feed" in live else received_feed_rows(live)) if "id" in r}
            edits=item.get("items",[])
            if not isinstance(edits,list) or len(edits)>(50 if "home_feed" in live else 8):
                raise ValueError("Feed editorial items must be a bounded list")
            found=set()
            normalized_items=[]
            for edit in edits:
                if not isinstance(edit,dict) or str(edit.get("event_id")) not in rows or str(edit.get("event_id")) in found:
                    raise ValueError("Feed editorial item must bind to a unique highlighted event")
                event_id=str(edit["event_id"])
                description=edit.get("description")
                if not isinstance(description,str) or not 1<=len(description.strip())<=160:
                    raise ValueError("Feed editorial item requires a concise description")
                evidence=proof(edit.get("evidence"),set(urls(rows[event_id])),True)
                found.add(event_id)
                normalized_items.append({"event_id":event_id,"description":description.strip(),"evidence":evidence})
            if require_sections and found!=set(rows):
                raise ValueError("Complete Agent editorial must describe each highlighted Feed event")
            normalized[key]["items"]=normalized_items
    for key,source in (("trending","trending"),("picks","curated_picks")):
        entries=sections.get(key)
        if entries is None and not require_sections: continue
        limit=50 if key=="trending" else 5
        available={r.get("repo"):r for r in (records[source] or [])[:limit]}
        if not isinstance(entries,list) or len(entries)>limit: raise ValueError("Invalid editorial ranking: "+key)
        names=set();out=[]
        for item in entries:
            if not isinstance(item,dict) or item.get("repo") not in available or item["repo"] in names: raise ValueError("Invalid editorial ranked repo")
            name=item["repo"]; names.add(name)
            desc=item.get("description") or "";reason=item.get("reason") or ""
            if not isinstance(desc,str) or len(desc.strip())>400 or not isinstance(reason,str) or len(reason.strip())>400:
                raise ValueError("Editorial ranked copy must be ≤400 characters")
            if require_sections and (not desc.strip() or (key=="picks" and not reason.strip())):
                raise ValueError("Complete ranked Agent descriptions and pick reasons required")
            raw=available[name];e=proof(item.get("evidence"),set(urls(raw)),bool(desc.strip() or reason.strip()))
            if (desc.strip() or reason.strip()) and raw.get("url") not in e:
                raise ValueError("Ranked editorial must cite its repository URL")
            out.append({"repo":name,"description":desc.strip(),"reason":reason.strip(),"evidence":e})
        if require_sections and names != set(available):
            raise ValueError("Complete editorial must cover every observed ranked repository")
        normalized[key]=out
    result["sections"]=normalized
    return result


def render_bundle(focus: str = "inbox", lang: str = "zh", fixture: dict | None = None, live: dict | None = None, avatar_file: Path | None = None, editorial: dict | None = None, require_editorial: bool = False) -> dict:
    if focus not in FOCUS_LABELS:
        raise ValueError(f"Unsupported github focus: {focus}")
    fx = live_to_fixture(live) if live is not None else fixture or load_fixture()
    zh = lang == "zh"
    focus_name = FOCUS_LABELS[focus][0 if zh else 1]
    acc = fx["account"]
    inbox = fx["inbox"]
    act = fx["activity"]
    heat_levels = build_heatmap_levels()
    display_name = acc["displayNameZh" if zh else "displayNameEn"]
    location = acc["locationZh" if zh else "locationEn"]
    bio = acc["bioZh" if zh else "bioEn"]
    edition_note = fx["dateChinese" if zh else "dateEnglish"]
    headline = fx["summary"]["headlineZh" if zh else "headlineEn"]
    summary_desc = fx["summary"]["descZh" if zh else "descEn"]
    eyebrow = f'{fx["summary"]["eyebrowZh" if zh else "eyebrowEn"]} · {focus_name}'
    footer_note = (
        "账号、通知与仓库状态以采集时为准。星标与派生均为累计值，最近推送不等于发布新版本，没有数据的指标不作零。"
        if zh
        else "Snapshots frozen at capture time; cumulative stars/forks never fabricate missing telemetry."
    )

    stats = [
        {
            "label": st["labelZh" if zh else "labelEn"],
            "sub": st.get("subZh" if zh else "subEn"),
            "value": st["value"],
        }
        for st in acc["stats"]
    ]
    prio = inbox["priority"]
    priority_pr = {
        "repo": prio["repo" if zh else "repoEn"],
        "title": prio["titleZh" if zh else "titleEn"],
        "url": prio.get("url"),
        "note": prio["noteZh" if zh else "noteEn"],
    }
    waiting_prs = [
        {"repo": p["repo" if zh else "repoEn"], "title": p["titleZh" if zh else "titleEn"], "url": p.get("url")}
        for p in inbox["waitingUpstream"]
    ]
    outbound_prs = [
        {"repo": p["repo" if zh else "repoEn"], "title": p["titleZh" if zh else "titleEn"], "url": p.get("url")}
        for p in inbox["trackedOutbound"]
    ]
    segments = [
        {"label": s["labelZh" if zh else "labelEn"], "count": max(0,s["count"]) if type(s["count"]) is int else 0, "color": s["color"] if isinstance(s["color"],str) and re.fullmatch(r"#[0-9a-fA-F]{6}",s["color"]) else "#9daaa7"}
        for s in act["segments"]
    ]
    stories = act["storiesZh" if zh else "storiesEn"]
    radar_items = [
        {
            "repo": r["repo"],
            "status": r["statusZh" if zh else "statusEn"],
            "desc": r["descZh" if zh else "descEn"],
            "tone": r["tone"],
            "url": r.get("url"),
        }
        for r in fx["radar"]
    ]

    qr_svg = build_repo_qr_svg("#0B0E12", "#FFFFFF", 96)
    heat_content = heat_markup(fx, heat_levels, live, zh)
    avatar = ""
    if avatar_file is not None:
        from PIL import Image
        raw = avatar_file.read_bytes()
        if len(raw) > 4*1024*1024:
            raise ValueError("Avatar must be at most 4MB")
        with Image.open(io.BytesIO(raw)) as im:
            fmt=im.format
            if fmt not in {"PNG","JPEG","WEBP"} or max(im.size)>4096:
                raise ValueError("Invalid avatar format or dimensions")
            im.verify()
        avatar = "data:image/"+{"PNG":"png","JPEG":"jpeg","WEBP":"webp"}[fmt]+";base64,"+base64.b64encode(raw).decode("ascii")
    avatar_html = f'<img class="av" src="{esc(avatar)}" alt="GitHub avatar">' if avatar else '<div class="av">&gt;_</div>'
    if require_editorial and editorial is None:
        raise ValueError("Complete Agent editorial required")
    if editorial is not None:
        editorial=validate_editorial(editorial,live,require_sections=require_editorial)
    health_content = visual_health(live,editorial)
    activity_content = visual_activity(live)
    inbox_content = visual_inbox(live,fx,editorial,include_editorial=False)
    activity_editorial = merged_activity_editorial(editorial,live)
    radar_content = visual_radar(live,fx,editorial)
    label = "实际采集 · 私有日报" if live else "合成演示 · 非真实日报"
    default_summary = f'<section class="summary"><p class="eyebrow">{esc(eyebrow)}{" · 未提供 Agent 编辑" if live else ""}</p><h2>{esc(headline)}</h2><p>{esc(summary_desc)}</p></section>'
    editorial_content = ""
    if editorial is not None:
        editorial_content='<section class="summary ai-read"><p class="eyebrow">AI 晨读 · Agent 编辑</p><h2>'+esc(editorial["headline"])+'</h2>'+"".join(f'<p>{esc(p)}</p>' for p in editorial["paragraphs"])+'<p class="note">同版证据 · '+" · ".join(link(f"来源 {i+1}",url) for i,url in enumerate(editorial["evidence"]))+'</p></section>'
    trending_date = fx["dateLabel"]
    trending_count=len(fx["trending"])
    trending_tag="合成热榜 · 5 项" if not live else f"官方热榜 · {trending_count} 项"
    trending_title="GitHub Trending · 合成 Top 5"
    trending_scope=""
    if live is not None:
        board=live.get("trending_board") or {}
        total=board.get("total_rows_observed")
        observed=board.get("returned_count")
        full="trending" in live and board.get("truncated") is False and total==observed==trending_count and trending_count>0
        trending_title=f"GitHub Trending · 今日全榜 {trending_count} 项" if full else f"GitHub Trending · 今日已取得 {trending_count} 项"
        if board.get("truncated") is True:
            trending_scope=f" · 全榜观察 {total} 项，限额已取得 {trending_count} 项"
        elif "trending" not in live:
            trending_scope=" · 旧版快照仅保留前五"
        elif not full:
            trending_scope=" · 全榜完整性未确认"
    if live is not None:
        captured = ((live.get("sources") or {}).get("trending") or {}).get("captured_at")
        if isinstance(captured,str) and len(captured)>=10:
            trending_date = captured[:10]
    coverage_html = ""
    if live is not None:
        source_names = {"account":"账号","events":"账号事件","repo_activity":"仓库活动","notifications":"通知",
            "prs":"开放 PR","open_prs":"开放 PR","issue_changes":"PR / Issue 变化","workflows":"工作流","deployments":"部署",
            "releases":"版本","radar":"收藏/指定补充","feed":"REST 接收事件（非首页）","home_feed":"登录首页 Feed","trending":"官方热榜","picks":"主题精选"}
        source_states = {"ok":"完整","partial":"部分","unavailable":"未取得","not_applicable":"未设置"}
        sources = {k:v for k,v in (live.get("sources") or {}).items() if isinstance(v,dict)}
        coverage_html = '<h3 class="subhead">采集覆盖</h3><div class="coverage-grid">'+ "".join(
            f'<div class="coverage-chip"><span>{esc(source_names.get(key,key))}</span><b class="coverage-{esc(value.get("status"))}">{esc(source_states.get(value.get("status"),value.get("status")))}</b></div>'
            for key,value in sources.items()) + '</div><p class="note">完整范围与原始记录见 report.json；部分或未取得不等于零。</p><details class="coverage-details"><summary>查看采集范围说明</summary>' + "".join(
            f'<div class="health-row"><span>{esc(key)} · {esc(value.get("scope"))}</span><b>{esc(value.get("status"))}{" · 完整" if value.get("complete") is True else " · 未确认完整"}</b></div>'
            for key,value in sources.items()) + '</details>'
    meta_json = json.dumps(
        {"focus": focus, "focusName": focus_name, "dateLabel": fx["dateLabel"], "synthetic": live is None},
        ensure_ascii=False,
    ).replace("<", "\\u003c").replace(">", "\\u003e")

    trending_html=ranking_html(fx["trending"],live,editorial,"trending",zh)
    picks_html=ranking_html(fx["picks"],live,editorial,"picks",zh)
    # Each account metric has a stable semantic pictogram and accent.
    stat_types=("repos","followers","following","starred")
    stat_icons={
        "repos":'<path d="M4 5.5h6l1.7 2H20v11H4z"/><path d="M4 10h16M8 14h4"/>',
        "followers":'<circle cx="9" cy="8" r="2.5"/><path d="M4 19v-2a5 5 0 0 1 10 0v2M16 6a2.5 2.5 0 0 1 0 5M16 13a4 4 0 0 1 4 4v2"/>',
        "following":'<circle cx="9" cy="8" r="2.5"/><path d="M4 19v-2a5 5 0 0 1 10 0v2M18 7v6m-3-3h6"/>',
        "starred":'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>'
    }
    stat_cards=[]
    for index,st in enumerate(stats):
        kind=stat_types[index] if index<len(stat_types) else "repos"
        icon=f'<svg class="stat-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">{stat_icons[kind]}</svg>'
        sub=f'<small class="stat-sub">{esc(st["sub"])}</small>' if st.get("sub") else ""
        stat_cards.append(f'<div class="stat-card stat-{kind}"><dt>{icon}<span>{esc(st["label"])}</span></dt><dd>{esc(st["value"])}</dd>{sub}</div>')
    stats_html="".join(stat_cards)


    html = f'''<!doctype html>
<html lang="{"zh-CN" if zh else "en"}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>{"GitHub 日报" if zh else "GitHub Daily"} · {esc(fx["dateLabel"])}</title>
<style>
:root{{color-scheme:dark;--base:#0b0e12;--sheet:#10151a;--paper:#eaf0eb;--muted:#adb8bd;--rule:#354249;--green:#9beba6;--amber:#f6cd91;font:15px/1.65 "PingFang SC","Noto Sans SC","DejaVu Sans",system-ui,sans-serif}}
*{{box-sizing:border-box}}
body{{margin:0;background:#080a0d;color:var(--paper)}}
main{{width:min(100%,880px);margin:auto;padding:clamp(17px,4vw,42px);background:var(--base)}}
h1,h2,h3,p,dl,dd,ul,ol,figure{{margin:0}}
ol,ul{{padding:0;list-style:none}}
a{{color:inherit;text-decoration-color:#718b7c;text-underline-offset:.2em}}
.topline,.tag,.eyebrow,dt,.note,.edition{{font-size:12.5px}}
.topline,.tag,.eyebrow,.rank,code,dd,.heatheadline span,.state,.legend b{{font-family:"JetBrains Mono","SFMono-Regular","DejaVu Sans Mono",monospace;font-variant-numeric:tabular-nums}}
.topline{{display:flex;justify-content:space-between;gap:12px;border-top:3px solid var(--green);border-bottom:1px solid var(--rule);padding:9px 0;color:var(--green)}}
.hero h1{{font-size:clamp(34px,7.4vw,66px);letter-spacing:-.055em;line-height:1.1;margin:20px 0 8px}}
.hero h1 span{{font-family:monospace;color:var(--green);font-size:.64em;vertical-align:.14em;letter-spacing:-.08em}}
.edition{{color:var(--muted)}}
.focus-bar{{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}}
.focus-btn{{background:#12191e;border:1px solid #354249;color:#adb8bd;padding:4px 10px;border-radius:4px;font:700 12px monospace;cursor:pointer}}
.focus-btn[aria-pressed="true"]{{background:#182720;border-color:var(--green);color:var(--green)}}
.mast-art{{display:block;width:100%;height:auto;margin-top:16px;border:1px solid #4a5847}}
.identity{{display:flex;align-items:center;gap:13px;margin:18px 0 12px}}
.identity .av{{width:52px;height:52px;border:1.5px solid #536e57;border-radius:50%;background:#182720;color:var(--green);display:flex;align-items:center;justify-content:center;font:800 16px monospace;flex-shrink:0}}
.identity b{{font-size:18px}}
.identity code{{display:block;color:var(--muted);font-size:12px}}
.identity small{{display:block;color:#c2d0c8;font-size:12.5px;margin-top:2px}}
.profile{{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid var(--rule);background:var(--sheet)}}
.profile div{{display:flex;flex-flow:column-reverse;justify-content:start;gap:3px;padding:10px 12px}}
.profile div+div{{border-left:1px solid var(--rule)}}
.profile dd{{font-weight:750;font-size:clamp(20px,3.6vw,28px);color:var(--green);line-height:1.12}}
.profile dt,.note{{color:var(--muted)}}
.profile small{{font-size:11px}}
.heatbox{{margin-top:16px;padding:13px;border:1px solid var(--rule);background:#0e1814}}
.heatheadline,.heatfoot{{display:flex;justify-content:space-between;align-items:center;gap:8px}}
.heatheadline h2{{font-size:15px}}
.heatheadline span,.heatfoot{{font-size:12px;color:var(--muted)}}
.months,.heat{{display:grid;grid-template-columns:repeat(52,minmax(0,1fr));gap:2px}}
.months{{font-size:9px;margin:7px 0 3px;color:var(--muted)}}
.months span{{white-space:nowrap}}
.months span:last-child{{justify-self:end}}
.heat{{grid-template-rows:repeat(7,auto);grid-auto-flow:column}}
.heat i{{width:100%;aspect-ratio:1;background:var(--color,transparent);border-radius:1px;cursor:pointer}}
.heat i.focus{{outline:1.5px solid #f6cd91;outline-offset:1px}}
.heatfoot{{margin-top:7px;color:#c0cec6}}
.heatfoot small{{font-size:12px}}
.heatfoot i{{display:inline-block;width:8px;height:8px;margin-inline:1px;border-radius:1px;background:#26362d}}
.heatfoot i:nth-of-type(2){{background:#0e4429}}
.heatfoot i:nth-of-type(3){{background:#006d32}}
.heatfoot i:nth-of-type(4){{background:#26a641}}
.heatfoot i:nth-of-type(5){{background:#39d353}}
.summary{{margin:24px 0 32px;border-left:3px solid var(--green);padding:6px 0 4px 16px}}
.eyebrow{{color:var(--green)}}
.summary h2,.chapter h2{{font-size:clamp(22px,4.2vw,34px);line-height:1.2;letter-spacing:-.025em;margin:4px 0 8px}}
.summary p{{color:#d0dbd5}}
.chapter{{margin:28px 0;--accent:var(--green);border-top:1px solid var(--accent);padding-top:11px}}
.chapter.dim{{opacity:.42}}
body.static-png-export .chapter.dim{{opacity:1}}
.chapter .tag,.foot .tag{{color:var(--accent,var(--green));letter-spacing:.07em}}
.tag span{{margin-left:.45em}}
.intro{{color:var(--muted);margin-bottom:13px;font-size:13.5px}}
.desk{{--accent:var(--amber)}}
.queue{{border:1px solid #504a3b;background:#141618}}
.queue>div{{padding:12px 15px}}
.queue>div+div{{border-top:1px solid #474844}}
.priority{{border-inline-start:4px solid #f6cd91;background:#292216}}
.state{{font-weight:750;font-size:12.5px;color:var(--amber);margin-bottom:4px}}
.priority h3{{font-size:19px}}
.priority p:last-child{{color:#e2d9bf;font-size:13.5px}}
.waiting .state{{color:#aec8fc}}
.tracked .state{{color:#bfcbc7}}
.queue li{{padding:5px 0;color:#dae4dc;font-size:14px}}
.queue li+li{{border-top:1px dashed #3c4846}}
.queue li span{{display:block;color:var(--muted);font-size:13px}}
.activity{{--accent:#82d6a8}}
.activity figure{{background:#121e19;border:1px solid #3d5e4e;padding:13px 15px}}
.activity figcaption b{{color:#a4edb5;font:800 32px/1.2 monospace}}
.seg{{display:flex;gap:3px;height:13px;margin:10px 0 8px}}
.seg i{{flex:var(--v);background:var(--c);border-radius:1px}}
.legend{{display:flex;gap:4px 16px;flex-wrap:wrap;font-size:12.5px;color:#d9e4dd}}
.legend li::before{{display:inline-block;content:"";width:8px;height:8px;background:var(--c);margin-right:5px}}
.stories p{{padding:9px 0;border-bottom:1px dashed var(--rule);color:#cbd7d1;font-size:13.5px}}
.stories b{{color:#eaf0eb;margin-right:4px}}
.radar{{--accent:#abc0e9}}
.radar-items{{border-left:1px dashed #586a88;padding-left:14px}}
.radar-items div{{padding:9px 0;border-bottom:1px solid var(--rule)}}
.radar dt{{font-size:15.5px;font-weight:750;color:#cadbfb}}
.radar dd p{{color:var(--muted);font-size:13.5px}}
.trending{{--accent:#f1c792}}
.picks{{--accent:#a5dda2}}
.project{{border-top:1px solid var(--rule);padding:12px 0}}
.project .rank{{display:inline-block;color:var(--accent);font-weight:800;font-size:12px;background:#24231f;border:1px solid #4e4739;padding:0 7px;margin-bottom:4px}}
.project h3{{font:750 18px/1.3 monospace}}
.project .category{{color:var(--accent);font-size:12.5px;margin:2px 0 4px}}
.what{{color:#e0e8e2;font-size:14px}}
.why{{font-size:13px;color:var(--muted);margin:4px 0 8px}}
.why b{{font-size:11.5px;color:var(--accent);border-bottom:1px solid currentColor;margin-right:7px}}
.metrics{{display:grid;grid-template-columns:1fr 1fr 1fr 1.5fr;gap:1px;background:var(--rule);border:1px solid var(--rule)}}
.metrics div{{background:#10171b;padding:5px 7px}}
.metrics dt{{color:#aebac0;font-size:10.5px}}
.metrics dd{{font-size:12.5px;color:#f2f2e9}}
.picks .project{{padding-inline:12px;border-inline-start:2px solid #46604c}}
.picks .project:first-of-type{{border-inline-start:3px solid var(--accent);background:#121c17}}
.foot{{border-top:2px solid #435f4b;padding-top:14px;color:var(--muted);font-size:12.5px;margin-top:28px}}
.signature{{display:flex;align-items:center;gap:14px;margin-top:14px;padding:12px 14px;background:#10151A;border:1px solid #354249}}
.signature svg{{border:4px solid #FFFFFF;border-radius:3px;flex-shrink:0}}
.signature h2{{font-size:17px;color:var(--green);font-family:monospace}}
.signature p{{font-size:12px;color:var(--muted);margin-top:3px}}
@media(max-width:560px){{.metrics{{grid-template-columns:repeat(2,minmax(0,1fr))}}.months span:nth-child(2n){{display:none}}}}

[hidden]{{display:none!important}}
body,main{{overflow-wrap:anywhere}}
.mast-art{{max-height:140px;object-fit:contain;background:#161b16}}
.av{{object-fit:cover}}
.stats,.identity>div{{min-width:0}}
.profile dt,.heatfoot small,.metrics dt,.metrics dd,.hour-legend,.note,.edition{{font-size:12px}}
.intro,.stories p,.queue li span,.radar dd p,.priority p:last-child,.why{{font-size:14px}}
.heatheadline,.heatfoot{{flex-wrap:wrap}}
.heat-block .months,.heat-block .heat{{grid-template-columns:repeat(var(--weeks),minmax(0,1fr));gap:2px}}
.heat-block .months{{font-size:11px}}
.heat .unknown{{background:transparent;border:1px dashed #7a8a83}}
.heat .pad{{background:none}}
.half-grid{{display:none}}
.heat-box{{min-width:0}}
.project:not(:first-child){{display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 8px;padding:9px 0}}
.project:not(:first-child) .rank{{align-self:start;grid-row:1;grid-column:1}}
.project:not(:first-child) h3{{grid-column:2;font-size:15px}}
.project:not(:first-child) p,.project:not(:first-child) dl{{grid-column:2;margin:0;font-size:13px}}
.project:not(:first-child) .category{{display:none}}
.project:not(:first-child) .metrics{{display:flex;flex-wrap:wrap;gap:5px 9px;border:0;background:transparent}}
.project:not(:first-child) .metrics div{{padding:0;background:none}}
.project:not(:first-child) .metrics dt,.project:not(:first-child) .metrics dd{{display:inline;font-size:12px}}
.project:not(:first-child) .metrics dt::after{{content:" "}}
.ai-read p+p{{margin-top:8px}}
.subhead{{margin:14px 0 6px;font-size:15px}}
.health-row{{display:flex;gap:10px;align-items:start;justify-content:space-between;border-bottom:1px solid var(--rule);padding:8px 0;font-size:14px}}
.health-row span,.health-row b{{min-width:0;overflow-wrap:anywhere}}
.status-pill{{font-size:12px;color:var(--amber);background:#292216;padding:2px 6px;border:1px solid #655443}}
.status-pill.error{{color:#ffadab;border-color:#a45c5a}} .status-pill.ok{{color:#9eeba7}} .status-pill.pending{{color:#f1c686}}
.hours{{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:3px;height:84px;border-bottom:1px solid #53645c;background:repeating-linear-gradient(to top,transparent 0 20px,#25362e 20px 21px)}}
.hour{{display:flex;flex-direction:column-reverse;min-width:0}}
.hour i{{display:block;flex-shrink:0}}
.axis{{display:flex;justify-content:space-between;font:12px monospace;color:var(--muted);padding-top:5px}}
.hour-legend{{display:flex;flex-wrap:wrap;gap:4px 10px;margin:8px 0;color:var(--muted)}}
.hour-legend span::before{{content:"";width:9px;height:9px;background:var(--c);display:inline-block;margin-right:4px}}
.repo-progress{{padding:7px 0}}
.repo-progress>div:first-child{{display:flex;justify-content:space-between;font-size:14px;gap:12px}}
.track{{height:5px;background:#25362e;margin-top:5px}}
.track i{{display:block;height:100%;background:var(--green)}}
@media(max-width:620px){{
  .year-grid{{display:none}} .half-grid{{display:block}}
  .heat-block .months span:nth-child(2n){{display:block}}
  .heat-block .months{{font-size:10px}}
  .profile{{grid-template-columns:repeat(2,minmax(0,1fr))}}
  .profile div{{border:1px solid var(--rule);padding:8px 10px}}
  .hero h1{{margin-top:12px}}
  .summary{{margin:16px 0 24px;padding-left:12px}}
  .signature{{padding:10px;gap:9px}} .signature h2{{font-size:14px}}
  .chapter{{margin:20px 0}} .queue>div{{padding:10px}}
  .project h3{{font-size:16px}}
}}

:root{{--base:#0a0d10;--sheet:#141a20;--paper:#eef2ef;--muted:#aebcc4;--rule:#303b44;--green:#9beba6;--radius:14px;--chip-radius:7px;--card-pad:17px;--card-gap:12px}}
body{{background:#07090b}}
main{{padding:clamp(12px,3.2vw,32px);background:radial-gradient(ellipse at 50% 0,#17211c 0%,#0a0e11 30%,#0a0d10 65%)}}
.hero .topline{{border-top:0;border-bottom:1px solid #33434a;padding:6px 0 11px;font-weight:650}}
.hero .topline span{{letter-spacing:.04em}}
.hero h1{{margin:15px 0 4px}}
.hero .edition{{font-size:12px;font-weight:520;line-height:1.55}}
.focus-bar{{margin:10px 0}}
.focus-btn{{border-radius:var(--chip-radius)}}
.account-card{{margin:14px 0 16px;border:1px solid #354744;border-radius:var(--radius);background:linear-gradient(135deg,#182520,#141a20 55%);overflow:hidden}}
.account-card .mast-art{{border:0;border-bottom:1px solid #3a4941;margin:0;width:100%;background:#1a241d;display:block;max-height:128px}}
.account-card .identity{{margin:0;padding:14px 15px;gap:12px;border-bottom:1px solid #34423f}}
.identity .av{{width:48px;height:48px}}
.identity b{{display:block;font-size:18px;line-height:1.35}}
.identity code{{color:#c1d4ca;line-height:1.4;margin-top:2px}}
.identity small{{font-size:12.5px;line-height:1.4;margin-top:4px}}
.identity small:empty{{display:none}}
.account-card .profile{{padding:10px;background:transparent;border:0;gap:7px}}
.account-card .profile div{{background:#10171a;border:1px solid #344640;border-radius:9px;position:relative;gap:4px;padding:9px 11px;min-width:0}}
.account-card .profile div::before{{content:"";position:absolute;top:9px;right:9px;width:6px;height:6px;border-radius:50%;background:#86bfa0}}
.account-card .profile dd{{font-size:clamp(22px,4.4vw,32px);letter-spacing:-.055em}}
.account-card .profile dt{{font-size:12px;line-height:1.4}}
.summary,.chapter,.heatbox{{position:relative;border:1px solid #303a43;background:#131920;border-radius:var(--radius);padding:var(--card-pad);margin:var(--card-gap) 0;min-width:0}}
.summary{{--accent:#9beba6;background:linear-gradient(130deg,#21382c,#15231d 75%);border-color:#557b5e}}
.summary::after{{content:">_";position:absolute;right:16px;top:13px;font:800 20px monospace;color:#8abd9d;opacity:.65;pointer-events:none}}
.summary .eyebrow{{display:inline-block;color:#ace6b8;background:#101e17;border:1px solid #53705a;padding:3px 8px;border-radius:20px;margin-bottom:8px;letter-spacing:.04em;font-weight:700;max-width:calc(100% - 35px)}}
.summary h2,.chapter h2,.heatheadline h2{{font-size:clamp(21px,3.5vw,29px);line-height:1.22;letter-spacing:-.035em;margin:0 0 8px;font-weight:740}}
.summary h2{{font-size:clamp(22px,3.7vw,30px);color:#f0f8ed}}
.summary p:not(.eyebrow){{line-height:1.57;font-size:14px}}
.summary.ai-read p.note{{font-size:12px;border-top:1px solid #4d6d57;padding-top:8px;margin-top:12px}}
.chapter .tag,.heatbox .tag{{display:inline-flex;align-items:center;max-width:100%;gap:7px;margin-bottom:8px;padding:3px 8px;border-radius:var(--chip-radius);background:#202b33;color:var(--accent,var(--green));font-weight:700;line-height:1.2}}
.chapter .tag span,.heatbox .tag span{{margin:0;font-size:12px;letter-spacing:.02em}}
.chapter .intro{{margin:0 0 12px;font-size:14px;line-height:1.5}}
.desk{{--accent:#f6cd91;background:linear-gradient(150deg,#201d19,#151a20 65%);border-color:#53463a}}
.desk .tag{{background:#30271c}}
.health{{--accent:#b8d2f2;background:linear-gradient(150deg,#16252d,#141a20 55%);border-color:#3b505e}}
.health .tag{{background:#243341}}
.activity{{--accent:#8edeb2;background:linear-gradient(150deg,#15291f,#141b20 52%);border-color:#3c5548}}
.activity .tag{{background:#223a2c}}
.radar{{--accent:#b0c6ef;background:linear-gradient(150deg,#1b273e,#141a20 55%);border-color:#3d4a62}}
.radar .tag{{background:#293750}}
.trending{{--accent:#f4bb77;background:linear-gradient(150deg,#2c241b,#151a20 45%);border-color:#5e4a35}}
.trending .tag{{background:#392a19}}
.picks{{--accent:#a5dda2;background:linear-gradient(150deg,#203322,#151a20 45%);border-color:#3f5741}}
.picks .tag{{background:#263c2b}}
.heatbox{{--accent:#93dca7;background:linear-gradient(145deg,#14281f,#14201c);border-color:#3e5948}}
.heatbox .tag{{background:#263f2f}}
.heatbox .heatheadline{{gap:3px;margin-bottom:7px}}
.heatbox .heatheadline h2{{margin:0}}
.heat-block{{background:#0d1712;padding:6px 7px 9px;border:1px solid #2c4637;border-radius:9px;margin-top:7px}}
.heat-block .months{{margin-top:0;font-size:10.5px}}
.heat .focus{{outline-offset:0}}
.heatfoot{{margin-top:10px;font-size:12px}}
.heatfoot small{{font-size:12px;line-height:1.45}}
.subcard,.queue>div,.activity-total{{border:1px solid #33404a;background:#10161b;border-radius:11px;margin-top:9px;padding:11px 12px;min-width:0}}
.subcard .subhead,.subhead{{display:flex;gap:8px;justify-content:space-between;align-items:baseline;font-size:15px;font-weight:700;line-height:1.4;margin:0 0 8px;color:#e4eae7}}
.subhead span{{font:12px monospace;color:#adbbb7;font-weight:520}}
.queue{{background:transparent;border:0;display:block}}
.queue>div{{border:1px solid #39454c;background:#141b21;margin-top:8px;padding:11px 12px}}
.queue .priority{{background:#34291e;border-color:#8a6945;border-left:3px solid #e9b870}}
.queue .priority.neutral-priority{{background:#182128;border-color:#45545b}}
.queue .state{{display:inline-block;padding:3px 7px;background:#252e36;border-radius:6px;font-size:12px;line-height:1.35;margin-bottom:7px}}
.queue .priority .state{{background:#513b24;color:#ffe0a2}}
.queue .neutral-priority .state{{background:#273640;color:#c5d7df}}
.priority h3{{font-size:17px;line-height:1.4;margin-bottom:6px}}
.priority p:last-child{{font-size:14px;line-height:1.5}}
.queue .waiting{{border-color:#425568}}
.queue .tracked{{border-color:#3d4b52}}
.queue li{{padding:7px 0;line-height:1.45}}
.queue li:first-child{{padding-top:1px}}
.queue li:last-child{{padding-bottom:1px}}
.queue li span{{font-size:13px;color:#bdc9d0;margin-top:2px}}
.lifecycle-card{{background:#192127;border-color:#3b4b57}}
.health-unit .subhead::before,.hourly-card .subhead::before,.repo-card .subhead::before{{display:inline-grid;place-items:center;content:"⌁";font:700 16px monospace;width:25px;height:25px;background:#273b47;color:#c6e0fc;border-radius:7px;flex-shrink:0}}
.health-unit .subhead,.hourly-card .subhead,.repo-card .subhead{{justify-content:flex-start}}
.health-unit.deployments .subhead::before{{content:"↑";background:#293a48}}
.health-unit.releases .subhead::before{{content:"#";background:#264539;color:#b6e4be}}
.hourly-card .subhead::before{{content:"▥";background:#254335;color:#a9e6b7}}
.repo-card .subhead::before{{content:"≡";background:#254335;color:#a9e6b7}}
.health-row{{gap:8px;padding:9px 0;border-bottom:1px solid #2d3840;color:#dce4e8;line-height:1.42}}
.health-row:last-child{{border-bottom:0;padding-bottom:1px}}
.health-row .note{{line-height:1.45;margin-top:3px}}
.status-pill{{flex:0 0 auto;max-width:28%;font-size:12px;font-weight:650;line-height:1.35;padding:4px 6px;border-radius:6px;color:#d4dce4;background:#29343e;border:1px solid #495967;text-align:center}}
.status-pill.error{{color:#ffb2ad;background:#432927;border-color:#87514d}}
.status-pill.ok{{color:#b0ecbc;background:#244333;border-color:#476e54}}
.status-pill.pending{{color:#ffe0aa;background:#453a28;border-color:#725f3b}}
.status-pill.muted{{color:#bac4cf;background:#293138;border-color:#444e57}}
.health>.note{{margin-top:9px}}
.activity figure.activity-total{{background:linear-gradient(130deg,#244032,#16291e);border-color:#456b53;margin:0 0 9px;padding:11px 12px}}
.activity figcaption{{line-height:1.45}}
.activity figcaption b{{font-size:34px}}
.activity figcaption span{{display:block;font-size:12px;color:#b3ccbd;margin-top:2px}}
.seg{{height:10px;border-radius:5px;overflow:hidden;background:#23392e;gap:2px}}
.seg i{{border-radius:2px}}
.legend{{font-size:12px;gap:4px 10px}}
.hours{{height:91px;gap:2px;border-radius:4px;background:repeating-linear-gradient(to top,transparent 0 21px,#293b34 21px 22px)}}
.hour i{{border-radius:2px 2px 0 0}}
.hour-legend{{font-size:11.5px;line-height:1.4}}
.repo-progress{{padding:5px 0}}
.repo-progress>div:first-child{{gap:8px;line-height:1.4}}
.repo-progress b{{color:#a8e8b5;min-width:20px;text-align:right;font:700 14px monospace}}
.track{{height:8px;background:#27382e;border-radius:6px;overflow:hidden}}
.track i{{border-radius:6px;background:linear-gradient(90deg,#73b58a,#b5edbd)}}
.stories .subhead{{margin-bottom:5px}}
.stories p{{padding:7px 0;line-height:1.46;font-size:13px}}
.stories p:last-child{{border-bottom:0;padding-bottom:0}}
.radar-items{{border:0;padding:0;display:grid;gap:7px}}
.radar-items>div{{padding:11px 12px;background:#121923;border:1px solid #3a4962;border-radius:9px;min-width:0}}
.radar-items>div dt{{font-size:15px;line-height:1.4;margin-bottom:5px}}
.radar-items>div dd b{{display:inline-block;font-size:12px;font-weight:650;background:#26364c;color:#d6e4ff;border-radius:6px;padding:2px 6px;margin:0 0 5px}}
.radar-items>div dd p{{font-size:13px;line-height:1.5}}
.projects{{display:grid;gap:8px}}
.projects .project{{border:1px solid #44433b;border-radius:11px;background:#12191e;margin:0;padding:11px 12px;min-width:0}}
.projects .project:first-child{{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 9px;padding:13px 12px;background:linear-gradient(135deg,#403020,#1b221f);border-color:#92724c}}
.projects .project .rank{{margin:0;display:inline-grid;place-items:center;align-self:start;min-width:31px;min-height:25px;grid-row:1;grid-column:1;border-radius:6px;font:700 12px monospace;color:#f7d1a0;background:#49351e;border-color:#81613b;padding:2px 6px}}
.projects .project h3{{grid-column:2;font-size:15px;line-height:1.42}}
.projects .project:first-child h3{{font-size:18px;line-height:1.3}}
.projects .project p,.projects .project dl{{grid-column:2;margin:0;font-size:13px;line-height:1.5}}
.projects .project:first-child .category{{grid-column:2;display:block;margin:0 0 3px;font-size:12px;font-weight:620}}
.projects .project .why{{color:#c2cbbd;margin-top:2px}}
.projects .project .why b{{display:inline;color:#f2c58b;border:0;font-size:12px;margin-right:4px}}
.projects .project:first-child .metrics{{grid-column:1 / -1;margin-top:7px;background:transparent;border:0;gap:5px}}
.projects .project:first-child .metrics div{{border:1px solid #4a544a;border-radius:6px;background:#141c1b;padding:5px 7px;min-width:0}}
.projects .project:first-child .metrics dt{{font-size:11px}}
.projects .project:first-child .metrics dd{{font-size:12px}}
.projects .project:not(:first-child){{grid-template-columns:auto minmax(0,1fr);padding:11px 12px}}
.projects .project:not(:first-child) .rank{{color:#e9c18a;background:#26251e;border-color:#5c4a32}}
.projects .project:not(:first-child) .metrics{{gap:3px 8px;font-size:11.5px;margin-top:3px}}
.projects .project:not(:first-child) .metrics dt,.projects .project:not(:first-child) .metrics dd{{font-size:11.5px}}
.picks .projects .project{{border-color:#3b5141}}
.picks .projects .project:first-child{{background:linear-gradient(135deg,#29482e,#17271f);border-color:#5f9368}}
.picks .projects .project .rank{{color:#c0f0ba;background:#294b30;border-color:#5f8564}}
.picks .projects .project:not(:first-child) .rank{{color:#b7e5b7;background:#213a28;border-color:#48644b}}
.picks .projects .project .why b{{color:#a8d8a5}}
.foot{{margin:var(--card-gap) 0 0;padding:14px 4px 4px;border-top:1px solid #34424a;font-size:12px;line-height:1.55}}
.foot .tag{{color:#9bacb4;margin-bottom:4px}}
.foot .subhead{{font-size:13px;color:#aebcc4;margin:12px 0 3px}}
.foot .health-row{{font-size:12px;padding:5px 0;gap:9px;color:#aab9c1}}
.foot .health-row b{{font-size:11px;max-width:36%;text-align:right}}
.coverage-grid{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:7px 0}}
.coverage-chip{{display:flex;align-items:center;justify-content:space-between;gap:4px;border:1px solid #303d43;border-radius:6px;background:#12181c;padding:5px 6px;min-width:0;font-size:11.5px;line-height:1.25}}
.coverage-chip b{{white-space:nowrap;color:#b7c3c9;font-size:11px;font-weight:600}}
.coverage-chip b.coverage-ok{{color:#a3dfb2}} .coverage-chip b.coverage-partial{{color:#ecca9d}} .coverage-chip b.coverage-unavailable{{color:#edaca8}}
.coverage-details{{margin:8px 0;color:#b5c1c7;font-size:12px}} .coverage-details summary{{cursor:pointer}}
.unit-scope{{margin-bottom:5px}}

.signature{{border:1px solid #35443f;border-radius:11px;background:#111a18;margin-top:12px}}
.signature h2{{line-height:1.4}}
@media(max-width:620px){{
 :root{{--card-pad:13px;--radius:12px;--card-gap:11px}}
 main{{padding:12px}}
 .hero h1{{font-size:36px;margin-top:11px}}
 .account-card .mast-art{{max-height:98px}}
 .summary::after{{top:11px;right:12px}}
 .subcard,.queue>div,.activity-total{{padding:10px 10px}}
 .health-row{{font-size:13px}}
 .status-pill{{max-width:33%;font-size:11.5px}}
 .projects .project,.projects .project:not(:first-child){{padding:10px 10px}}
 .projects .project:first-child{{padding:11px 10px}}
 .projects .project .rank{{min-width:27px;min-height:24px;font-size:11px;padding:2px 4px}}
 .heat-block{{padding:6px 5px 8px}}
 .heat-block .months{{font-size:10px}}
 .signature{{padding:9px}}
}}


.chart-key{{display:flex;gap:10px;font-size:11px;color:#adbdc4;margin-bottom:5px}} .chart-key span::before{{content:"";display:inline-block;width:8px;height:8px;border-radius:2px;background:#a8e8b5;margin-right:4px}} .chart-key span+span::before{{background:#9bbade}} .repo-card .track{{display:flex;gap:1px}} .repo-card .track i.repo-push{{background:#a8e8b5}} .repo-card .track i.repo-other{{background:#9bbade}}
.home-source{{font-size:11px;margin:0 0 7px}}
.home-feed-compact{{background:#11191d;border:1px solid #34434b;border-radius:9px;padding:9px}}
.home-section-label{{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#bfcdd1;padding:0 0 6px}}
.home-section-label strong{{color:#dce7e9;font-size:12px}}
.home-section-label span{{color:#8ba1aa;font:10px/1.3 monospace}}
.home-section-next{{margin-top:10px;padding-top:8px;border-top:1px solid #304047}}
.home-grid{{display:flex;flex-wrap:wrap;align-items:center;gap:4px}}
.home-repo{{min-width:0;max-width:100%;display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;border:1px solid #34434b;background:#172126;border-radius:999px;padding:3px 5px 3px 7px;line-height:1.1}}
.home-repo-name{{min-width:0;overflow-wrap:anywhere;font-size:11px;font-weight:650;color:#e0eaed}}
.home-repo a,.home-tag a{{text-decoration:none;color:inherit}}
.home-tags{{display:inline-flex;flex-wrap:wrap;align-items:center;gap:2px}}
.home-tag{{font-size:9.5px;font-weight:650;line-height:1.1;display:inline-flex;min-width:0;max-width:100%;padding:2px 4px;border-radius:999px;overflow-wrap:anywhere;color:#bfced2;background:#2b3a42}}
.home-tag.release{{color:#bce8c7;background:#254135}}
.home-tag.event{{color:#efc790;background:#483727}}
.home-tag.discover{{color:#bad7f5;background:#263b52}}
.home-agent{{background:#14231d;border:1px solid #385547;border-radius:9px;margin-top:10px;padding:10px}}
.home-agent-heading{{color:#b6e3c4;font-size:14px;font-weight:700;display:flex;align-items:baseline;flex-wrap:wrap;gap:6px;padding-bottom:6px}}
.home-agent-heading span{{font-size:10px;color:#a6bcb1;font-weight:400}}
.home-insight{{border-top:1px solid #304a3e;padding:7px 0 3px}}
.home-insight b{{display:block;color:#d4edda;font-size:13px;font-weight:650}}
.home-insight p{{font-size:13.5px;color:#deeadf;line-height:1.56;margin:4px 0 2px}}
.home-agent .proof,.home-scope{{font-size:10.5px;margin-top:7px}}
.digest-table{{border:1px solid #3b494e;background:#11191d;border-radius:9px;padding:8px 10px;min-width:0}}
.digest-key{{display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;color:#b7c8cb;font:12px/1.4 monospace;margin:0 0 6px}}
.digest-key strong{{font-size:16px;color:#e0eee1}}
.digest-row{{display:flex;align-items:center;justify-content:space-between;gap:7px;border-top:1px solid #2c3840;padding:6px 0;color:#d7e2e6;font-size:12.5px;line-height:1.35}}
.digest-row:first-of-type{{border-top:0}}
.digest-row>span:first-child,.digest-row>div{{min-width:0;overflow-wrap:anywhere}}
.digest-row a{{text-decoration-color:#6a8580}}
.digest-row small{{display:block;color:#afbec4;font-size:11.5px;line-height:1.4;margin-top:3px}}
.digest-badges{{display:flex;flex:0 0 auto;max-width:46%;flex-wrap:wrap;gap:3px;justify-content:flex-end}}
.mini-badge{{font-size:11px;border-radius:4px;padding:3px 5px;font-weight:650;background:#2a353c;color:#c2ced4;line-height:1.25;max-width:100%;text-align:center}}
.mini-badge.error{{background:#4a2a26;color:#ffb5aa}}.mini-badge.info{{background:#243a51;color:#b8d8f6}}.mini-badge.ok{{background:#284435;color:#b5e9bd}}
.digest-divider{{margin-top:7px;padding:7px 0 3px;color:#e8c690;font-size:12px;font-weight:650;border-top:1px solid #51606a}}
.digest-table .note{{margin-top:5px}}
.editor-note{{margin-top:10px;background:#14231d;border-left:3px solid #86bd9b;padding:8px 10px;border-radius:5px}}
.editor-note .editor-label{{color:#a9d7b4;font-size:12px;font-weight:650;letter-spacing:.02em;margin-bottom:4px}}
.editor-note p:not(.editor-label):not(.proof){{font-size:14px;line-height:1.56;margin-top:4px}}
.editor-note .proof{{font-size:11px;color:#b0c4b7;margin-top:6px}}
.no-edit{{margin-top:8px!important;font-size:12px;color:#aabbbf}}
.health-digest{{margin-top:6px}}
.health-problem{{align-items:start;padding:7px 0}}
.health-problem .digest-badges{{max-width:43%}}
.radar-update{{padding:6px 0;border-bottom:1px solid #36454e;font-size:13px}}
.radar-update:last-child{{border-bottom:0}}
.radar-update .digest-row{{font-size:12px;padding:5px 0}}
.projects{{display:block;border:1px solid #4f483a;border-radius:9px;background:#12191e;padding:0 10px}}
.picks .projects{{border-color:#405444}}
.projects .project.rank-row,.projects .project.rank-row:first-child,.projects .project.rank-row:not(:first-child){{display:grid;grid-template-columns:25px minmax(0,1fr);gap:8px;border:0;border-bottom:1px solid #324047;border-radius:0;padding:9px 0;margin:0;background:transparent}}
.projects .project.rank-row:last-child{{border-bottom:0}}
.projects .project.rank-row .rank{{width:25px;min-width:25px;height:23px;min-height:23px;padding:2px;font-size:11px;grid-column:1;grid-row:1}}
.projects .project.rank-row .rank-main{{grid-column:2;min-width:0}}
.projects .project.rank-row h3{{font-size:14px;line-height:1.4;margin-bottom:2px}}
.projects .project.rank-row .metric-inline{{font-size:11px;font-family:monospace;color:#b0c2c7;line-height:1.4;margin:0 0 3px}}
.projects .project.rank-row .agent-desc{{font-size:13.5px;color:#dce7df;margin-top:3px;line-height:1.5}}
.projects .project.rank-row .agent-reason{{font-size:12.5px;margin-top:3px;line-height:1.45}}
.projects .project.rank-row:first-child h3{{font-size:14px}}
.projects .no-edit{{padding:5px 0}}

.desk-compact{{border-color:#425363;padding:9px}}
.desk-counts{{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin-bottom:8px}}
.desk-counts>div{{padding:6px 4px;background:#1a2935;border-radius:6px;text-align:center}}
.desk-counts strong{{display:block;font:700 21px/1.1 monospace;color:#c1d8f4}}
.desk-counts span{{display:block;font-size:10px;color:#aebfcd;margin-top:3px}}
.desk-counts .desk-alert-count{{background:#382c2a}}.desk-alert-count strong{{color:#ffb6a6}}
.desk-lane{{font-size:11px;font-weight:650;color:#adc1d7;margin:7px 0 4px}}
.desk-separator{{border-top:1px solid #354452;padding-top:6px}}
.desk-token-flow{{display:flex;gap:4px;flex-wrap:wrap}}
.desk-token{{display:inline-flex;align-items:center;flex-wrap:wrap;gap:4px;border:1px solid #3a4f63;background:#1b2833;padding:3px 5px 3px 7px;border-radius:999px;max-width:100%;min-width:0;font-size:11px;overflow-wrap:anywhere}}
.desk-token.blocking{{border-color:#805448;background:#352729}}
.desk-token a{{color:#dbe7ee;text-decoration:none;overflow-wrap:anywhere}}
.desk-token-tags{{display:inline-flex;flex-wrap:wrap;gap:2px}}.desk-token .mini-badge{{border-radius:999px;font-size:9px;padding:2px 4px}}
.health-incident-board{{padding:7px 9px;background:#1c2025;border:1px solid #664949;border-radius:8px}}
.health-incident-board.no-incidents{{border-color:#42574c;background:#17221c}}
.incident-line{{display:flex;align-items:center;gap:5px;border-bottom:1px solid #463b3d;padding:5px 0;flex-wrap:wrap;font-size:11px;min-width:0}}
.incident-line:last-child{{border-bottom:0}}.incident-dot{{width:7px;height:7px;background:#d9a168;border-radius:2px;flex:0 0 auto}}.incident-dot.recent{{background:#ef8b81}}
.incident-name{{min-width:0;flex:1 1 95px;font-weight:600;overflow-wrap:anywhere}}.incident-name a{{color:#e8dedc}}
.incident-tag,.incident-status{{font-size:10px;border-radius:3px;padding:3px 4px;background:#3d3030;color:#f9c0b8}}
.incident-tag{{background:#2c3946;color:#c0d5ea}}
.incident-clear{{display:flex;align-items:center;gap:6px;font-size:12px;color:#c2d2c8}}.incident-clear b{{color:#a5e5b7}}
.activity-analytics{{background:#101a16;border:1px solid #3b5346;border-radius:9px;padding:8px 10px}}
.activity-analytics .subcard{{border:0;background:transparent;padding:0;margin:0;border-radius:0}}
.activity-analytics .subcard+.subcard{{border-top:1px solid #324839;padding-top:8px;margin-top:8px}}
.activity-analytics .hours{{height:64px}}.activity-analytics .subhead{{font-size:12px;margin:0 0 5px}}
.activity-analytics .subhead::before{{width:20px;height:20px;font-size:13px;border-radius:5px}}
.activity-analytics .repo-progress{{padding:3px 0}}.activity-analytics .repo-progress>div:first-child{{font-size:11px}}
.activity-analytics .track{{height:6px}}
.editorial-inbox{{background:#18242d;border-left-color:#98bce0}}.editorial-inbox .editor-label{{color:#b7d7f2}}
.editorial-health{{background:#2a2020;border-left-color:#c59b91}}.editorial-health .editor-label{{color:#ecc0b3}}
.editorial-activity{{background:#19291f;border-left-color:#84ba92}}
.editor-note p strong{{font-size:13px;color:inherit}}
.trending .projects{{padding:4px 9px;background:#191d20;border-color:#655443}}
.projects .project.rank-row.trend-strip{{grid-template-columns:23px minmax(0,1fr);gap:5px;padding:6px 0;border-color:#443e35}}
.projects .project.rank-row.trend-strip .rank{{width:23px;min-width:23px;height:20px;min-height:20px;font-size:10px;background:#58432c;color:#f4d69e}}
.trend-head{{display:flex;align-items:center;gap:5px;justify-content:space-between;font-size:12px;line-height:1.3}}
.trend-head b{{min-width:0;overflow-wrap:anywhere}}.trend-head a{{color:#eee3cf;text-decoration:none}}
.trend-gain{{font:600 11px/1.15 monospace;color:#f2cb8a;flex:0 0 auto}}
.trend-meter{{height:3px;border-radius:3px;background:#3b3429;overflow:hidden;margin-top:3px}}
.trend-meter i{{display:block;height:100%;background:#e6b86b;border-radius:3px}}
.projects .project.rank-row.trend-strip .trend-explain{{font-size:12px;line-height:1.42;margin-top:3px;color:#d7d7cd}}
.picks .projects{{border:0;padding:0;background:transparent;display:grid;gap:5px}}
.picks .projects .project.pick-ticket,.picks .projects .project.pick-ticket:first-child{{display:block;border:1px solid #54475d;border-left:3px solid #aa91c9;border-radius:7px;background:#211d29;padding:7px 8px;margin:0}}
.pick-ticket-head{{display:flex;align-items:center;flex-wrap:wrap;gap:5px;font-size:12px;overflow-wrap:anywhere}}
.pick-topic{{display:inline-block;color:#e4d1fa;background:#40344f;border-radius:4px;padding:2px 4px;font-size:10px;font-weight:650}}
.pick-ticket-head a{{text-decoration:none;color:#e8e0ec}}
.pick-ticket .pick-copy,.pick-ticket .pick-fit{{font-size:12px;line-height:1.44;margin:4px 0 0;color:#d6d1de}}
.pick-ticket .pick-fit b{{font-size:11px;color:#cbb3e7}}

.health>.note{{margin:0 0 8px}}
.account-card .mast-art{{max-height:100px}}
.summary p:not(.eyebrow){{font-size:14px;line-height:1.5}}
.chapter h2{{font-size:clamp(20px,3.3vw,27px);margin-bottom:9px}}
@media(max-width:620px){{
 :root{{--card-pad:12px;--card-gap:10px}}
 .account-card .mast-art{{max-height:83px}}
 .digest-table{{padding:7px 8px}}
 .digest-row{{font-size:12px}}
 .health-problem .digest-badges{{max-width:40%}}
 .projects{{padding:0 8px}}
 .projects .project.rank-row,.projects .project.rank-row:first-child,.projects .project.rank-row:not(:first-child){{padding:8px 0}}
}}


.hero .account-card{{margin-top:0}}
.report-banner{{background:#1a241d;border-bottom:1px solid #3a4941;padding:10px 13px 8px}}
.banner-title-row{{display:grid;grid-template-columns:minmax(0,1.16fr) minmax(0,.84fr);align-items:center;gap:5px;min-width:0}}
.banner-copy{{min-width:0}}
.banner-state{{font:600 10px/1.35 monospace;color:#a5d9b3;letter-spacing:.025em}}
.hero .report-banner h1{{font-size:clamp(23px,5.7vw,43px);line-height:1.14;letter-spacing:-.04em;margin:8px 0 3px;white-space:nowrap}}
.hero .report-banner h1 span{{color:#a4d9b1;font-size:.63em}}
.hero .report-banner .mast-art{{max-height:none;width:100%;min-width:0;height:auto;aspect-ratio:380/184;background:transparent;border:0;margin:0}}
.hero .banner-edition{{margin-top:5px;font-size:11px;line-height:1.45;color:#b7c8b7;overflow-wrap:anywhere}}
.activity-workbench{{margin-top:10px;padding-top:8px;border-top:1px solid #364e3f}}
.activity-workbench-title{{font-size:12px;color:#bbd6e5;margin-bottom:5px;line-height:1.45}}
.merged-activity-editorial .activity-insight{{border-top:1px solid #344a3c;padding:6px 0 2px}}
.merged-activity-editorial .activity-insight>b{{display:block;font-size:12px;color:#bde0c7}}
.merged-activity-editorial .activity-insight .proof{{margin-top:4px;margin-bottom:2px}}
@media(max-width:350px){{.report-banner{{padding:9px 10px 8px}}.hero .report-banner h1{{font-size:22px}}}}


.account-card .profile{{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:8px;align-items:stretch}}
.account-card .profile .stat-card{{display:flex;flex-direction:column;gap:3px;justify-content:flex-start;min-width:0;padding:7px 5px 6px;border:1px solid var(--stat-line);background:var(--stat-bg);border-radius:7px}}
.account-card .profile .stat-card::before{{display:none}}
.stat-card.stat-repos{{--stat-accent:#a0e7be;--stat-bg:#172a23;--stat-line:#3d6b52}}
.stat-card.stat-followers{{--stat-accent:#d1b9f3;--stat-bg:#272238;--stat-line:#605078}}
.stat-card.stat-following{{--stat-accent:#a8d5f4;--stat-bg:#1d2939;--stat-line:#435e7a}}
.stat-card.stat-starred{{--stat-accent:#f1ca81;--stat-bg:#332a1e;--stat-line:#79603d}}
.account-card .profile .stat-card dt{{display:flex;align-items:center;gap:2px;min-width:0;color:var(--stat-accent);font-size:10px;line-height:1.3;font-weight:650}}
.stat-card dt span{{min-width:0;overflow-wrap:anywhere}}
.stat-icon{{width:13px;height:13px;flex:0 0 13px}}
.account-card .profile .stat-card dd{{font-size:clamp(20px,5.5vw,30px);font-weight:750;letter-spacing:-.045em;color:var(--stat-accent);line-height:1.15;overflow-wrap:anywhere}}
.account-card .profile .stat-sub{{color:#aebfc0;font-size:9px;line-height:1.25;overflow-wrap:anywhere}}
@media(max-width:350px){{.account-card .profile{{gap:4px;padding:6px}}.account-card .profile .stat-card{{padding:5px 4px;gap:3px}}.account-card .profile .stat-card dt{{font-size:9px}}.stat-icon{{width:11px;height:11px;flex-basis:11px}}.account-card .profile .stat-card dd{{font-size:18px}}}}

</style>
</head>
<body>
<main>
  <header class="hero">
    <article class="account-card">
    <div class="report-banner">
    <div class="banner-title-row">
      <div class="banner-copy">
        <p class="banner-state">● {esc(label)}</p>
        <h1><span>&gt;_</span> {"GitHub 日报" if zh else "GitHub Daily"}</h1>
      </div>
      <svg class="mast-art" viewBox="185 24 380 184" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="dots" x="0" y="0" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="#7e8b66" opacity=".33"/></pattern>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0v5" stroke="#63714f" stroke-width="1"/></pattern>
      </defs>
      <rect width="760" height="210" fill="#161b16"/>
      <rect width="760" height="210" fill="url(#dots)"/>
      <g stroke="#586749" fill="none" stroke-width="1">
        <path d="M28 153H732m-704 10h195m307 0h202M37 55h132v37h34m414-29h106m-73 9h54m-73 41h59v24h37M39 34h104m-104 77h83"/>
        <path d="m21 21h12m-6-6v12m700-6h12m-6-6v12m-712 162h12m-6-6v12m700-6h12m-6-6v12"/>
      </g>
      <g stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7">
        <path d="m208 134 32-71 128-15 53 26-16 71-132 35z" fill="#2a3427" stroke="#bac897"/>
        <path d="m368 48-19 79-141 7m141-7 56 18M240 63l12 12" fill="none" stroke="#7c8c64"/>
        <path d="m257 75 95-13-13 55-104 12z" fill="#121b16" stroke="#b6ca9b"/>
        <path d="m265 93 11 5-14 10m24-4 22-3m7-10 16-2" fill="none" stroke="#d1edab" stroke-width="2.25"/>
        <path d="m208 134 141-7 79 31-146 28-74-39z" fill="#394136" stroke="#b2c193"/>
        <path d="m208 147 74 39 146-28v8l-146 28-74-36z" fill="url(#hatch)" stroke="#849468"/>
        <path d="m243 140 100-8 40 16-113 18z" fill="#1a221b" stroke="#8a9a69"/>
        <path d="m258 144 88-8m-81 13 93-11m-84 15 91-11m-77 14-15-8m44 4-15-8m44 4-16-7" fill="none" stroke="#8a9a69" stroke-width="1"/>
        <path d="m410 136 55-15 49 14-3 34-69 15-31-15z" fill="#323d31" stroke="#afbf8d"/>
        <path d="m411 137 32 14 71-16m-71 16-1 33" fill="none" stroke="#9cae7a"/>
        <path d="m453 151 45-11 9-64c1-10 8-20 19-31l-55 8c-12 15-14 27-14 43z" fill="#c8d2a7" stroke="#79845c"/>
        <path d="m478 63 32-5m-38 17 25-4m-28 17 31-7m-32 18 24-5m-26 17 28-6m-30 17 20-4" fill="none" stroke="#63744e" stroke-width="1.5"/>
        <path d="M579 86h20m-10-10v20m-24 39h13m-7-6v12M177 67h17m-9-9v18m368-45h10m-5-5v10" stroke="#c0d3a0"/>
        <path d="M111 131h66m-8-5 8 5-8 5m391-4h84m-9-5 9 5-9 5" stroke="#738258" stroke-dasharray="4 4"/>
      </g>
    </svg>
    </div>
    <p class="edition banner-edition">{esc(edition_note)}</p>
    </div>

    <div class="identity">
      {avatar_html}
      <div>
        <b>{esc(display_name)}</b>
        <code>{esc(acc["handle"])}{(" · " + esc(location)) if location else ""}</code>
        <small>{esc(bio)}</small>
      </div>
    </div>

    <dl class="profile">
      {stats_html}
    </dl>
    </article>
    <div class="focus-bar" id="focus-bar" {"hidden" if live else ""}>
      <button type="button" class="focus-btn" data-filter="all" aria-pressed="{str(focus == 'auto').lower()}">{"全览视图" if zh else "All Sections"}</button>
      <button type="button" class="focus-btn" data-filter="inbox" aria-pressed="{str(focus == 'inbox').lower()}">01+ {"项目健康" if zh else "Project Health"}</button>
      <button type="button" class="focus-btn" data-filter="activity" aria-pressed="{str(focus == 'activity').lower()}">01–02 {"个人动态" if zh else "Personal Activity"}</button>
      <button type="button" class="focus-btn" data-filter="radar" aria-pressed="{str(focus == 'radar').lower()}">03 {"Feed 关注动态" if zh else "Feed"}</button>
      <button type="button" class="focus-btn" data-filter="trending" aria-pressed="{str(focus == 'trending').lower()}">04–05 {"热榜与为你挑" if zh else "Trending & Picks"}</button>
    </div>

  </header>

  {editorial_content or default_summary}
  <section class="chapter activity" data-section="activity inbox">
    <p class="tag">01–02 <span>{"个人动态" if zh else "Personal Activity"}</span></p>
    <h2>{"开发动态与待办" if zh else "Development Activity & Triage"}</h2>
    <figure class="activity-total">
      <figcaption><b>{esc(act["totalEvents"])}</b> {"条可见事件" if zh else "visible events"} <span>{"PushEvent 数不等于 Commit 数" if zh else "PushEvent count ≠ raw commits"}</span></figcaption>
      <div class="seg">{"".join(f'<i style="--v:{esc(s["count"])};--c:{esc(s["color"])}" title="{esc(s["label"])}: {esc(s["count"])}"></i>' for s in segments)}</div>
      <ul class="legend">{"".join(f'<li style="--c:{esc(s["color"])}"><b>{esc(s["count"])}</b> {esc(s["label"])}</li>' for s in segments)}</ul>
    </figure>
    {activity_content}
    <div class="activity-workbench">
      <h3 class="activity-workbench-title">{"收件箱与 PR" if zh else "Inbox & PRs"}</h3>
      {inbox_content}
    </div>
    {activity_editorial}
  </section>

  <section class="chapter health" data-section="inbox"><p class="tag">01+ <span>项目健康</span></p><h2>CI · 部署 · 版本</h2>{health_content}</section>

    <section class="heatbox">
      <p class="tag">02+ <span>{"贡献日历" if zh else "Contribution calendar"}</span></p>
      <div class="heatheadline">
        <h2>{"近一年贡献" if zh else "Past Year Contributions"}</h2>
        <span id="heat-readout">{esc(fx["dateLabel"])} · {esc(acc["focusDayCount"])} 次</span>
      </div>
      <div id="heat-grid">{heat_content}</div>
      <div class="heatfoot">
        <small>{"金框日报日 · 虚线缺测 · 点击查看日期" if zh else "Gold outline = focus day · Click cell"}</small>
        <small>{"少" if zh else "Less"} <i></i><i></i><i></i><i></i><i></i> {"多" if zh else "More"}</small>
      </div>
    </section>

  <section class="chapter radar" data-section="radar">
    <p class="tag">03 <span>{"Feed · 关注动态" if zh else "Feed · Watched Activity"}</span></p>
    <h2>{("你的 GitHub 首页动态" if live and "home_feed" in live else ("REST 接收事件（非首页）" if live and "feed" in live else "关注仓库的新变化")) if zh else ("Your GitHub Home Feed" if live and "home_feed" in live else ("REST received events (not Home)" if live and "feed" in live else "Updates in tracked repositories"))}</h2>
    {radar_content}
  </section>

  <section class="chapter trending" data-section="trending">
    <p class="tag">04 <span>{esc(trending_tag)}</span></p>
    <h2>{esc(trending_title)}</h2>
    <p class="intro">{link("GitHub 官方日榜", "https://github.com/trending?since=daily") if live else "合成样稿，不代表官方日榜"} · {esc(trending_date)}{ " 采集 · 非日报日期回溯" if live else ""}{esc(trending_scope)}</p>
    <p class="note">排名保持官方顺序 · 橙色短条 / +数字 = 当日新增 Star · 下方为 Agent 逐项解读</p><ol class="projects">{trending_html or "<li>未取得热榜数据</li>"}</ol>
  </section>

  <section class="chapter picks" data-section="trending">
    <p class="tag">05 <span>{"为你挑的项目" if zh else "Curated Picks"}</span></p>
    <h2>{"按主题挑近期活跃仓库" if zh else "Recent activity by topic"}</h2>
    <ol class="projects">{picks_html or "<li>未取得精选数据</li>"}</ol>
  </section>

  <footer class="foot">
    <p class="tag">EOF <span>{"数据口径" if zh else "Scope Calibration"}</span></p>
    <p>{esc(footer_note)}</p>{coverage_html}
    <div class="signature">
      {qr_svg}
      <div>
        <h2><a href="{REPO_URL}" target="_blank" rel="noopener">yancongya / scroll-casebook</a></h2>
        <p>{"扫码打开刷案簿公开仓库 · github-daily/v1 网页版与长图版同源渲染" if zh else "Scan to inspect scroll-casebook repo · 1:1 synchronized PNG & HTML renderer"}</p>
      </div>
    </div>
  </footer>
</main>
<script id="github-daily-meta" type="application/json">{meta_json}</script>
<script>
const meta=JSON.parse(document.getElementById("github-daily-meta").textContent);
const readout=document.getElementById("heat-readout");
document.getElementById("heat-grid").addEventListener("click",(e)=>{{
  const cell=e.target.closest("i[title]");
  if(cell){{readout.textContent=cell.getAttribute("title");}}
}});
const btns=[...document.querySelectorAll(".focus-btn")];
const sections=[...document.querySelectorAll(".chapter[data-section]")];
function applyFilter(f){{
  btns.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.filter===f)));
  sections.forEach(s=>s.classList.toggle("dim",f!=="all"&&!s.dataset.section.split(" ").includes(f)));
}}
btns.forEach(b=>b.addEventListener("click",()=>applyFilter(b.dataset.filter)));
applyFilter(meta.focus==="auto"?"all":meta.focus);
</script>
</body>
</html>'''

    if zh:
        md = "\n".join(
            [
                "---",
                "schema: github-daily/v1",
                f"focus: {focus} ({focus_name})",
                f"account: {acc['handle']}",
                f"edition_date: {fx['dateLabel']}",
                "source: gh-cli-readonly",
                "---",
                "",
                f"# GitHub 日报 · {fx['dateLabel']}",
                "",
                f"> **今日晨读 ({focus_name})**：{headline} — {summary_desc}",
                "",
                f"## 账号快照 ({display_name} · {acc['handle']})",
                "- "
                + " / ".join(f"{st['label']} **{st['value']}**" for st in stats)
                + f" · 金框重点日（{fx['dateLabel']}）贡献 **{acc['focusDayCount']}** 次",
                "",
                f"## 01 收件箱与待办（未读 {inbox['unreadNotifications']} ≠ 无待办）",
                f"- **需要我处理**：{priority_pr['repo']} — {priority_pr['title']}（{priority_pr['note']}）",
                "- **等上游评审**：" + "、".join(f"{p['repo']}（{p['title']}）" for p in waiting_prs),
                "- **我发出的其余 PR**：" + "、".join(f"{p['repo']}（{p['title']}）" for p in outbound_prs),
                "",
                f"## 02 昨日活动（{act['totalEvents']} 条事件）",
                "- " + " / ".join(f"{s['label']} {s['count']}" for s in segments),
                *[f"- **{st['repo']}**：{st['detail']}" for st in stories],
                "",
                "## 03 Feed · 关注动态",
                "| 仓库 | 状态 | 口径备注 |",
                "|---|---|---|",
                *[f"| {r['repo']} | {r['status']} | {r['desc']} |" for r in radar_items],
                "",
                "## 04 全站热榜前五 & 05 为你挑的项目",
                *[f"- [{t['rankLabel']}] **{t['name']}** ({t['lang']} · ★{t['stars']}) — {t['whatZh']}" for t in fx["trending"][:3]],
                *[f"- [{p['rankLabel']}] **{p['name']}** ({p['lang']} · ★{p['stars']}) — {p['whatZh']}" for p in fx["picks"][:3]],
                "",
                "---",
                f"> **EOF 数据口径**：{footer_note} · [{REPO_URL}]({REPO_URL})",
                "",
            ]
        )
    else:
        md = "\n".join(
            [
                "---",
                "schema: github-daily/v1",
                f"focus: {focus} ({focus_name})",
                f"account: {acc['handle']}",
                f"edition_date: {fx['dateLabel']}",
                "source: gh-cli-readonly",
                "---",
                "",
                f"# GitHub Daily Brief · {fx['dateLabel']}",
                "",
                f"> **Morning Read ({focus_name})**: {headline} — {summary_desc}",
                "",
                f"## Account Snapshot ({display_name} · {acc['handle']})",
                "- "
                + " / ".join(f"{st['label']} **{st['value']}**" for st in stats)
                + f" · Focus Day **{acc['focusDayCount']}** acts",
                "",
                f"## 01 Inbox & PR Queue (Unread {inbox['unreadNotifications']} != empty queue)",
                f"- **Action Needed**: {priority_pr['repo']} — {priority_pr['title']}",
                "- **Awaiting Upstream**: " + ", ".join(f"{p['repo']} ({p['title']})" for p in waiting_prs),
                "",
                f"## 02 Yesterday Activity ({act['totalEvents']} Events)",
                "- " + " | ".join(f"{s['label']}: {s['count']}" for s in segments),
                "",
                "## 03 Feed · Watched Activity",
                "| Repository | Status | Scope Note |",
                "|---|---|---|",
                *[f"| {r['repo']} | {r['status']} | {r['desc']} |" for r in radar_items],
                "",
                "## 04–05 Trending & Curated Picks",
                *[f"- [{p['rankLabel']}] **{p['name']}** ({p['lang']} · ★{p['stars']}) — {p['whatEn']}" for p in fx["picks"][:3]],
                "",
                "---",
                f"> **EOF Scope**：{footer_note} · [{REPO_URL}]({REPO_URL})",
                "",
            ]
        )

    json_payload = {
        "schema": "github-daily/v1",
        "synthetic": True,
        "focus": focus,
        "edition_date": fx["dateLabel"],
        "account": {
            "display_name": display_name,
            "handle": acc["handle"],
            "location": location,
            "stats": {"repos": 42, "followers": 29, "following": 36, "starred": 318},
            "heatmap_focus_count": acc["focusDayCount"],
        },
        "summary": {"headline": headline, "description": summary_desc},
        "inbox": {
            "unread_notifications": inbox["unreadNotifications"],
            "action_needed": priority_pr,
            "waiting_upstream": waiting_prs,
            "outbound_prs": outbound_prs,
        },
        "activity": {"total_events": act["totalEvents"], "segments": segments},
        "radar": radar_items,
        "trending_top_5": fx["trending"],
        "curated_picks": fx["picks"],
        "footer": {"repo": REPO_URL, "scope_note": footer_note},
    }

    raw_snapshot = {
        "schema": "github-daily-capture/v1",
        "synthetic": True,
        "collector": "gh api + gh search prs (read-only)",
        "captured_at": f"{fx['dateLabel']}T08:00:00+08:00",
        "focus": focus,
        "endpoints_queried": [
            {"endpoint": "/users/yancongya", "status": 200, "public_repos": 42, "followers": 29},
            {"endpoint": "/notifications?all=false", "status": 200, "unread_count": 0},
            {"endpoint": "gh search prs --author yancongya --state open", "status": 200, "items": 6},
            {"endpoint": "/users/yancongya/events/public?per_page=30", "status": 200, "events": 14},
            {"endpoint": "compare commits (bilibili-api, yt-dlp)", "status": 200, "tracked": 2},
        ],
        "inbox_raw": inbox,
        "activity_raw": act,
        "radar_raw": fx["radar"],
    }

    if live is not None:
        json_payload = {**live, **({"editorial":editorial} if editorial is not None else {})}
        raw_snapshot = live
        feed_lines=[]
        if "home_feed" in live:
            notes={str(r["event_id"]):r["description"] for r in (((editorial or {}).get("sections") or {}).get("radar") or {}).get("items",[])}
            feed_lines.append("登录首页可见范围采集时间："+display_time(live["home_feed"]["captured_at"])+" · 可见页面（非完整历史）")
            for row in home_feed_rows(live):
                caption=notes.get(row["id"]) or row["caption"]
                feed_lines.append(f"- {row['repo']} · {row.get('version','')} · {row['kind']} · {display_time(row.get('occurred_at')) if row.get('occurred_at') else ''} · {caption} ({row['url']})")
        elif "feed" in live:
            notes={str(r["event_id"]):r["description"] for r in (((editorial or {}).get("sections") or {}).get("radar") or {}).get("items",[])}
            feed_lines.append("接收动态采集时间："+display_time((live.get("feed") or {}).get("captured_at")))
            for row in received_feed_rows(live):
                caption=notes.get(str(row.get("id"))) or "未提供 Agent 解读"
                feed_lines.append(f"- {row['repo']} · {display_time(row['occurred_at'])} · {caption} ({row.get('url')})")
            feed_lines.append("收藏/指定仓库补充的完整信息见 JSON。")
        else:
            feed_lines=[f"- {r['repo']} · 已取得 {len(r.get('updates') or [])} 条日报日/采集日动态 · {r.get('updates_status','未取得')}" for r in live.get("radar",[])]
        # Live markdown does not inherit fictitious fixture claims.
        md = "\n".join([f"# GitHub 日报 · {fx['dateLabel']}", "", "实际采集 · 私有日报", str(edition_note), "",
            f"## 晨读", str(headline), str(summary_desc), "", "## 账号",
            *[f"- {st['label']}: {st['value'] if st['value'] is not None else '未采集'}" for st in stats],
            "", "## 收件箱与 PR", f"未读通知: {inbox['unreadNotifications'] if inbox['unreadNotifications'] is not None else '未采集'}",
            *[f"- {p.get('repo')} — {p.get('titleZh')} [{p.get('noteZh')}]" for p in [prio]+inbox['waitingUpstream']+inbox['trackedOutbound']],
            "", "## 昨日活动", f"可见事件: {act['totalEvents'] if act['totalEvents'] is not None else '未采集'}；推送事件不等于提交",
            *[f"- {st['repo']} — {st['detail']}" for st in stories],
            "", "## 项目健康",
            *[f"- {key}: {r.get('repo')} · {r.get('name') or r.get('environment') or r.get('tag')} · {r.get('conclusion') or r.get('state') or r.get('status') or '未采集'}" for key,rows in (live.get('project_health') or {}).items() if key in ('workflows','deployments','releases') for r in rows or []],
            "", "## Feed · 关注动态",
            ("来源：登录 GitHub 首页实际可见 Feed，保留页面顺序。" if "home_feed" in live else "未取得登录首页 Feed；以下为 REST 接收事件或指定仓库补充，不代表首页。"),
            *feed_lines,
            "", "## 全站热榜", *[f"- {r['name']}" for r in fx["trending"]],
            "", "## 个人精选", *[f"- {r['name']}" for r in fx["picks"]],
            "", "## 数据口径", *[f"- {k}: {v.get('status')} · {v.get('scope')}" for k,v in (live.get('sources') or {}).items()], footer_note, ""])
        if editorial is not None:
            md += "\n## AI 晨读 · Agent 编辑\n"+editorial["headline"]+"\n\n"+"\n\n".join(editorial["paragraphs"])+"\n\n"+"\n".join(editorial["evidence"])+"\n"
            for k,v in (editorial.get("sections") or {}).items():
                if isinstance(v,dict):
                    md += f"\n## Agent 解读 · {k}\n"+"\n\n".join(v["paragraphs"])+"\n"+"\n".join(v["evidence"])+"\n"
                else:
                    md += f"\n## Agent 解读 · {k}\n"+"\n".join(f"- {r['repo']}：{r['description']} {r['reason']}" for r in v)+"\n"
    return {
        "focus": focus,
        "lang": lang,
        "html": "\n".join(line.rstrip() for line in html.split("\n")),
        "md": md,
        "json": json_payload,
        "raw_snapshot": raw_snapshot,
    }

def main():
    parser=argparse.ArgumentParser(description="Shared GitHub daily renderer")
    parser.add_argument("--live-input", type=Path)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--avatar-file", type=Path)
    parser.add_argument("--editorial-file", type=Path)
    parser.add_argument("--require-editorial", action="store_true")
    parser.add_argument("--focus", default="auto", choices=(*FOCUS_LABELS, "feed"))
    parser.add_argument("--lang", default="zh", choices=["zh","en"])
    args=parser.parse_args()
    if args.focus=="feed": args.focus="radar"
    live=json.loads(args.live_input.read_text(encoding="utf-8")) if args.live_input else None
    if live is not None:
        from github_daily_live import validate
        validate(live)
        candidate=args.output_dir.resolve()
        if candidate.is_relative_to(ROOT) or any((parent/".git").is_file() or (parent/".git/HEAD").is_file() for parent in (candidate,*candidate.parents)):
            parser.error("Private report must not be rendered inside a Git checkout")
    editorial=None
    if args.editorial_file:
        if args.editorial_file.stat().st_size>131072:
            parser.error("Editorial file must be ≤128KB")
        editorial=json.loads(args.editorial_file.read_text(encoding="utf-8"))
    result=render_bundle(focus=args.focus,lang=args.lang,live=live,avatar_file=args.avatar_file,editorial=editorial,require_editorial=args.require_editorial)
    args.output_dir.mkdir(mode=0o700,parents=True,exist_ok=True)
    suffix=live["edition_date"] if live is not None else args.focus
    stem=args.output_dir/f"github-daily-{suffix}"
    files = {".html":result["html"], ".md":result["md"],
             ".json":json.dumps(result["json"],ensure_ascii=False,indent=2)}
    if live is not None and any(stem.with_suffix(ext).exists() for ext in files):
        parser.error("Private report already exists; choose a new directory")
    for ext, content in files.items():
        with stem.with_suffix(ext).open("x" if live is not None else "w",encoding="utf-8") as f:
            f.write(content)
    print(stem.with_suffix(".html"))

if __name__ == "__main__":
    main()
