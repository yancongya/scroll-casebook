"""Editorial study notes, independent of daily-report art and decoration."""
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from .study import mark
from .study_render import art_path
from .study_blocks import COLOR, INLINE, plain, synopsis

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
    canvas=Image.new("RGB",(width,2600+1120*len(chapters)),PAPER);d=ImageDraw.Draw(canvas)
    def t(x,y,s,n=25,color=INK,b=False):d.text((x,y),s,font=font(n,b),fill=color,anchor="lt")
    def body(x,y,s,n,w,limit=12,color=MID):
        ft=font(n)
        spans=INLINE.split(s)
        chars=[]
        for i,span in enumerate(spans):
            for ch in span:chars.append((" " if ch.isspace() else ch,i%2))
        compact=[]
        for item in chars:
            if item[0]!=" " or (compact and compact[-1][0]!=" "):compact.append(item)
        rows=[];row=[];width=0
        for ch,em in compact:
            advance=ft.getlength(ch)
            if row and width+advance>w:
                rows.append(row);row=[];width=0
            row.append((ch,em));width+=advance
        if row:rows.append(row)
        if len(rows)>limit:rows=rows[:limit];rows[-1]=rows[-1][:-2]+[("…",0)]
        for j,row in enumerate(rows):
            yy=y+j*(n+12);xx=x;k=0
            while k<len(row):
                end=k+1
                while end<len(row) and row[end][1]==row[k][1]:end+=1
                part="".join(ch for ch,_ in row[k:end]); advance=ft.getlength(part)
                if row[k][1]:
                    d.rounded_rectangle((xx,yy+1,xx+advance,yy+n+7),radius=3,fill="#f5e2a0")
                t(xx,yy,part,n,INK if row[k][1] else color)
                xx+=advance;k=end
        return len(rows)*(n+12)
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
        lead=c["explain"]
        visual=[]
        for rid in c["refs"]:
            n,e=index[rid];path=art_path(n,e.get("image"))
            if path and (dest/path).is_file():visual.append((dest/path,e))
        if len(visual)>=2:
            # Comparison sequences get their own full-width row rather than miniature repeated thumbnails.
            y2=sy+body(207,sy,lead,25,920,8)+10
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
            sy+=max(229,body(tx,sy,lead,25,tw,9))
        else:
            sy+=body(207,sy,lead,25,920,8)
        if c["blocks"]:
            tones={"blue":("#e3edf7","#24597b"),"green":("#e2f0df","#2c6443"),
                   "amber":("#faeed4","#7a4e18"),"violet":("#ebe3f4","#634885")}
            for b in c["blocks"]:
                fill,ink=tones[COLOR[b["type"]]]
                if b["type"]=="comparison":
                    items=b["choices"]; half=454
                    d.rectangle((207,sy+3,1138,sy+35),fill=fill)
                    t(219,sy+7,b["label"],18,ink,True);sy+=41
                    table=0
                    for j,o in enumerate(items[:2]):
                        x=207+j*(half+22)
                        h=62+30*len(lines(plain(o["body"]),font(20),half-29,5))
                        d.rounded_rectangle((x,sy,x+half,sy+h),radius=7,fill=fill)
                        t(x+13,sy+12,plain(o["name"]),20,ink,True)
                        table=max(table,h)
                        body(x+13,sy+41,plain(o["body"]),20,half-29,5,INK)
                    sy+=table+8
                    continue
                v=synopsis(b)
                line_count=len(lines(plain(v),font(21),718,4))
                box_h=max(52,16+line_count*33)
                d.rounded_rectangle((207,sy,1138,sy+box_h),radius=8,fill=fill)
                d.rectangle((207,sy,214,sy+box_h),fill=ink)
                t(225,sy+12,b["label"],20,ink,True)
                body(390,sy+11,v,21,718,4,INK)
                sy+=box_h+8
        if c["check"] and not any(b["type"]=="check" for b in c["blocks"]):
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
