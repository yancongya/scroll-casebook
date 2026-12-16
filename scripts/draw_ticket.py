"""Original single-column Bilibili ticket layout, fed by the current report model."""
import datetime as dt
import io
import os
import re
from pathlib import Path

from draw_scrapbook import avatar_bytes, tidy
from draw_day_story import story_body
from draw_title_ink import split_ink, VIDEO_INK, VIDEO_RULE
from report_core import VERSION

W=1100
CN="一二三四五六七八九十"
PAPER="#FFF9EB"; BG="#E8F0FF"; NAVY="#293557"; BLUE="#2454CF"; MUTED="#53617E"
LP="#F6E2EB"; PINK="#AE3B6C"; PURPLE="#6A54B5"; MINT="#137D71"; GOLD="#FFD761"
EDGE="#DFD1BB"; SHADOW="#C8D6F2"; WHITE="#FFFFFF"; ICE="#DCE8FF"
STATE={"sample":("#C9DCFF",NAVY),"verified":("#BFDFD7",MINT),
       "unknown":("#E4EAF6",MUTED),"future":("#EFF1F7","#596D89")}

def artwork(path,max_size=10_000_000):
    if path is None:return None
    p=Path(path)
    if p.stat().st_size > max_size:raise ValueError("cover artwork exceeds 10 MB")
    blob=p.read_bytes()
    if not blob.startswith((b"\x89PNG\r\n\x1a\n",b"\xff\xd8\xff")):raise ValueError("cover artwork must be local PNG or JPEG")
    return blob

