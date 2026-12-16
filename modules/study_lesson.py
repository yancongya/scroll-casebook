"""Validated learning edition: one chapter/evidence model, multiple outputs."""
import base64
from html import escape as esc
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlsplit, parse_qs
from .study import read_json, safe_text, SCHEMA, mark, ROOT
from .study_render import art_path
from .study_source import STATS
from .study_blocks import normalize, render, md_rows, html_text, md_text
from .study_presets import preset as preset_entry
from . import study_visuals as visuals


SCOPES={"single":"单视频","series":"系列 / 按分集","course":"课程 / 学习路径","article":"图文 / 按原段落"}


def style_of(model,authored):
    """The content style in force: an Agent decision may override an undecided bundle."""
    name=authored.get("preset") or model["preset"]
    entry=preset_entry(name)
    if entry.get("decide") is True:
        raise ValueError("choose a content preset before writing chapters")
    return name,entry


def text(x, n=1600, optional=False):
    val=safe_text(x,n).strip()
    if not val and not optional:
        raise ValueError("a required lesson text field is empty")
    return val


def take(rows, max_rows, min_rows=0):
    if not isinstance(rows,list) or not min_rows<=len(rows)<=max_rows:
        raise ValueError("invalid lesson list length")
    return rows


def clean_url(value, article=False):
    if not isinstance(value,str):
        return ""
    if any(ord(ch)<=32 for ch in value):
        return ""
    u=urlsplit(value)
    if (article and u.scheme=="https" and u.hostname and not u.username and not u.password
            and re.fullmatch(r"[A-Za-z0-9.-]+",u.netloc) and not re.search(r"[()<>]",value)):
        return u._replace(query="",fragment="").geturl()
    if (u.scheme=="https" and u.netloc=="www.bilibili.com"
            and re.fullmatch(r"/video/BV[0-9A-Za-z]{10}/?",u.path)):
        part=parse_qs(u.query).get("p",[])
        return f"https://www.bilibili.com{u.path}"+(f"?p={part[0]}" if part and re.fullmatch(r'[1-9]\d{0,3}',part[0]) else "")
    return ""


