"""Single source of truth for content presets and the note blocks they allow."""
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[1]
FILE=ROOT/"presets/study.json"
PROMPTS=FILE.with_name("study-prompts.json")
SAMPLING=FILE.with_name("study-sampling.json")
PROMPT_STAGES=("evidence","brief","outline","draft","review")
SCHEMA="casebook-presets/v1"
SHAPES={"sequence","choices","body"}
TONES={"blue","green","amber","violet"}
NAME=re.compile(r"[a-z][a-z0-9-]{0,30}")
ENGINE_KEYS={"vid2md":("interval","scene_threshold","no_ocr"),
             "video2course":("max_frames","scene_threshold","chunk_minutes")}
EDITORIAL=("tag","focus","body","ink","accent")
_CACHE={}


def _json(file):
    key=(str(file.resolve()),file.stat().st_mtime_ns,file.stat().st_size)
    if key not in _CACHE:
        for other in list(_CACHE):
            if other[0]==key[0]:
                del _CACHE[other]
        _CACHE[key]=json.loads(file.read_text(encoding="utf8"))
    return _CACHE[key]


def _catalog(file,schema,field):
    data=_json(file)
    if not isinstance(data,dict) or data.get("schema")!=schema or not isinstance(data.get(field),dict):
        raise ValueError("invalid preset catalog: "+file.name)
    return data[field]


def _with_domains(folder, category, base):
    """Optional trusted JSON packs may add entries; no imports or code execution."""
    result=dict(base)
    for file in sorted((folder/"study-domains").glob("*.json")):
        pack=_json(file)
        if (not isinstance(pack,dict) or pack.get("schema")!="casebook-study-domain/v1" or
                set(pack)-{"schema","presets","sampling","prompts"}):
            raise ValueError("invalid study domain: "+file.name)
        added=pack.get(category,{})
        if not isinstance(added,dict) or set(result)&set(added):
            raise ValueError(f"invalid or duplicate {category} in domain: {file.name}")
        result.update(added)
    return result


def prompt_packs(path=None):
    file=Path(path or PROMPTS)
    packs=_with_domains(file.parent,"prompts",_catalog(file,"casebook-study-prompts/v1","packs"))
    for name,pack in packs.items():
        if (not NAME.fullmatch(name) or not isinstance(pack,dict) or not pack or
                any(k not in PROMPT_STAGES or not isinstance(v,str) or not v.strip()
                    or len(v)>4000 for k,v in pack.items())):
            raise ValueError("invalid prompt pack: "+name)
    return packs


def workflow_prompts(path=None):
    file=Path(path or PROMPTS)
    expected={"scope":{"single","series","article","course"},"stages":{"outline","write","review","render"}}
    result={}
    for section,keys in expected.items():
        entries=_catalog(file,"casebook-study-prompts/v1",section)
        if entries.keys()!=keys or any(not isinstance(x,str) or not x.strip() or len(x)>4000 for x in entries.values()):
            raise ValueError("invalid workflow prompts: "+section)
        result[section]=entries
    return result


def overview_prompt(preset_name, path=None):
    """Independently editable writing guidance, not a render template."""
    file = Path(path or PROMPTS)
    data = _catalog(file, "casebook-study-prompts/v1", "overview")
    if (data.keys() != {"common","practical","theory","case","blender","fallback","review"} or
        any(not isinstance(v,str) or not v.strip() or len(v)>1200 for v in data.values())):
        raise ValueError("invalid overview prompt preset")
    style = preset_name if preset_name in {"practical","theory","case","blender"} else "fallback"
    return {"common":data["common"], "style":data[style], "review":data["review"]}


def auto_routing_prompt(path=None):
    file = Path(path or PROMPTS)
    data = _catalog(file, "casebook-study-prompts/v1", "routing")
    value = data.get("auto")
    if data.keys() != {"auto"} or not isinstance(value,str) or not value.strip() or len(value)>1200:
        raise ValueError("invalid auto routing prompt")
    return value


