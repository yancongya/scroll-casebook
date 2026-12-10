"""Local-only, explicit Blender rig transfer and range acceptance."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from .study_blender_lab import ROOT, file_sha256, selected_blender

SCRIPT=ROOT/"scripts/blender_lab/p6_transfer_asset.py"
PROFILES=ROOT/"presets/blender-transfer"
ROLES={"base_joint","distal_joint","fixed_mount","moving_mount"}
POSES={"neutral","bend_left","bend_right","same_direction_left","same_direction_right","boundary_left","boundary_right"}
SCHEMA="casebook-blender-transfer/v1"

def read_plan(p):
    if p.stat().st_size>32768:
        raise ValueError("plan exceeds 32 KiB")
    data=json.loads(p.read_text(encoding="utf-8"))
    if (not isinstance(data,dict) or set(data)!={"schema","asset_profile","roles","poses_deg","interpolation_steps"}
        or data["schema"]!=SCHEMA or data["asset_profile"]!="p6-bbone-carrier-v2"):
        raise ValueError("unrecognized transfer profile")
    roles=data["roles"];poses=data["poses_deg"];steps=data["interpolation_steps"]
    if (not isinstance(roles,dict) or set(roles)!=ROLES or any(not isinstance(n,str) or
        not n.strip() or len(n)>63 or re.search(r"[\x00-\x1f]",n) for n in roles.values())
        or len(set(roles.values()))!=4):
        raise ValueError("map the four roles to different local Blender objects")
    if (not isinstance(poses,dict) or set(poses)!=POSES or
        any(not isinstance(row,list) or len(row)!=2 or any(type(v) not in (int,float) or not (-160<=v<=160) for v in row)
            for row in poses.values()) or len({tuple(v) for v in poses.values()})!=len(POSES)):
        raise ValueError("provide seven distinct pose pairs, degrees between -160 and +160")
    if type(steps) is not int or not 2<=steps<=16:
        raise ValueError("interpolation_steps must be between 2 and 16")
    return data

def put_json(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")

def run(asset,target,plan,out,blender=None,preview=False):
    plan=read_plan(plan)
    asset=asset.resolve(strict=True);target=target.resolve(strict=True)
    if asset==target or any(f.suffix.lower()!=".blend" or not f.is_file() or f.stat().st_size>512*1024*1024 for f in (asset,target)):
        raise ValueError("provide two distinct local .blend files no larger than 512 MiB each")
    binary=shutil.which(selected_blender(blender))
    if not binary:
        raise ValueError("Blender CLI not found")
    ver=subprocess.check_output([binary,"--version"],text=True,timeout=20).splitlines()[0]
    if not re.match(r"^Blender 5\.3\.",ver):
        raise ValueError("this transfer profile was validated with Blender 5.3")
    out=out.absolute()
    if out.exists() or out.is_symlink():
        raise ValueError("choose a fresh output directory")
    hashes={name:file_sha256(p) for name,p in (("asset",asset),("target",target))}
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".blender-transfer-",dir=out.parent) as d:
        stage=Path(d);copy=stage/"work";copy.mkdir(mode=0o700);publish=stage/"result";publish.mkdir(mode=0o700)
        put_json(copy/"plan.json",plan);put_json(publish/"plan.json",plan)
        shutil.copyfile(asset,copy/"asset.blend");shutil.copyfile(target,copy/"target.blend")
        if any(file_sha256(copy/(name+".blend"))!=h for name,h in hashes.items()):
            raise ValueError("a source changed during staging")
        attempted=[]
        def phase(which,timeout):
            with (copy/(which+".log")).open("w",encoding="utf-8") as f:
                try:
                    proc=subprocess.run([binary,"-b","-noaudio","--factory-startup","--disable-autoexec","-t","2",
                        "--python-exit-code","21","--python",str(SCRIPT),"--",which,str(copy)],stdout=f,stderr=subprocess.STDOUT,
                        cwd=copy,timeout=timeout)
                    ran=proc.returncode==0
                except subprocess.TimeoutExpired:
                    ran=False
            attempted.append({"phase":which,"ran":ran})
            return ran
        built=phase("build",40)
        for n in ("asset","target"):(copy/(n+".blend")).unlink()
        if built and phase("verify",120):
            report=json.loads((copy/"measurements.json").read_text(encoding="utf-8"))
        else:
            log=(copy/(attempted[-1]["phase"]+".log")).read_text(encoding="utf-8",errors="replace")
            errors=re.findall(r"(?:ValueError|KeyError): ([^\n]{1,300})",log)
            report={"passed":False,"checks":{},"failure":errors[-1] if errors else "Blender did not complete the current phase"}
        measured=bool(report["passed"])
        if measured and preview and not phase("preview",240):
            report.update(passed=False,failure="render proof did not complete")
        unchanged=all(file_sha256(p)==hashes[n] for n,p in (("asset",asset),("target",target)))
        if not unchanged:report.update(passed=False,failure="input changed during test")
        report.update(schema="casebook-blender-transfer-receipt/v1",status="accepted" if report["passed"] else "needs_revision",
            geometry_verified=measured,source_sha256=hashes,sources_unchanged=unchanged,phases=attempted,blender=ver)
        if report["passed"]:
            project=publish/"P6-transferred.blend"; (copy/"candidate.blend").rename(project)
            report["candidate"]={"file":project.name,"sha256":file_sha256(project)}
            if preview:
                for n in ("neutral","boundary_left","boundary_right"):
                    (copy/(n+".png")).rename(publish/(n+".png"))
        else:
            guidance={
                'arc_length_within_asset_envelope':'检查极限位的中心线长度；调整允许的挂点或换匹配长度的资产，不放宽验收线。',
                'pitch_matches_nominal_and_cover_cap':'按中心线弧长重测节距与基准。不要只看静止位或用直线距离代替。',
                'fixed_and_moving_mount_true':'核对端点、挂点父级和局部轴。',
                'rigid_links_follow_evaluated_path':'不要把护片直接蒙皮或对 rig 使用非等比缩放。',
                'bends_visible_on_both_sides':'调整真正由目标关节和挂点驱动的正、反测试姿态。',
                'reopened_without_source_or_external_links':'追加本地资产并打包依赖，不依赖源工程。',
            }
            report["revise"]=[tip for k,tip in guidance.items() if report["checks"].get(k) is False]
        put_json(publish/"verification.json",report)
        if out.exists() or out.is_symlink():raise ValueError("output appeared during test")
        publish.rename(out)
    return report

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--asset",type=Path,required=True);p.add_argument("--target",type=Path,required=True)
    p.add_argument("--plan",type=Path,default=PROFILES/"p6-dual-joint.json")
    p.add_argument("--out",type=Path,required=True);p.add_argument("--blender");p.add_argument("--preview",action="store_true")
    a=p.parse_args(argv)
    try:r=run(a.asset,a.target,a.plan,a.out,a.blender,a.preview)
    except (OSError,ValueError,subprocess.SubprocessError) as e:
        print("blender transfer:",e,file=sys.stderr);return 2
    print(r["status"]+f" · {len(r.get('samples',{}))} pose samples")
    return 0 if r["passed"] else 1