def normal(model, authored, partial=False):
    if model.get("schema")!=SCHEMA or authored.get("schema")!="casebook-lesson/v1":
        raise ValueError("unknown evidence or lesson schema")
    scope,profile=model["kind"],model["preset"]
    SCOPES[scope]
    profile,style=style_of(model,authored)
    presentation=authored.get("presentation","structured")
    if presentation not in ("structured","narrative"):
        raise ValueError("unknown lesson presentation")
    narrative=presentation=="narrative"
    items=model["items"]
    index={e["id"]:(i,e) for i,item in enumerate(items,1) for e in item["evidence"]}
    outline=take(authored["outline"],80,1)
    writes=take(authored["chapters"],80,1)
    if [o["id"] for o in outline]!=[w["id"] for w in writes] or len({o["id"] for o in outline})!=len(outline):
        raise ValueError("chapter drafts must match the outline and its order")
    chapters=[]
    for o,w in zip(outline,writes):
        unit=o["item"]
        if type(unit)!=int or not 1<=unit<=len(items):
            raise ValueError("chapter points to invalid item")
        item=items[unit-1]
        if not re.fullmatch(r"[a-z][a-z0-9-]{0,60}",o["id"]) or o["id"]=="original":
            raise ValueError("invalid chapter ID")
        refs=take(w["refs"],12,1)
        if any(not isinstance(k,str) or k not in index or index[k][0]!=unit for k in refs):
            raise ValueError("chapter evidence must belong to the same original item")
        linked=[index[k][1] for k in refs]
        featured=w.get("illustration")
        if featured is not None and (not isinstance(featured,str) or featured not in refs or
                                      index[featured][1]["type"] not in ("figure","frame")):
            raise ValueError("chapter illustration must be one of its cited frames")
        video=item["type"]=="video"
        start=o.get("start"); end=o.get("end")
        if video:
            if not (type(start) in (float,int) and type(end) in (float,int) and 0<=start<end<=item["duration"]+.1):
                raise ValueError("chapter timestamp is out of range")
            if not any(e.get("start",e.get("at",-1))<=end and e.get("end",e.get("at",-1))>=start for e in linked):
                raise ValueError("no cited evidence overlaps the chapter")
        elif start is not None or end is not None:
            raise ValueError("article chapters cannot have video timestamps")
        chapters.append({"id":o["id"],"item":unit,"heading":text(o["heading"],100),
                          "goal":text(o["goal"],350),"start":start,"end":end,
                          "explain":text(w["explain"]),"points":[text(k,500) for k in take(w.get("points",[]),12)],
                          "blocks":normalize(profile,w["blocks"]) if "blocks" in w else [],
                          "pitfall":text(w.get("pitfall"),800,True),"check":text(w.get("check"),800,True),
                          "exercise":text(w.get("exercise"),800,True),"answer":text(w.get("answer"),800,True),
                          "illustration":featured,"illustration_caption":text(w.get("illustration_caption"),130,True),"refs":refs,
                          **({"visuals":visuals.normalize_visuals(w["visuals"])} if "visuals" in w else {})})
    if not partial and sorted({c["item"] for c in chapters})!=list(range(1,len(items)+1)):
        raise ValueError("each item needs a chapter; use a bundle with only covered items")
    glossary=[{"term":text(g["term"],100),"definition":text(g["definition"],500)}
              for g in take(authored.get("glossary",[]),40)]
    sources=[]
    supplied=authored.get("sources",{})
    for i,item in enumerate(items,1):
        original=supplied.get(str(i),{})
        sources.append({"item":i,"title":text(item["title"],160),"type":item["type"],
                "part":text(str(item.get("part","")),10,True),
                "url":clean_url(item.get("url") or original.get("url"),item["type"]=="article"),
                "duration":item.get("duration"),"original":item.get("original"),
                "creator":text(original.get("creator") or item.get("creator"),100,True),
                "description":text(original.get("description") or item.get("description"),1200,True),
                "subtitles":item.get("subtitles"),"coverage":item.get("coverage",[])})
    return {"schema":"casebook-lesson-render/v1","scope":scope,"preset":profile,"presentation":presentation,"title":text(model["title"],140),
            "summary":text(authored.get("summary"),2200,optional=partial),"prerequisites":[text(k,350) for k in take(authored.get("prerequisites",[]),12)],
            "synthesis":text(authored.get("synthesis"),1500,True),"chapters":chapters,"glossary":glossary,"sources":sources},index


def timestamp(s):
    return mark(s).split(".")[0] if s is not None else "原文"


def safe_asset(root,unit,name):
    key=art_path(unit,name)
    if not key:return ""
    root=Path(root).resolve()
    path=root/key
    return key if path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(root) else ""


