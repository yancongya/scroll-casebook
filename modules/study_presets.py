"""Single source of truth for content presets and the note blocks they allow."""
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[1]
FILE=ROOT/"presets/study.json"
SCHEMA="casebook-presets/v1"
SHAPES={"sequence","choices","body"}
TONES={"blue","green","amber","violet"}
NAME=re.compile(r"[a-z][a-z0-9-]{0,30}")
ENGINE_KEYS={"vid2md":("interval","scene_threshold","no_ocr"),
             "video2course":("max_frames","scene_threshold","chunk_minutes")}
EDITORIAL=("tag","focus","body","ink","accent")
_CACHE={}


def load(path=None):
    file=Path(path or FILE)
    key=(str(file),file.stat().st_mtime_ns)
    if key not in _CACHE:
        data=json.loads(file.read_text(encoding="utf8"))
        problems=validate(data)
        if problems:
            raise ValueError("invalid preset registry: "+"；".join(problems))
        _CACHE.clear();_CACHE[key]=data
    return _CACHE[key]


def validate(data):
    out=[]
    if not isinstance(data,dict) or data.get("schema")!=SCHEMA:
        return ["unknown preset schema"]
    blocks=data.get("blocks")
    if not isinstance(blocks,dict) or not blocks:
        return ["blocks must be a non-empty object"]
    for name,b in blocks.items():
        if not NAME.fullmatch(name) or not isinstance(b,dict):
            out.append(f"block {name}: invalid name or shape");continue
        if not isinstance(b.get("label"),str) or not b["label"].strip():
            out.append(f"block {name}: label required")
        if not isinstance(b.get("icon"),str) or not b["icon"].strip():
            out.append(f"block {name}: icon path required")
        if b.get("tone") not in TONES:
            out.append(f"block {name}: tone must be one of {sorted(TONES)}")
        if b.get("shape") not in SHAPES:
            out.append(f"block {name}: shape must be one of {sorted(SHAPES)}")
    presets=data.get("presets")
    if not isinstance(presets,dict) or not presets:
        out.append("presets must be a non-empty object");return out
    for name,p in presets.items():
        if not NAME.fullmatch(name) or not isinstance(p,dict):
            out.append(f"preset {name}: invalid name or shape");continue
        if not isinstance(p.get("label"),str) or not p["label"].strip():
            out.append(f"preset {name}: label required")
        if not isinstance(p.get("guide"),str) or not p["guide"].strip():
            out.append(f"preset {name}: guide required")
        s=p.get("sampling")
        if (not isinstance(s,dict) or type(s.get("sample")) is not int or type(s.get("frames")) is not int
                or type(s.get("ocr")) is not bool or not 1<=s["sample"]<=120 or not 1<=s["frames"]<=120):
            out.append(f"preset {name}: sampling needs sample/frames 1–120 and a boolean ocr")
        if p.get("decide") is True:
            if "blocks" in p or "prompts" in p or "sections" in p:
                out.append(f"preset {name}: an undecided preset cannot also fix content style")
            continue
        prompts=p.get("prompts")
        if not isinstance(prompts,dict) or any(not isinstance(prompts.get(k),str) or not prompts[k].strip()
                                              for k in ("evidence","brief")):
            out.append(f"preset {name}: prompts.evidence and prompts.brief required")
        sections=p.get("sections")
        if not isinstance(sections,list) or len(sections)!=3 or any(not isinstance(x,str) or not x.strip() for x in sections):
            out.append(f"preset {name}: sections needs exactly three labels")
        allowed=p.get("blocks")
        if not isinstance(allowed,list) or not allowed or any(b not in blocks for b in allowed):
            out.append(f"preset {name}: blocks must name entries from the block catalog")
        engines=p.get("engines",{})
        if not isinstance(engines,dict) or any(k not in ENGINE_KEYS for k in engines):
            out.append(f"preset {name}: unknown engine key")
        for engine,params in engines.items():
            if not isinstance(params,dict) or any(k not in ENGINE_KEYS[engine] for k in params):
                out.append(f"preset {name}: unknown {engine} parameter")
        editorial=p.get("editorial")
        if editorial is not None and (not isinstance(editorial,dict)
                or any(not isinstance(editorial.get(k),str) or not editorial[k].strip() for k in EDITORIAL)):
            out.append(f"preset {name}: editorial needs {', '.join(EDITORIAL)}")
    return out


def presets(path=None):
    return load(path)["presets"]


def blocks(path=None):
    return load(path)["blocks"]


def preset(name,path=None):
    table=presets(path)
    if name not in table:
        raise ValueError(f"unknown preset: {name}")
    return table[name]


def decided(name,path=None):
    """A preset that fixes content style; `auto` still waits for an Agent decision."""
    return name!="auto" and preset(name,path).get("decide") is not True


def styles(path=None):
    """Presets an Agent may choose between."""
    return {k:v for k,v in presets(path).items() if v.get("decide") is not True}


def profile(name,depth="deep",path=None):
    """The sampling/label record embedded in evidence.json."""
    p=preset(name,path)
    s=dict(p["sampling"])
    if depth=="quick":
        s.update(sample=min(120,s["sample"]*2),frames=max(5,s["frames"]//2))
    prompts=p.get("prompts") or {}
    return {"label":p["label"],"sample":s["sample"],"frames":s["frames"],"ocr":s["ocr"],
            "prompt":prompts.get("evidence",""),"decide":p.get("decide") is True}


def candidates(path=None):
    """Everything an Agent needs to pick a content style from the evidence."""
    return [{"preset":k,"label":v["label"],"guide":v["guide"],
             "brief":v["prompts"]["brief"],"sections":v["sections"],
             "blocks":{b:blocks(path)[b]["label"] for b in v["blocks"]}}
            for k,v in styles(path).items()]


def editorial_theme(name,path=None):
    table=presets(path)
    p=table.get(name) if isinstance(table.get(name),dict) else None
    if not p or "editorial" not in p:
        p=next(v for v in styles(path).values() if "editorial" in v)
    e=p["editorial"]
    return e["tag"],e["focus"],e["body"],e["ink"],e["accent"]