def compose(model, cover=None, avatar=None, name=None, regions=None, live_base=False):
    from PIL import Image, ImageDraw, ImageFont, ImageOps
    if model.get("schema")!=VERSION or "charts" not in model:
        raise ValueError("run report before rendering the restored ticket layout")
    mode=model["period"]; e=model["agent_evidence"]; charts=model["charts"]; sample=e["sample"]
    start=dt.date.fromisoformat(model["start"]);end=dt.date.fromisoformat(model["end_exclusive"])-dt.timedelta(days=1)
    period={"日":"一日手账","周":"本周手账","月":(CN[start.month-1] if start.month<=10 else "十"+CN[start.month-11])+"月手账",
            "季":f"第{CN[(start.month-1)//3]}季手账","年":"年度数据手账"}[mode]
    if story := model.get("period_story"):
        period=story["title"]
    fonts={}
    def F(size,bold):
        key=(size,bold)
        if key not in fonts:
            fp=os.environ.get("MEDIA_STEWARD_FONT") or "/usr/share/fonts/opentype/noto/NotoSansCJK-"+("Bold" if bold else "Regular")+".ttc"
            fonts[key]=ImageFont.truetype(fp,size,index=2 if "NotoSansCJK" in fp else 0)
        return fonts[key]
    raster=Image.new("RGB",(W,8000),BG); d=ImageDraw.Draw(raster)
    def T(x,y,text,size=21,color=NAVY,bold=False,anchor="lt",stroke=0,stroke_fill="#153E9E"):
        d.text((x,y),tidy(text),font=F(size,bold),fill=color,anchor=anchor,stroke_width=stroke,stroke_fill=stroke_fill)
    def rr(x,y,w,h,c,r=9): d.rounded_rectangle((x,y,x+w-1,y+h-1),radius=r,fill=c)
    def line(x,y,x2,y2,c=EDGE,width=1):d.line((x,y,x2,y2),fill=c,width=width)
    def fit(s,size,maxw,b=False):
        s=tidy(s); font=F(size,b)
        if d.textlength(s,font=font)<=maxw:return s
        while s and d.textlength(s+"…",font=font)>maxw:s=s[:-1]
        return s+"…"
    def wrap(text,size,maxw,b=False):
        font=F(size,b); out=[]; cur=""
        tokens=re.findall(r"\d{1,2}:\d{2}(?:[–—-]\d{1,2}:\d{2})?|[A-Za-z][A-Za-z0-9._+-]*|.",tidy(text))
        for c in tokens:
            if cur and d.textlength(cur+c,font=font)>maxw-20 and c not in "，。；：！？、）】》」":
                out.append(cur.rstrip());cur=""
            cur+=c
        if cur:out.append(cur)
        return out or [""]
    def region(y,title,kind):
        if regions is not None and (not regions or y>regions[-1][0]):
            regions.append((y,title,kind))
    region(0,"封面与账号卡","hero")
    def paper(y,h,num,title,subtitle,c=BLUE):
        kind=("dates" if any(word in title for word in ("热力","日历")) else
              "tags" if any(word in title for word in ("兴趣指纹","分区构成")) else
              "operations" if any(word in title for word in ("片单","待看")) else "panel")
        if "季度热力卷轴" in title:kind="live-calendar"
        if "分区检票台" in title:kind="live-lens"
        region(max(730,y-22),title,kind)
        p=[(59,y+9),(1019,y),(1043,y+25),(1040,y+h-7),(73,y+h),(57,y+h-17)]
        d.polygon([(x+6,yy+8) for x,yy in p],fill=SHADOW)
        d.polygon(p,fill=PAPER,outline=EDGE,width=2)
        d.polygon([(1020,y+2),(1041,y+25),(1020,y+25)],fill="#E8D9BE")
        rr(92,y+31,58,34,c); T(121,y+39,num,17,WHITE,True,"mt")
        T(166,y+24,title,34,NAVY,True)
        T(93,y+86,fit(subtitle,19,895),19,MUTED)
    def Ink(x,y,s,size,bold=False,base=NAVY,whole=False,span=None,step=29,rows=None):
        s=tidy(s)
        font=F(size,bold)
        chunks=rows if rows is not None else wrap(s,size,span,bold) if span else [s]
        for i,runs in enumerate(split_ink(chunks,s,whole)):
            xx=x; yy=y+i*step
            for word,mark in runs:
                T(xx,yy,word,size,VIDEO_INK if mark else base,bold)
                end=xx+d.textlength(word,font=font)
                if mark and end>xx:
                    _,_,_,bottom=d.textbbox((xx,yy),word,font=font,anchor="lt")
                    line(xx,bottom+2,end,bottom+2,VIDEO_RULE,2)
                xx=end
    def multi(x,y,txt,size=22,width=850,color=NAVY,b=False,step=34):
        rows=wrap(txt,size,width,b)
        for i,row in enumerate(rows):T(x,y+i*step,row,size,color,b)
        return y+len(rows)*step
    def checked_fit(blob, size, center=(.5,.46)):
        with Image.open(io.BytesIO(blob)) as im:
            if im.width*im.height>20_000_000:raise ValueError("local image exceeds dimension limit")
            return ImageOps.fit(im.convert("RGB"),size,method=Image.Resampling.LANCZOS,centering=center)
    # Original 1100×720 hero artwork and text positions from the reference layout.
    d.rectangle((0,0,1099,719),fill="#0749E6")
    if cover:
        raster.paste(checked_fit(cover,(1100,720)),(0,0))
    else:
        from draw_panel_illustrations import paste as paste_panel
        # Concentric luminous orbital halo + subtle stars behind bundled repo TV explorer
        d.ellipse((656,112,1076,532),fill="#1357EC")
        d.ellipse((702,158,1030,486),fill="#1D64F6")
        d.arc((640,94,1088,542),start=204,end=346,fill="#6BA4FF",width=3)
        d.arc((658,136,1076,554),start=16,end=154,fill="#FF98C0",width=3)
        paste_panel(raster,"orbit",(632,168),452,1.0,(632,60,1095,694))
        for sx,sy,sr,sc in ((698,138,13,"#FFD761"),(1038,128,10,"#FFA2BE"),(1026,534,14,"#FFD761"),(724,578,10,"#9BE8FF")):
            d.polygon([(sx,sy-sr),(sx+3,sy-3),(sx+sr,sy),(sx+3,sy+3),(sx,sy+sr),(sx-3,sy+3),(sx-sr,sy),(sx-3,sy-3)],fill=sc)
    rr(62,55,304 if story else 244,47,"#FFF2E7",12)
    T(81,67,"BILIBILI / "+("合成样稿" if (story and story["example"]) or model.get("synthetic") else mode+"度手账"),20,BLUE,True)
    T(55,126,"我的 B 站",83,WHITE,True,stroke=3)
    T(55,222,period,85,WHITE,True,stroke=3)
    stamp=f"{start:%Y · %m.%d}" if mode=="日" else f"{start.year} · {start:%m.%d}—{end:%m.%d}"
    rr(63,364,277,49,GOLD,12);T(82,376,stamp,22,NAVY,True)
    subtitles={"日":"按时段回看这一天。","周":"按天看节奏，按记录回看本周。","月":"按日看节奏，按档案看长尾。",
               "季":"按月份翻阅这一个季度。","年":"先看覆盖，再回顾一年。"}
    if story:
        subtitles.update({"周":"找到一周里最密的几段。","月":"哪些内容总会再遇见？","季":"把三个月摊开比，看看兴趣怎么走。","年":"把 12 个月装进一本手账。"})
    T(66,450,subtitles[mode],25,WHITE,True,stroke=2)
    from bili_account_card import account, compact
    who=account(model.get("account_profile"))
    # Account card is always in the same place on every cycle's cover.
    rr(69,510,600,166,"#1D4DB6",20);rr(62,503,600,166,"#FFF8EC",20)
    d.ellipse((82,524,193,635),fill=WHITE,outline="#E58FB2",width=4)
    if avatar:
        pic=checked_fit(avatar[1],(96,96),(.5,.5))
        mask=Image.new("L",(96,96));ImageDraw.Draw(mask).ellipse((0,0,95,95),fill=255)
        raster.paste(pic,(90,532),mask)
    else:
        # Neutral placeholder, not a synthetic photo of the user.
        rr(112,554,53,38,"#C5DAFF",9)
        line(130,555,123,547,BLUE,3);line(147,555,155,547,BLUE,3)
        line(125,571,131,571,BLUE,3);line(146,571,152,571,BLUE,3)
    who_name=who["name"] or name or "昵称未取得"
    T(209,515,fit(who_name,29,421,True),29,NAVY,True)
    bio=who["bio"] or "简介未取得"
    T(209,555,fit(bio,19,424),19,MUTED)
    for i,(label,value) in enumerate((("发布视频",who["published_videos"]),("粉丝",who["followers"]))):
        x=210+i*156
        rr(x,597,143,49,"#E6EEFF" if i==0 else "#F7E1EB",10)
        T(x+9,602,label,13,MUTED)
        T(x+9,618,compact(value),19,BLUE if i==0 else PINK,True)
    if who["as_of"]:
        T(631,618,"资料 "+who["as_of"][5:10],13,MUTED,False,"rt")
    if who["followers_as_of"]:
        T(631,637,"粉丝采集 "+who["followers_as_of"][5:16].replace("T"," "),12,MUTED,False,"rt")
    d.polygon([(0,706),(260,717),(530,702),(800,719),(1099,707),(1099,729),(0,729)],fill=BG)
    y=742
    def finish(h):
        from draw_badge_album import draw_album
        from draw_repo_footer import draw_project_footer
        rows=(model.get("period_extra") or {}).get("activity_changes") or []
        if rows:
            from draw_activity_receipt import draw_receipt
            region(h,"可核实的操作变化","operations")
            h=draw_receipt(h+12,d,T,rr,line,fit,rows,Ink)
        region(h,"观影成就册","achievements")
        h=draw_album(h+12,d,T,rr,line,model,raster=raster)
        region(h,"项目页脚与二维码","footer")
        h=draw_project_footer(h,d,T,rr,line,model)
        if h>raster.height:raise ValueError("ticket card stack exceeds canvas")
        return raster.crop((0,0,W,h))
    if mode=="日" and model.get("daily_focus") is not None:
        h=story_body(model,y,d,T,rr,line,wrap,fit,multi,region,raster=raster,Ink=Ink)
        for pos in range(778,h-61,22):d.ellipse((30,pos,34,pos+4),fill="#A8BCEB")
        return finish(h)
    if story:
        from draw_period_story import body
        h=body(model,y,d,T,rr,line,wrap,fit,multi,paper,raster,live_base)
        for pos in range(778,h-77,22):d.ellipse((30,pos,34,pos+4),fill="#A8BCEB")
        return finish(h)
    # Open with all five verified dimensions, in their original narrow label / broad copy layout.
    sr=(f"历史记录范围 {dt.datetime.fromisoformat(sample['start']):%m.%d %H:%M} 至 {dt.datetime.fromisoformat(sample['end']):%m.%d %H:%M}"
        if sample["start"] else "未取得可核实的历史记录")
    strap=sr+f" · {e['count']} 条 · "+("完整覆盖" if charts["full_window_verified"] else "部分覆盖")
    rows=[]
    for block in model.get("draft_narrative",[])[:5]:
        label=block["label"]; words=wrap(block["text"],21,782)
        rows.append((label,words,max(55,len(words)*34+15)))
    h=148+sum(v for _,_,v in rows)
    paper(y,h,"AI","Agent 区间速读",strap,PINK)
    yy=y+132
    for label,rows0,rh in rows:
        rr(92,yy,111,34,LP,8);T(145,yy+6,label,17,PINK,True,"mt")
        for i,val in enumerate(rows0):T(221,yy+4+i*34,val,21,NAVY)
        yy+=rh
    y+=h+41
    if mode=="月" and charts.get("daily"):
        items=charts["daily"]; cols=16; cellw=51; stepx=57
    else:
        items=charts["timeline"]; cols=min(len(items),12) or 1; cellw=62; stepx=min(135,920//cols)
    nrows=(len(items)+cols-1)//cols
    h=367+nrows*77
    title={"月":"按天看覆盖范围","周":"按天看这一周","日":"按时段看这一天","季":"按月份看本季","年":"按月份看全年"}[mode]
    paper(y,h,"01",title,"淡灰为无样本或未到；短横不是零。",BLUE)
    for i,item in enumerate(items):
        x=93+(i%cols)*stepx; yy=y+128+(i//cols)*77
        color,txt=STATE[item["state"]]; val=item["count"]
        if val is not None and val>=100:color="#F7C7D9"
        rr(x,yy,cellw,57,color,8);T(x+cellw/2,yy+6,item["label"],15,txt,True,"mt")
        T(x+cellw/2,yy+29,"—" if val is None else str(val),17,txt,True,"mt")
    yy=y+126+nrows*77
    line(93,yy,1006,yy)
    T(94,yy+18,"24 小时活跃节律",25,NAVY,True)
    T(1004,yy+25,"跨日期汇总 · 两小时一档",18,MUTED,False,"rt")
    hours=charts["hours"]; high=max([v or 0 for v in hours]+[1]);base=yy+177
    for z in (0,43,86):line(94,base-z,1004,base-z,"#E5DAC7")
    for i,num in enumerate(hours):
        x=113+i*75
        if num:
            bh=max(4,round(86*num/high)); rr(x,base-bh,43,bh,PINK if num==high else "#AAC2F8",6)
            if num==high:T(x+21,base-bh-24,str(num),17,PINK,True,"mt")
        elif num==0:d.ellipse((x+18,base-5,x+24,base+1),fill=MINT)
        else:line(x+16,base-4,x+27,base-4,"#7C8CA9",2)
        T(x+21,base+10,f"{i*2:02d}",15,MUTED,True,"mt")
    y+=h+42
    tags=e.get("tags",[])[:5]; kws=e.get("keyword_details",[])[:5]
    h=200+max(1,len(tags))*54+max(1,len(kws))*45
    paper(y,h,"02","分区倾向｜平台返回标签",f"有分区标签的 {e['top_tags_labelled']} 条，共 {e['count']} 条历史。标题词另外统计。",PURPLE)
    for i,(tag,num) in enumerate(tags):
        yy=y+131+i*54;T(94,yy,fit(tag,21,228,True),21,NAVY,True)
        rr(344,yy+5,552,19,"#EDE7F7");rr(344,yy+5,max(6,round(552*num/tags[0][1])),19,PURPLE if i==0 else "#8575DA")
        T(1004,yy,str(num)+" 条",21,NAVY,True,"rt")
    if not tags:T(94,y+131,"本期没有可验证的平台分区。",22,MUTED)
    yy=y+127+max(1,len(tags))*54
    line(93,yy,1006,yy);T(94,yy+13,"标题关键词",23,MINT,True)
    T(1004,yy+17,"命中记录 / 有 ID 的独立视频",17,MUTED,False,"rt")
    for i,v in enumerate(kws):
        q=yy+54+i*45;T(95,q,fit(v["name"],20,450,True),20,NAVY,True)
        T(1004,q,f"{v['records']} 条 / {v['videos']} 部",20,MINT,True,"rt")
    if not kws:T(94,yy+54,"本期未命中已配置的标题词。",19,MUTED)
    y+=h+40
    ups=e.get("top_creators",[])[:5]
    h=147+max(len(ups),1)*54
    paper(y,h,"03","哪个 UP 主出现最多？",f"涉及 {e['creator_count']} 位 UP 主；按历史条数比较，并列保留。",PINK)
    for i,(name0,n) in enumerate(ups):
        yy=y+125+i*54; rank=1+sum(v>n for _,v in ups)
        rr(95,yy,40,31,LP);T(115,yy+4,str(rank),16,PINK,True,"mt")
        T(154,yy+1,fit(name0,21,743,True),21,NAVY,True)
        T(1004,yy+1,f"{n} 条",20,PINK,True,"rt")
        if i<len(ups)-1:line(154,yy+41,1005,yy+41)
    if not ups:T(94,y+126,"本期没有可验证的 UP 主数据。",20,MUTED)
    y+=h+40
    videos=e.get("video_leaders",[])[:3]; far=e.get("farthest_saved_progress",{}); secs=far.get("seconds")
    h=302+max(1,len(videos))*40+(37 if far.get("title") else 0)
    paper(y,h,"04","哪条出现最多、哪条看到最远？","同一视频的历史留痕不是播放次数，保存位置不是实际观看时长。",MINT)
    T(94,y+126,"出现最多",23,NAVY,True)
    if videos:
        for i,v in enumerate(videos):
            yy=y+169+40*i; T(95,yy,fit(v["title"],20,824),20,NAVY);T(1004,yy,str(v["records"])+" 条",20,MINT,True,"rt")
    elif e["repeat"]["distinct_videos"]:
        T(95,y+166,f"{e['repeat']['distinct_videos']} 个有 ID 的视频在样本中没有重复留痕。不排重看第一。",20,MUTED)
    else:T(95,y+166,"本期还没有可比较的视频 ID。",20,MUTED)
    yy=y+172+max(1,len(videos))*40
    line(94,yy,1005,yy);T(94,yy+18,"最远保存进度",23,NAVY,True)
    if far.get("title"):T(94,yy+60,fit(far["title"],24,886,True),24,MINT,True)
    T(94,yy+(107 if far.get("title") else 61),f"{secs//60} 分 {secs%60:02d} 秒 / 最近保存位点" if secs is not None else "暂无可比较的保存进度。",20,NAVY)
    y+=h+40
    op=e["operations"]; queue=op["queue"]; folders=op["favorite_folders"]; delta=op["queue_net_change"]
    stats=[]
    if folders is not None:stats.append(f"{folders} 个收藏夹")
    if type(queue) is int:stats.append(f"{queue} 条待看")
    details=model.get("watch_later_structure")
    has_lengths=bool(details and details.get("durations"))
    h=210+(44 if has_lengths else 0)
    paper(y,h,"05","收藏与待看｜基线保留"," · ".join(stats) or "本期没有可验证的收藏与待看快照。",PURPLE)
    if has_lengths:
        T(94,y+128,"待看片长："+ " / ".join(map(str,details["buckets"]))+
          f" 条 · 中位片长 {details['median']//60} 分 {details['median']%60:02d} 秒",20,NAVY)
    if has_lengths:T(94,y+161,"四档：短于 3 分 / 3–10 分 / 10–20 分 / 20 分以上",16,MUTED)
    T(94,y+128+(63 if has_lengths else 0),"缺可比期初快照，收藏与待看的新增或移出不做推算。" if delta is None else
      f"待看净变化 {delta:+d} 条；不据此拆分新增或移出。收藏增减未知。",20,MUTED)
    y+=h+37
    dims=model["dimensions"][:12]; line(59,y,1040,y,"#B8C9EC")
    T(60,y+22,"可配置指标",20,BLUE,True)
    for i,di in enumerate(dims):
        x=61+i%4*248; yy=y+64+i//4*39
        value="暂无" if di["value"] is None else f"{di['value']} {di['unit']}"
        T(x,yy,fit(f"{di['label']}：{value}",17,232),17,MUTED)
    y+=81+((len(dims)+3)//4)*39
    line(59,y,1040,y,"#B8C9EC")
    T(60,y+19,"B 站数据手账  ·  仅本次生成  ·  未开启邮件投递",17,MUTED)
    T(1038,y+19,mode+"报 / "+("完整覆盖" if charts["full_window_verified"] else "样本部分覆盖"),17,BLUE,True,"rt")
    h=y+62
    for pos in range(778,h-92,22): d.ellipse((30,pos,34,pos+4),fill="#A8BCEB")
    return finish(h)

def render_ticket(model,out,cover=None,avatar=None,name=None,regions=None, live_base=False):
    if out.exists():raise ValueError("choose a new output filename")
    if out.suffix.lower()!=".png":raise ValueError("ticket supports PNG; choose --template scrapbook for SVG")
    out.parent.mkdir(parents=True,exist_ok=True)
    img=compose(model,artwork(cover),avatar_bytes(avatar),name,regions,live_base)
    with out.open("xb") as file:img.save(file,format="PNG",optimize=True,dpi=(144,144))
