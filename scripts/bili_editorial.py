"""Optional Agent-written copy for the daily scrapbook, separate from data."""
import re
from collections import defaultdict
from bili_narrative import snippet

PART=re.compile(r"^(.{5,42}?)[（(]\s*(?:第\s*)?(\d{1,2})\s*(?:期|集)?\s*[）)]")

def title_series(by_slot,selection):
    found=defaultdict(dict)
    for key in selection:
        for row,t in by_slot[key]:
            match=PART.match(str(row.get("title") or ""))
            author=snippet(row.get("author"),30)
            if match and author:
                prefix=snippet(match.group(1),42)
                part=int(match.group(2))
                if part and part not in found[(key,prefix,author)]:
                    found[(key,prefix,author)][part]=t.strftime("%H:%M")
    out=[]
    for (key,prefix,author), ordering in found.items():
        ordinal=sorted(ordering)
        if len(ordinal)<2 or any(y!=x+1 for x,y in zip(ordinal,ordinal[1:])):
            continue
        out.append({"id":f"series-{key}-{len(out)+1}","title":prefix,"author":author,
                    "parts":ordinal[:12],"count":len(ordinal),
                    "range":f"{key*2:02d}:00–{key*2+2:02d}:00"})
    return sorted(out,key=lambda x:(-x["count"],x["range"],x["title"]))[:3]

def cleaned(value,maxchars):
    if not isinstance(value,str):return ""
    return snippet(value,maxchars)

def editorial_copy(model,draft):
    """Keep editing declarative; a guidance card needs a same-report source ID."""
    if model.get("period")!="日" or not isinstance(draft,dict):return {}
    evidence=model.get("daily_focus") or {}
    if draft.get("date")!=model.get("start"):
        raise ValueError("editorial date must match this daily report")
    series={v["id"]:v for v in evidence.get("series",[])}
    posts={p["bvid"]:p for p in (model.get("daily_checkin") or {}).get("following",{}).get("items",[])}
    slots={x["range"] for x in evidence.get("spotlight",[])}
    raw_labels=draft.get("stations") or {}
    labels={k:cleaned(v,9) for k,v in raw_labels.items() if k in slots} if isinstance(raw_labels,dict) else {}
    raw=draft.get("notes") or []
    notes=[cleaned(v,145) for v in raw[:2] if cleaned(v,145)] if isinstance(raw,list) else []
    suggestions=[]; seen=set();r=draft.get("suggestions") or []
    for item in r[:8] if isinstance(r,list) else []:
        if not isinstance(item,dict):continue
        ref=item.get("ref")
        if not isinstance(ref,str) or ref in seen:continue
        if ref in series:
            base=series[ref]; label="延续系列"; source=base["title"]+f" · 第 {base['parts'][0]}–{base['parts'][-1]} 期出现在历史"
        elif ref in posts:
            base=posts[ref];label="做个小样";source=base["author"]+" · "+base["title"]
        else:continue
        title,action,result=(cleaned(item.get(k),n) for k,n in (("title",13),("action",78),("result",37)))
        if not all((title,action,result)):continue
        suggestions.append({"kind":label,"title":title,"action":action,"result":result,"source":source,"ref":ref})
        seen.add(ref)
        if len(suggestions)==2:break
    def curated(key,basis,limit):
        result=[];picked=set()
        raw=draft.get(key)
        if not isinstance(raw,list):return result
        available={c["bvid"]:c for c in basis}
        for item in raw:
            ident=item.get("bvid") if isinstance(item,dict) else None
            if not isinstance(ident,str) or ident in picked or ident not in available:continue
            reason=cleaned(item.get("reason"),76)
            if not reason:continue
            item0=available[ident]
            concise=cleaned(item.get("short_title"),26) or item0["title"]
            result.append({**item0,"display_title":concise,"reason":reason})
            picked.add(ident)
            if len(result)==limit:break
        return result
    sl=draft.get("scene_notes") or {}
    scenes={k:cleaned(v,43) for k,v in sl.items() if k in slots and cleaned(v,43)} if isinstance(sl,dict) else {}
    radar=(model.get("daily_checkin") or {}).get("following",{})
    sections=draft.get("section_notes") or {}
    section_notes={k:cleaned(sections.get(k),86) for k in ("rhythm","categories","operations")} if isinstance(sections,dict) else {}
    return {"section_notes":section_notes,"title":cleaned(draft.get("title"),19),"notes":notes,"stations":labels,"suggestions":suggestions,
            "scene_notes":scenes,"history_picks":curated("history_picks",evidence.get("review_candidates",[]),3),
            "radar_picks":curated("radar_picks",radar.get("review_candidates",radar.get("items",[])),3),
            "radar_note":cleaned(draft.get("radar_note"),92)}
