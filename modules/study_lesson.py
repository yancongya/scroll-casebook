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


PROFILES = {
 "practical": ("操作步骤","容易踩的坑","动手练习"),
 "theory": ("概念与推导","成立的前提","检验理解"),
 "case": ("关键决策","适用与取舍","迁移练习"),
}
SCOPES={"single":"单视频","series":"系列 / 按分集","course":"课程 / 学习路径","article":"图文 / 按原段落"}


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


def normal(model, authored):
    if model.get("schema")!=SCHEMA or authored.get("schema")!="casebook-lesson/v1":
        raise ValueError("unknown evidence or lesson schema")
    scope,profile=model["kind"],model["preset"]
    SCOPES[scope]; PROFILES[profile]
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
                          "explain":text(w["explain"]),"points":[text(k,500) for k in take(w["points"],12,1)],
                          "pitfall":text(w.get("pitfall"),800,True),"check":text(w.get("check"),800,True),
                          "exercise":text(w.get("exercise"),800,True),"answer":text(w.get("answer"),800,True),
                          "refs":refs})
    if sorted({c["item"] for c in chapters})!=list(range(1,len(items)+1)):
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
    return {"schema":"casebook-lesson-render/v1","scope":scope,"preset":profile,"title":text(model["title"],140),
            "summary":text(authored["summary"],2200),"prerequisites":[text(k,350) for k in take(authored.get("prerequisites",[]),12)],
            "synthesis":text(authored.get("synthesis"),1500,True),"chapters":chapters,"glossary":glossary,"sources":sources},index


def timestamp(s):
    return mark(s).split(".")[0] if s is not None else "原文"


def safe_asset(root,unit,name):
    key=art_path(unit,name)
    if not key:return ""
    path=root/key
    return key if path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(root) else ""


