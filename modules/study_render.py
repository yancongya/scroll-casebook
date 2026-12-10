"""Same evidence for PNG, Markdown and searchable offline HTML."""
from html import escape
from pathlib import Path
import re
from .study import mark, safe_text, ROOT

INK="#21365c"; MUTED="#52678a"; PINK="#a83969"; BLUE="#2b54bd"; PAPER="#fff8e9"; SKY="#e8effc"
ASSET=re.compile(r"(?:video\.(?:mp4|mov|mkv|webm)|captions\.(?:vtt|srt)|(?:frame|adaptive-shot)-\d{3}\.jpg|article\.txt|article-\d{3}\.png)\Z")

def art_path(index,name):
    if isinstance(name,str) and ASSET.fullmatch(name):return f"item-{index:02}/{name}"
    return ""

def display_time(e):
    at=e.get("start",e.get("at"))
    return mark(at).split(".")[0] if type(at) in (float,int) else "正文"

def defaults(item):
    # Deterministic, source-faithful extracts until an Agent supplies cited copy.
    rows=[r for r in item["evidence"] if r["type"] in ("subtitle","article")]
    if not rows:return []
    slots=sorted(set([0,len(rows)//3,2*len(rows)//3,len(rows)-1]))
    return [{"heading":"证据摘录","body":rows[i]["text"],"refs":[rows[i]["id"]]} for i in slots]

def model_notes(model,notes):
    ids={e["id"] for item in model["items"] for e in item["evidence"]}
    if notes is None:return None
    rows=notes.get("notes") if isinstance(notes,dict) else None
    if not isinstance(rows,list) or not 1<=len(rows)<=40:raise ValueError("notes must contain 1–40 cited entries")
    clean=[]
    for r in rows:
        if not isinstance(r,dict):raise ValueError("invalid note")
        refs=r.get("refs")
        if not isinstance(refs,list) or not 1<=len(refs)<=8 or not all(isinstance(k,str) and k in ids for k in refs):
            raise ValueError("unknown evidence reference")
        name=safe_text(r.get("heading"),80).strip(); body=safe_text(r.get("body"),1500).strip()
        if not name or not body:raise ValueError("note heading/body required")
        clean.append({"heading":name,"body":body,"refs":refs})
    return clean

def md(v):
    return re.sub(r"([\\`*_{}\[\]<>#!|])",r"\\\1",str(v)).strip()

def output(model,dst,notes=None):
    clean=model_notes(model,notes)
    hero=[]
    if clean is not None and "hero" in notes:
        raw=notes["hero"]
        frames={e["id"] for i in model["items"] for e in i["evidence"] if e["type"] in ("frame","figure")}
        if not isinstance(raw,list) or not 2<=len(raw)<=3:
            raise ValueError("hero must contain two or three visual references")
        for v in raw:
            if not isinstance(v,dict) or not isinstance(v.get("ref"),str) or v["ref"] not in frames:
                raise ValueError("hero references must be frames or figures")
            label=safe_text(v.get("label"),22).strip()
            if not label or any(x["ref"]==v["ref"] for x in hero):
                raise ValueError("hero labels and distinct references required")
            hero.append({"label":label,"ref":v["ref"]})
    notes=clean if clean is not None else [r for item in model["items"] for r in defaults(item)]
    notes=notes[:40]
    mode="带证据的研读笔记" if clean is not None else "证据摘录 · 尚未写入 Agent 总结"
    ids={e["id"]:(i,e) for i,item in enumerate(model["items"],1) for e in item["evidence"]}
    method=model["profile"]["label"]
    txt=[f"# {md(model['title'])}","",f"{md(method)} · {mode}",""]
    h=[f"<h1>{escape(model['title'])}</h1><p>{escape(method)} · {mode}</p>",
       "<nav><input id=q type=search placeholder='搜索字幕、OCR 或正文' aria-label='搜索证据'></nav>"]
    if hero:
        txt+=["## 画面证据",""]
        h.append('<section class="compare"><h2>画面证据</h2>')
        for feat in hero:
            i,e=ids[feat["ref"]]
            path=art_path(i,e["image"]); label=feat["label"]; stamp=display_time(e)
            txt.extend([f"![{md(label)} · {stamp}]({path})",""])
            h.append(f'<figure><a href="#{escape(feat["ref"])}"><img src="{path}" alt="{escape(label)}"></a>'
                     f'<figcaption>{escape(label)} · {stamp}</figcaption></figure>')
        h.append('</section>')
    if notes:
        txt+=["## 课程笔记",""]
        h.append("<section><h2>课程笔记</h2>")
        for note in notes:
            cite=[]
            for k in note["refs"]:
                i,e=ids[k]; cite.append((k,f"第 {i} 项 / {display_time(e)}"))
            txt+=["### "+md(note["heading"]),md(note["body"]),
                  "来源："+"；".join(f"{s}（{k}）" for k,s in cite),""]
            links=" ".join(f'<a href="#{escape(k,quote=True)}">{escape(s)}</a>' for k,s in cite)
            h.append(f"<article><h3>{escape(note['heading'])}</h3><p>{escape(note['body'])}</p><small>{links}</small></article>")
        h.append("</section>")
    for i,item in enumerate(model["items"],1):
        label=f"{i:02} · {item['title']}"+(f" · P{item['part']}" if item["type"]=="video" else "")
        txt+=["## "+md(label),""]
        h.append(f'<section id="unit-{i}"><h2>{escape(label)}</h2>')
        if item.get("coverage"):
            missing="；".join(item["coverage"])
            txt+=["覆盖限制："+md(missing),""]
            h.append(f"<p>{escape(missing)}</p>")
        asset=art_path(i,item.get("original"))
        if item["type"]=="video" and asset:
            h.append(f'<video id="player-{i}" controls preload="metadata" src="{asset}"></video>')
            txt.append(f"[本地视频]({asset})")
            s=item.get("subtitles") or {}
            if (cap:=art_path(i,s.get("srt"))):txt.append(f"[SRT 字幕]({cap})")
            if (cap:=art_path(i,s.get("vtt"))):txt.append(f"[VTT 字幕]({cap})")
        if item["type"]=="article":
            for picture in item.get("pictures",[]):
                if u:=art_path(i,picture):
                    h.append(f'<img class="article-image" src="{u}" alt="图文原图">')
                    txt.append(f"![图文原图]({u})")
        h.append("<details open><summary>关键帧、字幕和原文</summary>")
        for e in item["evidence"]:
            eid=e["id"]; stamp=display_time(e)
            content=e.get("text") or e.get("ocr") or ""
            u=art_path(i,e.get("image"))
            if u:txt.append(f"- [{stamp} "+("图文插图" if e["type"]=="figure" else "关键帧")+f"]({u}) · {eid}")
            htmlimg=f'<a href="{u}"><img loading="lazy" src="{u}" alt="关键帧 {stamp}"></a>' if u else ""
            sec=e.get("at",e.get("start"))
            timing=(f' data-sub-player="player-{i}" data-start="{e["start"]}" data-end="{e["end"]}"' if e["type"]=="subtitle" else "")
            jump=f'<button type="button" data-player="player-{i}" data-time="{sec}">{stamp}</button>' if type(sec) in (int,float) else stamp
            h.append(f'<div class="evidence" id="{escape(eid,quote=True)}"{timing}>{jump}{htmlimg}<p>{escape(content)}</p></div>')
        h.append("</details></section>")
        txt.append("")
    page='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; media-src 'self' file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>刷案簿 · 研读</title><style>
*{box-sizing:border-box}body{margin:0;background:#e8effc;color:#21365c;font:17px/1.6 system-ui,sans-serif}main{max-width:1020px;margin:auto;padding:25px}h1,h2,h3,p{margin:.45em 0}
nav{position:sticky;top:0;background:#e8effc;padding:10px 0}input,button{font:inherit;padding:4px 10px}input{width:100%;border:1px solid #abc0ed;border-radius:9px}
section,article{background:#fff8e9;border-radius:16px;padding:16px;margin:15px 0}article{border:1px solid #eaddc3}a{color:#993765}button{background:#e4ecff;border:0;border-radius:7px;color:#294891;cursor:pointer}
.evidence{border-top:1px solid #e7dabc;padding:9px;margin:8px 0}.evidence:target{background:#f7dce9}.evidence img{display:block;max-width:min(460px,100%);object-fit:contain;margin:10px 0}
.evidence p,article p{white-space:pre-wrap}summary{cursor:pointer}video,.article-image{max-width:100%}
.compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.compare h2{grid-column:1/-1}.compare figure{margin:0}.compare figure:nth-of-type(3){grid-column:1/-1}.compare img{display:block;width:100%;border-radius:10px}.compare figcaption{padding:6px;color:#403470}@media(max-width:610px){.compare{grid-template-columns:1fr}}
</style><main>'''+ "".join(h)+'''</main><script>
const rows=Array.from(document.querySelectorAll('.evidence'));
const q=document.getElementById('q');
if(typeof VTTCue==="function"){const tracks=new Map();for(const row of rows){const id=row.dataset.subPlayer;if(!id)continue;const v=document.getElementById(id);if(!v)continue;if(!tracks.has(id))tracks.set(id,v.addTextTrack("subtitles","字幕"));tracks.get(id).addCue(new VTTCue(Number(row.dataset.start),Number(row.dataset.end),row.querySelector("p").textContent.replaceAll("<","‹")));}for(const track of tracks.values())track.mode="showing";}

q.addEventListener('input',()=>{const s=q.value.trim().toLowerCase();for(const r of rows)r.hidden=!!s&&!r.textContent.toLowerCase().includes(s)});
for(const b of document.querySelectorAll('[data-player]'))b.addEventListener('click',()=>{const v=document.getElementById(b.dataset.player);if(v){v.currentTime=Number(b.dataset.time);v.scrollIntoView({block:'nearest'});}});
for(const a of document.querySelectorAll('article a,.compare a'))a.addEventListener('click',()=>{const e=document.getElementById(a.hash.slice(1));if(e){q.value='';q.dispatchEvent(new Event('input'));e.closest('details').open=true;}});
</script></html>'''
    (dst/"report.md").write_text("\n".join(txt)+"\n",encoding="utf8")
    (dst/"report.html").write_text(page,encoding="utf8")
    raster(model,dst,notes,mode)
    if hero:
        from .study_editorial import editorial_image
        editorial_image(model,dst,notes,hero,art_path,display_time)

def raster(model,dst,notes,mode):
    from PIL import Image,ImageDraw,ImageFont,ImageOps
    w=1100
    def font(size,bold=False):
        p=Path("/usr/share/fonts/opentype/noto")/("NotoSansCJK-"+("Bold" if bold else "Regular")+".ttc")
        if not p.is_file():p=Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
        return ImageFont.truetype(str(p),size,index=2 if p.suffix==".ttc" else 0)
    regular=font(25); big=font(48,True); medium=font(32,True); small=font(21)
    frames=[(i,e) for i,item in enumerate(model["items"],1) for e in item["evidence"] if e["type"] in {"frame","figure"}][:12]
    def lines(s,f,width,count):
        out=[];line=""
        for c in " ".join(s.split()):
            if line and f.getlength(line+c)>width and c not in "，。；：！？、》）」":
                out.append(line);line=""
            line+=c
        if line:out.append(line)
        if len(out)>count:out=out[:count];out[-1]=out[-1][:-1]+"…"
        return out
    shown=notes[:8]
    image=Image.new("RGB",(w,520+151*len(shown)+310*((len(frames)+2)//3)),SKY);d=ImageDraw.Draw(image)
    d.rounded_rectangle((42,35,1058,332),radius=24,fill="#294fbe")
    art=ROOT/"assets/bili-ticket-cover.png"
    if art.is_file():
        with Image.open(art) as src:
            panel=ImageOps.fit(src.convert("RGB"),(340,287),centering=(.86,.48))
        image.paste(panel,(707,40))
        d.rectangle((55,40,709,326),fill="#294fbe")
    d.text((83,66),"刷案簿 / VIDEO STUDY",font=small,fill="#ffcfeb")
    for i,line in enumerate(lines(model["title"],big,605,2)):d.text((82,119+i*58),line,font=big,fill="white")
    d.text((83,264),model["profile"]["label"]+" · "+mode,font=small,fill="#ffecf7")
    y=365
    refs={e["id"]:(i,e) for i,item in enumerate(model["items"],1) for e in item["evidence"]}
    for note in shown:
        d.rounded_rectangle((55,y,1046,y+132),radius=13,fill=PAPER)
        d.text((85,y+8),lines(note["heading"],medium,840,1)[0],font=medium,fill=PINK)
        for i,line in enumerate(lines(note["body"],regular,911,2)):d.text((86,y+48+29*i),line,font=regular,fill=INK)
        citation=" / ".join(f"#{refs[k][0]:02} {display_time(refs[k][1])}" for k in note["refs"][:4])
        d.text((88,y+108),citation,font=font(15),fill=MUTED)
        y+=151
    if frames:
        kind="图文插图" if all(f["type"]=="figure" for _,f in frames) else "画面总览"
        d.text((58,y+3),kind+" · 原尺寸图另存",font=medium,fill=BLUE)
        y+=64
    for k,(i,e) in enumerate(frames):
        x=54+(k%3)*337; top=y+(k//3)*310
        d.rounded_rectangle((x,top,x+315,top+270),radius=12,fill=PAPER)
        with Image.open(dst/art_path(i,e["image"])) as src:
            thumb=ImageOps.contain(src.convert("RGB"),(285,216))
        image.paste(thumb,(x+15+(285-thumb.width)//2,top+13+(216-thumb.height)//2))
        d.text((x+19,top+224),f"{i:02} / {display_time(e)}   {e['id'].split('-')[-1]}",font=small,fill=INK)
    foot=y+310*((len(frames)+2)//3)+9
    d.line((54,foot,1043,foot),fill="#b2c2ed",width=2)
    d.text((55,foot+17),"刷案簿 · 私人研读包  /  完整内容与证据索引见 HTML、MD",font=small,fill=MUTED)
    image.crop((0,0,w,min(foot+57,image.height))).save(dst/"report.png")
    if frames:
        # Separate global contact sheet for scanning, with timestamps and no summary text.
        top=y+12
        image.crop((45,top,1050,min(y+310*((len(frames)+2)//3),image.height))).save(dst/"contact-sheet.png")
