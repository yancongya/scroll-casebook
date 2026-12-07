"""Chart-first Bilibili scrapbook. Pure SVG, with optional Pillow PNG."""
import base64, datetime as dt, html, io, math, os, re, unicodedata
from pathlib import Path
from report_core import VERSION

WIDTH=1080
PAL={"bg":"#EAF1FF","navy":"#172946","ink":"#253657","muted":"#536580","blue":"#2454CB",
     "pink":"#AF3568","mint":"#067664","purple":"#6947A7","edge":"#D4E0F6","empty":"#CCD6E7",
     "paper":"#FFFCF5","peach":"#FDE4ED","ice":"#E5F0FF","lemon":"#FFF0B9","white":"#FFFFFF"}

def tidy(s):
    return ' '.join(''.join(c for c in str(s) if unicodedata.category(c) not in {"Cc","Cf","Cs"}).split())

def wrap(s, size, space):
    def width(c):
        return size*(1.03 if unicodedata.east_asian_width(c) in "WFA" else .62)
    out=[]; buf=""; used=0
    for c in tidy(s):
        w=width(c)
        if used+w>space and buf and c not in "，。；：！？、)]）】》」％%":
            out.append(buf.strip()); buf=""; used=0
        buf+=c; used+=w
    if buf.strip(): out.append(buf.strip())
    return out or [""]

def fit(s, size, space):
    words=wrap(s,size,space-18)
    return words[0]+("…" if len(words)>1 else "")

class Scene:
    def __init__(self): self.nodes=[]
    def rect(self,x,y,w,h,fill,rad=0): self.nodes.append(("rect",(x,y,w,h,fill,rad)))
    def text(self,x,y,s,size,color,bold=False,anchor="l"):
        self.nodes.append(("text",(x,y,tidy(s),size,color,bold,anchor)))
    def line(self,x,y,x2,y2,color,width=1): self.nodes.append(("line",(x,y,x2,y2,color,width)))
    def circle(self,x,y,r,color): self.nodes.append(("circle",(x,y,r,color)))
    def portrait(self,x,y,avatar):
        if avatar is not None: self.nodes.append(("avatar",(x,y,avatar)))

