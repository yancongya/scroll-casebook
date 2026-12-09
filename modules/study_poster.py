"""Designed export, not a rasterized chapter list or a duplicate of the WebUI."""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from .study import mark, safe_text
from .study_blocks import plain
from .study_render import art_path

LAV="#ded5ff"; VIOLET="#6146c4"; INK="#18172a"; PAPER="#f5f3fc"; MUTED="#514d65"; LIME="#d6ef85"; LINE="#d9d1e9"
REG=Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc")


def font(size,b=False):
    p=REG.with_name("NotoSansCJK-Bold.ttc") if b else REG
    return ImageFont.truetype(str(p),size,index=2) if p.exists() else ImageFont.truetype("DejaVuSans.ttf",size)


def short_lines(s,f,w,cap):
    rows=[];row=""
    for ch in " ".join(plain(s).split()):
        if row and f.getlength(row+ch)>w:
            rows.append(row);row=""
        row+=ch
    if row:rows.append(row)
    if len(rows)>cap:rows=rows[:cap-1]+[rows[cap-1][:-1]+"…"]
    return rows


def normalize_poster(spec,lesson,lookup):
    if not isinstance(spec,dict):
        raise ValueError("poster must be an object")
    chapter_ids={c["id"] for c in lesson["chapters"]}
    def msg(x,n):
        v=safe_text(x,n+1).strip()
        if not v or len(v)>n:raise ValueError("poster text missing or too long")
        return v
    def seq(key,cap):
        v=spec.get(key,[])
        if not isinstance(v,list) or len(v)>cap or any(not isinstance(x,dict) for x in v):
            raise ValueError(f"invalid poster {key}")
        return v
    def photo(v):
        ref=v["ref"]
        if ref not in lookup or lookup[ref][1]["type"] not in ("frame","figure"):
            raise ValueError("poster photo must reference raw evidence")
        crop=v.get("crop")
        if crop is not None:
            if (not isinstance(crop,list) or len(crop)!=4 or not all(type(i) in (int,float) and math.isfinite(i) and 0<=i<=1 for i in crop)
                or not (crop[0]<crop[2] and crop[1]<crop[3])):
                raise ValueError("poster photo crop must be normalized")
        return {"ref":ref,"label":msg(v["label"],30),"crop":crop}
    steps=[]
    for v in seq("steps",3):
        if v["chapter"] not in chapter_ids:
            raise ValueError("poster step must reference a chapter")
        steps.append({"chapter":v["chapter"],"title":msg(v["title"],20),"body":msg(v["body"],64)})
    alt=[{"name":msg(v["name"],18),"body":msg(v["body"],54)} for v in seq("alternatives",2)]
    return {"headline":msg(spec["headline"],42),"dek":msg(spec["dek"],84),
            "frames":[photo(v) for v in seq("frames",3)],"steps":steps,"alternatives":alt,
            "check":msg(spec["check"],90) if spec.get("check") else None,
            "proof":photo(spec["proof"]) if "proof" in spec else None}


def fallback(lesson,lookup):
    frames=[]
    for ref,(i,e) in lookup.items():
        if e["type"] in ("frame","figure") and e.get("image"):
            frames.append({"ref":ref,"label":"原片" if e["type"]=="frame" else "原图","crop":None})
    return {"headline":lesson["title"],"dek":lesson["summary"],"frames":frames[:3],
            "steps":[{"chapter":c["id"],"title":c["heading"],"body":c["goal"]} for c in lesson["chapters"][:3]],"alternatives":[],
            "check":next((c["check"] for c in lesson["chapters"] if c["check"]),None),"proof":None}


