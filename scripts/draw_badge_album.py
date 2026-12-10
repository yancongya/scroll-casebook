"""Read-only achievement graphics; each count names its actual unit."""
from draw_panel_illustrations import paste
INK="#26345A"; MUTED="#506389"; PAPER="#FFF9EB"; BLUE="#2C59B9"; PINK="#AA3871"; TEAL="#167D73"
COLORS=("#E0EBFF","#F5DDEB","#F7E9BB")
def draw_album(y,d,T,rr,line,model,raster=None):
    data=model.get("period_extra")
    if not data:return y
    c=data["checkins"]; ops=data["lists"]
    rr(62,y+6,983,578,"#C8D6F2",17)
    rr(56,y,983,578,PAPER,17)
    rr(90,y+27,49,35,"#6349A2",9);T(115,y+33,"★",20,"#FFFFFF",True,"mt")
    period=model.get("period","")
    scope={"日":"今日","周":"本周","月":"本月","季":"本季","年":"本年"}.get(period,"本期")
    T(158,y+24,scope+"观影成就册",35,INK,True)
    T(999,y+37,model.get("start",""),17,MUTED,False,"rt")
    progress=model["progress_delta"]
    T(91,y+83,"保存进度变化 · 只比较同一视频的同一分 P，不等于实际观看时间。",19,MUTED)
    seconds=progress["positive_seconds"]
    value="暂无可比快照" if seconds is None else f"+{seconds//60} 分 {seconds%60:02d} 秒"
    rr(92,y+125,902,126,COLORS[0],12)
    if raster is not None and period=="日":
        paste(raster,"orbit",(711,y+298),342,.82,(714,y+316,1040,y+483),-8)
        paste(raster,"orbit",(726,y+105),288,.18,(715,y+126,987,y+249),-8)
    T(111,y+144,value,32,BLUE,True)
    note=("不把片长或单个保存位置折算成时间。" if seconds is None else
          f'{progress["days_compared"]} 天有可比样本 · {progress["comparable_parts"]} 个分 P 可比 · {progress["advanced_videos"]} 部视频进度上涨')
    T(111,y+198,note,19,MUTED)
    if progress.get("completed_markers") is not None:
        T(978,y+155,f'观察到完播标记 {progress["completed_markers"]} 条',18,TEAL,True,"rt")
    line(92,y+276,1000,y+276)
    T(92,y+296,"打卡邮局",26,INK,True)
    T(999,y+300,"有记录才打卡 · 不等于每日完整覆盖",17,MUTED,False,"rt")
    items=[("历史留痕",c["records"],"条"),("独立视频",c["unique"],"部"),("重复留痕",c["revisits"],"条"),
           ("活跃打卡",c["active_days"],"天"),("连续留痕",c["streak"],"天"),
           ("新入收藏",ops.get("favorites_added"),"部"),("新入待看",ops["queue"]["total"] if ops["queue"] else None,"部")]
    items=[x for x in items if x[1] is not None and not (period=="日" and x[0] in {"连续留痕","活跃打卡"})]
    for i,(name,v,unit) in enumerate(items):
        x=92+(i%4)*226;a=y+344+i//4*68
        rr(x,a,212,56,COLORS[i%3],10)
        T(x+11,a+17,name,17,INK,True)
        T(x+200,a+13,"—" if v is None else f"{v} {unit}",21,TEAL,True,"rt")
    tags="  /  ".join(f"{str(k)[:16]} {v} 天" for k,v in c["tags"]) or "无可核实分区"
    T(93,y+484,"分区打卡（一日同分区只记一次）："+tags,18,INK)
    T(93,y+525,"重复留痕不是播放次数；收藏和待看只计本期新增且期末仍在的条目。缺快照不显示。",18,MUTED)
    return y+611
