"""Allowlisted profile data; separate from account credentials and reading history."""
from datetime import datetime

def clean(value,limit):
    if not isinstance(value,str):return None
    # Collapse controls, whitespace, and directional format characters.
    from unicodedata import category
    value=" ".join("".join(" " if category(c)[0]=="C" else c for c in value[:4096]).split())
    return value[:limit] if value else None

def account(value):
    if not isinstance(value,dict): value={}
    def n(k):
        x=value.get(k);return x if type(x) is int and 0<=x<=10**12 else None
    def timestamp(key):
        try:
            d=datetime.fromisoformat(value.get(key))
            return d.isoformat() if d.tzinfo is not None else None
        except (ValueError,TypeError):return None
    date=timestamp("as_of")
    return {"name":clean(value.get("name"),64),"bio":clean(value.get("bio"),220),
            "published_videos":n("published_videos"),"followers":n("followers"),"as_of":date,
            "followers_as_of":(timestamp("followers_as_of") or date) if n("followers") is not None else None}

def compact(n):
    if n is None:return "未取得"
    if n<10000:return f"{n:,}"
    if n>=100_000_000:return (f"{n/100_000_000:.2f}".rstrip("0").rstrip("."))+" 亿"
    return (f"{n/10_000:.2f}".rstrip("0").rstrip("."))+" 万"

def read_current(query,now,operational_error=(),fetch_total=None,save_avatar=None,identify=None):
    status=query(["me","status"])
    if not isinstance(status,dict) or status.get("authenticated") is not True:return account(None)
    own=status.get("user") or {}
    uid=own.get("id")
    result={"name":own.get("name") or own.get("username"),"bio":own.get("sign"),"as_of":now}
    avatar=own.get("avatar")
    if isinstance(uid,(str,int)) and str(uid).isascii() and str(uid).isdigit():
        if identify:identify(str(uid))
        try:detail=query(["user",str(uid)])
        except operational_error:
            detail={}
        if isinstance(detail,dict) and str((detail.get("user") or {}).get("id"))==str(uid):
            verified=detail["user"]
            avatar=verified.get("avatar") or avatar
            result["bio"]=verified.get("sign") or result["bio"]
            result["followers"]=(detail.get("relation") or {}).get("follower")
            # Some adapters provide an explicit total; a paged video list is never a total.
            result["published_videos"]=detail.get("published_videos")
        if result.get("published_videos") is None and fetch_total:
            result["published_videos"]=fetch_total(str(uid))
        if save_avatar and avatar:save_avatar(avatar)
    return account(result)