def render_poster(lesson,lookup,dest):
    p=lesson.get("poster") or fallback(lesson,lookup)
    chapter={c["id"]:c for c in lesson["chapters"]}
    W=1240
    im=Image.new("RGB",(W,2180),PAPER);d=ImageDraw.Draw(im)
    def t(x,y,s,size,col=INK,b=False,anchor="lt"):d.text((x,y),s,font=font(size,b),fill=col,anchor=anchor)
    def para(x,y,s,z,width,cap,col=MUTED):
        rows=short_lines(s,font(z),width,cap)
        for i,r in enumerate(rows):t(x,y+i*(z+11),r,z,col)
        return (z+11)*len(rows)
    def rr(x,y,w,h,r,fill):d.rounded_rectangle((x,y,x+w,y+h),radius=r,fill=fill)
    def photo(spec,x,y,w,h,fill=False):
        i,e=lookup[spec["ref"]];asset=art_path(i,e.get("image"))
        if not asset or not (dest/asset).is_file():return
        with Image.open(dest/asset) as raw:
            shot=raw.convert("RGB")
            if spec.get("crop"):
                a,b,c,d0=spec["crop"]
                shot=shot.crop(tuple(round(j*k) for j,k in zip((a,b,c,d0),(shot.width,shot.height,shot.width,shot.height))))
            shot=(ImageOps.fit if fill else ImageOps.contain)(shot,(w,h),Image.Resampling.LANCZOS)
        mask=Image.new("L",shot.size,0)
        ImageDraw.Draw(mask).rounded_rectangle((0,0,shot.width-1,shot.height-1),radius=9,fill=255)
        im.paste(shot,(x+(w-shot.width)//2,y+(h-shot.height)//2),mask)
    def stamp(ref):
        at=lookup[ref][1].get("at")
        return mark(at).split(".")[0][3:] if at is not None else "原图"
    title=short_lines(p["headline"],font(68,True),1122,2)
    dek_top=max(206,105+82*len(title)+11)
    banner=max(355,dek_top+37*len(short_lines(p["dek"],font(26),1115,3))+15)
    d.rectangle((0,0,W,banner),fill=INK)
    for x in range(690,1241,32):d.line((x,0,x-140,banner),fill="#302b49",width=1)
    t(57,40,"刷案簿  /  STUDY FIELDNOTES",22,LAV,True)
    t(1182,43,"图解速查",19,"#f6f1ff",True,anchor="rt")
    d.line((57,82,1182,82),fill="#65568d",width=2)
    y=105
    for i,v in enumerate(title):t(56,y+i*82,v,68,"#fff9ff",True)
    para(58,dek_top,p["dek"],26,1115,3,"#ece3ff")
    y=banner+34
    frames=p["frames"]
    if frames:
        t(56,y,"01   画面证据",32,INK,True)
        y+=54; n=len(frames);w=(1128-14*(n-1))//n;h=246 if n>1 else 340
        for j,s in enumerate(frames):
            x=56+(w+14)*j
            rr(x,y,w,h,12,INK)
            photo(s,x,y,w,h,fill=bool(s.get("crop")))
            rr(x+10,y+10,88,33,12,INK)
            t(x+53,y+27,stamp(s["ref"]),19,"white",True,"mm")
            t(x+1,y+h+9,s["label"],21,VIOLET,True)
        y+=h+65
    if p["steps"]:
        d.line((56,y,1183,y),fill=LINE,width=2); y+=24
        t(56,y,"02   复做路径",32,INK,True);y+=54
        width=364
        for j,s in enumerate(p["steps"]):
            x=56+j*382; c=chapter[s["chapter"]]; ts=mark(c["start"]).split(".")[0][3:] if c["start"] is not None else "原文"
            rr(x,y,width,173,10,"#e9e3fa")
            t(x+14,y+15,f"{j+1:02}  /  {ts}",20,VIOLET,True)
            for k,row in enumerate(short_lines(s["title"],font(27,True),width-28,1)):t(x+13,y+50+k*37,row,27,INK,True)
            para(x+14,y+90,s["body"],22,width-26,3,INK)
        y+=200
    if p["proof"] or p["check"]:
        t(56,y,"03   核对要点",32,INK,True);y+=51
        if p["proof"]:
            proof=p["proof"];rr(56,y,675,295,9,INK);photo(proof,56,y,675,295)
            rr(728,y,455,295,11,"#e6dfff")
            t(752,y+26,"关键证据  /  "+stamp(proof["ref"]),21,VIOLET,True)
            para(752,y+64,proof["label"],30,390,2,INK)
            if p["check"]:
                rr(751,y+151,95,30,8,LIME);t(760,y+158,"怎么验",17,INK,True)
                para(751,y+192,p["check"],21,402,4,INK)
            y+=327
        else:
            rr(56,y,1127,104,10,"#e5edcc")
            para(74,y+17,p["check"],24,1088,2,INK);y+=133
    if p["alternatives"]:
        d.line((56,y,1183,y),fill=LINE,width=2);y+=24
        t(56,y,"拓展选择",25,VIOLET,True);t(184,y+5,"评论区思路，非原片操作",18,MUTED);y+=46
        for i,a in enumerate(p["alternatives"]):
            x=56+572*i
            rr(x,y,552,112,8,"#ece7f8")
            t(x+14,y+11,a["name"],22,VIOLET,True)
            para(x+14,y+43,a["body"],21,523,2,INK)
        y+=135
    d.line((56,y,1183,y),fill=LINE,width=2)
    t(56,y+21,"刷案簿 / 完整讲解、术语、评论和时间跳转留在研读台",20,MUTED)
    im.crop((0,0,W,y+76)).save(dest/"lesson.png",optimize=True)
