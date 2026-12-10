"""Read public account totals and store a bounded private avatar snapshot."""
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit, urlencode
from urllib.request import build_opener, Request, HTTPRedirectHandler
import json, os, re, tempfile

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def read_public(url,limit,kind):
    if not url:return None
    his=build_opener(NoRedirect())
    try:
        with his.open(Request(url,headers={"User-Agent":"Mozilla/5.0","Referer":"https://space.bilibili.com/"}),timeout=9) as r:
            if not r.headers.get_content_type().startswith(kind):return None
            data=r.read(limit+1)
            return data if len(data)<=limit else None
    except (OSError,ValueError):
        return None

def fetch_total(uid):
    if not isinstance(uid,str) or not re.fullmatch(r"[0-9]{1,20}",uid):return None
    raw=read_public("https://api.bilibili.com/x/space/navnum?"+urlencode({"mid":uid}),32768,"application/json")
    if not raw:return None
    try:
        reply=json.loads(raw)
        if reply["code"]!=0:return None
        n=reply["data"]["video"]
        return n if type(n) is int and 0<=n<=10**9 else None
    except (ValueError,KeyError,TypeError):return None

def avatar_url(value):
    try:
        p=urlsplit(value)
        if (p.scheme=="https" and not p.username and not p.password and p.port is None
            and re.fullmatch(r"i[0-9]+\.hdslb\.com",p.hostname or "")
            and p.path.startswith(("/bfs/face/","/bfs/garb/")) and not p.query and not p.fragment
            and all(32<ord(c)<127 for c in value)):
            return value
    except (ValueError,TypeError):pass
    return None

def save_avatar(url,path):
    from PIL import Image
    data=read_public(avatar_url(url),2_000_000,"image/")
    if not data:return False
    try:
        with Image.open(BytesIO(data)) as img:
            if max(img.size)>2048 or min(img.size)<16:return False
            img.thumbnail((256,256))
            clean=img.convert("RGBA")
        path=Path(path)
        path.parent.mkdir(parents=True,exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as out:
            tmp=Path(out.name)
        try:
            clean.save(tmp,format="PNG")
            os.replace(tmp,path)
        finally:tmp.unlink(missing_ok=True)
        return True
    except (ValueError,OSError,Image.DecompressionBombError):
        return False
