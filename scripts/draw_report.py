"""Minimal template, deliberately independent of the platform and narrator."""
import html,os,re,unicodedata
from pathlib import Path
from report_core import VERSION

def clean(value,limit=58):
 return ''.join(c for c in str(value) if ord(c) >= 32)[:limit]
def wrap_text(value, width=66):
 # CJK glyphs count double; conservative across browser and Pillow.
 rows=[];line="";used=0
 for char in clean(value,600):
  size=2 if unicodedata.east_asian_width(char) in "FWA" else 1
  if used+size>width:
   rows.append(line);line="";used=0
  line+=char;used+=size
 if line:rows.append(line)
 return rows or [""]

def render(m,out):
 if m.get("schema")!=VERSION:raise ValueError("unknown report schema")
 if out.exists():raise ValueError("choose a new output filename")
 out.parent.mkdir(parents=True,exist_ok=True)
 metrics=m.get("dimensions",[])[:12]; evidence=m.get("agent_evidence",{}); pal=m.get("render",{}).get("palette",{})
 labels=[(clean(x.get("label",""),12),wrap_text(x.get("text",""))) for x in m.get("draft_narrative",[])[:5]]
 note_height=100+sum(54+26*len(rows) for _,rows in labels)
 colors={"paper":"#FFF9EA","navy":"#203050","accent":"#2E54CC","background":"#E8F0FF",**pal}
 def col(k):
  v=colors[k]
  if not re.fullmatch(r"#[0-9A-Fa-f]{6}",v):raise ValueError("invalid color")
  return v
 W,H=880,1130+((len(metrics)+1)//2)*67+note_height
 pieces=[]
 def R(x,y,w,h,c,rad=0):pieces.append(("rect",x,y,w,h,c,rad))
 def T(x,y,t,size=24,c=None):pieces.append(("text",x,y,clean(t,125),size,c or col("navy")))
 R(0,0,W,H,col("background"));R(0,0,W,244,col("accent"))
 T(52,46,"BILIBILI / PERSONAL JOURNAL",19,"#FFFFFF")
 T(50,94,"B 站 "+m["period"]+"报",55,"#FFFFFF")
 T(52,185,m["start"]+"  ·  "+clean(m["coverage"],24),20,"#FFFFFF")
 y=284
 R(46,y,788,note_height,col("paper"),16);T(68,y+26,"本期行为速读",31)
 q=y+80
 for label,rows in labels:
  T(68,q,label,21,col("accent"))
  for j,row in enumerate(rows):
   T(68,q+30+26*j,row,19)
  q+=54+26*len(rows)
 y+=note_height+32
 R(46,y,788,98+((len(metrics)+1)//2)*67,col("paper"),16)
 T(68,y+22,"已核实的维度",32)
 for i,x in enumerate(metrics):
  xx=69+(i%2)*390; yy=y+87+(i//2)*67
  n=x.get("value")
  T(xx,yy,clean(x["label"],17),20)
  T(xx+215,yy,("暂无" if n is None else str(n)+" "+x.get("unit","")),23,col("accent"))
 y+=128+((len(metrics)+1)//2)*67
 R(46,y,788,464,col("paper"),16);T(68,y+24,"平台分区 · 按记录条数",31)
 tags=evidence.get("tags",[])[:5];top=max((v for _,v in tags),default=1)
 for i,(name,num) in enumerate(tags):
  yy=y+92+i*67;T(68,yy,clean(name,10),21)
  R(290,yy+4,400,20,"#E1E8FB",10);R(290,yy+4,round(num/top*400),20,col("accent"),10)
  T(711,yy,str(num)+" 条",20)
 if not tags:T(69,y+94,"暂无可核实的官方标签。",22)
 T(47,H-80,"历史不是逐次播放日志；播放器保存进度不等于实际观看时间。",17)
 T(47,H-49,"只读样本 / 未开启投递",16)
 if out.suffix.lower()==".svg":
  s=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
  for kind,*p in pieces:
   if kind=="rect":
    x,y,w,h,c,r=p;s.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{c}"/>')
   else:
    x,y,value,size,c=p;s.append(f'<text x="{x}" y="{y+size}" fill="{c}" font-size="{size}" font-family="Noto Sans CJK SC, PingFang SC, Microsoft YaHei, sans-serif">{html.escape(value)}</text>')
  s.append("</svg>")
  with out.open("x",encoding="utf-8") as f:f.write("\n".join(s))
 elif out.suffix.lower()==".png":
  try:from PIL import Image,ImageDraw,ImageFont
  except ImportError:raise ValueError("PNG needs Pillow; use SVG without optional dependencies") from None
  paths=[os.environ.get("MEDIA_STEWARD_FONT"),"/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc","/System/Library/Fonts/PingFang.ttc",r"C:\Windows\Fonts\msyh.ttc"]
  font=next((p for p in paths if p and Path(p).is_file()),None)
  if not font:raise ValueError("Chinese font missing; set MEDIA_STEWARD_FONT, or render SVG")
  im=Image.new("RGB",(W,H));d=ImageDraw.Draw(im);fonts={}
  for kind,*p in pieces:
   if kind=="rect":
    x,y,w,h,c,r=p;d.rounded_rectangle((x,y,x+w-1,y+h-1),radius=r,fill=c)
   else:
    x,y,value,size,c=p
    if size not in fonts:fonts[size]=ImageFont.truetype(font,size,index=2 if "NotoSansCJK" in font else 0)
    d.text((x,y),value,font=fonts[size],fill=c,anchor="lt")
  with out.open("xb") as f:im.save(f,format="PNG",optimize=True)
 else:raise ValueError("render only supports .png or .svg")
