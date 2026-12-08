"""Editorial study notes, independent of daily-report art and decoration."""
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from .study import mark
from .study_render import art_path

PAPER="#f3f1e8"; INK="#1f352e"; MID="#485d52"; EDGE="#ccd2c2"; DARK="#152e28"; GOLD="#f1d68c"
FONT=Path("/usr/share/fonts/opentype/noto")


@lru_cache(maxsize=32)
def font(n,b=False):
    p=FONT/("NotoSansCJK-Bold.ttc" if b else "NotoSansCJK-Regular.ttc")
    return ImageFont.truetype(str(p),n,index=2) if p.is_file() else ImageFont.truetype("DejaVuSans.ttf",n)


def lines(s,f,width,max_lines=30):
    out=[];line=""
    for c in " ".join(s.split()):
        if line and f.getlength(line+c)>width:
            out.append(line);line=""
        line+=c
    if line:out.append(line)
    if len(out)>max_lines:out=out[:max_lines-1]+[out[max_lines-1][:-1]+"…"]
    return out


def render_card(lesson,index,dest):
    width=1200
    chapters=lesson["chapters"][:12]
    canvas=Image.new("RGB",(width,2200+730*len(chapters)),PAPER);d=ImageDraw.Draw(canvas)
    def t(x,y,s,n=25,color=INK,b=False):d.text((x,y),s,font=font(n,b),fill=color,anchor="lt")
    def body(x,y,s,n,w,limit=12,color=MID):
        for j,row in enumerate(lines(s,font(n),w,limit)):t(x,y+j*(n+12),row,n,color)
        return len(lines(s,font(n),w,limit))*(n+12)
    def show(path,box,fill=False):
        x,y,w,h=box
        with Image.open(path) as art:
            im=(ImageOps.fit if fill else ImageOps.contain)(art.convert("RGB"),(w,h))
        canvas.paste(im,(x+(w-im.width)//2,y+(h-im.height)//2))
    d.rectangle((0,0,1200,447),fill=DARK)
    for x in range(740,1200,24):d.line((x,0,x,447),fill="#254139")
    for y in range(0,448,24):d.line((740,y,1199,y),fill="#254139")
    d.line((62,66,1138,66),fill="#7c9383",width=2)
    t(62,32,"刷案簿   /   STUDY FIELDNOTES",23,GOLD,True)
    t(62,106,"研读笔记",31,GOLD,True)
    title=lines(lesson["title"],font(60,True),690,3)
    for j,row in enumerate(title):t(59,169+j*73,row,60,"#f9f8ee",True)
    t(64,396,f"{len(lesson['chapters']):02} 章     /     {len(lesson['glossary']):02} 个术语",23,"#d7e5d7")
    official=dest/"item-01"/"source-cover.jpg"
    if official.is_file():
        show(official,(776,147,362,211));t(783,371,"原视频封面",20,"#d7e5d7")
    d.rectangle((62,476,1138,479),fill=INK)
    t(62,499,"核心结论",35,INK,True)
    y=562
    y+=body(64,y,lesson["summary"],28,1057,10)
    y+=35
    for no,c in enumerate(chapters,1):
        d.line((62,y,1138,y),fill=EDGE,width=2)
        t(62,y+18,f"{no:02}",62,INK,True)
        stamp="原文" if c["start"] is None else mark(c["start"]).split(".")[0]
        t(65,y+101,stamp,18,MID,True)
        heading=lines(c["heading"],font(35,True),910,2)
        for j,row in enumerate(heading):t(206,y+29+j*43,row,35,INK,True)
        sy=y+36+len(heading)*43+14
        visual=[]
        for rid in c["refs"]:
            n,e=index[rid];path=art_path(n,e.get("image"))
            if path and (dest/path).is_file():visual.append((dest/path,e))
        if len(visual)>=2:
            # Comparison sequences get their own full-width row rather than miniature repeated thumbnails.
            y2=sy+body(207,sy,c["explain"],25,920,8)+10
            for j,(p,e) in enumerate(visual[:3]):
                x=207+j*312
                d.rectangle((x,y2,x+296,y2+162),fill=DARK)
                show(p,(x,y2,296,162))
                t(x,y2+172,mark(e["at"]).split(".")[0] if type(e.get("at")) in (int,float) else "原文图",18,MID)
            sy=y2+212
        elif visual:
            p,e=visual[0]
            tx=207 if no%2==1 else 621
            px=809 if no%2==1 else 207
            tw=556 if no%2==1 else 493
            d.rectangle((px,sy,px+322,sy+182),fill=DARK)
            show(p,(px,sy,322,182))
            t(px,sy+192,"原片证据  /  "+(mark(e["at"]).split(".")[0] if type(e.get("at")) in (int,float) else "原图"),18,MID)
            sy+=max(229,body(tx,sy,c["explain"],25,tw,9))
        else:
            sy+=body(207,sy,c["explain"],25,920,8)
        if c["check"]:
            d.rectangle((208,sy+8,222,sy+34),fill=GOLD)
            sy+=12+body(236,sy+7,"自测  "+c["check"],23,889,3,INK)
        y=sy+30
    if lesson.get("discussion"):
        d.rectangle((62,y+5,1138,y+10),fill=INK)
        t(64,y+29,"评论区延伸 / 别把替代方案当成原片步骤",28,INK,True)
        y+=85
        for note in lesson["discussion"][:3]:
            t(66,y,note["heading"],24,INK,True)
            y+=38
            y+=body(66,y,note["body"],23,1060,6)+20
    if lesson["glossary"]:
        d.line((62,y,1138,y),fill=EDGE,width=2)
        t(63,y+16,"概念索引",30,INK,True)
        y+=62
        for g in lesson["glossary"][:6]:
            t(64,y,g["term"],22,INK,True)
            y+=32
            y+=body(64,y,g["definition"],23,1064,2)+11
    d.line((62,y+17,1138,y+17),fill=INK,width=2)
    t(63,y+35,"刷案簿 / 原片、证据定位及完整练习见互动课件",20,MID)
    canvas.crop((0,0,width,y+84)).save(dest/"lesson.png",optimize=True)
