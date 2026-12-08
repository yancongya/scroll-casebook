"""Long-image companion, intentionally in the daily scrapbook visual language."""
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from .study import mark
from .study_render import art_path

PAPER="#fdf3dc"; INK="#1d3768"; MID="#566589"; EDGE="#eddbb8"; BLUE="#304dbc"; PINK="#a73968"
FONT=Path("/usr/share/fonts/opentype/noto")


@lru_cache(maxsize=32)
def font(n,b=False):
    path=FONT/("NotoSansCJK-Bold.ttc" if b else "NotoSansCJK-Regular.ttc")
    return ImageFont.truetype(str(path),n,index=2) if path.is_file() else ImageFont.truetype("DejaVuSans.ttf",n)


def lines(s,f,width,max_lines=40):
    out=[]; line=""
    for c in " ".join(s.split()):
        if line and f.getlength(line+c)>width:
            out.append(line);line=""
        line+=c
    if line:out.append(line)
    if len(out)>max_lines:out=out[:max_lines-1]+[out[max_lines-1][:-1]+"…"]
    return out


def render_card(lesson,index,dest,cover):
    width=1120
    chapters=lesson["chapters"]
    chunks=[(n,c) for n,c in enumerate(chapters,1)][:12]
    img=Image.new("RGB",(width,1700+720*len(chunks)),"#ebeef8");d=ImageDraw.Draw(img)
    def txt(x,y,s,n=25,fill=INK,b=False):d.text((x,y),s,font=font(n,b),fill=fill,anchor="lt")
    def para(x,y,s,n,span,count=8):
        l=lines(s,font(n),span,count)
        for j,v in enumerate(l):txt(x,y+j*(n+10),v,n,MID)
        return len(l)*(n+10)
    def paper(y,h):
        d.rounded_rectangle((56,y,1064,y+h),radius=24,fill=PAPER,outline=EDGE,width=2)
        for yy in range(y+28,y+h-24,40):d.ellipse((48,yy,66,yy+18),fill="#ebeef8",outline="#d3daed")
    def chip(x,y,s,c="#f7d9e8"):
        w=font(21,True).getlength(s)+30
        d.rounded_rectangle((x,y,x+w,y+37),radius=10,fill=c)
        txt(x+15,y+6,s,21,INK,True)
    d.rounded_rectangle((55,36,1065,382),radius=27,fill=BLUE)
    if cover:
        with Image.open(cover) as art:
            tile=ImageOps.fit(art.convert("RGB"),(1010,346),centering=(.5,.57))
            mask=Image.new("L",tile.size);ImageDraw.Draw(mask).rounded_rectangle((0,0,1009,345),radius=27,fill=255)
            img.paste(tile,(55,36),mask)
    chip(87,69,"刷案簿 / 研读手账","#ffebbc")
    for i,v in enumerate(lines(lesson["title"],font(58,True),621,2)):txt(86,136+i*75,v,58,"white",True)
    scopes={"single":"单视频","series":"系列","article":"图文","course":"课程"}
    txt(89,311,f"{scopes[lesson['scope']]} · {len(chapters)} 章 · {len(lesson['glossary'])} 个术语",24,"#ffffff")
    y=410; summary_h=105+36*len(lines(lesson["summary"],font(26),918,8))
    paper(y,summary_h);chip(89,y+23,"Agent 研读总结");para(90,y+78,lesson["summary"],26,918,8);y+=summary_h+22
    for number,c in chunks:
        still=None
        for r in c["refs"]:
            i,e=index[r];key=art_path(i,e.get("image"))
            if key and (dest/key).is_file():
                still=(e,key);break
        word_width=610 if still else 918
        body=lines(c["explain"],font(25),word_width,12)
        verifies=lines("验收 / "+c["check"],font(21),word_width,3) if c["check"] else []
        h=max(191,147+len(body)*35+len(verifies)*27)
        if still:h=max(h,256)
        paper(y,h)
        stamp=mark(c["start"]).split(".")[0][3:] if c["start"] is not None else "原文"
        chip(90,y+18,f"{number:02} · {stamp}","#e3ebff")
        txt(90,y+67,lines(c["heading"],font(32,True),word_width,1)[0],32,INK,True)
        end=para(90,y+115,c["explain"],25,word_width,12)
        for j,v in enumerate(verifies):txt(90,y+121+end+j*27,v,21,PINK,True)
        if still:
            with Image.open(dest/still[1]) as art:
                pic=ImageOps.contain(art.convert("RGB"),(308,167))
            img.paste(pic,(716+(308-pic.width)//2,y+53+(167-pic.height)//2))
            txt(721,y+225,"原片证据  /  "+str(still[0]["id"]),16,MID)
        y+=h+21
    if lesson["glossary"]:
        terms="  ·  ".join(g["term"] for g in lesson["glossary"][:8])
        paper(y,157);chip(90,y+15,"这期术语");para(92,y+66,terms,25,914,2);y+=177
    d.line((65,y+8,1053,y+8),fill="#bbc8e3",width=2)
    txt(66,y+29,"刷案簿 · 课程讲义、原片定位、参考答案见 HTML / Markdown",20,MID)
    img.crop((0,0,width,y+77)).save(dest/"lesson.png")
