"""Mobile-first long image: the whole lesson as one tall page, not a stretched screenshot."""
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from .study import mark
from .study_blocks import catalog
from .study_render import art_path
from .study_visuals import badge

W=1080
MARGIN=64
TEXT=W-MARGIN*2
PAPER="#fcfbf8";INK="#282521";MUTED="#68635c";RULE="#dfd9cf";STRONG="#20201c"
BODY="#3e3a35";ACCENT="#39547c";BAND="#21365c";SOFT="#f1ede3"
TONE={"blue":"#39547c","green":"#5f7346","amber":"#a8752f","violet":"#6146c4"}
REG=Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc")
MARK=re.compile(r"\[\[([^\[\]\r\n]{1,55})\]\]")
CLOSERS="，。；：！？、》）」』%"
LABELS=(("pitfall","容易踩的坑"),("check","核对标准"),("exercise","动手练习"))


def font(size,bold=False):
    p=REG.with_name("NotoSansCJK-Bold.ttc") if bold else REG
    return ImageFont.truetype(str(p),size,index=2) if p.exists() else ImageFont.truetype("DejaVuSans.ttf",size)


def segments(s):
    out=[];pos=0
    for m in MARK.finditer(s):
        if m.start()>pos:out.append((s[pos:m.start()],False))
        out.append((m.group(1),True));pos=m.end()
    if pos<len(s):out.append((s[pos:],False))
    return out


def wrap(s,f,width):
    """Keep English terms together when they fit, while allowing Chinese character wrap."""
    lines=[[]];used=0
    for text,marked in segments(" ".join(str(s).split())):
        for token in re.findall(r"[A-Za-z0-9]+(?:[._/-][A-Za-z0-9]+)*|.",text):
            token_width=sum(f.getlength(ch) for ch in token)
            for group in [token] if token_width<=width else list(token):
                w=sum(f.getlength(ch) for ch in group)
                if used+w>width and lines[-1] and group[0] not in CLOSERS:
                    lines.append([]);used=0
                if not used and group==" ":continue
                lines[-1].extend((ch,marked) for ch in group);used+=w
    return [l for l in lines if l]


def plain_lines(s,f,width):
    return ["".join(ch for ch,_ in line) for line in wrap(s,f,width)]


