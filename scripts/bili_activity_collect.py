"""Bounded collection using the existing authenticated read-only CLI endpoints."""
import datetime as dt
import time
from bili_checkin import BV
from bili_activity_diff import title,legacy_queue
from bili_read_checkin import operation_snapshot
from steward import Stop

def read_favorites(query,lo,hi,max_pages=22,pause=time.sleep):
    result={"from":lo.isoformat(),"to":hi.isoformat(),"state":"sample","items":[]}
    found={}; pages=0; folders=query(["me","fav"])
    if not isinstance(folders,list):return {**result,"state":"unavailable"}
    if not folders:return {**result,"state":"verified"}
    reached=0
    for folder in folders:
        ident=folder.get("id")
        if type(ident) is not int or ident<=0:continue
        if folder.get("media_count")==0:reached+=1;continue
        n=1; last=None
        while pages<max_pages:
            page=query(["me","fav",str(ident),"--page",str(n)])
            pages+=1
            if not isinstance(page,dict) or page.get("folder_id")!=ident or not isinstance(page.get("items"),list) or page.get("page")!=n:break
            rows=page["items"]; boundary=False; valid=True
            for v in rows:
                stamp=v.get("favorited_unix");bv=v.get("bvid")
                if type(stamp) is not int or stamp<=0:
                    valid=False;continue
                if last is not None and stamp>last:valid=False
                last=stamp
                if stamp<lo.timestamp():boundary=True
                if lo.timestamp()<=stamp<hi.timestamp() and isinstance(bv,str) and BV.fullmatch(bv):
                    found[bv]={"id":bv,"title":title(v.get("title")),"at":dt.datetime.fromtimestamp(stamp,lo.tzinfo).isoformat()}
            if valid and (boundary or page.get("has_more") is False):reached+=1;break
            if not valid or not rows:break
            n+=1;pause(.45)
    # CLI folder endpoint returns at most 20; if it is full, completeness is not assumed.
    result["state"]="verified" if reached==len(folders) and len(folders)<20 else "sample"
    result.update(items=list(found.values()),pages=pages,folders_in_scope=len(folders),folders_verified=reached)
    return result

def capture(query,lo,hi,now,queue_query=None,*,skip_favorites=False,skip_queue=False):
    blocked=False
    outcomes={}
    def safe(args,reader,source):
        nonlocal blocked
        if blocked:return None
        try:return reader(args)
        except Stop as e:
            code=str(e)
            if code in {"rate_limited","permission_denied","not_authenticated","risk_control"}:blocked=True
            outcomes.setdefault(source,code)
            return None
    favorite={} if skip_favorites else read_favorites(lambda args:safe(args,query,"favorites"),lo,hi)
    queue=None
    if not skip_queue:
        queue=operation_snapshot(lambda *a:safe(list(a),queue_query or query,"queue"),[],now)
        queue["observed_at"]=dt.datetime.now(now.tzinfo).isoformat(timespec="seconds")
    return {"favorites":favorite,"queue":legacy_queue(queue),"access_blocked":blocked,"source_errors":outcomes,
            "queue_scan":{k:queue[k] for k in ("pages","total","complete")} if queue else None}
