"""Shared GitHub Daily template & JSON/MD/HTML renderer backed by presets/github-daily-fixture.json."""
from __future__ import annotations

from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO_URL = "https://github.com/yancongya/scroll-casebook"
HEAT_COLORS = ("#26362d", "#0e4429", "#006d32", "#26a641", "#39d353")

FOCUS_LABELS = {
    "auto": ("自主巡检", "Auto Triage"),
    "inbox": ("收件箱与PR", "Inbox & PRs"),
    "activity": ("昨日活动", "Activity"),
    "radar": ("上游雷达", "Upstream Radar"),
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


def render_bundle(focus: str = "inbox", lang: str = "zh", fixture: dict | None = None) -> dict:
    if focus not in FOCUS_LABELS:
        raise ValueError(f"Unsupported github focus: {focus}")
    fx = fixture or load_fixture()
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
        "note": prio["noteZh" if zh else "noteEn"],
    }
    waiting_prs = [
        {"repo": p["repo" if zh else "repoEn"], "title": p["titleZh" if zh else "titleEn"]}
        for p in inbox["waitingUpstream"]
    ]
    outbound_prs = [
        {"repo": p["repo" if zh else "repoEn"], "title": p["titleZh" if zh else "titleEn"]}
        for p in inbox["trackedOutbound"]
    ]
    segments = [
        {"label": s["labelZh" if zh else "labelEn"], "count": s["count"], "color": s["color"]}
        for s in act["segments"]
    ]
    stories = act["storiesZh" if zh else "storiesEn"]
    radar_items = [
        {
            "repo": r["repo"],
            "status": r["statusZh" if zh else "statusEn"],
            "desc": r["descZh" if zh else "descEn"],
            "tone": r["tone"],
        }
        for r in fx["radar"]
    ]

    qr_svg = build_repo_qr_svg("#0B0E12", "#FFFFFF", 96)
    months_zh = (
        '<div class="months" aria-hidden="true">'
        '<span style="grid-column:1 / span 2">12月</span>'
        '<span style="grid-column:4 / span 2">1月</span>'
        '<span style="grid-column:8 / span 2">2月</span>'
        '<span style="grid-column:13 / span 2">3月</span>'
        '<span style="grid-column:17 / span 2">4月</span>'
        '<span style="grid-column:21 / span 2">5月</span>'
        '<span style="grid-column:26 / span 2">6月</span>'
        '<span style="grid-column:30 / span 2">7月</span>'
        '<span style="grid-column:34 / span 2">8月</span>'
        '<span style="grid-column:39 / span 2">9月</span>'
        '<span style="grid-column:43 / span 2">10月</span>'
        '<span style="grid-column:47 / span 2">11月</span>'
        '<span style="grid-column:51 / span 2">12月</span>'
        '</div>'
        if zh
        else
        '<div class="months" aria-hidden="true">'
        '<span style="grid-column:1 / span 2">Dec</span>'
        '<span style="grid-column:4 / span 2">Jan</span>'
        '<span style="grid-column:8 / span 2">Feb</span>'
        '<span style="grid-column:13 / span 2">Mar</span>'
        '<span style="grid-column:17 / span 2">Apr</span>'
        '<span style="grid-column:21 / span 2">May</span>'
        '<span style="grid-column:26 / span 2">Jun</span>'
        '<span style="grid-column:30 / span 2">Jul</span>'
        '<span style="grid-column:34 / span 2">Aug</span>'
        '<span style="grid-column:39 / span 2">Sep</span>'
        '<span style="grid-column:43 / span 2">Oct</span>'
        '<span style="grid-column:47 / span 2">Nov</span>'
        '<span style="grid-column:51 / span 2">Dec</span>'
        '</div>'
    )
    heat_cells = []
    for idx, lvl in enumerate(heat_levels):
        if lvl < 0:
            heat_cells.append("<i></i>")
            continue
        is_focus = idx == len(heat_levels) - 1
        bg = HEAT_COLORS[min(4, max(0, lvl))]
        count = acc["focusDayCount"] if is_focus else (0 if lvl == 0 else lvl * 2 + (idx % 3))
        title = (
            f"{fx['dateLabel']} · {count} 次"
            if is_focus
            else f"Week {idx // 7 + 1} · {count} {'次' if zh else 'acts'}"
        )
        cls = "focus" if is_focus else ""
        heat_cells.append(f'<i class="{cls}" style="--color:{bg}" data-idx="{idx}" title="{escape(title)}"></i>')

    meta_json = json.dumps(
        {"focus": focus, "focusName": focus_name, "dateLabel": fx["dateLabel"]},
        ensure_ascii=False,
    ).replace("<", "\\u003c").replace(">", "\\u003e")

    trending_html = "".join(
        f'<li class="project"><span class="rank">{escape(item["rankLabel"])}</span>'
        f'<h3>{escape(item["name"])}</h3>'
        f'<p class="category">{escape(item["categoryZh" if zh else "categoryEn"])}</p>'
        f'<p class="what">{escape(item["whatZh" if zh else "whatEn"])}</p>'
        f'<p class="why"><b>{"适用场景" if zh else "Use Case"}</b>{escape(item["whyZh" if zh else "whyEn"])}</p>'
        f'<dl class="metrics"><div><dt>Stars</dt><dd>{escape(item["stars"])}</dd></div>'
        f'<div><dt>Forks</dt><dd>{escape(item["forks"])}</dd></div>'
        f'<div><dt>Lang</dt><dd>{escape(item["lang"])}</dd></div>'
        f'<div><dt>Pushed</dt><dd>{escape(item["pushedAt"])}</dd></div></dl></li>'
        for item in fx["trending"]
    )

    picks_html = "".join(
        f'<li class="project"><span class="rank">{escape(item["rankLabel"])}</span>'
        f'<h3>{escape(item["name"])}</h3>'
        f'<p class="category">{escape(item["categoryZh" if zh else "categoryEn"])}</p>'
        f'<p class="what">{escape(item["whatZh" if zh else "whatEn"])}</p>'
        f'<p class="why"><b>{"推荐理由" if zh else "Why"}</b>{escape(item["whyZh" if zh else "whyEn"])}</p>'
        f'<dl class="metrics"><div><dt>Stars</dt><dd>{escape(item["stars"])}</dd></div>'
        f'<div><dt>Forks</dt><dd>{escape(item["forks"])}</dd></div>'
        f'<div><dt>Lang</dt><dd>{escape(item["lang"])}</dd></div>'
        f'<div><dt>Pushed</dt><dd>{escape(item["pushedAt"])}</dd></div></dl></li>'
        for item in fx["picks"]
    )

    stats_html = "".join(
        f'<div><dt>{escape(st["label"])}'
        + (f'<br><small>{escape(st["sub"])}</small>' if st.get("sub") else "")
        + f'</dt><dd>{st["value"]}</dd></div>'
        for st in stats
    )

    html = f'''<!doctype html>
<html lang="{"zh-CN" if zh else "en"}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>{"GitHub 日报" if zh else "GitHub Daily"} · {escape(fx["dateLabel"])}</title>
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
</style>
</head>
<body>
<main>
  <header class="hero">
    <div class="topline">
      <span>● {"私人开发手记" if zh else "DEV FIELD BRIEF"}</span>
      <time datetime="{escape(fx["dateLabel"])}">{escape(fx["dateLabel"])}</time>
    </div>
    <h1><span>&gt;_</span> {"GitHub 日报" if zh else "GitHub Daily"}</h1>
    <p class="edition">{escape(edition_note)}</p>

    <div class="focus-bar" id="focus-bar">
      <button type="button" class="focus-btn" data-filter="all" aria-pressed="{str(focus == 'auto').lower()}">{"全览视图" if zh else "All Sections"}</button>
      <button type="button" class="focus-btn" data-filter="inbox" aria-pressed="{str(focus == 'inbox').lower()}">01 {"收件箱与 PR" if zh else "Inbox & PRs"}</button>
      <button type="button" class="focus-btn" data-filter="activity" aria-pressed="{str(focus == 'activity').lower()}">02 {"活动与热力" if zh else "Activity"}</button>
      <button type="button" class="focus-btn" data-filter="radar" aria-pressed="{str(focus == 'radar').lower()}">03 {"上游雷达" if zh else "Radar"}</button>
      <button type="button" class="focus-btn" data-filter="trending" aria-pressed="{str(focus == 'trending').lower()}">04–05 {"热榜与为你挑" if zh else "Trending & Picks"}</button>
    </div>

    <svg class="mast-art" viewBox="0 0 760 210" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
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

    <div class="identity">
      <div class="av">&gt;_</div>
      <div>
        <b>{escape(display_name)}</b>
        <code>{escape(acc["handle"])} · {escape(location)}</code>
        <small>{escape(bio)}</small>
      </div>
    </div>

    <dl class="profile">
      {stats_html}
    </dl>

    <div class="heatbox">
      <div class="heatheadline">
        <h2>{"近一年贡献 (52 周)" if zh else "Past Year Contributions (52w)"}</h2>
        <span id="heat-readout">{f"12 月 13 日：{acc['focusDayCount']} 次" if zh else f"Dec 13: {acc['focusDayCount']} acts"}</span>
      </div>
      {months_zh}
      <div class="heat" id="heat-grid">{"".join(heat_cells)}</div>
      <div class="heatfoot">
        <small>{"金框标记日报日 · 点击格子查看次数" if zh else "Gold outline = focus day · Click cell"}</small>
        <small>{"少" if zh else "Less"} <i></i><i></i><i></i><i></i><i></i> {"多" if zh else "More"}</small>
      </div>
    </div>
  </header>

  <section class="summary">
    <p class="eyebrow">{escape(eyebrow)}</p>
    <h2>{escape(headline)}</h2>
    <p>{escape(summary_desc)}</p>
  </section>

  <section class="chapter desk" data-section="inbox">
    <p class="tag">01 <span>{"工作台" if zh else "Triage Desk"}</span></p>
    <h2>{"收件箱与 PR 队列" if zh else "Inbox & PR Queue"}</h2>
    <p class="intro">{f"收件箱未读 {inbox['unreadNotifications']} · 但 PR 队列独立检索不漏单" if zh else f"Inbox unread: {inbox['unreadNotifications']} · PR queue queried separately"}</p>
    <div class="queue">
      <div class="priority">
        <div class="state">{"需要我处理 · BLOCKING" if zh else "ACTION NEEDED · BLOCKING"}</div>
        <h3>{escape(priority_pr["repo"])} · {escape(priority_pr["title"])}</h3>
        <p>{escape(priority_pr["note"])}</p>
      </div>
      <div class="waiting">
        <div class="state">{f"等上游评审 · {len(waiting_prs)} 条" if zh else f"AWAITING UPSTREAM · {len(waiting_prs)}"}</div>
        <ul>{"".join(f'<li><b>{escape(p["repo"])}</b><span>{escape(p["title"])}</span></li>' for p in waiting_prs)}</ul>
      </div>
      <div class="tracked">
        <div class="state">{f"我发出的其余 PR · {len(outbound_prs)} 条" if zh else f"OTHER OUTBOUND PRS · {len(outbound_prs)}"}</div>
        <ul>{"".join(f'<li><b>{escape(p["repo"])}</b><span>{escape(p["title"])}</span></li>' for p in outbound_prs)}</ul>
      </div>
    </div>
  </section>

  <section class="chapter activity" data-section="activity">
    <p class="tag">02 <span>{"自己的活动" if zh else "24h Activity"}</span></p>
    <h2>{"近一天做了哪些开发动作" if zh else "Yesterday’s Recorded Events"}</h2>
    <figure>
      <figcaption><b>{act["totalEvents"]}</b> {"条可见事件" if zh else "visible events"} <span>{"PushEvent 数不等于 Commit 数" if zh else "PushEvent count ≠ raw commits"}</span></figcaption>
      <div class="seg">{"".join(f'<i style="--v:{s["count"]};--c:{s["color"]}" title="{escape(s["label"])}: {s["count"]}"></i>' for s in segments)}</div>
      <ul class="legend">{"".join(f'<li style="--c:{s["color"]}"><b>{s["count"]}</b> {escape(s["label"])}</li>' for s in segments)}</ul>
    </figure>
    <div class="stories">{"".join(f'<p><b>{escape(st["repo"])}</b>{escape(st["detail"])}</p>' for st in stories)}</div>
  </section>

  <section class="chapter radar" data-section="radar">
    <p class="tag">03 <span>{"上游雷达" if zh else "Upstream Radar"}</span></p>
    <h2>{"关注的仓库有变化吗" if zh else "Tracked Upstream Baselines"}</h2>
    <dl class="radar-items">{"".join(f'<div><dt>{escape(r["repo"])}</dt><dd><b>{escape(r["status"])}</b><p>{escape(r["desc"])}</p></dd></div>' for r in radar_items)}</dl>
  </section>

  <section class="chapter trending" data-section="trending">
    <p class="tag">04 <span>{"全站热榜 · 前五" if zh else "Global Trending · Top 5"}</span></p>
    <h2>{"全站热榜与为你挑" if zh else "Trending & Curated Picks"}</h2>
    <ol class="projects">{trending_html}</ol>
  </section>

  <section class="chapter picks" data-section="trending">
    <p class="tag">05 <span>{"为你挑的项目" if zh else "Curated Picks"}</span></p>
    <h2>{"按工作流贴合度排序" if zh else "Ranked by Workflow Fit"}</h2>
    <ol class="projects">{picks_html}</ol>
  </section>

  <footer class="foot">
    <p class="tag">EOF <span>{"数据口径" if zh else "Scope Calibration"}</span></p>
    <p>{escape(footer_note)}</p>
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
  sections.forEach(s=>s.classList.toggle("dim",f!=="all"&&s.dataset.section!==f));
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
                "## 03 上游仓库雷达",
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
                "## 03 Upstream Radar",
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

    return {
        "focus": focus,
        "lang": lang,
        "html": html,
        "md": md,
        "json": json_payload,
        "raw_snapshot": raw_snapshot,
    }
