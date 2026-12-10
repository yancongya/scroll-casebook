"""Per-video editorial direction and bounded, local evidence screenshots."""
import copy
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
import shutil
import subprocess
import tempfile

from .study import read_json, safe_text, required
from .study_lesson import safe_asset

RULES=(
    "用当前源素材归纳，不混入其他项目、聊天或预设领域的事实。",
    "扫描全片和所有分P，可按主题重组。素材缺失时说明限制，不补造。时间戳作定位，不用来组织整篇流水账。",
    "让没看过原片的人知道它在讲什么、为什么有用；软件教程应说明从哪进入、关键动作和怎样看出做成了。",
    "概要可单独读懂：概括原片实际说了什么；操作类给简短的起点、关键动作和结果自检。理论或案例写清推理、例子或使用场景，不硬凑步骤。",
    "检查项留给写后自检。先顺着原片里的具体问题、证据或反差把原理和做法讲明白；需要读者按序操作时才列步骤。",
    "正文区分原片内容、你的判断和未实测建议。章节用真实证据编号；截图优先用能说明动作或差别的画面，不硬凑张数。"
)
LOCKED_PACKS={"blender","mechanical-rig"}

def enabled(profile,brief):
    return profile!="blender" and not LOCKED_PACKS.intersection(brief.get("composition",{}).get("prompt_packs",[]))

def loosen(brief):
    brief={**brief}
    # A routing label is still useful. Its canned sections and prose are not instructions.
    for k in ("sections","semantic_blocks","content_prompt"):
        brief.pop(k,None)
    brief["scope_prompt"]="范围由素材清单决定，呈现方式由 Agent 决定。"
    brief["stages"]=[{"id":"outline","instruction":"为此素材先给自己的取材方向和可选截图请求。"},
                     {"id":"draft","instruction":"成稿按证据和读者的问题组织；无需统一栏目。"}]
    brief["prompt_stages"]={k:v for k,v in brief.get("prompt_stages",{}).items()
                            if k in {"outline","draft","review"}}
    brief["hard_requirements"]=list(RULES)
    return brief

def editorial(outline, model):
    e=outline.get("editorial",{})
    if not isinstance(e,dict):
        raise ValueError("editorial must be an object")
    result={}
    for k,maxlen in (("reader",160),("takeaway",400),("draft_prompt",1200)):
        value=e.get(k,"")
        if not isinstance(value,str) or len(value)>maxlen:
            raise ValueError(f"invalid editorial {k}")
        result[k]=safe_text(value,maxlen).strip()
    known={c["id"]:c for c in outline["outline"]}
    requests=e.get("shots",[])
    if not isinstance(requests,list) or len(requests)>24:
        raise ValueError("at most 24 screenshot requests")
    shots=[];seen=set()
    for r in requests:
        if not isinstance(r,dict) or set(r)!={"chapter","at","why"} or not isinstance(r["chapter"],str):
            raise ValueError("shot request needs chapter, at and why")
        c=known.get(r["chapter"]); at=r["at"]
        why=safe_text(r["why"],200).strip()
        if (not c or model["items"][c["item"]-1]["type"]!="video" or type(at) not in (int,float)
            or not isfinite(at) or not c["start"]<=at<=c["end"] or
            not at<model["items"][c["item"]-1]["duration"] or not why):
            raise ValueError("shot timestamp needs to be inside its video chapter")
        at=round(at,3)
        if at>=model["items"][c["item"]-1]["duration"]:
            raise ValueError("shot is at the end of the video")
        key=(c["id"],at)
        if key in seen:
            continue
        seen.add(key)
        shots.append({"chapter":c["id"],"item":c["item"],"at":at,"why":why})
    result["shots"]=shots
    return result