def sampling_profiles(path=None):
    file=Path(path or SAMPLING)
    profiles=_with_domains(file.parent,"sampling",_catalog(file,"casebook-study-sampling/v1","profiles"))
    for name,entry in profiles.items():
        if not NAME.fullmatch(name) or not isinstance(entry,dict):
            raise ValueError("invalid sampling profile: "+name)
        sample=entry.get("sampling")
        if (not isinstance(sample,dict) or type(sample.get("sample")) is not int or type(sample.get("frames")) is not int
                or type(sample.get("ocr")) is not bool or not 1<=sample["sample"]<=120 or not 1<=sample["frames"]<=120):
            raise ValueError("invalid sampling values: "+name)
        engines=entry.get("engines",{})
        if not isinstance(engines,dict) or any(k not in ENGINE_KEYS or not isinstance(v,dict) or
                any(field not in ENGINE_KEYS[k] for field in v) for k,v in engines.items()):
            raise ValueError("invalid sampling engine parameters: "+name)
    return profiles


def combine_prompts(refs,pack_path=None):
    table=prompt_packs(pack_path)
    if any(not isinstance(ref,str) or ref not in table for ref in refs) or len(set(refs))!=len(refs) or len(refs)>8:
        raise ValueError("prompt packs must be unique catalog IDs (maximum 8)")
    return {stage:"\n".join(table[ref][stage] for ref in refs if stage in table[ref])
            for stage in PROMPT_STAGES if any(stage in table[ref] for ref in refs)}


def load(path=None):
    file=Path(path or FILE)
    raw=_json(file)
    data={**raw,"presets":{}}
    for name,entry in _with_domains(file.parent,"presets",raw.get("presets",{})).items():
        p=dict(entry)
        if "sampling_ref" in p:
            ref=p["sampling_ref"]
            sampling=sampling_profiles(file.with_name(SAMPLING.name))
            if not isinstance(ref,str) or ref not in sampling or not isinstance(sampling[ref],dict):
                raise ValueError(f"preset {name}: invalid sampling profile")
            p.update({k:v for k,v in sampling[ref].items() if k in ("sampling","engines")})
        if "prompt_refs" in p:
            refs=p["prompt_refs"]
            if not isinstance(refs,list):
                raise ValueError(f"preset {name}: prompt_refs must be a list")
            p["prompts"]=combine_prompts(refs,file.with_name(PROMPTS.name))
        data["presets"][name]=p
    problems=validate(data)
    if problems:
        raise ValueError("invalid preset registry: "+"；".join(problems))
    return data


def composition(name, sampling=None, prompt_packs_=(), replace_prompts=False):
    entry=preset(name)
    sample_id=sampling or entry.get("sampling_ref")
    table=sampling_profiles()
    if sampling and sampling not in table:
        raise ValueError("unknown sampling profile: "+sampling)
    refs=list(prompt_packs_) if replace_prompts else list(dict.fromkeys([*entry.get("prompt_refs",()),*prompt_packs_]))
    prompts=combine_prompts(refs) if refs else ({} if replace_prompts else dict(entry.get("prompts",{})))
    return {"content":name,"sampling":sample_id,"prompt_packs":refs,"prompts":prompts,
            "sampling_settings":table[sampling]["sampling"] if sampling else entry["sampling"],
            "engines":table[sampling].get("engines",{}) if sampling else entry.get("engines",{})}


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
        if p.get("delivery", "standard") not in ("standard", "tested-blender"):
            out.append(f"preset {name}: unsupported delivery contract")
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
            out.append(f"preset {name}: unknown engine key");continue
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


def profile(name,depth="deep",path=None,sampling=None,prompt_packs_=()):
    """The sampling/label record embedded in evidence.json."""
    p=preset(name,path)
    combined=composition(name,sampling,prompt_packs_) if path is None else None
    s=dict(combined["sampling_settings"] if combined else p["sampling"])
    if depth=="quick":
        s.update(sample=min(120,s["sample"]*2),frames=max(5,s["frames"]//2))
    prompts=combined["prompts"] if combined else (p.get("prompts") or {})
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
