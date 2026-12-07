"""Read-only achievement graphics; each count names its actual unit."""
INK="#26345A"; MUTED="#506389"; PAPER="#FFF9EB"; BLUE="#2C59B9"; PINK="#AA3871"; TEAL="#167D73"
COLORS=("#E0EBFF","#F5DDEB","#F7E9BB")
UNITS=(("番剧",23,"集"),("电影",90,"部"),("电视剧",45,"集"))

def equivalence(seconds):
    return [{"name":name,"minutes":mins,"unit":unit,"value":round(seconds/(mins*60),1)}
            for name,mins,unit in UNITS]

def emblem(d,x,y,kind,col,small=False):
    def b(a,c,e,f):return (x+a,y+c,x+e,y+f)
    if kind=="film":
        d.rounded_rectangle(b(0,3,25,20),4,fill=col)
        for i in range(3):
            j=i*7+3
            for k in (5,17):d.rectangle(b(j,k,j+4,k+1),fill="#FFFFFF")
    elif kind=="anime":
        d.polygon([(x+13,y),(x+17,y+8),(x+25,y+11),(x+17,y+15),(x+13,y+23),(x+9,y+15),(x+1,y+11),(x+9,y+8)],fill=col)
        d.ellipse(b(9,8,17,16),fill="#FFFFFF")
    else:
        d.line([(x+8,y),(x+13,y+5),(x+17,y)],fill=col,width=3)
        d.rounded_rectangle(b(1,5,25,21),4,fill=col)
        d.rounded_rectangle(b(5,8,19,18),2,fill="#FFFFFF")
    return x+30

def draw_album(y,d,T,rr,line,model):
    data=model.get("period_extra")
    if not data:return y
    c=data["checkins"]; ops=data["lists"]
    rr(62,y+6,983,578,"#C8D6F2",17)
    rr(56,y,983,578,PAPER,17)
    rr(90,y+27,49,35,"#6349A2",9);T(115,y+33,"★",20,"#FFFFFF",True,"mt")
    T(158,y+24,"我的观影成就册",35,INK,True)
    T(91,y+83,"把取得片长的独立视频放在一起折算。三个都是同一份片长的比方，不能相加。",19,MUTED)
    for i,t in enumerate(equivalence(data["runtime"])):
        x=92+i*304; a=y+125
        rr(x,a,286,126,COLORS[i],12)
        for j in range(9):
            d.rounded_rectangle((x+16+j*29,a+7,x+27+j*29,a+10),radius=1,fill=PAPER)
        col=(BLUE,PINK,"#976719")[i]; icon=("anime","film","tv")[i]
        T(x+15,a+24,f'{t["name"]}  /  {t["minutes"]} 分钟',18,INK,True)
        value=t["value"]
        if not data["duration_count"]:
            T(x+15,a+71,"片长未知",25,MUTED,True)
        else:
            if 1<=value<=4 and float(value).is_integer():
                for k in range(int(value)):emblem(d,x+16+k*33,a+68,icon,col)
                T(x+173,a+69,f'≈ {value:g} {t["unit"]}',21,col,True)
            else:
                emblem(d,x+17,a+68,icon,col)
                label=(f'< 0.1 {t["unit"]}' if not value else f'× {value:g} {t["unit"]}')
                T(x+55,a+63,label,29,col,True)
    line(92,y+276,1000,y+276)
    T(92,y+296,"打卡邮局",26,INK,True)
    T(999,y+300,"有记录才打卡 · 不等于每日完整覆盖",17,MUTED,False,"rt")
    items=[("历史留痕",c["records"],"条"),("独立视频",c["unique"],"部"),("重复留痕",c["revisits"],"条"),
           ("活跃打卡",c["active_days"],"天"),("连续留痕",c["streak"],"天"),
           ("新入收藏",ops.get("favorites_added"),"部"),("新入待看",ops["queue"]["total"] if ops["queue"] else None,"部")]
    for i,(name,v,unit) in enumerate(items):
        x=92+(i%4)*226;a=y+344+i//4*68
        rr(x,a,212,56,COLORS[i%3],10)
        T(x+11,a+17,name,17,INK,True)
        T(x+200,a+13,"—" if v is None else f"{v} {unit}",21,TEAL,True,"rt")
    tags="  /  ".join(f"{str(k)[:16]} {v} 天" for k,v in c["tags"]) or "无可核实分区"
    T(93,y+484,"分区打卡（一日同分区只记一次）："+tags,18,INK)
    T(93,y+525,"重复留痕不是播放次数；收藏和待看统计期末仍在列表的新增，— 表示缺快照。",18,MUTED)
    return y+611
