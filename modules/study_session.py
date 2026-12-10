"""The user-facing study session: acquire once, resume, or re-publish offline."""
from argparse import Namespace
from hashlib import sha256
import json
from pathlib import Path

from .study import acquire, entries, filehash, read_json
from .study_lesson import normal, publish
from .study_pipeline import run, status, validate_outline, merge_draft, write
from .study_visuals import stage_draft_visuals

SCHEMA="casebook-study-session/v1"

def input_spec(a):
    kind,title,rows=entries(a)
    # Pin requested inputs and acquisition knobs, not credentials or command paths.
    def local(p):
        p=Path(p).resolve(strict=True)
        st=p.stat()
        return [str(p),st.st_size,st.st_mtime_ns]
    records=[]
    for x in rows:
        row={k:v for k,v in x.items() if k in ("provider","source","part","type","title","subtitle","pictures")}
        if row.get("provider","local")=="local":
            row["source"]=local(row["source"])
        if row.get("subtitle"):row["subtitle"]=local(row["subtitle"])
        if row.get("pictures"):row["pictures"]=[local(p) for p in row["pictures"]]
        records.append(row)
    keys=("preset","sampling","depth","media_plugin","ocr","asr","ocr_lang","whisper_model")
    return {"kind":kind,"title":title,"items":records,**{k:getattr(a,k) for k in keys}}

def verify_release(folder):
    manifest=folder/"delivery.json"
    if not manifest.is_file():return False
    try:
        from .study_delivery import verify
        verify(folder)
        return True
    except (ValueError,OSError,KeyError,TypeError):
        return False

def retire_owned_media(work, rec):
    """Only disposable files created by this session, never an imported bundle."""
    if rec["mode"]!="acquired" or not (work/"adaptive-review.json").is_file():return
    bundle=work/"capture"
    if bundle.is_symlink():return
    model=read_json(bundle/"evidence.json",32_000_000)
    for i,item in enumerate(model["items"],1):
        if item.get("type")!="video":continue
        unit=bundle/f"item-{i:02}"
        if unit.is_symlink():continue
        for label in ("original","audio"):
            name=item.get(label)
            if name in {"video.mp4","video.mov","video.mkv","video.webm","audio.wav"}:
                media=unit/name
                if media.is_file() and not media.is_symlink():media.unlink()
    rec["retention"]="evidence-only"
    write(work/"session.json",rec)

def revise(a):
    old=a.revise_from.resolve(strict=True)
    work=a.out.resolve()
    if work==old or work.is_relative_to(old):raise ValueError("revision must use a separate output directory")
    if work.exists():raise ValueError("choose a fresh revision directory")
    src=old/"course"
    if not (src/"evidence.json").is_file() or not (old/"draft.json").is_file():
        raise ValueError("revision needs a completed pipeline directory with course and draft")
    if (src/"delivery.json").is_file() and not verify_release(src):
        raise ValueError("previous delivery failed integrity checks; restore it before revising")
    model=read_json(src/"evidence.json",32_000_000)
    base=read_json(old/"draft.json")
    outline=read_json(a.outline_file) if a.outline_file else {"outline":base["outline"]}
    validate_outline(model,outline)
    chosen={c["id"] for c in outline["outline"]}
    base["chapters"]=[c for c in base["chapters"] if c["id"] in chosen]
    incoming=read_json(a.draft_file) if a.draft_file else {"chapters":[]}
    stage=work.parent
    stage.mkdir(parents=True,exist_ok=True)
    import tempfile
    with tempfile.TemporaryDirectory(prefix=".study-revision-",dir=stage) as tmp:
        root=Path(tmp)/"revision";root.mkdir()
        stage_draft_visuals(base,old,root)
        if a.draft_file:stage_draft_visuals(incoming,a.draft_file.parent,root)
        notes,missing=merge_draft(outline,base,incoming)
        if missing:raise ValueError("revision missing new chapter text: "+",".join(missing))
        notes.update(schema="casebook-lesson/v1",outline=outline["outline"])
        lesson,index=normal(model,notes)
        if "editorial_coverage" in base:
            from .study_adaptive import coverage
            notes["editorial_coverage"]=coverage(model,lesson,index)
            write(root/"adaptive-review.json",notes["editorial_coverage"])
        write(root/"draft.json",notes);write(root/"outline.json",outline)
        sources=a.sources
        if not sources and (old/"session.json").is_file():
            pinned=read_json(old/"session.json").get("sources")
            if pinned and (Path(pinned)/"sources.json").is_file():sources=Path(pinned)
            elif pinned:raise ValueError("the original source metadata bundle is missing; supply --sources or restore it")
        from .study_adaptive import materialize
        preserved,_,_=materialize(src,root,model,outline,{"shots":[]})
        publish(preserved,root/"draft.json",root/"course",sources,a.standalone,src/"replication")
        write(root/"session.json",{"schema":SCHEMA,"mode":"revision","parent_sha256":filehash(src/"lesson.json"),
                                   "sources":str(sources.resolve()) if sources else None,
                                   "retention":"evidence-only"})
        if work.exists() or work.is_symlink():raise ValueError("revision destination appeared")
        root.rename(work)
    return "revised · no acquisition"