def model_scene(m,avatar=None):
    if m.get("schema")!=VERSION or "charts" not in m: raise ValueError("rebuild the snapshot with report before using scrapbook")
    e=m["agent_evidence"]; chart=m["charts"]; dims=m["dimensions"]; period=m["period"]
    p=PAL.copy()
    for token,color in m.get("render",{}).get("palette",{}).items():
        k={"background":"bg","accent":"blue","green":"mint","lavender":"purple"}.get(token,token)
        if k in p and re.fullmatch(r"#[0-9a-fA-F]{6}",color): p[k]=color
    s=Scene(); R=s.rect; T=s.text; L=s.line; C=s.circle
    start=dt.date.fromisoformat(m["start"]); end=dt.date.fromisoformat(m["end_exclusive"])-dt.timedelta(days=1)
    sample=e["sample"]; count=e["count"]; repeat=e["repeat"]; peak=e["peak_two_hours"]
    copy={x["label"]:x["text"] for x in m.get("draft_narrative",[])}
    accents=[p["pink"],p["blue"],p["purple"],p["mint"]]
    def textblock(x,y,text,sz,space,color=None,step=None,bold=False):
        step=step or sz+13
        for line in wrap(text,sz,space):
            T(x,y,line,sz,color or p["ink"],bold)
            y+=step
        return y
    def card(x,y,w,h,code,title,strap,accent):
        R(x+4,y+7,w,h,p["edge"],23); R(x,y,w,h,p["paper"],23)
        R(x+26,y+23,48,32,accent,9); T(x+50,y+27,code,17,p["white"],True,"m")
        T(x+86,y+20,title,29,p["navy"],True)
        T(x+28,y+68,strap,18,p["muted"])
    def division(x,x2,y):
        for a in range(x,x2,13): L(a,y,min(a+5,x2),y,p["edge"],2)
    # Background added once the layout is measured.
    R(0,0,WIDTH,378,p["navy"])
    for i in range(26):
        for j in range(8):
            C(600+i*18,37+j*23,1,"#334D78")
    R(46,39,257,41,p["blue"],10);T(65,50,"BILIBILI  /  VIEWING NOTES",17,p["white"],True)
    T(46,101,"我的 B 站手账",67,p["white"],True)
    period_labels={"日":"每日速读","周":"每周复盘","月":"月度回顾","季":"季度回顾","年":"年度回顾"}
    T(48,191,period_labels[period],30,"#D4E4FF",True)
    T(51,246,f"{start:%Y.%m.%d} — {end:%Y.%m.%d}",26,p["white"],True)
    R(51,306,184,40,p["peach"],11)
    T(143,316,"完整覆盖" if chart["full_window_verified"] else "样本回放 · 部分覆盖",17,p["pink"],True,"m")
    sample_line=(
      f"记录范围 {dt.datetime.fromisoformat(sample['start']):%m/%d %H:%M} 至 {dt.datetime.fromisoformat(sample['end']):%m/%d %H:%M}"
      if sample["start"] else "样本内未取得历史记录")
    T(255,316,sample_line,19,"#D4E4FF")
    # Portrait badge and a separate decorative TV icon; no video covers by default.
    if avatar:
        C(942,109,59,p["peach"]);s.portrait(893,60,avatar)
    else:
        C(942,109,59,p["peach"]);R(908,85,68,48,p["pink"],10)
        L(926,81,938,70,p["pink"],4);L(938,70,950,81,p["pink"],4)
        L(923,106,930,111,p["white"],3);L(950,111,957,106,p["white"],3)
    R(745,205,285,102,"#274064",18);T(765,217,"样本速览",18,"#C2D7FB")
    T(767,245,str(count),42,p["white"],True); T(883,260,"条观看历史",21,"#D4E4FF")
    # Compact opening recap, not the whole analysis wall.
    title_focus=[]
    for group in e["date_focus"]:
        terms=" / ".join(k for k,_ in group["keywords"])
        if terms: title_focus.append(f"{group.get('label',group['day'])} {terms}")
        elif group["examples"]: title_focus.append(f"{group.get('label',group['day'])} 「{group['examples'][0]}」")
    top=e["category_leaders"]
    op=e["operations"]
    focus_line="；".join(title_focus) or "本期未取得足够的标题样本组成时间线。"
    lead=(f"{sample['days']} 天留下 {count} 条历史，涉及 {repeat['distinct_videos']} 个有 ID 的视频。"
          if count else "本期没有可复盘的历史样本。")
    if peak:
        lead+=f"最密集的一段出现在 {peak['day'][5:].replace('-','/')} {peak['hour']:02d}:00–{peak['hour']+2:02d}:00（{peak['count']} 条）"
        lead+="，有并列。" if peak["ties"]>1 else "。"
    if top["names"]:
        lead+=f"平台分区{'并列靠前的有' if top['ties']>1 else '最多的是'}「{top['names'][0]}」。"
    if op["queue_net_change"] is None:
        lead+=" 收藏和待看没有可比操作基线。"
    else:
        lead+=f" 待看净变化 {op['queue_net_change']:+d} 条。"
    y=411
    h=119+len(wrap(lead,23,920))*36+len(wrap(focus_line,21,920))*33
    card(46,y,988,h,"01","本期先看这里","开篇复盘  /  从记录到行为",p["pink"])
    yy=textblock(74,y+104,lead,23,920,step=36)
    division(75,1001,yy+3)
    textblock(74,yy+18,focus_line,21,920,p["blue"],33,True)
    y+=h+34
    # The right card reports the time-of-day histogram over received history,
    # while the left shows chronological coverage of the requested period.
    def bars(x,y,w,entries,accent):
        left=x+31; width=w-62; topy=y+118; bot=y+270
        peak_val=max((v[1] or 0 for v in entries),default=0)
        for f in (0,.33,.66,1):
            yy=round(topy+(bot-topy)*f); L(left,yy,left+width,yy,p["edge"])
        dx=width/max(1,len(entries))
        for j,(key,n,state) in enumerate(entries):
            xx=left+(j+.5)*dx
            if n is None:
                if state=="future": C(round(xx),bot-3,2,p["edge"])
                else: L(round(xx-5),bot-5,round(xx+5),bot-5,p["muted"],2)
            elif n==0: C(round(xx),bot-3,3,accent)
            else:
                bh=max(4,round(n/max(1,peak_val)*139))
                W=max(8,min(36,int(dx*.65)))
                R(round(xx-W/2),bot-bh,W,bh,accent if n==peak_val else (p["peach"] if accent==p["pink"] else "#8EACF4"),4)
                if len(entries)<=7 or n==peak_val:
                    T(round(xx),bot-bh-26,str(n),16,p["ink"],True,"m")
            T(round(xx),bot+13,key,13 if len(entries)>9 else 16,p["muted"],False,"m")
    card(46,y,483,339,"02","周期记录节奏",f"按{chart['unit']}  /  所见记录条数",p["blue"])
    card(551,y,483,339,"03","24 小时活跃节律","跨日期合计  /  每两小时一柱",p["pink"])
    bars(46,y,483,[(b["label"],b["count"],b["state"]) for b in chart["timeline"]],p["blue"])
    bars(551,y,483,[(f"{i*2:02d}",n,"unknown") for i,n in enumerate(chart["hours"])],p["pink"])
    T(74,y+303,"短横：无样本  ·  彩点：确认 0  ·  灰点：未到",15,p["muted"])
    T(579,y+303,"柱高是记录条数，不是持续在线时间。",15,p["muted"])
    y+=373
    # Balanced category and title evidence; count captions use different wording.
    cats=e.get("tags",[])[:5]
    keys=e.get("keyword_details",[])[:5]
    h=128+max(len(cats),len(keys),2)*52
    card(46,y,483,h,"04","平台分区",f"{e['top_tags_labelled']} / {count} 条带平台分区",p["purple"])
    card(551,y,483,h,"05","标题关键词","标题命中数 / 涉及独立视频数",p["mint"])
    for i,(name,n) in enumerate(cats):
        topy=y+106+i*52;T(74,topy,fit(name,19,250),19,p["ink"],True);T(498,topy,str(n)+" 条",18,p["purple"],True,"r")
        R(74,topy+30,423,6,p["edge"],3);R(74,topy+30,max(3,round(423*n/cats[0][1])),6,p["purple"],3)
    for i,k in enumerate(keys):
        topy=y+106+i*52;T(579,topy,fit(k["name"],19,230),19,p["ink"],True)
        T(1002,topy,f"{k['records']} 条 / {k['videos']} 部",18,p["mint"],True,"r")
        R(579,topy+30,423,6,p["edge"],3);R(579,topy+30,max(3,round(423*k["records"]/keys[0]["records"])),6,p["mint"],3)
    if not cats: T(74,y+112,"暂无可核实的平台分区。",19,p["muted"])
    if not keys: T(579,y+112,"暂无已配置标题词命中。",19,p["muted"])
    y+=h+34
    ups=e["top_creators"][:5]; videos=e.get("video_leaders",[])[:3]
    far=e["farthest_saved_progress"]; sec=far.get("seconds")
    h=150+max(len(ups),len(videos)+1,2)*49
    card(46,y,483,h,"06","常看 UP 主",f"{e['creator_count']} 位 UP 主  /  按历史条数",p["pink"])
    card(551,y,483,h,"07","最常出现的视频","同一视频的历史留痕，不是播放次数",p["blue"])
    for j,(name,n) in enumerate(ups):
        yy=y+110+j*49
        R(74,yy,39,29,p["peach"],8); rank=1+sum(val>n for _,val in ups);T(94,yy+2,str(rank),17,p["pink"],True,"m")
        T(126,yy,fit(name,19,295),19,p["ink"])
        T(498,yy,str(n)+" 条",19,p["pink"],True,"r")
    if not ups:T(74,y+114,"暂无 UP 主数据。",19,p["muted"])
    for j,v in enumerate(videos):
        yy=y+110+j*49
        T(579,yy,fit(v["title"],18,343),18,p["ink"])
        T(1002,yy,str(v["records"])+" 条",18,p["blue"],True,"r")
    if not videos:T(579,y+111,"有 ID 的样本未见重复，不排重看第一。",18,p["muted"])
    progress=(f"{sec//60} 分 {sec%60:02d} 秒" if sec is not None else "暂无")
    z=y+h-90 if videos else y+168
    R(579,z,423,77,p["ice"],10)
    T(591,z+9,"最远保存进度",17,p["muted"])
    T(990,z+8,progress,21,p["blue"],True,"r")
    T(591,z+45,"播放器保存位点，不是累计实看时间。",15,p["muted"])
    if far.get("title") and not videos:
        T(581,z+99,fit("来自："+far["title"],18,418),18,p["ink"])
    y+=h+34
    h=113+math.ceil(len(dims[:12])/3)*76
    card(46,y,988,h,"08","已核实的指标","保留配置中的原有维度  /  缺失记为暂无",p["blue"])
    for i,z in enumerate(dims[:12]):
        x=74+(i%3)*309; yy=y+103+(i//3)*76
        R(x,yy,291,65,p["ice"],10)
        T(x+12,yy+8,fit(z["label"],16,268),16,p["muted"])
        value=z["value"];T(x+12,yy+29,"暂无" if value is None else f"{value} {z['unit']}",21,p["navy"],True)
    y+=h+34
    rows=[(label,copy[label]) for label in ("看了什么","做了什么","活跃时段","主要分区","关键词") if label in copy]
    heights=[max(52,32*len(wrap(t,21,758))+17) for _,t in rows]
    h=119+sum(heights)
    card(46,y,988,h,"09","完整行为复盘","把标题线索、可验证操作和分区来源分开",p["pink"])
    yy=y+107
    for i,((label,t),rh) in enumerate(zip(rows,heights)):
        color=accents[i%len(accents)];R(75,yy,129,33,p["peach"] if i%2==0 else p["ice"],8)
        T(139,yy+5,label,17,color,True,"m")
        textblock(225,yy,t,21,758,step=32)
        yy+=rh
    y+=h+40
    foot=wrap(m["coverage"],17,924)
    for i,line in enumerate(foot):T(49,y+i*26,line,17,p["muted"])
    y+=26*len(foot)+9
    T(49,y,"只读报告  /  仅本次生成  /  未邮件投递",17,p["muted"])
    T(1030,y,"MEDIA STEWARD  /  BILIBILI",15,p["blue"],True,"r")
    height=y+65
    bg=[("rect",(0,0,WIDTH,height,p["bg"],0))]
    for yy in range(397,height-40,24):
        bg.extend(("circle",(20+i*24,yy,1,"#CFDDF5")) for i in range(44))
    s.nodes=bg+s.nodes
    return s,height

def avatar_bytes(path):
    if path is None:return None
    data=Path(path).read_bytes()
    if len(data)>2_000_000:raise ValueError("avatar exceeds 2 MB")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):return ("image/png",data)
    if data.startswith(b"\xff\xd8\xff"):return ("image/jpeg",data)
    raise ValueError("avatar must be local PNG or JPEG")

