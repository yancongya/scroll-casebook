"""A compact, model-neutral briefing from extracted evidence."""
import json
from .study import ROOT, SCHEMA, read_json, safe_text
from .study_presets import preset, decided, candidates, composition, workflow_prompts, auto_routing_prompt, blocks as block_catalog


def style_brief(name, sampling=None, prompt_packs=(), replace_prompts=False):
    """Either the fixed style in force, or the menu an Agent must choose from."""
    if decided(name):
        entry=preset(name)
        table=block_catalog()
        selected=composition(name,sampling,prompt_packs,replace_prompts)
        return {"preset":name,"label":entry["label"],"content_prompt":selected["prompts"].get("brief",""),
                "prompt_stages":selected["prompts"],"composition":{k:selected[k] for k in ("content","sampling","prompt_packs")},
                "sections":entry["sections"],
                "semantic_blocks":[{"type":b,"label":table[b]["label"],"shape":table[b]["shape"]} for b in entry["blocks"]]}
    return {"preset":None,"decide":True,
            "instruction":auto_routing_prompt(),
            "preset_candidates":candidates()}


def briefing(bundle,item=None,preset=None,prompt_packs=(),replace_prompts=None):
    data=read_json(bundle/"evidence.json",32_000_000)
    if data.get("schema")!=SCHEMA:
        raise ValueError("unknown evidence format")
    if item is not None and not 1<=item<=len(data["items"]):
        raise ValueError("no such item in this bundle")
    prompts=workflow_prompts()
    scope=prompts["scope"][data["kind"]]
    name=preset or data["preset"]
    previous=data.get("composition",{})
    packs=list(dict.fromkeys([*previous.get("extra_prompt_packs",()),*prompt_packs]))
    replace=previous.get("replace_prompts",False) if replace_prompts is None else replace_prompts
    # An Agent may choose a new content structure after extraction. Do not imply resampling.
    sampling=previous.get("sampling")
    style=style_brief(name,sampling,packs,replace)
    units=[]
    rows=data["items"] if item is None else [data["items"][item-1]]
    count=len(data["items"])
    budget=min(60,max(8,240//max(count,1)))
    for i,row in enumerate(rows,1):
        i=item if item is not None else i
        source=[e for e in row["evidence"] if e["type"] in ("article","subtitle")]
        if len(source)>budget:
            source=[source[j*(len(source)-1)//(budget-1)] for j in range(budget)]
        visuals=[e for e in row["evidence"] if e["type"] in ("frame","figure")]
        cues=[{k:e[k] for k in ("id","type","start","end","at","image") if k in e} |
              {"excerpt":safe_text(e.get("text") or e.get("ocr"),280)}
              for e in source+visuals[:min(14,budget)]]
        units.append({"item":i,"title":row["title"],"type":row["type"],
                      "duration":row.get("duration"),"coverage":row.get("coverage",[]),
                      "total_text_cues":sum(e["type"] in ("article","subtitle") for e in row["evidence"]),
                      "brief_cues":len(source),"evidence":cues})
    stages=[{"id":k,"instruction":v} for k,v in prompts["stages"].items()]
    if style.get("decide"):
        stages.insert(0,{"id":"preset","instruction":style["instruction"]})
    return {"schema":"casebook-study-workflow/v1","scope":data["kind"],"preset":name,
            "scope_prompt":scope,**style,"stages":stages,"units":units}


def save_briefing(bundle,dest,item=None,prompt_packs=(),replace_prompts=None):
    plan=briefing(bundle,item,prompt_packs=prompt_packs,replace_prompts=replace_prompts)
    from .study_adaptive import enabled,loosen
    if decided(plan["preset"]) and enabled(plan["preset"],plan):
        plan=loosen(plan)
    with dest.open("x",encoding="utf8") as f:
        json.dump(plan,f,ensure_ascii=False,indent=2)