def publish(bundle,authorfile,dest,sources_dir=None,standalone=False,replication_dir=None):
    from . import study_release as release
    bundle=bundle.resolve(strict=True);dest=dest.resolve()
    if dest.exists():raise ValueError("use a new lesson output directory")
    model=read_json(bundle/"evidence.json",32_000_000)
    authored=read_json(authorfile)
    context=read_json(sources_dir/"sources.json") if sources_dir else {}
    if context:
        authored["sources"]={**authored.get("sources",{}),**context}
    lesson,index=normal(model,authored)
    narrative=lesson["presentation"]=="narrative"
    release.check_outline_coverage(lesson)
    is_replication=release.needs_replication(lesson)
    verified=release.accept_replication(lesson,replication_dir) if is_replication else None
    for src in lesson["sources"]:
        original=context.get(str(src["item"]),{})
        if not original:
            continue
        if src["type"]!="video" or not re.fullmatch(r"BV[0-9A-Za-z]{10}",original.get("bvid","")) or original["bvid"] not in src["url"]:
            raise ValueError("source metadata does not match the original video")
        src.update(title=text(original.get("title") or src["title"],160),
                   published_at=text(original.get("published_at"),44,True),
                   stats={k:original["stats"][k] for k in STATS if type((original.get("stats") or {}).get(k)) is int},
                   comments=[{"text":text(c["text"],450),"id":text(c["id"],10),"likes":c.get("likes") if type(c.get("likes")) is int else None}
                             for c in take(original.get("comments",[]),12)],
                   comments_status=original.get("comments_status","unavailable"),
                   cover=original.get("cover"))
    from .study_source import context_links
    for src in lesson["sources"]:
        src["context_links"]=context_links(src["description"],src.get("comments",[]))
    discussions=[]
    for note in take(authored.get("discussion",[]),8):
        unit=note["item"]
        if type(unit) is not int or not 1<=unit<=len(lesson["sources"]):
            raise ValueError("discussion points to an invalid source")
        valid={c["id"] for c in lesson["sources"][unit-1].get("comments",[])}
        refs=take(note["refs"],6,1)
        if any(not isinstance(r,str) or r not in valid for r in refs):
            raise ValueError("discussion references an unavailable comment")
        discussions.append({"item":unit,"heading":text(note["heading"],100),"body":text(note["body"],1000),"refs":refs})
    lesson["discussion"]=discussions
    if isinstance(authored.get("editorial_coverage"),dict):
        lesson["editorial_coverage"]=authored["editorial_coverage"]
    from .study_poster import normalize_poster,render_poster
    if "poster" in authored:
        lesson["poster"]=normalize_poster(authored["poster"],lesson,index)
    dest.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent,prefix=".lesson-") as tmp:
        out=Path(tmp)/"out";out.mkdir(mode=0o700)
        if verified:
            lesson["replication"]=release.copy_replication(Path(replication_dir).resolve(strict=True),out,verified)
        def asset(unit,name):
            key=safe_asset(bundle,unit,name)
            if not key:return ""
            to=out/key;to.parent.mkdir(exist_ok=True)
            if not to.exists():shutil.copyfile(bundle/key,to)
            return key
        # Keep reusable raw evidence on disk even if only selected figures appear in the lesson.
        for n,item in enumerate(model["items"],1):
            for e in item["evidence"]:
                asset(n,e.get("image"))
            audio=bundle/f"item-{n:02}"/"audio.wav"
            if audio.is_file() and not audio.is_symlink() and audio.resolve().is_relative_to(bundle):
                to=out/audio.relative_to(bundle)
                to.parent.mkdir(exist_ok=True)
                shutil.copyfile(audio,to)
        sheet=bundle/"contact-sheet.png"
        if sheet.is_file() and not sheet.is_symlink():
            shutil.copyfile(sheet,out/"contact-sheet.png")
        embedded_size=0
        embeds={}
        def web(key):
            nonlocal embedded_size
            if not key or not standalone:return key
            if key not in embeds:
                file=out/key
                embedded_size+=file.stat().st_size
                if embedded_size>12*1024*1024:
                    raise ValueError("standalone media exceeds 12 MiB; use folder output")
                mime={".mp4":"video/mp4",".webm":"video/webm",".jpg":"image/jpeg",".png":"image/png"}.get(file.suffix)
                if not mime:return key
                embeds[key]="data:"+mime+";base64,"+base64.b64encode(file.read_bytes()).decode()
            return embeds[key]
        local_video=set()
        def seek(unit,secs,label):
            if type(secs) not in (int,float) or not 0 <= secs < 1_000_000:
                raise ValueError("invalid media seek timestamp")
            source=lesson["sources"][unit-1]["url"]
            if unit not in local_video:
                if not source:
                    return f'<span class="minor">{esc(label)}</span>'
                sep="&" if "?" in source else "?"
                return f'<a href="{esc(source+sep+"t="+str(int(secs)))}" rel="noreferrer">{esc(label)}</a>'
            return f'<button type="button" data-unit="{unit}" data-sec="{secs}">{esc(label)}</button>'
        def chapter_stamp(ch):
            stamp=timestamp(ch["start"])
            if ch["start"] is None or len(lesson["sources"])==1:
                return stamp
            part=lesson["sources"][ch["item"]-1]["part"]
            return (f"P{part}" if part else f"第 {ch['item']} 段")+" · "+stamp
        keys=preset_entry(lesson["preset"])["sections"]
        md=[f"# {lesson['title']}",""]
        if not narrative:md += [f"{SCOPES[lesson['scope']]} · {keys[0]}","","## Agent 研读总结"]
        md += [lesson["summary"],""]
        header='<header class="studio-header"><span class="studio-brand">刷案簿</span><span>'+('图文笔记' if lesson["scope"]=="article" else '视频笔记')+'</span></header>'
        author=next((x["creator"] for x in lesson["sources"] if x["creator"]),"")
        titlebar=(f'<div class="titlebar"><h1>{esc(lesson["title"])}</h1>'
                  + (f'<p>{"原文" if lesson["scope"]=="article" else "原片"}：{esc(author)}</p>' if author else '')+'</div>')
        tabs='<div class="studio-tabs" role="tablist" aria-label="阅读视图">'+''.join(
            f'<button role="tab" id="tab-{k}" type="button" data-panel="{k}" aria-selected="{str(k=="study").lower()}">{esc(label)}</button>'
            for k,label in release.tabs(lesson))+'</div>'
        players=[]
        page=['<section class="page-panel overview" role="tabpanel" aria-labelledby="tab-overview" data-pane="overview">'
              '<h2>'+('这篇图文讲了什么' if lesson["scope"]=="article" else '这段视频讲了什么')+'</h2>'+''.join('<p>'+html_text(p)+'</p>' for p in (lesson['summary'].split('\n\n') if narrative else [lesson['summary']]))]
        cdata=lesson.get("editorial_coverage",{})
        units=cdata.get("units",[]) if isinstance(cdata,dict) else []
        if isinstance(units,list):
            uncovered=[u["item"] for u in units if isinstance(u,dict) and type(u.get("item")) is int
                       and 1<=u["item"]<=len(lesson["sources"]) and u.get("thirds_with_evidence_but_not_cited")]
            if uncovered:
                notice="取材范围：部分视频区段有素材但未被正文引用，不把这份笔记当作逐段覆盖。"
                page.append('<p class="minor">'+esc(notice)+'</p>')
                md += [notice,""]
        page.append('<h3>全课路线</h3><ol class="overview-route">')
        for ch in lesson["chapters"]:
            takeaway=re.split(r"(?<=[。！？])|\n",ch["explain"],maxsplit=1)[0]
            takeaway=takeaway if len(takeaway)<=120 else takeaway[:117]+"…"
            page.append(f'<li data-overview-chapter="{ch["id"]}"><a href="#{ch["id"]}" data-chapter="{ch["id"]}">'
                        f'{esc(ch["heading"])}</a><p>{html_text(takeaway)}</p></li>')
        page.append('</ol>')
        if lesson["prerequisites"]:
            page.append('<p><b>先备知识：</b>'+esc("；".join(lesson["prerequisites"]))+'</p>')
            md+=["**先备知识：** "+"；".join(lesson["prerequisites"]),""]
        page+=['</section><section id="original" class="page-panel" role="tabpanel" aria-labelledby="tab-source" data-pane="source"><h2>原始素材</h2>'];md+=["## 原始素材",""]
        for s in lesson["sources"]:
            i=s["item"]; original=asset(i,s["original"]); url=s["url"]
            meta=[v for v in (s["creator"],"P"+s["part"] if s["part"] and s["type"]=="video" else "",
                  timestamp(s["duration"]) if s["duration"] is not None else "",
                  (s["subtitles"] or {}).get("source")) if v]
            cover_key=""
            if s.get("cover"):
                claimed=s["cover"]
                if claimed!=context[str(i)]["bvid"]+".jpg":
                    raise ValueError("invalid source cover name")
                src=(sources_dir/claimed)
                if src.is_file() and not src.is_symlink() and src.resolve().is_relative_to(sources_dir.resolve()):
                    cover_key=f"item-{i:02}/source-cover.jpg"
                    target=out/cover_key;target.parent.mkdir(exist_ok=True)
                    shutil.copyfile(src,target)
            page.append(f'<article class="source-details"><h3>{esc(s["title"])}</h3><p>{esc(" · ".join(meta))}</p>')
            if cover_key:
                page.append(f'<img class="source-cover" src="{web(cover_key)}" alt="B 站原视频封面">')
                md.append(f"  - ![原视频封面]({cover_key})")
            if s.get("published_at"):
                page.append(f'<p class="minor">发布时间 {esc(s["published_at"][:10])}</p>')
            if s.get("stats"):
                page.append('<dl class="stats">'+''.join(f'<div><dt>{STATS[k]}</dt><dd>{s["stats"][k]:,}</dd></div>' for k in STATS if k in s["stats"])+'</dl>')
                md.append("  - "+" · ".join(f"{STATS[k]} {s['stats'][k]:,}" for k in STATS if k in s["stats"]))

            md += [f"- {s['title']} · "+" · ".join(meta)]
            if s["description"]:
                page.append('<p>'+esc(s["description"])+'</p>');md.append("  - "+s["description"])
            if url:
                page.append(f'<p><a href="{esc(url)}">B 站原视频</a></p>');md.append(f"  - [B 站原视频]({url})")
            if s["coverage"]:
                page.append('<p>数据限制：'+esc("；".join(s["coverage"]))+'</p>')
            if s["type"]=="video" and original:
                local_video.add(i)
                players.append(f'<div class="player-wrap" id="wrap-{i}"'+(' hidden' if players else '')+'>'+
                    f'<p class="minor player-name">{esc(s["title"])} · P{esc(s["part"] or "1")}</p>'+
                    f'<video id="player-{i}" controls playsinline preload="metadata"'+(f' poster="{web(cover_key)}"' if cover_key else '')+f' src="{web(original)}"></video>'+
                    f'<div class="tools"><button type="button" class="toggle-cc" data-cc="{i}" aria-pressed="true">字幕：开</button>'
                    f'<button type="button" class="toggle-mini" data-mini aria-pressed="false">收起播放器</button>'
                    f'<output id="time-{i}">00:00</output></div></div>')
                page.append(f'<button type="button" data-unit="{i}" data-sec="0">在固定播放器打开</button>')
                md.append(f"  - [本地视频]({original})")
                for k in ("srt","vtt"):
                    key=asset(i,(s["subtitles"] or {}).get(k))
                    if key:md.append(f"  - [{k.upper()} 字幕]({key})")
                cues=[{"i":i,"s":e["start"],"e":e["end"],"t":e["text"]}
                      for e in model["items"][i-1]["evidence"] if e["type"]=="subtitle"]
                payload=json.dumps(cues,ensure_ascii=False).replace("<","\\u003c")
                page.append(f'<script type="application/json" class="subs">{payload}</script>')
            elif s["type"]=="article" and original:
                page.append('<details><summary>本地原文</summary><pre>'+esc((out/original).read_text()[:500000])+'</pre></details>')
                md.append(f"  - [原文]({original})")
            if s.get("comments"):
                page.append('<details class="discussion"><summary>评论区样本（观点，不是原片事实）</summary><ul>')
                md.append("  - 评论区样本（讨论观点）：")
                for c in s["comments"]:
                    page.append(f'<li><small>{esc(c["id"])}</small> {esc(c["text"])}</li>')
                    md.append(f"    - {c['id']}：{c['text']}")
                page.append('</ul></details>')
            elif s["type"]=="video" and s.get("comments_status","unavailable")=="unavailable":
                page.append('<p class="minor">本次未读取到评论区，未用评论推断。</p>')
            if s["context_links"]:
                page.append('<details><summary>简介与评论引用的外部资料（未核验链接内容）</summary><ul>')
                md.append("  - 简介与评论引用的外部资料（未核验链接内容）：")
                for link in s["context_links"]:
                    page.append(f'<li>{esc(link["from"])}：<a href="{esc(link["url"])}" rel="noreferrer">{esc(link["url"])}</a></li>')
                    md.append(f"    - {link['from']}：<{link['url']}>")
                page.append('</ul></details>')
            page.append('</article>')
        if not narrative:md+=["","## 章节提纲",""]
        page.append('</section>')
        toc=['<nav class="chapter-rail" aria-label="章节时间轴"><div class="rail-label">目录</div><ol>']
        for number,c in enumerate(lesson["chapters"],1):
            stamp=timestamp(c["start"])
            if c["start"] is None:
                clock=f"原文 {number:02}"
                position=""
            else:
                clock=stamp if c["start"]>=3600 else stamp[3:]
                if len(lesson["sources"])>1:
                    part=lesson["sources"][c["item"]-1]["part"]
                    clock=f"{'P'+part if part else '第'+str(c['item'])+'段'} · {clock}"
                position=f' data-unit="{c["item"]}" data-sec="{c["start"]}"'
            toc.append(f'<li><a href="#{c["id"]}" data-chapter="{c["id"]}"{position}>'
                       f'<span class="rail-time">{esc(clock)}</span><span class="rail-point" aria-hidden="true"></span>'
                       f'<span class="rail-heading">{esc(c["heading"])}</span></a></li>')
            if not narrative:md.append(f"- {chapter_stamp(c)} {c['heading']}：{c['goal']}")
        toc.append('</ol></nav>')
        page.append('<section class="page-panel chapters" role="tabpanel" aria-labelledby="tab-study" data-pane="study"><h2 class="visually-hidden">逐章笔记</h2>')
        if not narrative:md+=["","## 逐章笔记",""]
        for number,c in enumerate(lesson["chapters"],1):
            n=c["item"]; stamp=timestamp(c["start"])
            start=seek(n,c["start"],stamp[3:]+" 回看") if c["start"] is not None else stamp
            paragraphs=re.split(r"\n\s*\n",c["explain"]) if narrative else [c["explain"]]
            page.append(f'<article class="chapter" id="{c["id"]}"><div class="chapter-head"><span class="chapter-no">{number:02}</span><h3>{esc(c["heading"])}</h3></div>'
                        f'<div class="chapter-tools">{start}</div>'
                        +''.join(f'<p class="chapter-lead">{html_text(p)}</p>' for p in paragraphs))
            if c["illustration"]:
                j,e=index[c["illustration"]]
                preview=asset(j,e.get("image"))
                if preview:
                    at=e.get("at")
                    caption=c["illustration_caption"] or "原片截图"
                    page.append(f'<figure class="chapter-still"><img src="{web(preview)}" alt="{esc(caption)}"><figcaption>{esc(caption)} '+
                                (seek(j,at,timestamp(at)[3:]+" 回看") if at is not None else '')+'</figcaption></figure>')
            extra=[]
            for vi,v in enumerate(c.get("visuals",[]),1):
                visual=visuals.export_visual(v,authorfile.parent,out,c["id"],vi)
                extra.append(visual)
                page.append(visuals.html(visual,web))
            if extra:
                c["visuals"]=extra
            if c["blocks"]:
                page.append('<div class="note-grid">'+''.join(render(b) for b in c["blocks"])+'</div>')
            elif c["points"]:
                page.append(('<h4>'+keys[0]+'</h4>' if not narrative else '')+'<ol>'+''.join('<li>'+esc(k)+'</li>' for k in c["points"])+'</ol>')
            md += [f"{'##' if narrative else '###'} {chapter_stamp(c)} {c['heading']}",""]
            if not narrative:md += [f"**目标：** {c['goal']}",""]
            md += [md_text(c["explain"]),""]
            for v in extra:
                alt=visuals.badge(v)+"："+re.sub(r"[\[\]<>]", "",v["caption"])
                md.extend([f"![{alt}]({v['image']})",""])
            source=lesson["sources"][n-1]["url"]
            if c["start"] is not None and source:
                md += [f"[B 站原片定位 {stamp}]({source}{'&' if '?' in source else '?'}t={int(c['start'])})",""]
            if c["blocks"]:
                for b in c["blocks"]:md.extend(md_rows(b))
            elif c["points"]:md += [f"{i}. {p}" for i,p in enumerate(c["points"],1)]+[""]
            shown={x["type"] for x in c["blocks"]}
            for field,label in (("pitfall",keys[1]),("check","核对标准"),("exercise",keys[2])):
                if c[field] and {"pitfall":"warning","check":"check"}.get(field) not in shown:
                    page.append(f'<p class="note-tail tail-{field}"><b>{label}：</b>{html_text(c[field])}</p>');md+=[f"**{label}：** {md_text(c[field])}",""]
            if c["answer"]:
                page.append(f'<details class="answer"><summary>查看参考答案</summary><p>{esc(c["answer"])}</p></details>')
                md+=[f"**参考答案：** {c['answer']}",""]
            page.append('<details class="evidence"><summary>片段与截图</summary>')
            for k in c["refs"]:
                j,e=index[k];at=e.get("at",e.get("start")); image=asset(j,e.get("image"))
                if image:
                    page.append(f'<figure><img loading="lazy" src="{web(image)}" alt="真实原片截图"><figcaption>')
                    if not narrative:md.append(f"![{timestamp(at)} 证据截图]({image})")
                page.append(seek(j,at,timestamp(at)+" ▶") if at is not None else "<span>原文</span>")
                if image:page.append('</figcaption></figure>')
                # Reader-facing prose keeps original checkpoints without exposing unreviewed machine text.
                if narrative:continue
                if image:
                    # Exact frame-to-subtitle association only; no nearest subtitle presented as exact.
                    aligned=[x for x in model["items"][j-1]["evidence"] if x["type"]=="subtitle" and
                             at is not None and x["start"]<=at<x["end"]]
                    if aligned:
                        for x in aligned[:2]:
                            page.append(f'<p class="pair">同刻字幕：{esc(x["text"])}</p>')
                            if not narrative:md.append(f"> {timestamp(at)} 同刻字幕：{x['text']}")
                    elif at is not None:
                        page.append('<p class="pair">该时点没有可对齐字幕。</p>')
                    if e.get("ocr"):
                        page.append(f'<details><summary>OCR（可能有误）</summary><p>{esc(e["ocr"][:600])}</p></details>')
                elif e.get("text"):
                    page.append('<p>'+esc(e["text"])+'</p>')
                    if not narrative:md.append(f"> {timestamp(at)}：{e['text']}")
            page.append('</details>')
            links=lesson["chapters"]
            prev=(f'<button data-chapter="{links[number-2]["id"]}" type="button">← 上一章</button>' if number>1 else '')
            nxt=(f'<button data-chapter="{links[number]["id"]}" type="button">下一章 →</button>' if number<len(links) else '')
            page.append(f'<div class="chapter-pagination">{prev}{nxt}</div></article>');md.append("")
        page.append('</section>')
        if is_replication:
            page.append('<section class="page-panel" role="tabpanel" aria-labelledby="tab-details" data-pane="details">'
                        f'<h2>{esc(keys[1])}</h2>')
            for c in lesson["chapters"]:
                page.append(f'<h3>{esc(c["heading"])}</h3>')
                blocks=[b for b in c["blocks"] if b["type"] in ("warning","comparison")]
                if blocks:
                    page.extend(render(b) for b in blocks)
                if c["pitfall"]:
                    page.append(f'<p>{html_text(c["pitfall"])}</p>')
                if not blocks and not c["pitfall"]:
                    page.append('<p class="minor">无独立参数说明；以本章引用的原片证据为准。</p>')
                page.append(f'<p><a href="#{c["id"]}" data-chapter="{c["id"]}">查看本章原片证据与步骤</a></p>')
            page.append('</section>')
            page.append('<section class="page-panel" role="tabpanel" aria-labelledby="tab-verification" data-pane="verification">'
                        f'<h2>{esc(keys[2])}</h2><p>以下为独立复做实测，不等同于原作者工程。</p>')
            md += ["","## "+keys[2],""]
            for m in lesson["replication"]["methods"]:
                files=m["files"]
                links=[("组件",files["asset"]),("实测截图",files["proof"]),("验证回执",files["receipt"])]
                page.append(f'<article class="verification-card"><h3>{esc(m["goal"])}</h3>'
                            f'<p>通过 · 输入项 {m["part"]}</p><figure class="chapter-still">'
                            f'<img loading="lazy" src="{web(files["proof"])}" alt="真实 Blender 复做结果">'
                            '<figcaption>独立工程的验证截图</figcaption></figure><ul>'+
                            ''.join(f'<li><a href="{esc(target)}"'+(' download' if label=="组件" else '')+
                                    f'>{label}</a></li>' for label,target in links)+'</ul></article>')
                md += [f"- {m['goal']}（通过 · 输入项 {m['part']}）："+
                       " · ".join(f"[{label}]({target})" for label,target in links)]
            page.append('</section>')
        extra_sections_start=len(page)
        if lesson["glossary"]:
            page.append('<section class="page-panel terms" role="tabpanel" aria-labelledby="tab-reference" data-pane="reference"><h2>术语表</h2><dl>')
            md+=["## 术语表",""]
            for g in lesson["glossary"]:
                page.append(f'<dt>{esc(g["term"])}</dt><dd>{esc(g["definition"])}</dd>')
                md.append(f"- **{g['term']}**：{g['definition']}")
            page.append('</dl></section>')
        if lesson["discussion"]:
            page.append('<section class="page-panel alternate" role="tabpanel" aria-labelledby="tab-reference" data-pane="reference"><h2>从评论延伸：怎么选方案</h2><p class="minor">评论是备选思路，不是原片的验证结果。</p>')
            md+=["","## 从评论延伸：怎么选方案",""]
            for note in lesson["discussion"]:
                cites="、".join(note["refs"])
                page.append(f'<h3>{esc(note["heading"])}</h3><p>{esc(note["body"])}</p><small>评论样本 {esc(cites)}</small>')
                md += [f"### {note['heading']}",note["body"],f"评论样本：{cites}",""]
            page.append("</section>")
        if lesson["synthesis"]:
            page.append('<section class="page-panel" role="tabpanel" aria-labelledby="tab-reference" data-pane="reference"><h2>迁移与复盘</h2><p>'+esc(lesson["synthesis"])+'</p></section>')
            md+=["","## 迁移与复盘",lesson["synthesis"]]
        if is_replication and page[extra_sections_start:]:
            extra=page[extra_sections_start:]
            del page[extra_sections_start:]
            source_end=next(i for i,line in enumerate(page) if line.startswith('<section class="page-panel chapters"'))
            page[source_end:source_end]=[
                line.replace('aria-labelledby="tab-reference" data-pane="reference"',
                             'aria-labelledby="tab-source" data-pane="source"') for line in extra]
        (out/"lesson.md").write_text("\n".join(md)+"\n",encoding="utf8")
        (out/"lesson.json").write_text(json.dumps(lesson,ensure_ascii=False,indent=2),encoding="utf8")
        (out/"evidence.json").write_text(json.dumps(model,ensure_ascii=False,indent=2),encoding="utf8")
        view='<div class="workspace"><div class="pinned">'
        if players:
            view+='<div class="player-deck" role="region" aria-label="固定视频播放器">'+''.join(players)+'</div>'
        view+=''.join(toc)+'</div><div class="reading">'+tabs+''.join(page)+'</div></div>'
        has_visuals=any(c.get("visuals") for c in lesson["chapters"])
        html_end=HTML_END.replace("</html>",visuals.SCRIPT+"</html>") if has_visuals else HTML_END
        opening=HTML_OPEN.replace("</style>","</style>"+visuals.STYLE,1) if has_visuals else HTML_OPEN
        html=opening+header+titlebar+view+html_end
        release.verify_web(lesson,html)
        (out/"lesson.html").write_text(html,encoding="utf8")
        render_poster(lesson,index,out)
        from .study_longimage import render_long
        render_long(lesson,index,out)
        from .study_delivery import manifest
        manifest(out)
        if dest.exists() or dest.is_symlink():raise ValueError("lesson destination appeared")
        out.rename(dest)


from .study_lesson_web import HTML_OPEN, HTML_END
