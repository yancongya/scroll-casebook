"""Editorial daily layout: illustrated cover above, varied data panels below."""
from datetime import datetime
from bili_daily_charts import run_segments, category_slices
from draw_panel_illustrations import paste, scene

NAVY="#243455"; BLUE="#284FD0"; PINK="#BA4279"; PURPLE="#6852B9"
MINT="#137565"; MUTED="#546482"; PAPER="#FFFAEE"; BG="#E8F0FF"
ICE="#E2ECFF"; PEA="#F7E4EE"; LILAC="#EBE5FC"; CREAM="#FEF0C8"; SEA="#DFF3EA"
DARK="#2144B3"; WHITE="#FFFFFF"
CHAPTER=[(ICE,BLUE),(PEA,PINK),(LILAC,PURPLE),(SEA,MINT)]

def story_body(model,y,d,T,rr,line,wrap,fit,multi,region=None,raster=None,Ink=None):
    if region:region(730,"当日观看手账","dates")
    e=model["agent_evidence"]; daily=model["daily_focus"]; charts=model["charts"]
    checkin=model.get("daily_checkin") or {}; data=charts["timeline"]
    cutoff=datetime.fromisoformat(model["source_as_of"])
    closed=cutoff.date().isoformat()>model["start"]
    display_hour=24 if closed else cutoff.hour+cutoff.minute/60
    clock="24:00" if closed else cutoff.strftime("%H:%M"); count=e["count"]
    bounds="00:00–"+clock if daily["midnight_crossed"] else "截至 "+clock+" / 部分样本"
    hmax=max((v["count"] or 0 for v in data),default=0)
    top=e["category_leaders"]; found=[v["label"] for v in data if hmax and v["count"]==hmax]
    X0=58; W=984
    def video_title(x,a,text,size,bold=False):
        if Ink:Ink(x,a,text,size,bold,whole=True)
        else:T(x,a,text,size,NAVY,bold)
    def artwork(kind,x,a,width,opacity,clip,angle=0):
        if raster is not None:paste(raster,kind,(x,a),width,opacity,clip,angle)
    def dots(x,y,x2,color,pitch=12):
        for k in range(x,x2,pitch):line(k,y,min(k+5,x2),y,color,2)
    def badge(x,y,word,width,bg,fg=PAPER):
        rr(x,y,width,31,bg,8);T(x+width/2,y+5,word,16,fg,True,"mt")
    def ticket(x,y,w,h,tint=PAPER,shadow="#CBD7F6",edge="#E1D3BD",fold="#ECDDC5"):
        p=[(x,y+7),(x+w-23,y),(x+w,y+24),(x+w-3,y+h-6),(x+15,y+h),(x-1,y+h-18)]
        d.polygon([(xx+6,yy+7) for xx,yy in p],fill=shadow)
        d.polygon(p,fill=tint,outline=edge,width=2)
        d.polygon([(x+w-23,y+1),(x+w-1,y+24),(x+w-23,y+24)],fill=fold)
    def title(x,y,tag,name,accent,eng=None):
        badge(x,y+4,tag,50,accent)
        T(x+68,y,name,34,NAVY,True)
        if eng:T(1001,y+11,eng,15,accent,True,"rt")
    def tape(x,y,w,h,fill,threads):
        p=[(x,y+8),(x+w-3,y),(x+w,y+6),(x+w-3,y+12),
           (x+w+1,y+h-8),(x+w-2,y+h),(x,y+h+7),(x+3,y+h-3)]
        d.polygon(p,fill=fill)
        for i in range(15,w-12,13):
            line(x+i,y+8-(i*6//w),x+i+7,y+h+1-(i*6//w),threads,2)
    def sparkle(x,y,r,color):
        d.polygon([(x,y-r),(x+r//4,y-r//4),(x+r,y),(x+r//4,y+r//4),
                   (x,y+r),(x-r//4,y+r//4),(x-r,y),(x-r//4,y-r//4)],fill=color)
    def orbit_mark(x,y,r,color,offset=0):
        d.arc((x-r,y-r//2,x+r,y+r//2),start=200+offset,end=350+offset,fill=color,width=2)
        d.arc((x-r+5,y-r//2+5,x+r-5,y+r//2-5),start=25+offset,end=91+offset,fill=color,width=2)
    def postmark(x,y,c):
        d.arc((x-20,y-20,x+20,y+20),start=22,end=344,fill=c,width=2)
        for j in range(3):
            d.arc((x-12+j*13,y-10,x+31+j*13,y+11),start=118,end=274,fill=c,width=2)
        sparkle(x-2,y,6,c)
    def pipe(s,size,space):
        return fit(s,size,space)

    # Opening editorial spread: a narrow number ticket and an airy narrative column.
    editorial=model.get("daily_editorial") or {}
    notes=editorial.get("notes") or model.get("daily_agent_notes") or []
    stations=editorial.get("stations") or {}
    scene_notes=editorial.get("scene_notes") or {}
    reviewed=editorial.get("history_picks") or []
    radar_picks=editorial.get("radar_picks") or []
    section_notes=editorial.get("section_notes") or {}
    def mmss(v):return f"{v//60}:{v%60:02d}"
    def position_line(v):
        p=v.get("position"); f=v.get("duration")
        if p is None:return f"片长 {mmss(f)} · 位点不可比" if f else "无可比位点"
        return "保存至 "+mmss(p)+(f" / 片长 {mmss(f)}" if f else "")
    series_by_range={r["range"]:r for r in daily.get("series",[])}
    if not notes:
        notes=[f"{len(found)} 个时段并列最多，各 {hmax} 条： "+"、".join(h+":00" for h in found) if len(found)>1
               else f"{found[0]}:00 开始的时段最密集，记录 {hmax} 条。" if found else "本次没有足够记录生成行为复盘。"]
        if top["names"]:notes.append(f"平台分区出现最多的是「{top['names'][0]}」，共 {top['count']} 条。")
    lines=[wrap(x,23,690) for x in notes[:3]]
    hero_h=max(300,140+sum(len(r)*37+11 for r in lines))
    ticket(X0,y,W,hero_h)
    tape(842,y-10,121,25,"#F4D7E6","#EABAD1")
    badge(89,y+31,"AI",51,PINK)
    T(158,y+24,fit(editorial.get("title") or "今天看了什么？",36,655,True),36,NAVY,True)
    T(1002,y+46,"今日小记",16,PINK,True,"rt")
    T(93,y+85,"北京时间 "+bounds,19,MUTED)
    yy=y+130
    for block in lines:
        d.ellipse((96,yy+8,103,yy+15),fill=PINK)
        for i,s in enumerate(block):T(116,yy+i*37,s,23,NAVY)
        yy+=len(block)*37+11
    rr(837,y+116,158,hero_h-150,PEA,14)
    T(916,y+133,"今天留下",17,PINK,True,"mt")
    T(916,y+162,str(count),53,PINK,True,"mt")
    T(916,y+237,"条观看历史",17,NAVY,False,"mt")
    sparkle(970,y+156,11,"#D58EAC"); sparkle(954,y+144,6,"#D58EAC")
    orbit_mark(916,y+276,36,"#E4A6C1",16)
    y+=hero_h+40

    # Full-width chart field, with no curve through undefined or upcoming time buckets.
    h=394+(43 if section_notes.get("rhythm") else 0); ticket(X0,y,W,h,"#F5F7FF","#C5D4F8","#BFCFF5","#D5E1FB")
    title(91,y+27,"01","今天的观看节奏",BLUE,"WATCH RHYTHM")
    tape(207,y-12,103,22,"#DFE9FC","#C4D5F7")
    sparkle(839,y+83,10,"#AFBFF0");sparkle(871,y+82,6,"#BADEF2")
    T(93,y+84,"横轴是两小时档的起点，纵轴是历史记录条数。",19,MUTED)
    rr(93,y+120,910,194,"#E9EFFF",16)
    artwork("tape",650,y+56,385,.20,(520,y+119,1001,y+313),-8)
    base=y+279; X=lambda n:126+76*n; Y=lambda n:base-round(n/max(hmax,1)*103)
    for height in (0,34,69,103):line(116,base-height,982,base-height,"#C7D5F7")
    for j,v in enumerate(data):
        if v["count"]==hmax and hmax:
            rr(X(j)-20,y+139,40,143,"#F5DDEA",8)
    for seq in run_segments(data):
        for (i,v,_),(j,w,_) in zip(seq,seq[1:]):
            path=[]
            for k in range(17):
                t=k/16;u=t*t*(3-2*t)
                path.append((X(i)+(X(j)-X(i))*t,Y(v)+(Y(w)-Y(v))*u))
            d.line(path,fill=BLUE,width=5,joint="curve")
    for j,v in enumerate(data):
        n=v["count"];x=X(j)
        if n is not None:
            b=Y(n); color=MINT if n==0 else PINK if n==hmax else BLUE
            d.ellipse((x-6,b-6,x+6,b+6),fill=color,outline=WHITE,width=2)
            if n:T(x,b-30,str(n),19,color,True,"mt")
        elif v["state"]=="future":d.ellipse((x-3,base-3,x+3,base+3),fill="#95A7CB")
        else:line(x-6,base-3,x+6,base-3,MUTED,2)
        T(x,base+13,v["label"],15,MUTED,True,"mt")
    peak_note=("并列高峰 " if len(found)>1 else "高峰 ")+(" / ".join(v+":00" for v in found[:4]))+(f" · 各 {hmax} 条" if len(found)>1 else f" · {hmax} 条")
    if found:badge(94,y+334,pipe(peak_note,16,390),414,"#DCE6FF",DARK)
    T(1000,y+341,"绿点 0   /   短线 无样本   /   灰点 未到",16,MUTED,False,"rt")
    if section_notes.get("rhythm"):
        T(94,y+382,fit(section_notes["rhythm"],18,909),18,NAVY,True)
    y+=h+42

    # Horizontally ordered storyboard. Above it, a real 24h position scale;
    # below it, equal-width reading cards (their width does not encode time).
    picks=daily.get("spotlight",[])[:4]
    progress=daily.get("progress_summary") or {}
    deepest=progress.get("furthest")
    base=(527 if stations or series_by_range else 474) if picks else 222
    if picks and scene_notes:base-=51
    sizes=[81+28*max(0,len(wrap(v["reason"],19,856))-1) for v in reviewed]
    h=base+59+(138+sum(sizes) if reviewed or deepest else 0)
    ticket(X0,y,W,h,"#FFF8E6","#CAD6F0","#E1D2B3","#F3E1B9")
    title(91,y+27,"02","今天各时段看了什么？",PURPLE,"THE VIEWING ROUTE")
    tape(820,y-13,106,23,"#FBE7AF","#F3D58E")
    artwork("map",795,y+55,245,.84,(744,y+57,1040,y+186),-5)
    T(93,y+84,"按时段归纳看过的题材和系列，不推测转场动机。卡片宽度不表示观看时长。" if scene_notes else
      "从左到右看记录较多的时段。卡片宽度不表示时长。",19,MUTED)
    if picks:
        a=112; span=875
        xx=lambda h:a+span*h/24
        by=y+212
        rail_end=xx(display_hour)
        line(a,by,987,by,"#D7D6E9",5)
        line(a,by,rail_end,by,"#A8AAD1",5)
        for h0 in (0,6,12,18,24):
            line(xx(h0),by-9,xx(h0),by+9,"#959CBB",2)
            T(xx(h0),by-33,f"{h0:02d}:00",15,MUTED,True,"mt")
        for j,p0 in enumerate(picks):
            start=int(p0["range"][:2])
            shade,accent=CHAPTER[j]
            stop=min(start+2,display_hour)
            if stop>start:line(xx(start),by,xx(stop),by,accent,7)
        d.ellipse((rail_end-4,by-4,rail_end+4,by+4),fill=NAVY)
        d.polygon([(987,by-6),(998,by),(987,by+6)],fill="#959CBB")
        cols=len(picks); pad=11; card_w=min(264,(914-(cols-1)*pad)//cols)
        margin=93 if cols==4 else 93+(914-(card_w*cols+(cols-1)*pad))//2
        strip=y+264
        for j,p0 in enumerate(picks):
            sx=margin+j*(card_w+pad); mid=sx+card_w/2
            tint,accent=CHAPTER[j]
            if j<cols-1:
                next_mid=mid+card_w+pad;line(mid,strip,next_mid,strip,"#B9B1DA",3)
                d.polygon([(next_mid-22,strip-5),(next_mid-13,strip),(next_mid-22,strip+5)],fill="#8F82C2")
            d.ellipse((mid-13,strip-13,mid+13,strip+13),fill=accent,outline=PAPER,width=2)
            T(mid,strip-8,str(j+1),14,WHITE,True,"mt")
            line(mid,strip+13,mid,strip+26,"#B4AACD",2)
            whimsical=bool(scene_notes or series_by_range)
            rr(sx,strip+26,card_w,208 if scene_notes else 264 if whimsical else 213,tint,12)
            sparkle(sx+card_w-16,strip+36,6,"#ADB3CE")
            stop=p0["range"]
            headline=(stations.get(stop) if scene_notes.get(stop) else None) or "时段 "+stop[:5]
            if whimsical:
                T(sx+12,strip+39,fit(headline,21,card_w-22,True),21,accent,True)
                T(sx+12,strip+72,stop,16,NAVY,True)
                T(sx+card_w-11,strip+73,str(p0["count"])+" 条",14,accent,False,"rt")
            else:
                T(sx+12,strip+38,stop,18,accent,True)
                T(sx+card_w-11,strip+42,str(p0["count"])+" 条",14,accent,False,"rt")
            comment=scene_notes.get(stop)
            if comment:
                for n,row in enumerate(wrap(comment,18,card_w-11)[:4]):
                    T(sx+12,strip+106+24*n,row,18,NAVY)
            for k,v in enumerate([] if comment else p0["picks"][:2]):
                yy=strip+(105 if whimsical else 78)+k*75
                if k:dots(sx+11,yy-10,sx+card_w-9,"#BAC4DA")
                T(sx+12,yy,v["time"],15,accent,True)
                text=wrap(v["title"],16,card_w-19)
                for q,item in enumerate(text[:2]):
                    if q==1 and len(text)>2:item=fit(item+"…",16,card_w-22)
                    T(sx+12,yy+21+22*q,item,16,NAVY)
            if stop in series_by_range:
                one=series_by_range[stop]
                badge(sx+12,strip+(196 if scene_notes else 249),f"同系列 ×{one['count']}  ·  标题识别",min(card_w-23,178),PAPER,accent)
    else:T(93,y+130,"本次没有可展示的时间片段。",21,MUTED)
    if reviewed or deepest:
        yy=y+base+59
        dots(94,yy,1005,"#DBCBAC")
        badge(94,yy+16,"回看精选",105,PURPLE)
        T(217,yy+21,"每条说清为什么值得回去看。",18,MUTED)
        zz=yy+57
        for v,rh in zip(reviewed,sizes):
            rr(95,zz,908,rh-8,"#FFF2D7",10)
            video_title(110,zz+8,fit(v["display_title"],20,521,True),20,True)
            T(985,zz+10,fit(position_line(v),17,358),17,PURPLE,True,"rt")
            multi(110,zz+38,v["reason"],19,856,NAVY,step=28)
            zz+=rh
        if deepest:
            T(94,zz+9,fit(f"最远保存位点 {mmss(deepest['position'])} · {deepest['title']}",17,894,True),17,MUTED)
            zz+=29
        T(94,zz+9,f"本次 {progress.get('available',0)} 条有数值位点；片长和位点都不是实际观看时间。",16,MUTED)
    y+=h+40

    # The desk illustration has two intentionally empty areas: a circular lens
    # and a ticket. Put all chart ink inside those insets, never across the mascot.
    length=daily.get("lengths"); slices=category_slices(count,e.get("tags",[]),e["top_tags_labelled"])
    has_note=bool(section_notes.get("categories"))
    art_x=94; art_y=y+113; art_width=910
    art=scene("desk") if raster is not None else None
    # An installation without the bundled landscape asset gets clean chart cards:
    # the generic mascot fallback has no lens or ticket to align with.
    illustrated=art is not None and art.width*477==art.height*1240
    art_height=round(art_width*477/1240) if illustrated else 249
    divider=art_y+art_height+10
    h=divider-y+55+(37 if length else 0)+(35 if has_note else 0)
    rr(X0+5,y+7,W,h,"#C9D7F5",23);rr(X0,y,W,h,"#F4F0FF",23)
    title(91,y+24,"03","今天看了哪些分区？",PURPLE,"CATEGORY MIX")
    tape(108,y-10,94,21,"#ECE2FA","#D6C3F3")
    T(93,y+79,f"{e['top_tags_labelled']} / {count} 条有平台标签。标题词另列，不代替分区。",19,MUTED)
    if illustrated:
        artwork("desk",art_x,art_y,art_width,1,(art_x,art_y,art_x+art_width,art_y+art_height))
        # Anchors on live-desk.png measured from its transparent canvas.
        cx=art_x+round(art_width*.206);cy=art_y+round(art_height*.48)
        legend_x=art_x+round(art_width*.585);legend_right=art_x+round(art_width*.925)
        legend_center=art_y+round(art_height*.502)
    else:
        rr(art_x,art_y,287,art_height,"#E8DFFF",18)
        rr(405,art_y,599,art_height,"#FBF8FF",18)
        cx,cy=art_x+143,art_y+art_height//2
        legend_x,legend_right,legend_center=431,981,cy
    r=98
    circle=(cx-r,cy-r,cx+r,cy+r)
    d.ellipse(circle,fill="#D2DAEF")
    if slices:
        used=0
        for v in slices:
            a=-90+360*used/count
            used+=v["count"]
            d.pieslice(circle,a,-90+360*used/count,fill=v["color"])
    inner=64
    d.ellipse((cx-inner,cy-inner,cx+inner,cy+inner),fill="#FFF8EC" if illustrated else "#F9F6FF")
    T(cx,cy-43,str(count) if count else "—",43,NAVY,True,"mt")
    T(cx,cy+13,"条历史",19,PURPLE,True,"mt")
    gap=24
    for i,v in enumerate(slices):
        row_cy=legend_center+round((i-(len(slices)-1)/2)*gap)
        rr(legend_x,row_cy-6,13,13,v["color"],4)
        label_x=legend_x+22
        T(label_x,row_cy,fit(v["label"],18,legend_right-label_x-113,True),18,NAVY,True,"lm")
        T(legend_right,row_cy,f"{v['count']} 条 / {v['count']/count:.0%}",17,MUTED,False,"rm")
    if not slices:T(legend_x,legend_center,"暂无可绘制的分区记录。",19,MUTED,False,"lm")
    dots(94,divider,1003,"#C4B5E5")
    kw=e.get("keyword_details",[])[:5]
    words="  ·  ".join(f"{k['name']} {k['records']} 条" for k in kw) or "未命中预设词"
    T(96,divider+16,fit("标题词（非平台分区）  /  "+words,18,900,True),18,PURPLE,True)
    next_y=divider+52
    if length:
        cap="  ·  ".join(f"{label} {n} 条" for label,n in zip(("不足3分","3–10分","10–20分","20分以上"),length["buckets"]))
        T(96,next_y,"视频片长  /  "+cap+"  （不是实看时长）",17,MUTED)
        next_y+=37
    if has_note:
        T(96,next_y,fit(section_notes["categories"],17,902),17,NAVY,True)
    y+=h+40

    # Two-column collection of small designed video stubs, not cover thumbnails.
    radar=checkin.get("following") or {}
    posts=radar_picks or radar.get("items",[])[:4]
    sub=checkin.get("subscription") or {}
    expl=editorial.get("radar_note") or ""
    if radar_picks:
        row_h=[87+27*max(0,len(wrap(v["reason"],19,856))-1) for v in posts]
        h=172+sum(row_h)+(20+34*len(wrap(expl,20,880)) if expl else 0)
    else:h=175+max(1,(len(posts)+1)//2)*94
    h+=59
    ticket(X0,y,W,h,"#EDF8F2","#C6D9E4","#BBDDD0","#D6EDDF")
    title(91,y+24,"04","关注更新｜我会先点开这几条" if radar_picks else "关注 UP 今天发了什么？",MINT,"FOLLOWING / NEW POSTS")
    tape(835,y-12,119,22,"#D8EFE3","#BFE3D1")
    artwork("pocket",831,y+48,211,.86,(818,y+52,1041,y+170),-4)
    stamp=radar.get("observed_at")
    subtitle=(f"核实 {radar['count']} 条当日投稿，"+(f"按相关度挑 {len(posts)} 条。" if radar_picks else
              f"列出最新 {len(posts)} 条。")+(f" 截至 {datetime.fromisoformat(stamp):%H:%M}。" if stamp else "")
              if radar.get("state")=="sample" else "这次没取得可核实的投稿，不能说没有更新。")
    T(93,y+80,fit(subtitle,19,813),19,MUTED)
    if radar_picks:
        zz=y+176
        if expl:zz=multi(94,zz,expl,20,877,MUTED,step=34)+12
        for i,(post,rh) in enumerate(zip(posts,row_h)):
            shade,ink=("#D7F0E6",MINT) if i%2==0 else ("#E2EBFC",BLUE)
            rr(94,zz,909,rh-9,shade,12)
            badge(109,zz+9,post["time"],66,ink)
            video_title(188,zz+11,fit(post["display_title"],20,533,True),20,True)
            by=post.get("author") or ""
            if post.get("duration"):by+=f" · 片长 {mmss(post['duration'])}"
            T(985,zz+12,fit(by,16,277),16,ink,True,"rt")
            multi(110,zz+47,post["reason"],19,855,NAVY,step=27)
            zz+=rh
    else:
        for i,post in enumerate(posts):
            x=93+i%2*462; yy=y+171+(i//2)*94; tint="#D7F0E6" if i%2==0 else "#E1EAFB"; accent=MINT if i%2==0 else BLUE
            rr(x,yy,444,82,tint,11); badge(x+11,yy+10,post["time"],67,accent)
            dots(x+87,yy+15,x+431,"#AAC7C6")
            video_title(x+11,yy+46,fit(post["title"],17,423,True),17,True)
            T(x+84,yy+17,fit(post["author"],15,310),15,MUTED)
            if post["seen_in_today_history"]:T(x+431,yy+17,"今日已留痕",15,MINT,True,"rt")
        if not posts:
            status=("已核实的动态中没有当日视频投稿。" if radar.get("state")=="sample" and radar.get("crossed_start") else "未取得足够动态，不能判断当天有没有投稿。")
            T(93,y+188,status,21,MUTED)
    T(93,y+h-38,"账号合集、追番及订阅更新，本次未取得可核实数据。",17,MUTED)
    y+=h+42

    # Render operational evidence, not inventory totals; the receipt below lists real changes.
    ops_source=(model.get("source_status") or {}).get("activity") or {}
    rows={v["kind"]:v for v in (model.get("period_extra") or {}).get("activity_changes",[])}
    h=308;ticket(X0,y,W,h,"#FFF4F2","#D4D8EF","#EDCCCE","#F6DADF")
    title(91,y+24,"05","今天的操作记录",PINK,"ACTIVITY RECEIPT")
    tape(221,y-10,108,22,"#F5DDE5","#ECBCCF")
    sparkle(919,y+79,10,"#DB95AE");sparkle(944,y+83,6,"#DCA6B7")
    acquisition="只列有证据的变化；读取失败或缺期初清单不算零操作。"
    T(93,y+83,fit(section_notes.get("operations") or acquisition,19,817),19,MUTED)
    from bili_activity_diff import summary
    for x,kind,label,tint,acc in [(93,"favorites","收藏",PEA,PINK),(550,"queue","稍后再看",ICE,BLUE)]:
        state=ops_source.get(kind)
        if row:=rows.get(kind):
            value=summary(row)
            desc=("已核实覆盖的收藏记录" if kind=="favorites" and not row.get("partial") else
                  "仅核实部分收藏" if kind=="favorites" else "按清单实际采集时间比较，见明细")
        elif state in ("verified","comparable"):
            value="已核对"
            desc="未发现可核实的新增" if kind=="favorites" else "两份清单无变化"
        elif state in ("sample","snapshot"):
            value="部分覆盖" if kind=="favorites" else "缺期初清单"
            desc="未扫完收藏夹，不能判断全天" if kind=="favorites" else "已存完整快照，下期可作对照"
        else:
            value="采集未完成"
            desc="暂不能判断新增或移出"
        rr(x,y+120,440,101,tint,13);T(x+16,y+131,label,17,acc,True)
        T(x+17,y+152,fit(value,24,405),24,acc,True)
        T(x+17,y+188,fit(desc,16,404),16,NAVY)
    artwork("scroll",668,y+226,401,.30,(671,y+225,1041,y+h-10),-4)
    dots(93,y+239,1000,"#C99CAB")
    T(93,y+h-40,"点赞、投币、分享、评论和弹幕：本次没有取得个人操作日志。",18,MUTED)
    y+=h+38
    dots(60,y,1041,"#9FB5E6")
    T(60,y+22,"B 站数据手账  /  一次性日报  /  未投递邮件",17,MUTED)
    T(1038,y+22,f"{model['start'][5:].replace('-','.')} · {clock}",18,BLUE,True,"rt")
    return y+69