def render_scrapbook(model,out,avatar=None):
    if out.exists():raise ValueError("choose a new output filename")
    portrait=avatar_bytes(avatar)
    s,h=model_scene(model,portrait)
    out.parent.mkdir(parents=True,exist_ok=True)
    if out.suffix.lower()==".svg":
        lines=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{h}" viewBox="0 0 {WIDTH} {h}">']
        if portrait:lines.append('<defs><clipPath id="avat"><circle cx="942" cy="109" r="49"/></clipPath></defs>')
        for k,a in s.nodes:
            if k=="rect":
                x,y,w,hh,c,r=a;lines.append(f'<rect x="{x}" y="{y}" width="{w}" height="{hh}" rx="{r}" fill="{c}"/>')
            elif k=="circle":
                x,y,r,c=a;lines.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>')
            elif k=="line":
                x,y,x2,y2,c,w=a;lines.append(f'<path d="M{x} {y} L{x2} {y2}" stroke="{c}" stroke-width="{w}"/>')
            elif k=="text":
                x,y,t,sz,c,b,anc=a;anchor={"l":"start","r":"end","m":"middle"}[anc]
                lines.append(f'<text x="{x}" y="{y+round(sz*.92)}" text-anchor="{anchor}" fill="{c}" font-size="{sz}" font-weight="{700 if b else 400}" font-family="Noto Sans CJK SC, PingFang SC, Microsoft YaHei, sans-serif">{html.escape(t)}</text>')
            else:
                x,y,(mime,raw)=a; encoded=base64.b64encode(raw).decode()
                lines.append(f'<image x="{x}" y="{y}" width="98" height="98" preserveAspectRatio="xMidYMid slice" clip-path="url(#avat)" href="data:{mime};base64,{encoded}"/>')
        with out.open("x",encoding="utf-8") as f:f.write("\n".join(lines+["</svg>"]))
    elif out.suffix.lower()==".png":
        try:from PIL import Image, ImageDraw, ImageFont,ImageOps
        except ImportError:raise ValueError("PNG needs Pillow; use SVG instead") from None
        img=Image.new("RGB",(WIDTH,h));d=ImageDraw.Draw(img)
        font_root=Path("/usr/share/fonts/opentype/noto")
        fonts={}
        for k,a in s.nodes:
            if k=="rect":
                x,y,w,hh,c,r=a;d.rounded_rectangle((x,y,x+w-1,y+hh-1),r,fill=c)
            elif k=="circle":
                x,y,r,c=a;d.ellipse((x-r,y-r,x+r,y+r),fill=c)
            elif k=="line":
                x,y,x2,y2,c,w=a;d.line((x,y,x2,y2),fill=c,width=w)
            elif k=="text":
                x,y,t,sz,c,b,anc=a
                if (sz,b) not in fonts:
                    fp=os.environ.get("MEDIA_STEWARD_FONT") or str(font_root/("NotoSansCJK-Bold.ttc" if b else "NotoSansCJK-Regular.ttc"))
                    fonts[(sz,b)]=ImageFont.truetype(fp,sz,index=2 if "NotoSansCJK" in fp else 0)
                d.text((x,y),t,font=fonts[(sz,b)],fill=c,anchor=anc+"t")
            else:
                x,y,(_,raw)=a
                with Image.open(io.BytesIO(raw)) as source:
                    if source.width*source.height>9_000_000:raise ValueError("local avatar dimensions are too large")
                    profile=ImageOps.fit(source.convert("RGB"),(98,98),method=Image.Resampling.LANCZOS)
                mask=Image.new("L",(98,98));ImageDraw.Draw(mask).ellipse((0,0,97,97),fill=255)
                img.paste(profile,(x,y),mask)
        with out.open("xb") as f:img.save(f,format="PNG",optimize=True)
    else:raise ValueError("render only supports .png or .svg")