def dispatch(a):
    work=a.out.resolve()
    raw=bool(a.media or a.bili or a.manifest)
    count=sum(bool(x) for x in (a.media,a.bili,a.manifest,a.bundle,a.revise_from))
    if count>1:raise ValueError("choose one: --media, --bili, --manifest, --bundle or --revise-from")
    if a.status:
        if count:raise ValueError("--status does not open sources")
        phase=status(work)
        if (work/"session.json").is_file():
            rec=read_json(work/"session.json")
            phase["input_mode"]=rec.get("mode")
            phase["retention"]=rec.get("retention")
            if rec.get("source_lookup"):phase["source_lookup"]=rec["source_lookup"]
        if (work/"course").is_dir():
            phase["delivery_verified"]=verify_release(work/"course")
        return json.dumps(phase,ensure_ascii=False,indent=2)
    if a.revise_from:
        if a.agent_command or a.preset_file or a.prompt_pack or a.allow_download:
            raise ValueError("revision renders from saved evidence and an edited draft; it does not reacquire or start an Agent")
        return revise(a)
    fn=work/"session.json";rec=read_json(fn) if fn.is_file() else None
    if (work/"course").is_dir():
        raise ValueError("already published; use --status or --revise-from with a new --out")
    if rec and rec.get("schema")!=SCHEMA:raise ValueError("invalid study session")
    work.mkdir(mode=0o700,parents=True,exist_ok=True)
    if raw:
        spec=input_spec(a)
        digest=sha256(json.dumps(spec,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
        bundle=work/"capture"
        if rec and (rec["mode"]!="acquired" or rec.get("input_signature")!=digest):
            raise ValueError("acquisition inputs changed; use a new --out")
        # Write the intent before acquiring; if interrupted, an atomic completed capture can be reused.
        if rec is None:
            if bundle.exists() or bundle.is_symlink():raise ValueError("untracked capture directory")
            rec={"schema":SCHEMA,"mode":"acquired","input_signature":digest,"bundle":str(bundle),
                 "sources":str(a.sources.resolve()) if a.sources else None,"retention":"working"}
            write(fn,rec)
        if not (bundle/"evidence.json").is_file():
            acquire(Namespace(**{**vars(a),"out":bundle}),preview=False)
    elif a.bundle:
        bundle=a.bundle.resolve(strict=True)
        if rec and (rec.get("mode")!="imported" or rec.get("bundle")!=str(bundle)):
            raise ValueError("bundle changed after session start; use a new --out")
        if not (bundle/"evidence.json").is_file():raise ValueError("bundle has no evidence.json")
        if not rec:
            rec={"schema":SCHEMA,"mode":"imported","bundle":str(bundle),
                 "sources":str(a.sources.resolve()) if a.sources else None,"retention":"original-unmodified"}
            write(fn,rec)
    elif rec and rec.get("bundle"):
        bundle=Path(rec["bundle"])
        if not (bundle/"evidence.json").is_file():
            raise ValueError("acquisition did not finish; rerun with the original source options")
    else:
        raise ValueError("provide a source, --bundle, or --revise-from; use --status to inspect a session")
    # A normal Bili acquisition should not require the user to remember a second CLI.
    # Keep comments/description as context; absence does not turn into invented evidence.
    if (raw and a.bili_bin and not a.sources and not rec.get("sources")
            and not rec.get("source_lookup") and not (work/"plan.json").exists()):
        model=read_json(bundle/"evidence.json",32_000_000)
        if any((item.get("url") or "").startswith("https://www.bilibili.com/video/BV") for item in model["items"]):
            from .study import required
            from .study_source import collect
            context=work/"source-context"
            try:
                if not (context/"sources.json").is_file():
                    collect(bundle,required(a.bili_bin),a.auth_home,context)
                rec.update(sources=str(context),source_lookup="collected")
            except (OSError,ValueError,KeyError):
                rec["source_lookup"]="unavailable"
            write(fn,rec)
    sources=Path(rec["sources"]) if rec.get("sources") else a.sources
    if a.sources and sources.resolve()!=a.sources.resolve():
        raise ValueError("source metadata changed after session start")
    if a.sources and not rec.get("sources"):
        rec["sources"]=str(a.sources.resolve());write(fn,rec)
    result=run(bundle,sources,work,a.agent_command,a.outline_file,a.draft_file,a.preset_file,a.standalone,
               a.prompt_pack,a.replace_prompts,a.batch_size)
    if result=="published":retire_owned_media(work,rec)
    return result
