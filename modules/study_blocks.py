"""Structured note blocks, shared by the slide-like PNG and HTML renderer."""
import re
from html import escape
from .study import safe_text
from .study_presets import blocks as catalog, preset

INLINE=re.compile(r"\[\[([^\[\]\r\n]{1,55})\]\]")


def allowed(profile):
    """Block types a preset may use; an undecided preset accepts none."""
    entry=preset(profile)
    return list(entry.get("blocks",[]))


def safe(value,limit=500):
    value=safe_text(value,limit).strip()
    if not value:raise ValueError("empty note block field")
    return value


def normalize(profile,raw):
    if not isinstance(raw,list) or not 1<=len(raw)<=12:
        raise ValueError("note blocks need 1–12 entries")
    table=catalog()
    usable=allowed(profile)
    out=[]
    for b in raw:
        if not isinstance(b,dict) or b.get("type") not in usable:
            raise ValueError("note block not supported by selected preset")
        kind=b["type"]
        spec=table[kind]
        row={"type":kind,"label":safe(b.get("label") or spec["label"],60)}
        if spec["shape"]=="sequence":
            if not isinstance(b.get("items"),list) or not 2<=len(b["items"])<=8:raise ValueError("sequence needs 2–8 items")
            row["items"]=[safe(v,240) for v in b["items"]]
        elif spec["shape"]=="choices":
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
    spec=catalog()[kind]
    icon=f'<svg class="block-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="{escape(spec["icon"],quote=True)}"/></svg>'
    title=f'<h4>{icon}{escape(b["label"])}</h4>'
    if spec["shape"]=="sequence":
        content='<ol>'+''.join('<li>'+html_text(v)+'</li>' for v in b["items"])+'</ol>'
    elif spec["shape"]=="choices":
        content='<div class="choice-grid">'+''.join(f'<div><h5>{html_text(c["name"])}</h5><p>{html_text(c["body"])}</p></div>' for c in b["choices"])+'</div>'
    else:
        content='<p>'+html_text(b["body"])+'</p>'
    return f'<div class="note-block tone-{spec["tone"]} kind-{kind}" data-kind="{kind}">{title}{content}</div>'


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
