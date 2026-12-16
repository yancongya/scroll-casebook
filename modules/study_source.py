"""Read public video context with the original Bili CLI; no write actions."""
import json
import os
from pathlib import Path
import re
import tempfile
from urllib.parse import urlsplit
from .study import local_cmd, read_json, safe_text, SCHEMA


STATS={"view":"播放","like":"点赞","coin":"投币","favorite":"收藏","danmaku":"弹幕","share":"分享"}


def context_links(description, comments):
    """Keep public resource references as quoted data, never fetch them."""
    links = []
    seen = set()
    for label, text in [("简介", description), *((c["id"], c["text"]) for c in comments)]:
        for raw in re.findall(r"""https://[^\s<>"'，。；、！？【】《》]+""", text or ""):
            link = raw.rstrip(".,;:!?)]）")
            try:
                parts = urlsplit(link)
                if (len(link)>500 or not parts.hostname or "." not in parts.hostname or
                        parts.username or parts.password or any(ord(c)<32 or c=="\\" for c in link)):
                    continue
            except ValueError:
                continue
            if link in seen:
                continue
            seen.add(link)
            links.append({"from":label,"url":link})
            if len(links)==8:
                return links
    return links


def trim(data,bv):
    if data.get("ok") is not True:
        raise ValueError("Bili CLI did not return media metadata")
    value=data["data"]; v=value["video"]
    if v.get("bvid")!=bv:
        raise ValueError("Bili response did not match this source video")
    comments=[]
    for n,c in enumerate(value.get("comments",[])[:12],1):
        msg=safe_text(c.get("message"),450).strip()
        if msg:
            comments.append({"id":f"C{n:02}","text":msg,"likes":c.get("like") if type(c.get("like")) is int else None})
    stats={k:v["stats"][k] for k in STATS if type((v.get("stats") or {}).get(k)) is int and v["stats"][k]>=0}
    return {"title":safe_text(v.get("title"),160),"creator":safe_text((v.get("owner") or {}).get("name"),100),
            "description":safe_text(v.get("description"),1400),"published_at":safe_text(v.get("published_at"),32),
            "stats":stats,"comments":comments,
            "comments_status":"sample" if comments else ("unavailable" if value.get("warnings") else "empty")}


def collect(bundle,binary,home,out):
    from PIL import Image, ImageOps
    bundle=bundle.resolve(strict=True)
    original=read_json(bundle/"evidence.json",32_000_000)
    if original.get("schema")!=SCHEMA:raise ValueError("unknown evidence bundle")
    if out.exists(): raise ValueError("choose a new source context directory")
    out.parent.mkdir(parents=True,exist_ok=True)
    env=os.environ.copy()
    if home:env["HOME"]=str(home.resolve(strict=True))
    results={}; cache={}
    with tempfile.TemporaryDirectory(dir=out.parent,prefix=".source-") as tmp:
        stage=Path(tmp)/"context";stage.mkdir(mode=0o700)
        for i,item in enumerate(original["items"],1):
            if item.get("type")!="video":continue
            m=re.match(r"https://www\.bilibili\.com/video/(BV[0-9A-Za-z]{10})(?:[/\?]|$)",item.get("url") or "")
            if not m:continue
            bv=m[1]
            if bv not in cache:
                try:
                    raw=local_cmd(binary,["video",bv,"--comments","--json"],timeout=45,env=env)
                    cache[bv]=trim(json.loads(raw),bv)
                except (ValueError,KeyError):
                    raw=local_cmd(binary,["video",bv,"--json"],timeout=35,env=env)
                    cache[bv]=trim(json.loads(raw),bv)
                    cache[bv].update(comments=[],comments_status="unavailable")
            source=dict(cache[bv]);source["bvid"]=bv
            if not (stage/f"{bv}.jpg").exists():
                dl=Path(tmp)/bv;dl.mkdir(exist_ok=True)
                try:
                    local_cmd(binary,["image","video",bv,"-o",str(dl.resolve()),"--json"],timeout=45,env=env)
                    choices=sorted(p for p in dl.iterdir() if p.name.startswith(f"video-{bv}-cover.") and p.is_file() and not p.is_symlink() and p.stat().st_size<10_000_000)
                    if choices:
                        with Image.open(choices[0]) as art:
                            if art.width*art.height>24_000_000:raise ValueError("unexpected cover image size")
                            pic=ImageOps.contain(art.convert("RGB"),(1200,1200))
                            pic.save(stage/f"{bv}.jpg",quality=89,optimize=True)
                except (ValueError,OSError):
                    pass
            if (stage/f"{bv}.jpg").is_file():source["cover"]=f"{bv}.jpg"
            results[str(i)]=source
        if not results:
            raise ValueError("bundle contains no Bilibili source video")
        (stage/"sources.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf8")
        stage.rename(out)
    return results
