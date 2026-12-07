"""Hand-drawn TV mascot scenes anchored to editorial panels."""
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageDraw

NAVY="#254279"; BLUE="#5C9DF3"; ICE="#DCEEFF"; WHITE="#FFFEF2"; PINK="#F591B9"; GOLD="#FFD45D"; YELLOW="#FFF2AA"; PEACH="#FBCB94"; TEAL="#7FCBC4"; VIOLET="#AD9EE8"

@lru_cache(maxsize=16)
def scene(kind):
    if kind in {"map","tape","orbit","pocket","scroll","desk"}:
        asset=Path(__file__).resolve().parents[1]/"assets"/(f"live-{kind}.png" if kind in {"scroll","desk"} else f"panel-{kind}.png")
        if asset.is_file():
            with Image.open(asset) as local:
                if local.width*local.height<=4_000_000:return local.convert("RGBA")
    x=Image.new("RGBA",(260,220)); d=ImageDraw.Draw(x)
    def p(points,fill,edge=None,w=4):d.polygon(points,fill,edge,width=w)
    def e(b,fill,edge=None,w=4):d.ellipse(b,fill,edge,w)
    def r(b,z,fill,edge=None,w=4):d.rounded_rectangle(b,z,fill,edge,w)
    def l(points,fill,w=4):d.line(points,fill,w,joint="curve")
    def star(cx,cy,s,col):
        p([(cx,cy-s),(cx+4,cy-4),(cx+s,cy),(cx+4,cy+4),(cx,cy+s),(cx-4,cy+4),(cx-s,cy),(cx-4,cy-4)],col)
    if kind=="tape":
        e((19,17,229,211),YELLOW)
        for j in range(3):
            d.arc((8+j*13,29+j*13,244-j*13,204-j*13),145,292,NAVY,4)
        for i in range(6):l([(26+i*38,189),(26+i*38,202)],PINK,5)
    if kind=="map":
        for j in range(3):
            for i in range(4):
                r((10+i*31,118+j*29,37+i*31,143+j*29),5,[TEAL,ICE,GOLD,PINK][(i+2*j)%4],WHITE,2)
        route=[(23,188),(55,188),(55,158),(85,158),(85,130),(118,130),(150,111)]
        l(route,WHITE,9);l(route,NAVY,4)
        p([(144,107),(159,105),(151,119)],NAVY)
    if kind=="orbit":
        d.arc((15,15,244,202),192,360,BLUE,8);d.arc((13,30,230,211),0,159,VIOLET,8)
        d.arc((31,26,233,192),0,359,ICE,4)
        for q in ((42,51),(191,169),(205,51),(66,183)):star(*q,13,PINK)
    # Body and face stay recognizable across all scenes.
    ox,oy=(46,14) if kind!="map" else (85,1)
    def shift(b):return (b[0]+ox,b[1]+oy,b[2]+ox,b[3]+oy)
    def sp(b,fill,edge=None,w=4):p([(i+ox,j+oy) for i,j in b],fill,edge,w)
    def sl(b,fill,w=4):l([(i+ox,j+oy) for i,j in b],fill,w)
    def sr(b,rad,fill,edge=None,w=4):r(shift(b),rad,fill,edge,w)
    def se(b,fill,edge=None,w=4):e(shift(b),fill,edge,w)
    # Offset legs, scarf tail and arms.
    sr((44,127,108,180),18,PEACH,NAVY,5)
    if kind=="map":
        sr((39,154,58,188),8,GOLD,NAVY,5); sr((94,148,128,169),9,GOLD,NAVY,5)
    else:
        sr((46,160,69,185),9,GOLD,NAVY,5);sr((91,157,115,179),7,GOLD,NAVY,5)
    sp([(65,126),(104,126),(121,148),(97,143),(75,150)],PINK,NAVY,4)
    sl([(47,137),(26,153),(17,147)],NAVY,17)
    sl([(47,137),(27,152),(17,147)],WHITE,8)
    hand=[(108,136),(132,128),(143,105)] if kind in ("map","tape") else [(108,137),(136,153),(146,146)]
    sl(hand,NAVY,17);sl(hand,WHITE,8)
    # Cover-inspired aqua casing, dual antennae, pink cheek marks.
    sl([(60,47),(50,24),(39,17)],NAVY,16);sl([(60,47),(50,24),(39,17)],WHITE,7)
    sl([(91,45),(106,21),(119,17)],NAVY,16);sl([(91,45),(106,21),(119,17)],WHITE,7)
    sr((14,47,141,135),26,BLUE,NAVY,6)
    sr((21,53,133,126),22,ICE,None)
    sr((26,57,124,121),19,WHITE,NAVY,5)
    sr((115,66,124,109),5,ICE,None)
    d.arc(shift((22,51,128,119)),200,289,WHITE,6)
    if kind=="pocket":
        for i in (54,90):se((i-4,78,i+4,92),NAVY)
        se((69,91,79,104),NAVY)
    else:
        sl([(45,85),(53,77),(61,85)],NAVY,6)
        sl([(82,86),(90,78),(98,85)],NAVY,6)
        d.arc(shift((66,87,83,108)),0,180,NAVY,5)
    for i in (44,103):se((i-8,92,i+8,101),PINK)
    star(25,74,15,GOLD);star(216,35,17,PINK);star(211,132,10,BLUE)
    # Props, partly in front of the body for depth.
    if kind=="tape":
        e((165,98,244,177),WHITE,NAVY,6);e((176,109,233,166),ICE,BLUE,4)
        l([(204,118),(204,138),(219,145)],NAVY,5);r((195,89,214,104),4,GOLD,NAVY,4)
    if kind=="pocket":
        p([(18,140),(227,137),(231,202),(27,215)],TEAL,NAVY,5)
        p([(42,118),(104,118),(108,146),(42,144)],YELLOW,NAVY,3)
        p([(119,113),(188,110),(198,146),(123,147)],WHITE,NAVY,3)
        l([(131,129),(142,139),(161,119)],BLUE,5)
        d.arc((35,159,215,202),10,174,WHITE,4)
        star(209,185,10,GOLD)
    if kind=="peek":
        r((35,159,215,190),11,ICE,NAVY,5)
        for i in (45,176):r((i,144,i+22,177),9,WHITE,NAVY,4)
    return x

def paste(raster,kind,xy,w,opacity=1,clip=None,angle=0):
    src=scene(kind)
    if angle:src=src.rotate(angle,expand=True,resample=Image.Resampling.BICUBIC)
    art=src.resize((w,round(src.height*w/src.width)),Image.Resampling.LANCZOS)
    a,b=xy
    if clip:
        box=(max(0,clip[0]-a),max(0,clip[1]-b),min(art.width,clip[2]-a),min(art.height,clip[3]-b))
        if box[0]>=box[2] or box[1]>=box[3]:return
        art=art.crop(box); a+=box[0];b+=box[1]
    mask=art.getchannel("A")
    if opacity!=1:mask=mask.point(lambda n:round(n*opacity))
    raster.paste(art,(a,b),mask)
