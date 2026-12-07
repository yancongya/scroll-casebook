"""Four editorial ticket layouts with shared visual vocabulary, not a shared dashboard."""
from datetime import date, timedelta
from draw_panel_illustrations import paste
from bili_periods import HOURS, WEEKDAYS
from bili_live_layout import COLORS, CAL_X,CAL_Y,CAL_W,CAL_H,LENS_X,LENS_Y,LENS_R,heat,lens_data

INK="#26345A"; MUTED="#566789"; BLUE="#284FBA"; LBLUE="#C9D9FE"; PINK="#AE3B6C"
PURPLE="#6A54B5"; TEAL="#157C6F"; GOLD="#ECD38D"; FAINT="#E9E5DA"; WHITE="#FFFFFF"
PASTELS=["#D9E5FD","#F0DDF1","#D5EBDE","#FBE5AE"]
SERIES=[BLUE,"#BC4E83","#288478","#8365BC","#A29BA8"]
HEAT=["#F3EDDF","#DCE9FF","#B4CCFA","#6A87DB","#304FA5"]

def body(model,y,d,T,rr,line,wrap,fit,multi,paper,raster,live_base=False):
    p=model["period_story"]; period=model["period"]; extra=model.get("period_extra")
    def card(h,n,title,sub,c):
        nonlocal y
        top=y; paper(y,h,n,title,sub,c)
        # Some cards are quiet. The headline, charts and annotations are painted afterward.
        if extra and n=="AI":
            paste(raster,"map",(706,y-72),409,.16,(60,y+1,1038,y+h-3),-9)
        elif extra and n=="04":
            paste(raster,"tape",(652,y+8),426,.47,(62,y+3,1039,y+287),-17)
        elif extra and n=="05" and "分区检票台" not in title:
            paste(raster,"orbit",(50,y+95),444,.30,(63,y+103,481,y+h-2),0)
            paste(raster,"orbit",(34,y+151),167,.96,(41,y+142,202,y+400),14)
        elif extra and n=="06":
            paste(raster,"pocket",(746,y+7),315,.16,(63,y+3,1037,y+h-2))
        elif extra and (n=="07" or "热力" in title or "日历" in title) and "季度热力卷轴" not in title:
            paste(raster,"map",(849,y-59),216,.22,(70,y+3,1034,y+h-2),-7)
        y+=h+40
        return top
    days=(date.fromisoformat(model["end_exclusive"])-date.fromisoformat(model["start"])).days
    status="合成演示 · 非个人历史" if p["example"] else ("完整覆盖" if p["complete"] else "部分覆盖 · 不外推")
    lead=wrap(p["lead"],24,884)
    yy=card(257+len(lead)*39,"AI",{"周":"这一周怎么刷的？","月":"哪些内容值得反复回来？","季":"口味有没有换挡？","年":"一本手账，四章回忆"}[period],status,PINK)
    for i,txt in enumerate(lead): T(94,yy+127+i*39,txt,24,INK)
    for i,(v,k) in enumerate([(p["records"],"历史留痕"),(p["unique"],"去重视频"),(f'{p["active"]}/{days}',"有记录的天数")]):
        x=94+i*307; z=yy+150+len(lead)*39
        rr(x,z,289,78,PASTELS[i],12);T(x+16,z+11,str(v),35,INK,True);T(x+16,z+52,k,18,MUTED)
    def tone(v,maxv):
        if v is None:return FAINT,MUTED
        i=0 if not v else min(4,1+int(4*(v-1)/max(1,maxv-1)))
        return HEAT[i],WHITE if i>=3 else INK
    def ranked(items,heading,small,unit,n,c):
        z=card(max(258,193+len(items)*65),n,heading,small,c)
        if not items: T(95,z+144,"样本里未发现可列出的重复留痕。",23,MUTED)
        maxv=max([v for _,v in items]+[1])
        for i,(k,v) in enumerate(items):
            s=z+128+i*65
            rr(94,s,43,32,PASTELS[i%4],8);T(115,s+4,f"{1+sum(other>v for _,other in items):02}",16,INK,True,"mt")
            T(150,s+3,fit(k,22,465,True),22,INK,True)
            rr(633,s+9,246,14,FAINT,7);rr(633,s+9,max(4,round(246*v/maxv)),14,c,7)
            T(999,s+3,f"{v} {unit}",22,c,True,"rt");line(150,s+45,998,s+45)
    def fmt(s):
        mins=s//60
        return (f"{mins//60} 小时 {mins%60:02d} 分" if mins>=60 else f"{mins} 分 {s%60:02d} 秒")
    def time_reel():
        if not extra:return
        top=extra["top_progress"]
        unit={"周":"日","月":"周","季":"月","年":"季度"}[period]
        z=card(588,"04","时长胶片 · 计时口径","把视频片长和保存进度拆开，别把片长当作实际观看时间。",BLUE)
        n=extra["runtime"]; valid=extra["duration_count"]; width=902
        T(95,z+125,fmt(n) if valid else "片长未知",45,BLUE,True)
        T(627,z+154,"视频片长合计 / 不是实看",20,BLUE,True,"rt")
        if valid:
            T(97,z+193,f"{valid} 部影片有可用片长 · 按视频去重",22,INK,True)
            T(97,z+230,"番剧、电影、电视剧的换算在末尾成就册。",18,MUTED)
        else:
            T(97,z+193,"当前快照未取得可核实的片长，不能折算。",21,MUTED)
        line(94,z+271,1002,z+271)
        T(95,z+294,f"保存进度 TOP 3 · 按{unit}",24,PINK,True)
        if not top:T(95,z+372,"没有足够的进度和片长记录，暂不排名。",23,MUTED)
        vmax=max([r[1] for r in top]+[1])
        for i,(k,v,count) in enumerate(top):
            a=z+338+i*63
            rr(95,a,width,48,"#DFE5F9",9)
            rr(95,a,round(width*v/vmax),48,["#BDCDFB","#E6CBF4","#EDCEE1"][i],9)
            for j in range(9): d.rectangle((111+j*24,a+3,121+j*24,a+6),fill="#FFF9EB")
            T(109,a+14,f"0{i+1}   {k}",20,INK,True);T(978,a+13,f"{fmt(v)}  /  {count} 部",20,INK,True,"rt")
        T(95,z+545,"各段按视频取最后可用保存进度，同一视频可在不同段出现；非实看、不可相加。",18,MUTED)
    def tags_board():
        if not extra:return
        cats=extra["categories"]; total=extra["category_total"]
        words=[v for v in model["agent_evidence"].get("keyword_details",[]) if v["videos"]>0]
        words=sorted(words,key=lambda v:(-v["videos"],v["name"]))[:5]
        z=card(642,"05","分区检票台 · "+("本季兴趣指纹" if period=="季" else "兴趣指纹"),"左边的镜头读官方分区，右边的票盘只统计标题关键词。",PURPLE)
        paste(raster,"desk",(74,z+118),956)
        cx=LENS_X; cy=z+LENS_Y;r=LENS_R
        cdata=lens_data(cats,total)
        if not live_base:
            d.ellipse((cx-r,cy-r,cx+r,cy+r),fill="#eee0bb")
            cursor=-90
            for i,(k,n) in enumerate(cdata):
                end=cursor+360*n/total;d.pieslice((cx-r,cy-r,cx+r,cy+r),cursor,end,fill=COLORS[i]);cursor=end
            d.ellipse((cx-74,cy-74,cx+74,cy+74),fill="#FFF7E5")
            T(cx,cy-34,str(total),43,INK,True,"mt");T(cx,cy+22,"带分区的独立视频",14,MUTED,False,"mt")
        for i,(k,n) in enumerate(cdata):
            x=98+(i%3)*301; a=z+508+i//3*30
            rr(x,a,13,13,COLORS[i],3)
            T(x+20,a-3,fit(f"{k} {n/total:.0%}",17,262),17,INK)
        T(623,z+216,"在标题里反复出现的词",21,INK,True)
        if not words:T(622,z+260,"没有可核实的标题词。",19,MUTED)
        for i,v in enumerate(words):
            a=z+250+i*29;x=623
            line(x,a+25,956,a+25,"#D2B688")
            T(x,a,fit(v["name"],17,227,True),17,INK,True);T(954,a,f'{v["videos"]} 部',16,INK,True,"rt")
        T(96,z+603,"关键词按独立视频去重；分区环图不把无标签的视频算入分母。",18,MUTED)
    def list_board():
        if not extra:return
        z=card(372,"06","片单还有多少没看完？","收藏看截止快照；待看只数期初没有、截止仍在列表的项目。",TEAL)
        f,q=[extra["lists"][k] for k in ("favorites","queue")]
        # Mint slip drawn last hides the bottom of the figure: the character peeks out from this ticket.
        paste(raster,"pocket",(781,z+5),260,1,(773,z+5,1040,z+210),-4)
        for i,(label,v) in enumerate((("收藏未看完",f),("新增待看 · 截止未看完",q))):
            x=95+i*459; a=z+135; rr(x,a,438,159,PASTELS[i+1],13)
            T(x+16,a+14,label,23,INK,True)
            T(x+16,a+52,f'{v["unfinished"]} 部' if v else "—",44,TEAL,True)
            T(x+16,a+113,f'{v["unknown"]} 部状态未知 / 共 {v["total"]} 部' if v else ("缺完整截止收藏快照" if i==0 else "缺同范围期初／截止快照"),19,MUTED)
        T(95,z+321,"状态未知不计入未看完；进出后又移走的待看条目无法由快照补回。",18,MUTED)
    def year_heat():
        if not extra:return
        count=extra["calendar"]; offset=extra["offset"]
        n=(len(count)+offset+6)//7; step=min(42,854//n)
        start=date.fromisoformat(model["start"]);m=max([r or 0 for r in count]+[1])
        if period=="季":
            z=card(503,"07","季度热力卷轴","展开一个季度的足迹。蓝色越深，历史记录越密；灰格是未知。",TEAL)
            paste(raster,"scroll",(69,z+128),964)
            a=z+CAL_Y
            for i in range(7):T(357,a+i*CAL_H+2,WEEKDAYS[i],13,MUTED)
            for i,v in enumerate(count):
                col,row=divmod(i+offset,7);x=CAL_X+col*CAL_W; day=start+timedelta(days=i)
                if day.day==1:T(x,a-33,str(day.month)+" 月",16,MUTED,True)
                if not live_base:rr(x,a+row*CAL_H,CAL_W-4,CAL_H-4,heat(v,m),4)
            T(95,z+465,"每格一天 · 记录条数不是观看时长",17,MUTED)
            return
        z=card(358,"07","年度热力邮票","每格一天；空格不是 0。",TEAL)
        a=z+183
        for i,r in enumerate(count):
            col,row=divmod(i+offset,7);x=129+col*step
            bg,_=tone(r,m); rr(x,a+row*18,step-2,15,bg,3)
            day=start+timedelta(days=i)
            if day.day==1:T(x,a-32,str(day.month)+"月",15,MUTED)
        for i in (0,2,4,6):T(97,a+i*18,WEEKDAYS[i],13,MUTED)
        paste(raster,"map",(942,z+13),112,.82,(933,z+20,1051,z+124),-7)
        for i,c in enumerate(HEAT):rr(776+27*i,z+322,17,14,c,3)
        T(95,z+317,"按有记录的数量着色；未覆盖日期单独留灰。",17,MUTED)
    if period=="周":
        z=card(638,"01","一周热力地图","星期 × 四小时 · 每格是历史记录数",BLUE)
        grid=p["grid"]; mx=max([v or 0 for row in grid for v in row]+[1])
        for j,label in enumerate(HOURS):T(260+j*132,z+139,label,21,MUTED,True,"mt")
        for i,row in enumerate(grid):
            a=z+179+i*55
            T(104,a+10,"周"+WEEKDAYS[i],22,INK,True)
            for j,v in enumerate(row):
                x=205+j*132; bg,fg=tone(v,mx)
                rr(x,a,110,43,bg,8); T(x+55,a+8,"—" if v is None else str(v),21,fg,True,"mt")
        paste(raster,"map",(935,z+526),116,.92,(924,z+524,1060,z+636),-4)
        T(95,z+585,"色越深，留痕越密。— 为未知或未到；0 仅用于已核实的空白。",19,MUTED)
        ss=p["segments"]; z=card(max(280,165+len(ss)*118),"02","翻回最密的几段","同一天内，间隔超过 30 分钟就另起一段；不是连续观看时长。",PINK)
        if not ss:T(95,z+147,"没有可展示的历史片段。",23,MUTED)
        for i,s in enumerate(ss):
            a=z+122+i*118
            rr(95,a,909,96,PASTELS[i%4],10); T(112,a+12,f"{s['start']}–{s['end']}",23,INK,True);T(984,a+14,f"{s['records']} 条",21,PINK,True,"rt")
            T(112,a+54,fit(" / ".join(s["examples"]),21,865),21,MUTED)
        time_reel()
    elif period=="月":
        cells=p["calendar"]; off=date.fromisoformat(model["start"]).weekday()
        nrows=(off+len(cells)+6)//7
        z=card(226+nrows*70,"01","把本月摊成一页日历","格子显示日留痕密度；按自然周排版，不拿无记录当作没看。",BLUE)
        mx=max([v["count"] or 0 for v in cells]+[1])
        for i,w in enumerate(WEEKDAYS):T(153+i*130,z+133,"周"+w,20,MUTED,True,"mt")
        for i,v in enumerate(cells):
            j=i+off; x=95+j%7*130; a=z+169+j//7*70; bg,fg=tone(v["count"],mx)
            rr(x,a,116,57,bg,9);T(x+11,a+9,v["label"],17,fg,True);T(x+105,a+27,"—" if v["count"] is None else str(v["count"]),19,fg,True,"rt")
        T(95,z+184+nrows*70,"日期下方数字是历史留痕条数。— 为未知或未到。",18,MUTED)
        paste(raster,"map",(932,z+27),119,.86,(935,z+36,1057,z+142),-10)
        ranked(p["creator_days"],"本月最常遇见的 UP","按出现过的不同日期排，同一天连刷只记一天。","天","02",PINK)
        ranked(p["revisit_days"],"隔几天又点到的内容","同一视频在不同日期出现才入列；不解读为播放次数。","天","03",TEAL)
        time_reel()
    elif period=="季":
        z=card(623,"01","三个月的分区构成","每月同一视频只计一次，按它最近可见的官方分区归类。",PURPLE)
        for i,r in enumerate(p["month_mix"]):
            a=z+141+i*119; den=r["total"]
            T(95,a,f"{r['month']:02d} 月",26,INK,True);T(1003,a+5,(f"分区覆盖 {den}/{r['identified']} 部"+(" · 部分" if r["state"]!="verified" else "")) if den else "样本不足",20,MUTED,False,"rt")
            rr(95,a+49,908,38,FAINT,9)
            if den:
                x=95; total=0
                for j,n in enumerate(r["parts"]):
                    total+=n; edge=95+round(908*total/den)
                    if edge>x:
                        d.rectangle((x,a+50,edge-1,a+85),fill=SERIES[j])
                        if edge-x>=71: T((x+edge)//2,a+57,f"{n/den:.0%}",16,WHITE,True,"mt")
                    x=edge
        for i,tag in enumerate(p["tags"]):
            x=95+(i%3)*302;a=z+517+(i//3)*37
            rr(x,a,17,17,SERIES[i],4);T(x+24,a-4,fit(tag,18,245),18,INK)
        s=p["shift"]
        z=card(315,"02","首月 → 末月","只有首末两个月均完整、且都有平台分区，才计算净变化。",TEAL)
        if s:
            T(95,z+134,f"{s[1]:+.1f} 个百分点",53,TEAL,True)
            T(97,z+215,fit(f"{s[0]} · 展示图中位移最大的主要分区",25,893),25,INK,True)
        else: T(95,z+144,"对照条件不足。本期只展示各月的样本构成。",24,MUTED)
        year_heat()
        time_reel()
    else:
        z=card(549,"01","用 12 个月回放这一年","每月按视频 ID 去重；月度去重数不能直接相加为全年去重数。",BLUE)
        mm=p["month_span"]; mx=max([r["unique"] or 0 for r in mm]+[1]); base=z+425
        for j in range(5): line(97,base-j*60,1003,base-j*60)
        for i,r in enumerate(mm):
            x=112+i*74; n=r["unique"]
            if n:
                h=max(5,round(n/mx*242));rr(x,base-h,42,h, (BLUE if r["state"]=="verified" else "#829DD6"),7)
                T(x+21,base-h-26,str(n),17,INK,True,"mt")
            elif n==0:T(x+21,base-25,"0",17,TEAL,True,"mt")
            else:T(x+21,base-24,"—",17,MUTED,True,"mt")
            T(x+21,base+15,r["label"].replace("月",""),18,MUTED,True,"mt")
        T(96,z+487,"深蓝：完整月 · 浅蓝：仅部分样本 · —：没有覆盖证据",19,MUTED)
        z=card(563,"02","四个季度，四页章节","按季度回看代表分区与独立视频数；代表分区按留痕数选。",PURPLE)
        for i,r in enumerate(p["chapters"]):
            x=95+(i%2)*462; a=z+131+(i//2)*190
            rr(x,a,441,169,PASTELS[i],14)
            T(x+17,a+14,f"CHAPTER  0{i+1}",18,BLUE,True)
            T(x+17,a+52,fit(r["lead_tag"] or "暂无代表分区",34,404,True),34,INK,True)
            n=r["unique"]; desc="本章覆盖未知" if n is None else f"{n} 部独立视频"+(" · 仅样本" if r["state"]!="verified" else "")
            T(x+17,a+117,desc,21,MUTED)
        ranked(p["rediscovered"],"这一年，重逢过的片子","同一视频在不同月份留下记录才入列。","个月","03",PINK)
        year_heat()
        time_reel()
    tags_board()
    list_board()
    y+=9
    line(60,y,1040,y,"#B8C9EC")
    T(62,y+24,"B 站数据手账  /  只读复盘  /  片长／进度均非实际观看时长",19,MUTED)
    T(1040,y+24,status,19,BLUE,True,"rt")
    return y+87
