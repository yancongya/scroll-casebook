"""Study orchestrator. Provider and media tools are independent of reports and cron."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.parse import urlsplit, parse_qsl
from . import study_presets

ROOT=Path(__file__).resolve().parents[1]
SCHEMA="casebook-study/v1"
BV=re.compile(r"BV[0-9A-Za-z]{10}")
MAX_SOURCE=2*1024**3

def local_cmd(name,args,timeout=120,cwd=None,env=None):
    try:
        result=subprocess.run([str(name),*map(str,args)],capture_output=True,timeout=timeout,cwd=cwd,env=env)
    except (OSError,subprocess.TimeoutExpired) as e:
        raise ValueError(f"{Path(name).name}: {type(e).__name__}") from None
    if result.returncode:
        raise ValueError(f"{Path(name).name}: failed ({result.returncode}); no login details logged")
    return result.stdout

def required(binary):
    found=shutil.which(str(binary)) if binary else None
    if not found:
        # Windows does not resolve extensionless executable scripts via PATHEXT.
        candidate=Path(binary) if binary else None
        if candidate and candidate.is_file():
            return str(candidate.resolve())
        raise ValueError(f"CLI unavailable: {binary or 'not configured'}")
    return str(Path(found).resolve())

def read_json(file,max_bytes=2_000_000):
    if Path(file).stat().st_size>max_bytes:raise ValueError("JSON input too large")
    return json.loads(Path(file).read_text(encoding="utf-8"))

def safe_text(s,n):
    if not isinstance(s,str):return ""
    return "".join(c for c in s if c in "\n\t" or (ord(c)>=32 and not 0x7f<=ord(c)<=0x9f))[:n]

def stable_bili(value):
    if BV.fullmatch(value):return f"https://www.bilibili.com/video/{value}/"
    u=urlsplit(value)
    if u.netloc not in {"www.bilibili.com","bilibili.com","m.bilibili.com"} or u.scheme!="https":
        raise ValueError("use a canonical HTTPS Bilibili BV URL")
    m=re.fullmatch(r"/video/(BV[0-9A-Za-z]{10})/?",u.path)
    if not m:raise ValueError("BV video URL expected")
    query=[(k,v) for k,v in parse_qsl(u.query) if k=="p"]
    if query and (len(query)!=1 or not re.fullmatch(r"[1-9][0-9]{0,3}",query[0][1])):
        raise ValueError("invalid Bilibili part number")
    return f"https://www.bilibili.com/video/{m[1]}/"+("?p="+query[0][1] if query else "")

def bili_part_url(value, requested):
    url=stable_bili(value)
    explicit=url.split("?p=",1)[1] if "?p=" in url else None
    if requested is None:return url
    part=str(requested)
    if not re.fullmatch(r"[1-9][0-9]{0,3}",part):raise ValueError("invalid part")
    if explicit and explicit!=part:raise ValueError("part conflicts with BV URL")
    return url if explicit else url+"?p="+part

def locate(path, suffixes):
    source=Path(path).resolve(strict=True)
    if not source.is_file() or source.suffix.lower() not in suffixes or source.stat().st_size>MAX_SOURCE:
        raise ValueError("expected supported local media (up to 2 GiB)")
    return source

def filehash(p):
    with p.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()

def mark(t):
    t=max(0,round(t*1000)); seconds,millis=divmod(t,1000); minutes,sec=divmod(seconds,60); hour,minute=divmod(minutes,60)
    return f"{hour:02}:{minute:02}:{sec:02}.{millis:03}"

def parse_time(text):
    fields=text.replace(",",".").split(":")
    if len(fields)==2:fields.insert(0,"0")
    if len(fields)!=3:raise ValueError("invalid timestamp")
    a,b,c=map(float,fields)
    return a*3600+b*60+c

def cues_from(p,duration):
    if p.stat().st_size>4_000_000:raise ValueError("subtitle too large")
    cues=[]
    for block in re.split(r"\n\s*\n",p.read_text("utf-8-sig").replace("\r\n","\n")):
        lines=block.splitlines()
        for i,s in enumerate(lines):
            match=re.fullmatch(r"([\d:]+[.,]\d{3})\s+-->\s+([\d:]+[.,]\d{3})(?:\s.*)?",s.strip())
            if not match:continue
            a,b=map(parse_time,match.groups())
            text=safe_text("\n".join(lines[i+1:]),800).strip()
            if 0<=a<b and a<duration and text:
                cues.append({"start":round(a,3),"end":round(min(b,duration),3),"text":text})
            break
    return sorted(cues,key=lambda x:(x["start"],x["end"]))[:20000]

def publish_subs(cues,dst):
    for suffix in ("srt","vtt"):
        chunks=[] if suffix=="srt" else ["WEBVTT"]
        for i,c in enumerate(cues,1):
            a,b=(mark(c[k]) for k in ("start","end"))
            if suffix=="srt":a,b=a.replace(".",","),b.replace(".",",")
            text=c["text"].replace("\n\n","\n")
            if suffix=="vtt":text=text.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;")
            chunks.append(f"{i}\n{a} --> {b}\n{text}")
        (dst/f"captions.{suffix}").write_text("\n\n".join(chunks)+"\n",encoding="utf8")

class BiliProvider:
    def get(self,value,folder,args):
        if not args.allow_download or not args.bili_bin or not args.auth_home:
            raise ValueError("BV download needs --allow-download, --bili-bin and existing --auth-home")
        import sys
        sys.path.insert(0,str(ROOT/"scripts"))
        from steward import Bili, Stop
        binary=required(args.bili_bin)
        with tempfile.TemporaryDirectory(prefix=".bili-provider-",dir=folder) as scratch:
            temp=Path(scratch); b=Bili(temp/"state",Path(binary),args.auth_home.resolve())
            try:b.account_home()
            except Stop as e:raise ValueError(str(e)) from None
            url=stable_bili(value)
            local_cmd(binary,["video","download",url,"--with-srt","-o",temp/"source"],timeout=1200,cwd=temp,env=b.env())
            result=[p for p in (temp/"source").rglob("*") if p.is_file() and not p.is_symlink()]
            video=[p for p in result if p.suffix.lower() in {".mp4",".mkv",".webm",".mov"}]
            if len(video)!=1:raise ValueError("expected one merged video; install FFmpeg or supply a local file")
            media=locate(video[0],{".mp4",".mkv",".webm",".mov"})
            mp=folder/("input"+media.suffix.lower());media.replace(mp)
            captions=sorted(p for p in result if p.suffix.lower() in {".srt",".vtt"})
            sp=None
            if captions:
                sp=folder/("source-captions"+captions[0].suffix.lower()); captions[0].replace(sp)
            return mp,sp,url

class LocalProvider:
    def get(self,value,folder,args):
        return locate(value,{".mp4",".mkv",".webm",".mov"}),None,None

PROVIDERS={"local":LocalProvider,"bilibili":BiliProvider}

class FFMedia:
    def __init__(self,args):
        self.ff=required(args.ffmpeg)
        self.probe=required(args.ffprobe)
    def info(self,src):
        j=json.loads(local_cmd(self.probe,["-v","error","-show_entries","format=duration:stream=codec_type,width,height","-of","json",src]))
        duration=float(j["format"]["duration"])
        if not math.isfinite(duration) or not 0<duration<=21600:raise ValueError("invalid media duration (max 6 hours per item)")
        streams=j.get("streams",[])
        if not any(s.get("codec_type")=="video" for s in streams):raise ValueError("missing video stream")
        return duration,any(s.get("codec_type")=="audio" for s in streams)
    def audio(self,src,dst):
        local_cmd(self.ff,["-v","error","-nostdin","-i",src,"-vn","-ac","1","-ar","16000","-c:a","pcm_s16le",dst],600)
    def frames(self,src,dst,duration,settings):
        from PIL import Image
        # Low-res candidate scan; keep temporal anchors plus the strongest visual changes.
        interval=max(settings["sample"],duration/120)
        raw=dst/"samples";raw.mkdir()
        local_cmd(self.ff,["-v","error","-nostdin","-i",src,"-an","-vf",f"fps=1/{interval:.6f}:start_time=0,scale=40:24","-frames:v","120",raw/"%04d.png"],400)
        sequence=[]; last=None
        for i,p in enumerate(sorted(raw.glob("*.png"))):
            with Image.open(p) as im:
                pixels=im.convert("L").tobytes()
            if last is not None:
                sequence.append((sum(abs(a-b) for a,b in zip(last,pixels))/len(pixels),min(i*interval,duration*.98)))
            last=pixels
        shutil.rmtree(raw)
        count=settings["frames"]; anchors=min(5,count)
        selected=[duration*(i+.3)/anchors for i in range(anchors)]
        for score,t in sorted(sequence,reverse=True):
            if score>=3 and all(abs(t-x)>=max(.4,min(interval*.6,duration/(count*2))) for x in selected):
                selected.append(t)
            if len(selected)>=count:break
        frames=[]; seen=set()
        for i,t in enumerate(sorted(selected),1):
            path=dst/f"frame-{i:03}.jpg"
            local_cmd(self.ff,["-v","error","-nostdin","-ss",f"{t:.3f}","-i",src,"-frames:v","1","-q:v","2",path],75)
            if path.is_file():
                h=filehash(path)
                if h in seen:path.unlink();continue
                seen.add(h)
                frames.append({"at":round(t,3),"image":path.name,"id":f"F{i:03}","ocr":None})
        return frames

class Tesseract:
    def annotate(self,frames,folder,args):
        exe=required(args.tesseract)
        for f in frames:
            f["ocr"]=safe_text(local_cmd(exe,[folder/f["image"],"stdout","-l",args.ocr_lang,"--psm","11"],40).decode("utf8","replace"),650).strip()

class WhisperCLI:
    def transcribe(self,audio,dst,args):
        exe=required(args.whisper)
        d=dst/"asr";d.mkdir()
        local_cmd(exe,[audio,"--model",args.whisper_model,"--output_format","srt","--output_dir",d],1800,cwd=dst)
        p=d/(audio.stem+".srt")
        if not p.is_file():raise ValueError("transcriber did not return SRT")
        return p

MEDIA={"ffmpeg":FFMedia}
OCR={"tesseract":Tesseract}
ASR={"whisper":WhisperCLI}

def describe(path,kind):
    if kind=="article":
        p=locate(path,{".md",".txt"})
        if p.stat().st_size>500_000:raise ValueError("article text too large")
        return safe_text(p.read_text(encoding="utf-8"),100_000)
    return None

def prepare(entry,work,settings,args,index):
    if not isinstance(entry,dict):raise ValueError("invalid item")
    source=entry.get("source")
    provider=entry.get("provider","local")
    title=safe_text(entry.get("title") or "素材 "+str(index),100)
    part=str(entry.get("part") or "1")
    if not re.fullmatch(r"[1-9][0-9]{0,3}",part):raise ValueError("invalid part")
    if not isinstance(source,str) or not source:raise ValueError("source required")
    if entry.get("type")=="article":
        if provider!="local":raise ValueError("article plugin currently requires local text")
        text=describe(source,"article")
        blocks=[s.strip() for s in re.split(r"\n\s*\n",text) if s.strip()][:200]
        e=[{"id":f"I{index:02}-A{i:03}","text":v[:1600],"type":"article"} for i,v in enumerate(blocks,1)]
        (work/"article.txt").write_text(text,encoding="utf8")
        pictures=entry.get("pictures",[])
        if not isinstance(pictures,list) or len(pictures)>20:raise ValueError("max 20 local article figures")
        from PIL import Image, ImageOps
        saved=[]
        for i,v in enumerate(pictures,1):
            p=locate(v,{".jpg",".jpeg",".png",".webp"})
            with Image.open(p) as src:
                if src.width*src.height>25_000_000:raise ValueError("article figure exceeds size limit")
                name=f"article-{i:03}.png"
                ImageOps.exif_transpose(src).convert("RGB").save(work/name)
            saved.append(name)
            e.append({"id":f"I{index:02}-P{i:03}","type":"figure","image":name})
        return {"title":title,"part":part,"type":"article","evidence":e,"original":"article.txt","pictures":saved,"coverage":[]}
    if provider not in PROVIDERS:raise ValueError("unknown source plugin")
    if provider=="bilibili":
        source=bili_part_url(source,entry.get("part"))
    media,automatic,url=PROVIDERS[provider]().get(source,work,args)
    if url and "?p=" in url:
        urlpart=url.split("?p=",1)[1]
        if entry.get("part") and urlpart!=part:raise ValueError("part conflicts with BV URL")
        part=urlpart
    m=MEDIA[args.media_plugin](args)
    duration,has_audio=m.info(media)
    original=work/("video"+media.suffix.lower())
    if media.parent==work:media.replace(original)
    else:shutil.copyfile(media,original)
    audio=work/"audio.wav";warnings=[]
    if has_audio:m.audio(original,audio)
    else:warnings.append("源文件无音轨")
    subtitle=locate(entry["subtitle"],{".srt",".vtt"}) if entry.get("subtitle") else automatic
    origin="原字幕" if subtitle else None
    if subtitle is None and args.asr!="none" and has_audio:
        try:subtitle=ASR[args.asr]().transcribe(audio,work,args);origin="语音转写"
        except ValueError:warnings.append("转写 CLI 未成功；只使用可核验的画面")
    cues=cues_from(subtitle,duration) if subtitle else []
    if cues:
        backup=work/(("original" if origin=="原字幕" else "transcribed")+subtitle.suffix.lower())
        if backup!=subtitle:shutil.copyfile(subtitle,backup)
        publish_subs(cues,work)
    else:warnings.append("无可用字幕")
    frames=m.frames(original,work,duration,settings)
    if settings["ocr"] and args.ocr!="none":
        try:OCR[args.ocr]().annotate(frames,work,args)
        except ValueError:warnings.append("部分画面 OCR 未取得")
    e=[{**x,"id":f"I{index:02}-S{i:04}","type":"subtitle","origin":origin} for i,x in enumerate(cues,1)]
    e.extend({**x,"id":f"I{index:02}-{x['id']}","type":"frame"} for x in frames)
    e.sort(key=lambda x:x.get("start",x.get("at",0)))
    return {"title":title,"part":part,"type":"video","duration":round(duration,3),"original":original.name,
            "sha256":filehash(original),"audio":audio.name if has_audio else None,"url":url,
            "subtitles":{"srt":"captions.srt","vtt":"captions.vtt","source":origin} if cues else None,
            "evidence":e,"coverage":warnings}

def entries(a):
    if sum(bool(v) for v in (a.media,a.bili,a.manifest))!=1:raise ValueError("choose exactly one media, BV or manifest input")
    if a.manifest:
        raw=read_json(a.manifest)
        if not isinstance(raw,dict) or raw.get("kind") not in {"single","series","article","course"}:
            raise ValueError("manifest kind must be single/series/article/course")
        rows=raw.get("items")
        if not isinstance(rows,list) or not 1<=len(rows)<=20:raise ValueError("expected 1–20 ordered items")
        if raw["kind"] in {"single","article"} and len(rows)!=1:raise ValueError("single/article must have one item")
        for v in rows:
            if not isinstance(v,dict) or not isinstance(v.get("source"),str):raise ValueError("invalid manifest source")
            if v.get("provider","local")=="local":v["source"]=str(a.manifest.resolve().parent/v["source"])
            if v.get("subtitle"):
                if not isinstance(v["subtitle"],str):raise ValueError("invalid subtitle path")
                v["subtitle"]=str(a.manifest.resolve().parent/v["subtitle"])
            if v.get("pictures"):
                if not isinstance(v["pictures"],list) or not all(isinstance(x,str) for x in v["pictures"]):
                    raise ValueError("invalid article figures")
                v["pictures"]=[str(a.manifest.resolve().parent/x) for x in v["pictures"]]
            if raw["kind"]=="article":v["type"]="article"
        return raw["kind"],safe_text(raw.get("title"),120) or a.title,rows
    return "single",a.title,[{"title":a.title,"source":a.media or a.bili,"provider":"local" if a.media else "bilibili",
                              "subtitle":a.subtitle,"part":a.part}]

def acquisition_options(b):
    for k in ("media","bili","subtitle","part","bili-bin"):b.add_argument("--"+k)
    b.add_argument("--title",default="研读笔记")
    for k in ("manifest","auth-home"):b.add_argument("--"+k,type=Path)
    b.add_argument("--allow-download",action="store_true")
    b.add_argument("--preset",choices=sorted(study_presets.presets()),default="practical")
    b.add_argument("--sampling",choices=sorted(study_presets.sampling_profiles()),help="override extraction settings independently of content preset")
    b.add_argument("--depth",choices=("quick","deep"),default="deep")
    b.add_argument("--media-plugin",choices=MEDIA,default="ffmpeg")
    b.add_argument("--ocr",choices=("none",*OCR),default="tesseract")
    b.add_argument("--asr",choices=("none",*ASR),default="none")
    b.add_argument("--ocr-lang",default="eng")
    b.add_argument("--whisper-model",default="base")
    b.add_argument("--whisper",default="whisper")
    b.add_argument("--ffmpeg",default="ffmpeg");b.add_argument("--ffprobe",default="ffprobe");b.add_argument("--tesseract",default="tesseract")


def acquire(a,preview=False):
    kind,title,items=entries(a)
    if a.out.exists():raise ValueError("choose a new output directory")
    if not re.fullmatch(r"[A-Za-z_]+(?:\+[A-Za-z_]+)*",a.ocr_lang):raise ValueError("invalid OCR language")
    composition=study_presets.composition(a.preset,a.sampling,a.prompt_pack,a.replace_prompts)
    spec=study_presets.profile(a.preset,a.depth,sampling=a.sampling,prompt_packs_=a.prompt_pack)
    spec["prompt"]=composition["prompts"].get("evidence","")
    a.out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".study-",dir=a.out.parent) as tmp:
        folder=Path(tmp)/"build";folder.mkdir(mode=0o700)
        result=[]
        for i,v in enumerate(items,1):
            path=folder/f"item-{i:02}";path.mkdir()
            result.append(prepare(v,path,spec,a,i))
        model={"schema":SCHEMA,"kind":kind,"title":title,"preset":a.preset,"profile":spec,
               "depth":a.depth,"items":result,
               "composition":{"sampling":composition["sampling"],"sampling_override":a.sampling,
                              "extra_prompt_packs":a.prompt_pack,"replace_prompts":bool(a.replace_prompts)}}
        (folder/"evidence.json").write_text(json.dumps(model,ensure_ascii=False,indent=2),encoding="utf8")
        if preview:
            from .study_render import output
            output(model,folder)
        folder.rename(a.out)
    return model


def cli(argv):
    if argv[:1]==["blender-transfer"]:
        from .study_blender_transfer import main as run_blender_transfer
        return run_blender_transfer(argv[1:])
    if argv[:1]==["blender-coverage"]:
        from .study_blender_coverage import main as run_blender_coverage
        return run_blender_coverage(argv[1:])
    if argv[:1]==["blender-check"]:
        from .study_blender_lab import main as run_blender_check
        return run_blender_check(argv[1:])
    if argv[:1]==["engine"]:
        from .study_engines import cli as run_engine
        return run_engine(argv[1:])
    if argv[:1]==["purchased"]:
        from .classroom import cli as list_courses
        return list_courses(argv[1:])
    p=argparse.ArgumentParser(prog="casebook study")
    sub=p.add_subparsers(dest="command",required=True)
    sub.add_parser("blender-transfer",help="append a known rig to a local receiver and test its motion range")
    sub.add_parser("blender-coverage",help="gate a series release against all declared Blender goals")
    sub.add_parser("blender-check",help="run an opt-in trusted Blender reproduction fixture")
    sub.add_parser("engine",help="reuse native PiliNote, vid2md, video2course and WeMM")
    sub.add_parser("purchased",help="list owned classroom courses without downloading media")
    b=sub.add_parser("build",help="advanced: extract an evidence bundle and diagnostic preview")
    acquisition_options(b)
    b.add_argument("--out",type=Path,required=True)
    pipe=sub.add_parser("pipeline",help="start, resume, or revise a study lesson")
    acquisition_options(pipe)
    for k in ("bundle","out","sources","outline-file","draft-file","preset-file","revise-from"):
        pipe.add_argument("--"+k,type=Path,required=(k=="out"))
    pipe.add_argument("--agent-command");pipe.add_argument("--standalone",action="store_true")
    pipe.add_argument("--batch-size",type=int,default=4,help="maximum chapters requested per Agent call")
    pipe.add_argument("--status",action="store_true",help="report which stage still needs an Agent")
    source=sub.add_parser("source",help="retrieve original Bilibili metadata, discussion and cover")
    source.add_argument("--bundle",type=Path,required=True);source.add_argument("--out",type=Path,required=True)
    source.add_argument("--bili-bin",required=True);source.add_argument("--auth-home",type=Path)
    lesson=sub.add_parser("lesson",help="advanced: export a validated, authored note bundle")
    lesson.add_argument("--bundle",type=Path,required=True);lesson.add_argument("--lesson",type=Path,required=True)
    lesson.add_argument("--out",type=Path,required=True);lesson.add_argument("--sources",type=Path)
    lesson.add_argument("--replication-dir",type=Path,help="local verification files for a Blender lesson")
    lesson.add_argument("--standalone",action="store_true",help="embed small local media in the lesson HTML")
    plan=sub.add_parser("plan",help="emit a compact scope/preset briefing for outline, writing and review")
    plan.add_argument("--bundle",type=Path,required=True)
    plan.add_argument("--out",type=Path,required=True)
    plan.add_argument("--item",type=int,help="brief one item only, to keep a single Agent call small")
    for parser in (b,pipe,plan):
        parser.add_argument("--prompt-pack",action="append",default=[],choices=sorted(study_presets.prompt_packs()),
                            help="add a stage-specific prompt pack; repeat to compose packs")
        parser.add_argument("--replace-prompts",action="store_true",default=None,help="use only the selected prompt packs, not the content defaults")
    pre=sub.add_parser("preset",help="inspect the content preset registry")
    pre.add_argument("action",choices=("list","show","validate","console","catalog"))
    pre.add_argument("name",nargs="?")
    pre.add_argument("--out",type=Path)
    pre.add_argument("--serve",type=int,metavar="PORT",help="serve the registry live so a refresh shows edits")
    r=sub.add_parser("render",help="rerender with cited Agent notes, no reacquisition")
    r.add_argument("--bundle",type=Path,required=True);r.add_argument("--notes",type=Path,required=True)
    a=p.parse_args(argv)
    from .study_render import output
    try:
        if a.command=="pipeline":
            from .study_session import dispatch
            print(dispatch(a))
            return 0
        if a.command=="source":
            from .study_source import collect
            collect(a.bundle,required(a.bili_bin),a.auth_home,a.out)
            return 0
        if a.command=="lesson":
            from .study_lesson import publish
            publish(a.bundle,a.lesson,a.out,a.sources,a.standalone,a.replication_dir)
            return 0
        if a.command=="plan":
            from .study_workflow import save_briefing
            save_briefing(a.bundle,a.out,a.item,a.prompt_pack,a.replace_prompts)
            return 0
        if a.command=="preset":
            from .study_preset_console import run as run_console
            return run_console(a.action,a.name,a.out,a.serve)
        if a.command=="render":
            model=read_json(a.bundle/"evidence.json",32_000_000)
            if model.get("schema")!=SCHEMA:raise ValueError("unknown evidence format")
            output(model,a.bundle,read_json(a.notes))
            return 0
        m=acquire(a,preview=True)
        print(f"{m['kind']} · {len(m['items'])} item(s) · {a.out}")
        return 0
    except (ValueError,KeyError,TypeError,OSError) as e:
        print(f"study: {e}",file=__import__("sys").stderr)
        return 2
