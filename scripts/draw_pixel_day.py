"""Pixel scrapbook edition: original sprites, readable Chinese, evidence-led charts."""
from datetime import datetime
import io,os,re
from pathlib import Path
from bili_daily_charts import category_slices,run_segments
from draw_scrapbook import avatar_bytes,tidy

W=1100
PAPER="#FFF9E8"; NAVY="#233365"; DEEP="#192850"; BLUE="#3757C9"; INK="#263359"
MUTED="#586389"; SKY="#DDF1F9"; CYAN="#BDE8F3"; PINK="#F6A1BE"; GREEN="#A9D394"; YELLOW="#FFE182"
CREAM="#FFFDF2"; LIME="#ECF5D5"; COLD="#E6EDF9"; LILAC="#F0E6F8"; RED="#AA3970"
SPRITES={
 "star":["...o...","...y...","..yyy..","oyyyyyyo","..yyy..","...y...","...o..."],
 "moon":["..ooo..",".oyyo..","oyyo...","oyy...o","oyy..yo",".oyyyyo","..ooo.."],
 "book":[".......","ooooooo","oyyoyyo","oyyoyyo","oyyoyyo","oyyoyyo","ooooooo"],
 "pad":[".......",".ooooo.","oaoooao","oayopao","oaooaoo","oo...oo","......."],
 "heart":[".oo.oo.","oppoppo","opppppo",".opppo.","..opo..","...o...","......."],
 "folder":[".......","oooo...","oyyoooo","oyyyyyo","oyyyyyo","oyyyyyo","ooooooo"],
 "play":["ooooooo","owwwwwo","owpwwwo","owppwwo","owpwwwo","owwwwwo","ooooooo"],
 "clip":["..ooo..",".o...o.",".o.o.o.",".o.o.o.",".o.o.o.",".o.oo..","..oo..."],
}
SPRITES["crt"]=[
 ".....oo.....oo.....","......oo...oo......",".......o...o.......","....ooooooooooo....",
 "...oaaoaaaaaaoao...","..oaaaaaaaaaaaaao..",".oaaoooooooooaayao.",
 ".oaoowwwwwwwooaaao.",".oaowwwwwwwwwoaaao.",".oaowoowwoonwoaayo.",
 ".oaowoowwoowwoaaao.",".oaowwpwwpwwwoaaao.",".oaowwwoowwwwoaaao.",
 ".oaowwwwwwwwwoaaao.",".oaaoooooooooaaaoo.","..oaaaaawwaaaaaoo..",
 "...ooooooooooooo...","....oo.....oo......","...ooo.....ooo.....",
]
PIX={"o":NAVY,"y":YELLOW,"a":"#84C5ED","w":CREAM,"p":PINK,"n":NAVY}
STOP_COLORS=[("#F6DEEC",RED),("#FBECC1","#805622"),("#DFEBF9",BLUE),("#E3F1D8","#386C4B")]