def publish(bundle,authorfile,dest,cover=None,standalone=False):
    bundle=bundle.resolve(strict=True);dest=dest.resolve()
    if dest.exists():raise ValueError("use a new lesson output directory")
    model=read_json(bundle/"evidence.json",32_000_000)
    lesson,index=normal(model,read_json(authorfile))
    dest.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent,prefix=".lesson-") as tmp:
        out=Path(tmp)/"out";out.mkdir(mode=0o700)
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
        def seek(unit,secs,label):
            if type(secs) not in (int,float) or not 0 <= secs < 1_000_000:
                raise ValueError("invalid media seek timestamp")
            return f'<button type="button" data-unit="{unit}" data-sec="{secs}">{esc(label)}</button>'
        md=[f"# {lesson['title']}","",f"{SCOPES[lesson['scope']]} · {PROFILES[lesson['preset']][0]}","","## Agent 研读总结",lesson["summary"],""]
        header=f'<header><span>刷案簿 · {SCOPES[lesson["scope"]]}</span><h1>{esc(lesson["title"])}</h1><p>课程研读 / {esc(PROFILES[lesson["preset"]][0])}</p></header>'
        if cover:
            shutil.copyfile(cover,out/"ticket.png")
            header=header.replace("<header>",f'<header style="--cover:url({web("ticket.png")})">')
        page=[header,'<section><h2>Agent 研读总结</h2><p>'+esc(lesson["summary"])+'</p>']
        if lesson["prerequisites"]:
            page.append('<p><b>先备知识：</b>'+esc("；".join(lesson["prerequisites"]))+'</p>')
            md+=["**先备知识：** "+"；".join(lesson["prerequisites"]),""]
        page+=['</section><section id="original"><h2>原始素材</h2>'];md+=["## 原始素材",""]
        for s in lesson["sources"]:
            i=s["item"]; original=asset(i,s["original"]); url=s["url"]
            meta=[v for v in (s["creator"],"P"+s["part"] if s["part"] and s["type"]=="video" else "",
                  timestamp(s["duration"]) if s["duration"] is not None else "",
                  (s["subtitles"] or {}).get("source")) if v]
            page.append(f'<article><h3>{esc(s["title"])}</h3><p>{esc(" · ".join(meta))}</p>')
            md += [f"- {s['title']} · "+" · ".join(meta)]
            if s["description"]:
                page.append('<p>'+esc(s["description"])+'</p>');md.append("  - "+s["description"])
            if url:
                page.append(f'<p><a href="{esc(url)}">B 站原视频</a></p>');md.append(f"  - [B 站原视频]({url})")
            if s["coverage"]:
                page.append('<p>数据限制：'+esc("；".join(s["coverage"]))+'</p>')
            if s["type"]=="video" and original:
                page.append(f'<video id="player-{i}" controls playsinline preload="metadata" src="{web(original)}"></video>')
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
            page.append('</article>')
        md+=["","## 章节提纲",""]
        page.append('</section><nav><b>章节提纲</b><ol>')
        for c in lesson["chapters"]:
            stamp=timestamp(c["start"])
            page.append(f'<li><a href="#{c["id"]}">{esc(c["heading"])}</a> <small>{stamp}</small></li>')
            md.append(f"- {stamp} {c['heading']}：{c['goal']}")
        page.append('</ol></nav><section><h2>逐章笔记</h2>')
        md+=["","## 逐章笔记",""]
        keys=PROFILES[lesson["preset"]]
        for c in lesson["chapters"]:
            n=c["item"]; stamp=timestamp(c["start"])
            start=seek(n,c["start"],stamp+" ▶ 定位") if c["start"] is not None else stamp
            page.append(f'<article id="{c["id"]}"><h3>{esc(c["heading"])}</h3>{start}<p><b>本章目标：</b>{esc(c["goal"])}</p><p>{esc(c["explain"])}</p>')
            page.append('<h4>'+keys[0]+'</h4><ol>'+''.join('<li>'+esc(k)+'</li>' for k in c["points"])+'</ol>')
            md += [f"### {stamp} {c['heading']}","",f"**目标：** {c['goal']}","",c["explain"],""]
            source=lesson["sources"][n-1]["url"]
            if c["start"] is not None and source:
                md += [f"[B 站原片定位 {stamp}]({source}{'&' if '?' in source else '?'}t={int(c['start'])})",""]
            md += [f"{i}. {p}" for i,p in enumerate(c["points"],1)]+[""]
            for field,label in (("pitfall",keys[1]),("check","核对标准"),("exercise",keys[2])):
                if c[field]:
                    page.append(f'<p><b>{label}：</b>{esc(c[field])}</p>');md+=[f"**{label}：** {c[field]}",""]
            if c["answer"]:
                page.append(f'<details class="answer"><summary>查看参考答案</summary><p>{esc(c["answer"])}</p></details>')
                md+=[f"**参考答案：** {c['answer']}",""]
            page.append('<details class="evidence"><summary>原片、同步字幕与截图</summary>')
            for k in c["refs"]:
                j,e=index[k];at=e.get("at",e.get("start")); image=asset(j,e.get("image"))
                if image:
                    page.append(f'<figure><img loading="lazy" src="{web(image)}" alt="真实原片截图"><figcaption>')
                    md.append(f"![{timestamp(at)} 证据截图]({image})")
                page.append(seek(j,at,timestamp(at)+" ▶") if at is not None else "<span>原文</span>")
                if image:
                    page.append('</figcaption></figure>')
                    # Exact frame-to-subtitle association only; no nearest subtitle presented as exact.
                    aligned=[x for x in model["items"][j-1]["evidence"] if x["type"]=="subtitle" and
                             at is not None and x["start"]<=at<x["end"]]
                    if aligned:
                        for x in aligned[:2]:
                            page.append(f'<p class="pair">同刻字幕：{esc(x["text"])}</p>')
                            md.append(f"> {timestamp(at)} 同刻字幕：{x['text']}")
                    elif at is not None:
                        page.append('<p class="pair">该时点没有可对齐字幕。</p>')
                    if e.get("ocr"):
                        page.append(f'<details><summary>OCR（可能有误）</summary><p>{esc(e["ocr"][:600])}</p></details>')
                elif e.get("text"):
                    page.append('<p>'+esc(e["text"])+'</p>');md.append(f"> {timestamp(at)}：{e['text']}")
            page.append('</details></article>');md.append("")
        page.append('</section>')
        if lesson["glossary"]:
            page.append('<section><h2>术语表</h2><dl>')
            md+=["## 术语表",""]
            for g in lesson["glossary"]:
                page.append(f'<dt>{esc(g["term"])}</dt><dd>{esc(g["definition"])}</dd>')
                md.append(f"- **{g['term']}**：{g['definition']}")
            page.append('</dl></section>')
        if lesson["synthesis"]:
            page.append('<section><h2>迁移与复盘</h2><p>'+esc(lesson["synthesis"])+'</p></section>')
            md+=["","## 迁移与复盘",lesson["synthesis"]]
        (out/"lesson.md").write_text("\n".join(md)+"\n",encoding="utf8")
        (out/"lesson.json").write_text(json.dumps(lesson,ensure_ascii=False,indent=2),encoding="utf8")
        (out/"evidence.json").write_text(json.dumps(model,ensure_ascii=False,indent=2),encoding="utf8")
        (out/"lesson.html").write_text(HTML_OPEN+"".join(page)+HTML_END,encoding="utf8")
        from .study_lesson_card import render_card
        render_card(lesson,index,out,cover)
        out.rename(dest)


