"""Editorial pages driven by actual cited evidence, independently of the daily renderer."""
from pathlib import Path


def editorial_image(model, dst, notes, hero, art_path, display_time):
    from PIL import Image, ImageDraw, ImageFont, ImageOps
    by_id = {e["id"]:(i,e) for i,item in enumerate(model["items"],1) for e in item["evidence"]}
    themes = {
        "practical": ("WORKSHOP NOTES", "结果对照", "按图复做", "#403470", "#c2b3f6"),
        "theory": ("CONCEPT ATLAS", "概念图解", "推导与验证", "#153e47", "#9de3ce"),
        "case": ("CASE STUDY", "案例对照", "决策与结果", "#674026", "#f5cc9e"),
    }
    tag, focus, body, ink, accent = themes[model["preset"]]
    paper,white = "#f4f1ed","#fffefa"
    bold=Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc")
    reg=bold.with_name("NotoSansCJK-Regular.ttc")
    def font(size, heavy=False):
        if reg.is_file():
            return ImageFont.truetype(str(bold if heavy else reg),size,index=2)
        return ImageFont.truetype("DejaVuSans.ttf",size)
    def wrap(s,f,width,maxlines):
        out=[]; row=""
        for c in " ".join(s.split()):
            if row and f.getlength(row+c)>width:
                out.append(row);row=""
            row+=c
        if row:out.append(row)
        if len(out)>maxlines:
            out=out[:maxlines];out[-1]=out[-1][:-1]+"…"
        return out
    shown=notes[:6]
    image=Image.new("RGB",(1200,1900+210*len(shown)),paper); draw=ImageDraw.Draw(image)
    def t(x,y,value,size,color=ink,heavy=False):
        draw.text((x,y),value,font=font(size,heavy),fill=color)
    draw.rectangle((0,0,1200,9),fill=ink)
    t(62,41,"刷案簿  /  "+tag,25,ink,True)
    draw.line((62,90,1138,90),fill=ink,width=2)
    for j,line in enumerate(wrap(model["title"],font(64,True),1076,2)):
        t(59,111+j*76,line,64,ink,True)
    y=118+76*len(wrap(model["title"],font(64,True),1076,2))
    t(64,y,model["profile"]["label"]+"  /  画面证据笔记  /  "+model["kind"].upper(),22)
    y+=61
    def pic(key,box):
        i,e=by_id[key]
        with Image.open(dst/art_path(i,e["image"])) as orig:
            thumb=ImageOps.contain(orig.convert("RGB"),(box[2],box[3]))
        draw.rounded_rectangle((box[0],box[1],box[0]+box[2],box[1]+box[3]),radius=10,fill="#22202b")
        image.paste(thumb,(box[0]+(box[2]-thumb.width)//2,box[1]+(box[3]-thumb.height)//2))
    if hero:
        t(64,y,focus,28,ink,True);y+=51
        for k,feat in enumerate(hero[:2]):
            x=62+549*k
            pic(feat["ref"],(x,y,526,296))
            draw.rectangle((x,y+296,x+526,y+348),fill=ink)
            t(x+16,y+306,feat["label"]+"  ·  "+display_time(by_id[feat["ref"]][1]),22,white,True)
        y+=384
    draw.line((62,y,1138,y),fill=ink,width=2);y+=22
    t(62,y,body,34,ink,True)
    t(1008,y+4,f"{len(shown):02} / 记要",22)
    y+=61
    for n,row in enumerate(shown,1):
        draw.rounded_rectangle((62,y+3,125,y+57),radius=8,fill=accent)
        t(76,y+10,f"{n:02}",24,ink,True)
        t(151,y,wrap(row["heading"],font(29,True),935,1)[0],29,ink,True)
        lines=wrap(row["body"],font(26),935,3)
        for j,line in enumerate(lines):
            t(151,y+47+j*35,line,26,"#231f29")
        cite="  /  ".join(dict.fromkeys(display_time(by_id[key][1]) for key in row["refs"][:5]))
        y+=51+35*len(lines)
        t(152,y,cite,18);y+=48
    if len(hero)>2:
        feat=hero[2]; t(62,y,"关键连线 / "+feat["label"],25,ink,True); y+=47
        pic(feat["ref"],(62,y,1076,484));y+=514
    draw.line((62,y,1138,y),fill=ink,width=2)
    t(62,y+20,"真实画面与时间戳 · 截图用于回看，详细步骤及原始证据见 HTML / MD",21)
    image.crop((0,0,1200,y+76)).save(dst/"report.png")