def pixel_png(m,out,avatar=None,display=None):
    if m.get("period")!="日" or not m.get("daily_focus"):raise ValueError("pixel template needs a daily evidence model")
    if out.suffix.lower()!=".png":raise ValueError("pixel template supports PNG")
    if out.exists():raise ValueError("choose a new output filename")
    from PIL import Image,ImageDraw,ImageFont,ImageOps
    im=Image.new("RGB",(W,6500),PAPER);d=ImageDraw.Draw(im)
    fonts={}
    def font(sz,b):
        key=(sz,b)
        if key not in fonts:
            opt=os.environ.get("MEDIA_STEWARD_FONT") or "/usr/share/fonts/opentype/noto/NotoSansCJK-"+("Bold" if b else "Regular")+".ttc"
            fonts[key]=ImageFont.truetype(opt,sz,index=2 if "NotoSansCJK" in opt else 0)
        return fonts[key]
    def T(x,y,s,n=21,c=INK,b=False,a="lt"):
        d.text((x,y),tidy(s),fill=c,font=font(n,b),anchor=a)
    def rect(x,y,w,h,c):
        d.rectangle((round(x),round(y),round(x+w-1),round(y+h-1)),fill=c)
    def L(a,b,c,d0,ink=NAVY,w=2):d.line((a,b,c,d0),fill=ink,width=w)
    def poly(p,fill):d.polygon(p,fill=fill)
    def fit(s,sz,w,b=False):
        raw=tidy(s);f=font(sz,b)
        if d.textlength(raw,font=f)<=w:return raw
        while raw and d.textlength(raw+"…",font=f)>w:raw=raw[:-1]
        return raw+"…"
    def wrap(s,sz,w,b=False):
        chunks=re.findall(r"\d{1,2}:\d{2}(?:[–—-]\d{1,2}:\d{2})?|[A-Za-z][A-Za-z0-9._+-]*|.",tidy(s))
        lines=[];s="";f=font(sz,b)
        for q in chunks:
            if s and d.textlength(s+q,font=f)>w-22 and q not in "，。！？：、）》」":
                lines.append(s.rstrip());s=""
            s+=q
        if s.strip():lines.append(s)
        return lines
    def para(x,y,s,sz,w,step=35,c=INK):
        for q in wrap(s,sz,w):
            T(x,y,q,sz,c)
            y+=step
        return y
    def art(x,y,name,unit=6):
        for j,r in enumerate(SPRITES[name]):
            for i,k in enumerate(r):
                if k!=".":rect(x+i*unit,y+j*unit,unit,unit,PIX[k])
    def box(x,y,w,h,c,shadow="#CAD3E8",line=NAVY):
        points=[(x+8,y),(x+w-9,y),(x+w-9,y+8),(x+w,y+8),(x+w,y+h-9),(x+w-8,y+h-9),
                (x+w-8,y+h),(x+8,y+h),(x+8,y+h-8),(x,y+h-8),(x,y+8),(x+8,y+8)]
        poly([(a+7,b+7) for a,b in points],shadow)
        poly(points,c);d.line(points+[points[0]],fill=line,width=4)
    def bar(x,y,tag,title,note,chip=YELLOW):
        rect(x,y,50,29,chip);T(x+25,y+4,tag,16,NAVY,True,"mt")
        T(x+66,y-4,title,32,NAVY,True)
        if note:T(1005,y+7,note,16,MUTED,True,"rt")
    def dash(x,x2,y,ink="#C2CBDD"):
        for a in range(x,x2,12):rect(a,y,min(6,x2-a),2,ink)

    e=m["agent_evidence"]; now=datetime.fromisoformat(m["source_as_of"])
    stamp=now.strftime("%H:%M"); day=m["daily_focus"]; chart=m["charts"]; values=chart["timeline"]
    extra=m.get("daily_checkin") or {}; ed=m.get("daily_editorial") or {}
    rec=e["count"]; marks=day["spotlight"][:4]
    bounds=(f"00:00–{stamp}" if day["midnight_crossed"] else f"截至 {stamp} · 部分样本")
    top=max((v["count"] or 0 for v in values),default=0)

    # Sky, graph-paper spine, and an original pixel desktop wallpaper.
    rect(0,0,W,569,SKY)
    for y in range(15,545,32):
        for x in range(13,W,32):rect(x,y,3,3,"#C3E2EC")
    for x,y in [(18,34),(921,32),(970,408),(23,426)]:
        for ox,oy,w,h in [(0,16,93,16),(13,5,20,17),(31,0,36,22),(63,8,16,16)]:
            rect(x+ox,y+oy,w,h,CREAM)
    for i in range(49):
        x=i*23;y=513+(i%5)*6
        rect(x,y,23,63,GREEN if i%3 else "#BCE0A7")
        rect(x,y+12,12,58,"#8BBE92" if i%4 else "#95C593")
    box(63,53,974,430,CREAM,"#A3C7D9")
    rect(66,57,967,49,BLUE);T(91,69,"BILI.EXE   /   DAILY NOTE",22,CREAM,True)
    for i,v in enumerate((YELLOW,PINK,CYAN)):
        rect(896+39*i,70,21,21,DEEP);rect(900+39*i,74,13,13,v)
    rect(96,133,336,34,YELLOW);T(111,140,now.strftime("%Y.%m.%d")+"   /   日报存档",19,NAVY,True)
    T(91,184,"B 站像素手账",69,NAVY,True)
    T(96,280,"把今天看过的，剪成一页。",27,MUTED)
    rect(97,343,342,53,COLD);T(115,356,f"历史 {rec} 条  ·  北京时间 {stamp}",22,BLUE,True)
    art(489,363,"star",7);art(569,137,"heart",7)
    art(534,236,"crt",8)
    rect(535,399,151,5,"#BDCEE7");rect(553,409,116,5,"#DCE7F3")
    if avatar:
        mime,raw=avatar_bytes(avatar)
        with Image.open(io.BytesIO(raw)) as pic:
            cut=ImageOps.fit(pic.convert("RGB"),(111,111),method=Image.Resampling.LANCZOS)
        box(736,140,213,218,"#F7DCE9","#EFBDD2")
        rect(773,163,139,139,NAVY);rect(778,168,129,129,CREAM)
        im.paste(cut,(787,177))
        T(843,315,fit(display or "我的头像",19,164,True),19,NAVY,True,"mt")
        art(947,305,"clip",9)
    else:
        art(763,199,"play",25)
    art(712,383,"folder",7);art(956,422,"star",7)
    for i in range(18):
        x=68+i*54
        rect(x,482+(i%2)*6,28,8,"#A9C739" if i%3==1 else "#93B9DB")
    # Ledger spine marks, staggered binder holes.
    for y in range(603,4400,46):rect(24,y,7,7,"#C4C6CD")

    # Opening copy is one note, not a second dashboard or separate advice section.
    y=566
    notes=ed.get("notes") or m.get("daily_agent_notes") or []
    if not notes:
        notes=[f"这次采集在今天的历史里找到 {rec} 条记录。"
               if rec else "这次没有读到足够的历史，先不对今天做判断。"]
    line_count=sum(len(wrap(p,24,885)) for p in notes[:2])
    h=142+line_count*37+len(notes[:2])*18
    box(61,y,977,h,CREAM,"#E8D4AF")
    rect(65,y+4,969,47,YELLOW)
    art(95,y+11,"clip",4);T(140,y+13,"Agent 手记",24,NAVY,True)
    T(1000,y+17,"北京 "+bounds,17,NAVY,False,"rt")
    title=fit(ed.get("title") or "今天的观看小记",37,910,True)
    T(94,y+72,title,37,NAVY,True)
    pos=y+136
    for p in notes[:2]:
        pos=para(94,pos,p,24,910,37);pos+=18
    y+=h+43

    # Stat screen: stays a curve and never bridges unknown or future hours.
    h=362
    box(61,y,977,h,"#F4FAFE")
    bar(92,y+30,"01","观看节奏","历史记录条数  /  两小时一档",CYAN)
    gx=117;base=y+265
    rect(96,y+81,907,218,"#EAF3FC")
    x=lambda i:136+i*75
    Y=lambda v:base-round(124*v/max(top,1))
    for j in range(4):L(119,base-j*40,987,base-j*40,"#C8DAEC",1)
    for i,cell in enumerate(values):
        if top and cell["count"]==top:rect(x(i)-15,y+99,31,172,"#F4D4E9")
    for seq in run_segments(values):
        for (a,n,_),(b,m0,_) in zip(seq,seq[1:]):
            pts=[]
            for q in range(17):
                t=q/16;u=t*t*(3-2*t)
                pts.append((x(a)+(x(b)-x(a))*t,Y(n)+(Y(m0)-Y(n))*u))
            d.line(pts,fill=BLUE,width=5)
    for i,cell in enumerate(values):
        n=cell["count"]; pos=x(i)
        if n is None:
            if cell["state"]=="future":rect(pos-3,base-2,6,5,"#A3ACC4")
            else:rect(pos-6,base-2,12,4,MUTED)
        else:
            py=Y(n);c="#41854E" if n==0 else RED if n==top else BLUE
            rect(pos-5,py-5,11,11,c)
            if n:T(pos,py-29,str(n),19,c,True,"mt")
        T(pos,base+13,cell["label"],15,MUTED,True,"mt")
    T(95,y+320,"绿点确认 0 · 短线缺样本 · 灰点未到；只统计到 "+stamp+"，不是实看时长。",17,MUTED)
    y+=h+43

    # Pixel map with four equally sized reading cards below the real time scale.
    h=540 if marks else 210;box(61,y,977,h,LIME,"#C7DCC2")
    bar(92,y+30,"02","今天逛了哪几站？","横向阅读  /  不是观看时长",GREEN)
    px=lambda h:108+h*36.8
    ypos=y+141
    rect(px(0),ypos,px(24)-px(0),4,"#96B5A6")
    rect(px(0),ypos,px(now.hour+now.minute/60)-px(0),4,BLUE)
    for n in (0,6,12,18,24):
        rect(px(n)-1,ypos-6,3,16,NAVY);T(px(n),ypos-35,f"{n:02d}:00",15,NAVY,True,"mt")
    for i,s in enumerate(marks):
        lh=int(s["range"][:2]);lh2=min(lh+2,now.hour+now.minute/60)
        if lh2>lh:rect(px(lh),ypos-2,px(lh2)-px(lh),8,STOP_COLORS[i][1])
    labels=ed.get("stations") or {}
    series={p["range"]:p for p in day.get("series",[])}
    if not marks:T(94,y+169,"本次没有可展示的时间片段。",19,MUTED)
    else:
        for i,s in enumerate(marks):
            cx=95+i*228;ww=213;yy=y+199;c,tint=STOP_COLORS[i]
            if i:dash(cx-19,cx,y+189,"#7D9A74")
            box(cx,yy,ww,303,c,"#B7D1A8")
            art(cx+13,yy+15,("moon","book","pad","star")[i],5)
            T(cx+ww-14,yy+19,f"{i+1:02d}",18,tint,True,"rt")
            label=fit(labels.get(s["range"]) or f"{s['range'][:2]} 点档",21,ww-22,True)
            T(cx+12,yy+66,label,21,NAVY,True)
            T(cx+12,yy+101,s["range"],16,tint,True)
            T(cx+ww-11,yy+104,str(s["count"])+" 条",14,tint,False,"rt")
            dash(cx+12,cx+ww-11,yy+131,"#A9B7BF")
            for j,k in enumerate(s["picks"][:2]):
                qy=yy+143+j*67
                T(cx+13,qy,k["time"],15,tint,True)
                rows=wrap(k["title"],16,ww-19)
                for n,t in enumerate(rows[:2]):T(cx+13,qy+21+n*20,fit(t+"…" if n==1 and len(rows)>2 else t,16,ww-19),16,INK)
            if s["range"] in series:
                k=series[s["range"]]["count"]
                rect(cx+11,yy+270,ww-22,24,CREAM);T(cx+18,yy+274,f"同系列 ×{k} · 标题识别",13,tint,True)
    y+=h+43

    # Category sleeve with square legend swatches.
    slices=category_slices(rec,e.get("tags",[]),e["top_tags_labelled"])
    length=day.get("lengths")
    h=461 if length else 420
    box(61,y,977,h,"#F5ECFA","#DBCDEA")
    bar(92,y+30,"03","分区唱片","平台标签  /  标题词另算",PINK)
    T(94,y+83,f"{e['top_tags_labelled']} / {rec} 条历史带平台分区。",19,MUTED)
    rect(96,y+125,255,233,"#E5D7F5");x0=112;y0=y+135;side=209
    if slices:
        angle=-90
        for cell in slices:
            delta=360*cell["count"]/rec
            d.pieslice((x0,y0,x0+side,y0+side),angle,angle+delta,fill=cell["color"])
            angle+=delta
    else:d.ellipse((x0,y0,x0+side,y0+side),fill=COLD)
    d.ellipse((x0+41,y0+41,x0+side-41,y0+side-41),fill=CREAM)
    T(x0+side/2,y0+60,str(rec) if rec else "—",43,NAVY,True,"mt")
    T(x0+side/2,y0+116,"条历史",19,MUTED,False,"mt")
    for i,c in enumerate(slices):
        yy=y+128+i*30
        rect(401,yy+4,15,15,c["color"])
        T(442,yy,fit(c["label"],19,380,True),19,NAVY,True)
        T(995,yy,f"{c['count']} 条 / {c['count']/rec:.0%}",18,MUTED,False,"rt")
    if not slices:T(401,y+157,"暂无可靠的分区记录。",20,MUTED)
    kw=e.get("keyword_details",[])[:5]
    words=" · ".join(f"{k['name']} {k['records']} 条" for k in kw) or "未命中预设词"
    dash(96,997,y+374)
    T(97,y+390,fit("标题词  /  "+words,18,897),18,NAVY,True)
    if length:
        v=" · ".join(f"{label} {n} 条" for label,n in zip(("不足3分","3–10分","10–20分","20分以上"),length["buckets"]))
        T(97,y+424,fit("视频片长  /  "+v+"  （不是实看时长）",17,897),17,MUTED)
    y+=h+43

    radar=extra.get("following") or {}; posts=radar.get("items",[])[:4]
    sub=extra.get("subscription") or {}; h=190+max(1,(len(posts)+1)//2)*86
    box(61,y,977,h,"#ECF5EC","#C9DCD1")
    bar(92,y+30,"04","关注收件箱","FOLLOWING FEED",GREEN)
    ft=radar.get("observed_at")
    coverage=f"核实 {radar['count']} 条当日投稿，列出最近 {len(posts)} 条。" if radar.get("state")=="sample" else "本次没取得可核实的新投稿；不是 0 条。"
    if ft and radar.get("state")=="sample":coverage+=f" 截至 {datetime.fromisoformat(ft):%H:%M}。"
    T(94,y+83,coverage,19,MUTED)
    for i,p in enumerate(posts):
        zz=95+i%2*455;yy=y+126+(i//2)*86
        rect(zz,yy,439,72,CREAM);rect(zz,yy,4,72,"#83AC86")
        art(zz+11,yy+13,"play",5)
        T(zz+56,yy+10,p["time"]+"  /  "+fit(p["author"],15,264),15,MUTED)
        T(zz+56,yy+36,fit(p["title"],17,368,True),17,NAVY,True)
    if not posts:T(95,y+142,"这一期暂无可列出的投稿。",20,MUTED)
    T(94,y+h-39,"账号合集／追番未接入。"+("本机订阅规则为 0，不等于账号没有订阅。" if sub.get("local_rules")==0 else ""),16,MUTED)
    y+=h+43

    op=e["operations"]; detail=extra.get("operations") or {}; diff=detail.get("diff")
    h=331;box(61,y,977,h,"#FFF3DD","#E5D3B0")
    bar(92,y+30,"05","操作存档","快照不是新增日志",YELLOW)
    for i,(label,value,caption) in enumerate([
       ("收藏夹",op["favorite_folders"],f"合计 {detail['favorite_entries']} 项，未跨夹去重" if detail.get("favorite_entries") is not None else "没有可比清单"),
       ("稍后再看",op["queue"],"清单已核对并保存基线" if detail.get("queue_snapshot_complete") else "本次未取得完整清单")
    ]):
        zz=95+i*458
        rect(zz,y+85,437,99,"#F8DFE6" if i==0 else "#D9EAF8")
        art(zz+13,y+100,"folder" if i==0 else "play",6)
        T(zz+70,y+100,label,17,MUTED,True)
        T(zz+70,y+127,str(value) if type(value) is int else "暂无",33,NAVY,True)
        T(zz+422,y+139,fit(caption,16,250),16,MUTED,False,"rt")
    dash(94,999,y+207)
    note=("两份完整待看清单之间：新增 "+str(diff["added"])+" 条，移出 "+str(diff["removed"])+" 条。") if diff else "没有可比的期初清单，今天新增和移出未知。"
    T(95,y+225,note,18,NAVY)
    if detail.get("queue_snapshot_complete"):
        T(95,y+254,f"待看与这次观看历史重合 {detail['history_overlap']} 条，不代表已看完。",17,MUTED)
    T(95,y+287,"点赞、投币、分享、评论和弹幕，本次没取得个人操作日志。",17,MUTED)
    y+=h+44
    dash(60,1033,y)
    T(62,y+25,"BILI.EXE  /  本日已存档  /  未投递邮件",18,BLUE,True)
    T(1034,y+24,now.strftime("%m.%d")+"  ·  "+stamp,18,MUTED,True,"rt")
    out.parent.mkdir(parents=True,exist_ok=True)
    with out.open("xb") as f:im.crop((0,0,W,y+71)).save(f,format="PNG",optimize=True)