def take_frame(src,dst,at):
    try:
        from .runtime import tool
        ff=required(tool("ffmpeg", "ffmpeg"))
        subprocess.run([ff,"-nostdin","-v","error","-protocol_whitelist","file,pipe",
                        "-ss",f"{at:.3f}","-i",str(src),"-map","0:v:0","-an",
                        "-frames:v","1","-vf",r"scale=min(1440\,iw):-2","-threads","1","-q:v","3",str(dst)],
                       check=True,timeout=35,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        from PIL import Image
        with Image.open(dst) as im:im.verify()
        return True
    except (OSError,ValueError,subprocess.SubprocessError):
        dst.unlink(missing_ok=True)
        return False

def materialize(bundle, work, model, outline, direction):
    """Copy only evidence media. Never alter the original bundle or attach the source video."""
    bundle=bundle.resolve()
    produced=work/"adaptive-evidence"
    token=sha256(json.dumps({"outline":outline["outline"],"direction":direction},sort_keys=True).encode()).hexdigest()
    if produced.exists():
        proof=read_json(produced/"shots.json")
        if proof["plan_sha256"]!=token:
            raise ValueError("editorial plan changed; use a fresh work directory")
        return produced,read_json(produced/"evidence.json",32_000_000),proof
    layout={c["id"]:c for c in outline["outline"]}
    rows=[]; data=copy.deepcopy(model)
    with tempfile.TemporaryDirectory(dir=work,prefix=".adaptive-") as d:
        stage=Path(d)/"evidence";stage.mkdir()
        for i,item in enumerate(data["items"],1):
            target=stage/f"item-{i:02}";target.mkdir()
            for row in item["evidence"]:
                key=safe_asset(bundle,i,row.get("image"))
                if key:shutil.copyfile(bundle/key,stage/key)
            item.pop("original",None);item.pop("audio",None);item.pop("subtitles",None)
        for j,shot in enumerate(direction["shots"],1):
            unit=shot["item"];item=data["items"][unit-1];c=layout[shot["chapter"]]
            owner=model["items"][unit-1]
            key=safe_asset(bundle,unit,owner.get("original"))
            original=bundle/key if key else None
            image=f"adaptive-shot-{j:03}.jpg";dest=stage/f"item-{unit:02}"/image
            e={**shot,"status":"unavailable"}
            if original and original.suffix.lower() in {".mp4",".mkv",".mov",".webm"} and take_frame(original,dest,shot["at"]):
                eid=f"I{unit:02}-ADAPT{j:03}"
                if any(x["id"]==eid for x in item["evidence"]):
                    raise ValueError("adaptive evidence ID conflicts with source")
                item["evidence"].append({"id":eid,"type":"frame","image":image,"at":shot["at"],
                                         "origin":"原片自动截图","ocr":None})
                e.update(status="captured",evidence_id=eid,actual_at=shot["at"])
            else:
                xs=[x for x in item["evidence"] if x["type"]=="frame" and c["start"]<=x["at"]<=c["end"]
                    and safe_asset(stage,unit,x.get("image"))]
                if xs:
                    near=min(xs,key=lambda x:abs(x["at"]-shot["at"]))
                    e.update(status="existing_frame",evidence_id=near["id"],actual_at=near["at"])
            rows.append(e)
        evidence={"schema":"casebook-adaptive-shots/v1","plan_sha256":token,"shots":rows}
        for n,x in [("evidence.json",data),("shots.json",evidence)]:
            (stage/n).write_text(json.dumps(x,ensure_ascii=False,indent=2),encoding="utf8")
        stage.rename(produced)
    return produced,data,evidence

def chapter_context(model,chapters):
    """Resample inside each chapter, not just from the beginning of the video."""
    result=[];limit=max(8,min(28,140//max(1,len(chapters))))
    for c in chapters:
        u=model["items"][c["item"]-1]; rows=u["evidence"]
        if u["type"]=="video":
            a,b=c["start"],c["end"]
            rows=[e for e in rows if e.get("start",e.get("at",-1))<=b and e.get("end",e.get("at",-1))>=a]
        texts=[e for e in rows if e["type"] in ("subtitle","article")]
        if len(texts)>limit:
            texts=[texts[i*(len(texts)-1)//(limit-1)] for i in range(limit)]
        images=[e for e in rows if e["type"] in ("frame","figure")]
        frames=(images if len(images)<=10 else [images[i*(len(images)-1)//9] for i in range(10)])
        result.append({"chapter":c["id"],"evidence":[{k:e[k] for k in ("id","type","start","end","at","image","origin") if k in e}
                 |{"excerpt":safe_text(e.get("text"),340)} for e in texts+frames]})
    return result

def choose_images(notes,proof):
    """An explicit author image wins; otherwise include the first useful requested shot."""
    for c in notes["chapters"]:
        if c.get("illustration"):
            continue
        ready=next((s for s in proof["shots"] if s["chapter"]==c["id"] and s.get("evidence_id")),None)
        if ready:
            ref=ready["evidence_id"];c["illustration"]=ref
            c["refs"]=list(dict.fromkeys([ref,*c.get("refs",[])]))[:12]
            c["illustration_caption"]="原片画面"
    return notes

def coverage(model,notes,index):
    units=[]
    covered={(i,k) for c in notes["chapters"] for k in c["refs"] for i in [index[k][0]]}
    for i,u in enumerate(model["items"],1):
        if u["type"]!="video":continue
        actual=[e.get("start",e.get("at")) for e in u["evidence"] if e["type"] in ("subtitle","frame")]
        picked=[e.get("start",e.get("at")) for e in u["evidence"] if (i,e["id"]) in covered]
        actual=[x for x in actual if isinstance(x,(int,float))];picked=[x for x in picked if isinstance(x,(int,float))]
        bins=lambda times:{min(2,int(t*3/u["duration"])) for t in times}
        units.append({"item":i,"duration":u["duration"],"latest_source_evidence_sec":max(actual,default=None),
            "latest_cited_evidence_sec":max(picked,default=None),
            "thirds_with_evidence_but_not_cited":sorted(bins(actual)-bins(picked))})
    return {"units":units,"meaning":"Evidence sampling, not a guarantee all spoken details were covered."}