HTML_OPEN="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file:; media-src 'self' data: file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>刷案簿 · 课程研读</title><style>
*{box-sizing:border-box}body{margin:0;background:#e8effc;color:#21365c;font:17px/1.65 system-ui,sans-serif}
main{max-width:960px;margin:auto;padding:18px 22px 64px}
header{padding:35px 24px;background:#263f92;color:white;border-radius:19px;position:relative;overflow:hidden}
header:before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#263f92 22%,#263f92e0 50%,#263f9230),var(--cover,none) right center/auto 140% no-repeat}
header>*{position:relative}h1{line-height:1.25}header span{background:#ffeac1;padding:5px 11px;color:#283e7f;border-radius:5px}
section,nav{position:relative;margin:18px 0;padding:18px 24px;background:#fff8e9;border-radius:16px;border-left:7px dotted #c2cbed}
article{border-top:1px dashed #d7c9af;padding:14px 0}h2,h3,h4{margin:.35em 0}video{width:100%;margin:5px 0;border-radius:9px;background:#182348}
button{font:inherit;border:0;padding:5px 12px;border-radius:6px;background:#e1eaff;color:#283e90;font-weight:700;cursor:pointer}
a{color:#9b3865}summary{cursor:pointer;color:#384d88}details{padding:8px 0}
img{max-width:100%;display:block;border-radius:8px}figure{margin:14px 0 2px}figcaption{margin:5px 0}
.pair{font-size:.92em;color:#57557e;margin:.3em 0 1em}dt{font-weight:700}pre{white-space:pre-wrap;overflow-wrap:anywhere}
@media(max-width:560px){main{padding:10px}section,nav{padding:14px}header{padding:28px 15px}}
</style><main>"""
HTML_END="""</main><script>
for(const block of document.querySelectorAll('.subs')){
 const tracks=new Map();
 for(const c of JSON.parse(block.textContent)){
  const v=document.getElementById('player-'+c.i);
  if(!v||typeof VTTCue!=='function')continue;
  if(!tracks.has(v))tracks.set(v,v.addTextTrack('subtitles','字幕','zh'));
  tracks.get(v).addCue(new VTTCue(c.s,c.e,c.t.replaceAll('<','‹')));
 }
 for(const track of tracks.values())track.mode='showing';
}
for(const b of document.querySelectorAll('[data-sec]'))b.addEventListener('click',()=>{
 const v=document.getElementById('player-'+b.dataset.unit); if(!v)return;
 const go=()=>{v.currentTime=Number(b.dataset.sec);v.scrollIntoView({block:'center'});};
 if(v.readyState>0)go();else v.addEventListener('loadedmetadata',go,{once:true});
});
</script></html>"""
