"""Declarative goal gates; only allowlisted builders run, never tutorial or Agent text."""
import json
import math
from pathlib import Path
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[1]
TOON="toon-face-threshold"
GOALS={TOON:ROOT/"scripts/blender_lab/toon_face_asset.py"}
ASSET="SCB-Toon-Threshold.blend"


def assess(goal, measured):
    checks=[]
    for c in goal["checks"]:
        actual=measured.get(c["id"])
        ok=(
            type(actual) in (int,float) and math.isfinite(actual)
            and c.get("min", -math.inf) <= actual <= c.get("max", math.inf)
        )
        checks.append({**c,"actual":actual,"passed":ok})
    failed=[c for c in checks if not c["passed"]]
    return {"passed":not failed,"status":"accepted" if not failed else "needs_revision",
            "checks":checks,"revise":[c["revise"] for c in failed]}


def toon_metrics(work):
    from PIL import Image, ImageChops, ImageStat
    def get(n):
        with Image.open(work/(n+".png")) as im:
            if im.size != (300, 300):
                raise ValueError("unexpected render dimensions")
            return im.convert("RGB")
    a,b,c,lamp=(get(n) for n in ("a","b","c","lamp"))
    counts=[sum(img.getpixel((x,98))[0]>205 for x in range(42,258)) for img in (a,b,c)]
    eye=(130,194,170,211)
    def eye_delta(i,j):
        return round(ImageStat.Stat(ImageChops.difference(i.crop(eye),j.crop(eye))).mean[1],3)
    return {"append_asset":json.loads((work/"append.json").read_text())["append_asset"],
            "face_edge_min_step_px":min(counts[1]-counts[0],counts[2]-counts[1]),
            "eye_before_switch_delta":eye_delta(a,b),"eye_after_switch_delta":eye_delta(b,c),
            "rotated_light_pixel_delta":max(hi for _lo,hi in ImageChops.difference(b,lamp).getextrema())}


def run_goal(name, blender, out, keep_diagnostics=False, run_command=subprocess.run):
    from .study_blender_lab import file_sha256
    builder=GOALS[name]
    goal=json.loads((ROOT/"presets/blender-goals"/(name+".json")).read_text(encoding="utf8"))
    if goal["schema"]!="casebook-blender-goal/v1" or goal["id"]!=name or not goal["checks"]:
        raise ValueError("invalid goal definition")
    version=run_command([blender,"--version"],check=True,capture_output=True,text=True,timeout=20).stdout.splitlines()[0]
    stages=[]; metrics={}
    with tempfile.TemporaryDirectory(prefix=".blender-goal-",dir=out.parent) as tmp:
        tmp=Path(tmp); work=tmp/"work";work.mkdir()
        publish=tmp/"publish";publish.mkdir(mode=0o700)
        (publish/"goal.json").write_text(json.dumps(goal,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
        for phase in ("build","test"):
            try:
                with (work/(phase+".log")).open("w",encoding="utf8") as log:
                    r=run_command([blender,"-b","-noaudio","--factory-startup","--disable-autoexec","-t","2",
                                   "--python-exit-code","21","--python",str(builder),"--",phase,str(work)],
                                  cwd=work,stdout=log,stderr=subprocess.STDOUT,timeout=120)
                ok=r.returncode==0
            except subprocess.TimeoutExpired:
                ok=False
            stages.append({"phase":phase,"passed":ok})
            if not ok:break
        if len(stages)==2 and all(s["passed"] for s in stages):
            try:
                metrics=toon_metrics(work)
            except (OSError,ValueError,KeyError):
                stages.append({"phase":"read_render_evidence","passed":False})
        report=assess(goal,metrics)
        if not all(s["passed"] for s in stages):
            report.update(passed=False,status="needs_revision")
            report["revise"].insert(0,"修复失败阶段："+stages[-1]["phase"]+"；修订后重新验收，不交付当前候选。")
        report.update(goal=name,blender=version,stages=stages)
        if report["passed"]:
            f=work/ASSET
            report["asset"]={"file":ASSET,"sha256":file_sha256(f)}
            f.rename(publish/ASSET)
        if keep_diagnostics:
            import shutil
            logs=publish/"diagnostics";logs.mkdir()
            for f in work.iterdir():
                if f.suffix in {".png",".log"}:
                    shutil.copy2(f,logs/f.name)
        (publish/"verification.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
        if out.exists() or out.is_symlink():
            raise ValueError("output appeared while Blender was running")
        publish.rename(out)
    return report