class Canvas:
    def __init__(self,height):
        self.im=Image.new("RGB",(W,height),PAPER)
        self.d=ImageDraw.Draw(self.im)
        self.y=MARGIN

    def ensure(self,extra=0):
        need=self.y+extra+MARGIN
        if need<=self.im.height:
            return
        enlarged=Image.new("RGB",(W,max(need,self.im.height+1800)),PAPER)
        enlarged.paste(self.im,(0,0))
        self.im=enlarged
        self.d=ImageDraw.Draw(enlarged)

    def rich(self,s,f,size,color=BODY,marked=ACCENT,width=TEXT,x=MARGIN):
        step=int(size*1.78)
        for line in wrap(s,f,width):
            self.ensure(step)
            cx=x;run="";flag=None
            for ch,marked_flag in line+[("",None)]:
                if flag is None or marked_flag==flag:
                    run+=ch;flag=marked_flag if flag is None else flag
                    continue
                self.d.text((cx,self.y),run,font=f,fill=marked if flag else color)
                cx+=f.getlength(run);run=ch;flag=marked_flag
            self.y+=step
        return self.y

    def gap(self,px):
        self.y+=px
        self.ensure(145)

    def rule(self,color=RULE,width=2):
        self.ensure(width)
        self.d.line((MARGIN,self.y,W-MARGIN,self.y),fill=color,width=width)
        self.y+=width

    def label(self,text,color=ACCENT,size=26):
        self.ensure(int(size*1.9))
        self.d.text((MARGIN,self.y),text,font=font(size,True),fill=color)
        self.y+=int(size*1.9)

    def photo(self,path,height):
        if not path.is_file():
            return
        with Image.open(path) as raw:
            shot=ImageOps.contain(raw.convert("RGB"),(TEXT,height))
        box=Image.new("RGB",(TEXT,shot.height+0),PAPER)
        box.paste(shot,((TEXT-shot.width)//2,0))
        mask=Image.new("L",box.size,0)
        ImageDraw.Draw(mask).rounded_rectangle((0,0,box.width-1,box.height-1),radius=10,fill=255)
        self.ensure(box.height)
        self.im.paste(box,(MARGIN,self.y),mask)
        self.y+=box.height

    def crop(self,path):
        self.ensure()
        self.im.crop((0,0,W,self.y+MARGIN)).save(path,optimize=True)


def stamp(seconds):
    return mark(seconds).split(".")[0][3:] if seconds is not None else "原文"


def draw_blocks(c,blocks):
    table=catalog()
    for b in blocks:
        spec=table[b["type"]]
        c.label(b["label"],TONE[spec["tone"]],25)
        if spec["shape"]=="sequence":
            for i,v in enumerate(b["items"],1):
                c.rich(f"{i}. {v}",font(27),27)
        elif spec["shape"]=="choices":
            for v in b["choices"]:
                c.rich(f"· {v['name']}：{v['body']}",font(27),27)
        else:
            c.rich(b["body"],font(27),27)
        c.gap(12)


def render_long(lesson,index,dest):
    dest=Path(dest)
    extra=sum(len(ch.get("visuals",[])) for ch in lesson["chapters"])
    c=Canvas(2600+900*len(lesson["chapters"])+extra*570)
    c.d.rectangle((0,0,W,14),fill=BAND)
    c.d.text((MARGIN,c.y),"刷案簿  /  研读长图",font=font(24,True),fill=ACCENT)
    c.y+=46
    for line in plain_lines(lesson["title"],font(56,True),TEXT):
        c.d.text((MARGIN,c.y),line,font=font(56,True),fill=STRONG)
        c.y+=74
    c.gap(6)
    meta=" · ".join(x for x in (next((s["creator"] for s in lesson["sources"] if s["creator"]),""),
                               f"{len(lesson['chapters'])} 节") if x)
    c.d.text((MARGIN,c.y),meta,font=font(24),fill=MUTED)
    c.y+=52
    c.rule(BAND,3)
    c.gap(26)
    c.label("摘要",BAND,30)
    for j,paragraph in enumerate(lesson["summary"].split("\n\n")):
        if j:c.gap(9)
        c.rich(paragraph,font(29),29)
    if lesson["prerequisites"]:
        c.gap(10)
        c.rich("先备知识："+"；".join(lesson["prerequisites"]),font(25),25,MUTED)
    c.gap(22)
    c.rule()
    for number,ch in enumerate(lesson["chapters"],1):
        c.gap(26)
        c.d.rounded_rectangle((MARGIN,c.y,MARGIN+62,c.y+44),radius=9,fill=BAND)
        c.d.text((MARGIN+31,c.y+22),f"{number:02}",font=font(24,True),fill="#ffffff",anchor="mm")
        c.d.text((MARGIN+78,c.y+6),ch["heading"],font=font(36,True),fill=STRONG)
        c.y+=58
        section=stamp(ch["start"])
        if ch["start"] is not None and len(lesson["sources"])>1:
            part=lesson["sources"][ch["item"]-1]["part"]
            section=(f"P{part}" if part else f"第 {ch['item']} 段")+" · "+section
        c.d.text((MARGIN,c.y),section if lesson.get("presentation")=="narrative" else f"{section} · {ch['goal']}",font=font(24),fill=MUTED)
        c.y+=46
        paragraphs=ch["explain"].split("\n\n") if lesson.get("presentation")=="narrative" else [ch["explain"]]
        for j,paragraph in enumerate(paragraphs):
            if j:c.gap(10)
            c.rich(paragraph,font(29),29)
        if ch["illustration"]:
            i,e=index[ch["illustration"]]
            asset=art_path(i,e.get("image"))
            if asset:
                c.gap(14)
                c.photo(dest/asset,460)
                c.gap(8)
                cap=ch["illustration_caption"] or "原片截图"
                when=stamp(e.get("at"))
                label=cap if e.get("at") is None or cap.endswith(when) else f"{cap} · {when}"
                c.d.text((MARGIN,c.y),label,font=font(22),fill=MUTED)
                c.y+=40
        for visual in ch.get("visuals",[]):
            c.gap(10)
            c.photo(dest/visual["image"],420)
            c.rich(badge(visual)+" · "+visual["caption"],font(22),22,MUTED)
        if ch["blocks"]:
            c.gap(8)
            draw_blocks(c,ch["blocks"])
        elif ch["points"]:
            if lesson.get("presentation")!="narrative":c.label("要点",ACCENT,25)
            for i,p in enumerate(ch["points"],1):
                c.rich(f"{i}. {p}",font(27),27)
            c.gap(12)
        for field,label in LABELS:
            if ch[field]:
                c.gap(4)
                c.label(label,MUTED,23)
                c.rich(ch[field],font(26),26)
        if ch["answer"]:
            c.gap(4)
            c.label("参考答案",MUTED,23)
            c.rich(ch["answer"],font(26),26,MUTED)
        c.gap(18)
        c.rule()
    if lesson["glossary"]:
        c.gap(26)
        c.label("术语表",BAND,30)
        for g in lesson["glossary"]:
            c.rich(g["term"],font(27,True),27,STRONG)
            c.rich(g["definition"],font(26),26)
            c.gap(8)
        c.rule()
    if lesson["synthesis"]:
        c.gap(26)
        c.label("迁移与复盘",BAND,30)
        c.rich(lesson["synthesis"],font(29),29)
        c.gap(22)
        c.rule()
    c.gap(20)
    c.d.text((MARGIN,c.y),"刷案簿 · 完整讲解、证据截图与时间跳转见研读台 HTML",font=font(22),fill=MUTED)
    c.y+=40
    c.crop(dest/"lesson-long.png")
