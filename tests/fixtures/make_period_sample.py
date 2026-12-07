"""Deterministic synthetic year; independent of any live account."""
from datetime import datetime,timedelta,timezone
import json, random

def sample():
    tz=timezone(timedelta(hours=8))
    start=datetime(2025,1,1,tzinfo=tz); end=datetime(2026,1,1,tzinfo=tz)
    rng=random.Random(131); length_rng=random.Random(627)
    items=[]; meta=[]
    labels=["动画杂谈","人文历史","数码科技","单机游戏","生活记录"]
    context=["动画运动分解","城市历史地图","开源工具工作台：建模与渲染","独立游戏观察","城市走读：街景调色"]
    for day in range(365):
        t=start+timedelta(days=day)
        if rng.random()<.28:continue
        for j in range(rng.randrange(1,6+t.month//3)):
            h=t+timedelta(hours=11 if j<2 else 20,minutes=(j%6)*9)
            c=(t.month//3)%5 if rng.random()<.64 else rng.randrange(5)
            key=day*14+j
            is_repeat=j==0 and day%2==0
            if is_repeat:c=1;key=7
            title="用地图读一座城" if is_repeat else f"{context[c]} · 第 {key%59+1:02d} 篇"
            r={"bvid":f"demo-{key:05}","author":["帧间放映室","小城地理课","开源工具集合","存档点编辑部","日常取景框"][c],
               "title":title,"viewed_at":h.isoformat()}
            d=1800 if is_repeat else length_rng.randrange(120,3500)
            progress=length_rng.choice([-1,d//3,d//2,d*9//10])
            items.append(r);meta.append({"bvid":r["bvid"],"viewed_at":r["viewed_at"],"site_tag":labels[c],"site_duration":d,"site_progress":progress})
    snaps=[]
    for i,t in enumerate((start,datetime(2025,10,1,tzinfo=tz),datetime(2025,12,1,tzinfo=tz),
                          datetime(2025,12,22,tzinfo=tz),datetime(2025,12,29,tzinfo=tz),end)):
        for kind in ("favorites","queue"):
            count=(17 if kind=="queue" else 42)+i*9
            snaps.append({"at":t.isoformat(),"complete":True,"scope":"synthetic-account",
                          "kind":kind,"items":[{"id":f"{kind}-{k}","state":("unfinished","unfinished","complete","unknown")[k%4]}
                                              for k in range(count)]})
    return {"schema":"media-steward/snapshot-v1","source":"bilibili","synthetic":True,"as_of":end.isoformat(),
            "verified_history_interval":{"start":start.isoformat(),"end_exclusive":end.isoformat()},"coverage":"合成测试", "items":items,"meta":meta,"period_list_snapshots":snaps}
if __name__=="__main__":print(json.dumps(sample(),ensure_ascii=False))
