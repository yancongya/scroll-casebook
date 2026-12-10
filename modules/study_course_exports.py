"""Reuse video2course exporters with cited notes, without another model call."""
import importlib.util
from pathlib import Path
import shutil
import sys
from .study import SCHEMA, read_json
from .study_render import art_path, model_notes, display_time


def build_sections(model, bundle, notes, shots):
    lookup={e["id"]:(i,item,e) for i,item in enumerate(model["items"],1) for e in item["evidence"]}
    sections=[]
    if not notes:
        raise ValueError("cited notes required")
    for note in notes:
        i,item,_=lookup[note["refs"][0]]
        stamps=[];frames=[];sources=[]
        for k in note["refs"]:
            j,_,e=lookup[k]
            at=e.get("at",e.get("start"))
            if type(at) in (int,float) and j==i:
                stamps.append(at)
            sources.append(f"{j:02}/{display_time(e)} [{k}]")
            asset=art_path(j,e.get("image"))
            if not asset or e["type"] not in ("frame","figure"):
                continue
            src=bundle/asset
            if src.is_symlink() or not src.is_file() or not src.resolve().is_relative_to(bundle):
                raise ValueError("invalid referenced figure")
            p=shots/f"{j:02}-{src.name}"
            if not p.exists():
                shutil.copyfile(src,p)
            frames.append({"path":str(p),"time":at or 0})
        sections.append({"heading":note["heading"],"summary":note["body"],"start":min(stamps,default=0),
             "chapter_title":item["title"] if len(model["items"])>1 else "",
             "frames":frames,"key_points":["证据："+"；".join(sources)]})
    return sections


def run(script,bundle,notes_file,dest,fmt):
    model=read_json(bundle/"evidence.json",32_000_000)
    if model.get("schema")!=SCHEMA:
        raise ValueError("unknown evidence schema")
    notes=model_notes(model,read_json(notes_file))
    spec=importlib.util.spec_from_file_location("video2course_native",script)
    if not spec or not spec.loader:
        raise ValueError("invalid video2course script")
    native=importlib.util.module_from_spec(spec)
    sys.modules[spec.name]=native
    spec.loader.exec_module(native)
    dest.mkdir(mode=0o700)
    shots=dest/"screenshots";shots.mkdir()
    sections=build_sections(model,bundle,notes,shots)
    data={"title":model["title"],"overview":"刷案簿 · 带来源的研读笔记","sections":sections}
    formats=native.FORMAT_SETS[fmt]
    if "md" in formats:
        (dest/"notes.md").write_text(native.render_markdown(data,sections,"screenshots"),encoding="utf8")
    if "docx" in formats:
        native.render_docx(data,sections,dest)
    if "pptx" in formats:
        native.render_pptx(data,sections,dest)
    if "carousel" in formats:
        native.render_carousel(data,sections,dest)
    wanted={"md":"notes.md","docx":"notes.docx","pptx":"notes.pptx","carousel":"notes_carousel.html"}
    if not all((dest/wanted[fmt]).is_file() for fmt in formats):
        raise ValueError("one or more native exports were not produced")


if __name__=="__main__":
    _,script,bundle,notes,dest,fmt=sys.argv
    run(Path(script),Path(bundle),Path(notes),Path(dest),fmt)
