"""Read-only Bilibili classroom discovery with the existing private CLI session."""
import argparse
import json
import os
from pathlib import Path
import re
import stat
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

BASE="https://api.bilibili.com"
LIST="/pugv/pay/web/my/paid"
DETAIL="/pugv/view/web/season"
EP="/pugv/view/web/ep/list"
PATHS={LIST,DETAIL,EP}

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def existing_cookie(home):
    p=(home/".config/bilibili-cli/auth.json").resolve(strict=True)
    if not p.is_relative_to(home.resolve()):
        raise ValueError("course session file escapes the supplied private profile")
    s=p.stat()
    if not stat.S_ISREG(s.st_mode) or (os.name=="posix" and s.st_mode&0o077) or s.st_size>32768:
        raise ValueError("course lookup requires a private CLI session file")
    try:
        a=json.loads(p.read_text(encoding="utf-8"))
    except (ValueError,OSError):
        raise ValueError("invalid existing CLI session") from None
    keys={"sessdata":"SESSDATA","buvid3":"buvid3","buvid4":"buvid4","dedeuserid":"DedeUserID"}
    def safe(v):
        return isinstance(v,str) and 0<len(v)<=4096 and re.fullmatch(r"[!-~]+",v) and ";" not in v
    if not isinstance(a,dict) or not safe(a.get("sessdata")):
        raise ValueError("no existing Bilibili web session")
    return "; ".join(n+"="+a[k] for k,n in keys.items() if safe(a.get(k)))

class Classroom:
    def __init__(self,home):
        self.cookie=existing_cookie(home)
        self.http=build_opener(NoRedirect())
    def get(self,path,params):
        if path not in PATHS:raise ValueError("unsupported classroom read")
        r=Request(BASE+path+"?"+urlencode(params),headers={
            "Cookie":self.cookie,"User-Agent":"Mozilla/5.0","Referer":"https://www.bilibili.com/cheese/",
            "Origin":"https://www.bilibili.com","Accept":"application/json"})
        try:
            with self.http.open(r,timeout=18) as response:
                b=response.read(2_000_001)
            if len(b)>2_000_000:raise ValueError("oversize classroom response")
            result=json.loads(b)
        except HTTPError as e:
            raise ValueError(f"classroom HTTP {e.code}") from None
        except (OSError,URLError,ValueError):
            raise ValueError("could not read classroom response") from None
        code=result.get("code") if isinstance(result,dict) else None
        if type(code) is not int or code!=0:
            raise ValueError(f"classroom returned code {code if type(code) is int else 'unknown'}")
        if not isinstance(result.get("data"),dict):raise ValueError("unexpected classroom data structure")
        return result["data"]

def safe_text(value):
    if not isinstance(value,str):return ""
    return " ".join("".join(c for c in value if c.isprintable()).split())[:180]

def normalize(data):
    rows=data.get("data")
    if not isinstance(rows,list):raise ValueError("unexpected purchased-course list structure")
    out=[]
    for item in rows:
        if not isinstance(item,dict):raise ValueError("unexpected purchased-course row")
        sid=item.get("season_id") or item.get("id")
        if type(sid) is not int or sid<=0:raise ValueError("missing course identifier")
        out.append({"season_id":sid,"title":safe_text(item.get("title")),
                    "url":f"https://www.bilibili.com/cheese/play/ss{sid}"})
    return out

def list_owned(get,limit):
    n=20
    out={}
    total=None
    for page in range(1,6):
        d=get(LIST,{"pn":page,"ps":n})
        rows=normalize(d)
        t=d.get("total")
        if type(t) is int and t>=0:total=t
        if not rows:break
        for r in rows:out[r["season_id"]]=r
        if len(out)>=limit or (total is not None and len(out)>=total):break
        if len(rows)<n:break
    courses=list(out.values())[:limit]
    return {"schema":"casebook-classroom-list/v1","observed":len(courses),"total":total,
            "complete":total is not None and len(courses)==total,"courses":courses}

def verify_course(get,result,season):
    if not any(i["season_id"]==season for i in result["courses"]):
        raise ValueError("requested course is not in the scanned purchased list")
    d=get(DETAIL,{"season_id":season})
    info=d.get("user_status")
    if not isinstance(info,dict) or info.get("payed")!=1:
        raise ValueError("course detail did not confirm purchase for this session")
    e=get(EP,{"season_id":season,"pn":1,"ps":12})
    if not isinstance(e.get("items"),list):raise ValueError("unexpected episode structure")
    page=e.get("page")
    total=page.get("total") if isinstance(page,dict) else None
    return {"season_id":season,"purchase_verified":True,"total_episodes":total,
            "observed_episodes":len(e["items"]),"export_verified":False}

def cli(argv):
    p=argparse.ArgumentParser(prog="casebook study purchased",description="只读 B 站课堂的已购目录，不取媒体")
    p.add_argument("--auth-home",type=Path,required=True)
    p.add_argument("--limit",type=int,choices=range(1,101),metavar="1–100",default=20)
    p.add_argument("--verify-course",type=int)
    args=p.parse_args(argv)
    try:
        b=Classroom(args.auth_home)
        result=list_owned(b.get,args.limit)
        if args.verify_course is not None:result["course_check"]=verify_course(b.get,result,args.verify_course)
        print(json.dumps(result,ensure_ascii=False,indent=2))
        return 0
    except (ValueError,OSError) as e:
        print(str(e) if type(e) is ValueError else "could not load the existing private session",file=sys.stderr)
        return 2
