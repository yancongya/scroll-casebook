"""Structured note blocks, shared by the slide-like PNG and HTML renderer."""
import re
from html import escape
from .study import safe_text

BLOCKS={
 "practical":("route","steps","check","warning"),
 "theory":("concept","relation","example","warning"),
 "case":("comparison","decision","tradeoff","warning"),
}
LABELS={"route":"操作路径","steps":"动手步骤","check":"验收标准","warning":"易错提醒",
        "concept":"核心概念","relation":"关系图","example":"例子","comparison":"方案对照",
        "decision":"为什么选它","tradeoff":"适用边界"}
ICONPATH={
 "route":"M3 6h12m-4-4 4 4-4 4M3 14h10",
 "steps":"M2 4h3m3 0h10M2 10h3m3 0h10M2 16h3m3 0h10",
 "check":"m3 10 4 4 9-9",
 "warning":"M10 2 19 18H1L10 2Zm0 6v4m0 3v.3",
 "concept":"M10 2v16M2 10h16M4 4l12 12M16 4 4 16",
 "relation":"M3 10h14m-5-5 5 5-5 5",
 "example":"M3 3h14v14H3zm3 4h8m-8 4h5",
 "comparison":"M10 3v14M2 6h5M2 11h5m6-5h5m-5 5h5",
 "decision":"M4 5h12m-6 0v12m-4-4 4 4 4-4",
 "tradeoff":"M3 5h14M10 5v12M5 17h10M4 5 1 12h6L4 5Zm12 0-3 7h6l-3-7Z",
}
SEQUENCE={"route","steps","relation"}
MULTI={"comparison"}
COLOR={"route":"blue","steps":"blue","check":"green","warning":"amber","concept":"violet","relation":"violet",
       "example":"blue","comparison":"violet","decision":"green","tradeoff":"amber"}
INLINE=re.compile(r"\[\[([^\[\]\r\n]{1,55})\]\]")


def safe(value,limit=500):
    value=safe_text(value,limit).strip()
    if not value:raise ValueError("empty note block field")
    return value


def normalize(profile,raw):
    if not isinstance(raw,list) or not 1<=len(raw)<=12:
        raise ValueError("note blocks need 1–12 entries")
    out=[]
    for b in raw:
        if not isinstance(b,dict) or b.get("type") not in BLOCKS[profile]:
            raise ValueError("note block not supported by selected preset")
        kind=b["type"]
        row={"type":kind,"label":safe(b.get("label") or LABELS[kind],60)}
        if kind in SEQUENCE:
            if not isinstance(b.get("items"),list) or not 2<=len(b["items"])<=8:raise ValueError("sequence needs 2–8 items")
            row["items"]=[safe(v,240) for v in b["items"]]
        elif kind in MULTI:
            if not isinstance(b.get("choices"),list) or not 2<=len(b["choices"])<=4:raise ValueError("comparison needs 2–4 choices")
            if not all(isinstance(v,dict) for v in b["choices"]):
                raise ValueError("comparison choices need name and body")
            row["choices"]=[{"name":safe(v.get("name"),85),"body":safe(v.get("body"),320)} for v in b["choices"]]
        else:
            row["body"]=safe(b.get("body"))
        out.append(row)
    return out


def plain(s):return INLINE.sub(r"\1",s)


def html_text(s):
    parts=INLINE.split(s)
    return "".join(f"<mark>{escape(v)}</mark>" if i%2 else escape(v) for i,v in enumerate(parts))


def md_text(s):return INLINE.sub(r"**\1**",s)


def render(b):
    kind=b["type"]
    icon=f'<svg class="block-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="{ICONPATH[kind]}"/></svg>'
    title=f'<h4>{icon}{escape(b["label"])}</h4>'
    if kind in SEQUENCE:
        content='<ol>'+''.join('<li>'+html_text(v)+'</li>' for v in b["items"])+'</ol>'
    elif kind in MULTI:
        content='<div class="choice-grid">'+''.join(f'<div><h5>{html_text(c["name"])}</h5><p>{html_text(c["body"])}</p></div>' for c in b["choices"])+'</div>'
    else:
        content='<p>'+html_text(b["body"])+'</p>'
    return f'<div class="note-block tone-{COLOR[kind]} kind-{kind}" data-kind="{kind}">{title}{content}</div>'


def md_rows(b):
    yield "#### "+b["label"]
    if "items" in b:
        for i,v in enumerate(b["items"],1):yield f"{i}. {md_text(v)}"
    elif "choices" in b:
        for v in b["choices"]:yield f"- **{md_text(v['name'])}**：{md_text(v['body'])}"
    else:yield md_text(b["body"])
    yield ""


def synopsis(b):
    if "items" in b:return " → ".join(b["items"])
    if "choices" in b:return "　/　".join(c["name"]+"："+c["body"] for c in b["choices"])
    return b["body"]
