"""Ordered acceptance gate for course-wide Blender goals. Reads evidence, never runs scripts."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

KEY=re.compile(r"[a-z0-9][a-z0-9-]{0,55}\Z")
SHA=re.compile(r"[a-f0-9]{64}\Z")
IDS=("goal","build","fresh_append","motion","proof","release")


def read(path):
    if path.stat().st_size>4_000_000:
        raise ValueError("acceptance JSON is too large")
    return json.loads(path.read_text(encoding="utf8"))


def local_file(root, relative):
    if not isinstance(relative,str):
        raise ValueError("expected a local relative artifact path")
    rel=Path(relative)
    if rel.is_absolute() or ".." in rel.parts:
        raise ValueError("artifact reference must stay inside the delivery directory")
    p=root/rel
    if not p.resolve().is_relative_to(root) or any((root/Path(*rel.parts[:i])).is_symlink() for i in range(1,len(rel.parts)+1)):
        raise ValueError("symbolic links are not allowed in acceptance artifacts")
    return p if p.is_file() else None


def checksum(p):
    with p.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()


def spec(goal):
    if not isinstance(goal,dict) or goal.get("schema")!="casebook-blender-coverage-goal/v1":
        raise ValueError("unknown coverage goal schema")
    methods=goal.get("methods")
    if not isinstance(methods,list) or not 1<=len(methods)<=100:
        raise ValueError("expected 1–100 declared methods")
    known=set()
    for m in methods:
        if not isinstance(m,dict):raise ValueError("invalid goal method")
        name=m.get("id")
        if not isinstance(name,str) or not KEY.fullmatch(name) or name in known:
            raise ValueError("goal method IDs must be unique")
        if type(m.get("part")) is not int or m["part"]<1 or not isinstance(m.get("goal"),str) or not m["goal"].strip():
            raise ValueError("goal method needs its P number and success criteria")
        checks=m.get("checks")
        if (not isinstance(checks,list) or not 2<=len(checks)<=50 or
            any(not isinstance(x,str) or not x or len(x)>100 for x in checks) or len(set(checks))!=len(checks) or
            m.get("append_check") not in checks):
            raise ValueError(f"invalid acceptance check list: {name}")
        after=m.get("after",[])
        if not isinstance(after,list) or any(not isinstance(x,str) or x not in known for x in after):
            raise ValueError("prerequisites must appear before the dependent method")
        known.add(name)
    return methods


def evaluate(goal, artifacts, root):
    methods=spec(goal)
    if not isinstance(artifacts,dict) or artifacts.get("schema")!="casebook-blender-coverage-candidates/v1" or not isinstance(artifacts.get("methods"),dict):
        raise ValueError("unknown candidates schema")
    candidates=artifacts["methods"]
    if set(candidates)-{m["id"] for m in methods}:
        raise ValueError("candidate not declared in coverage goal")
    root=Path(root).resolve(strict=True)
    state={}; items=[]
    for m in methods:
        name=m["id"];c=candidates.get(name)
        entry={"id":name,"part":m["part"],"goal":m["goal"],"passed":False,"next":"build","stages":{"goal":"pass"}}
        def mark(k,status="pass"):
            entry["stages"][k]=status
        def freeze(next_phase,why,status):
            mark(next_phase,status);entry.update(next=next_phase,reason=why,status=status)
        if any(not state[x] for x in m.get("after",[])):
            freeze("build","prerequisite method not accepted","blocked")
        elif c is None:
            freeze("build","no declared candidate","pending")
        else:
            if not isinstance(c,dict):raise ValueError("invalid candidate record")
            asset=local_file(root,c.get("asset"))
            digest=c.get("sha256")
            if asset is None:
                freeze("build","candidate .blend missing","pending")
            elif (asset.suffix.lower()!=".blend" or not isinstance(digest,str) or not SHA.fullmatch(digest) or
                  checksum(asset)!=digest):
                freeze("build","candidate is not a verified .blend version","needs_revision")
            else:
                mark("build")
                receipt=local_file(root,c.get("receipt"))
                report=read(receipt) if receipt is not None else {}
                flags=report.get("checks",{}) if isinstance(report,dict) else {}
                expected=c.get("collection")
                if not report:
                    freeze("fresh_append","missing verification receipt","pending")
                elif not (isinstance(flags,dict) and isinstance(expected,str) and expected and
                          report.get("part")==m["part"] and report.get("collection")==expected and
                          report.get("asset")==asset.name and flags.get(m["append_check"]) is True):
                    freeze("fresh_append","receipt or fresh-append check failed","needs_revision")
                else:
                    mark("fresh_append")
                    failures=[x for x in m["checks"] if flags.get(x) is not True]
                    if failures or report.get("passed") is not True:
                        freeze("motion","failed or missing motion checks: "+(", ".join(failures) or "receipt verdict"),"needs_revision")
                        entry["failed_checks"]=failures
                    else:
                        mark("motion")
                        proof=local_file(root,c.get("proof"))
                        from PIL import Image
                        try:
                            if proof is None:raise ValueError("missing proof")
                            with Image.open(proof) as im:
                                if im.format not in {"PNG","JPEG"} or im.width*im.height>12_000_000:raise ValueError("invalid proof dimensions")
                                im.verify()
                        except (ValueError,OSError):
                            freeze("proof","missing or unreadable render proof","needs_revision")
                        else:
                            mark("proof")
                            mark("release")
                            entry.update(passed=True,status="accepted",next=None)
        for k in IDS:
            entry["stages"].setdefault(k,"not_run")
        items.append(entry)
        state[name]=entry["passed"]
    count=sum(state.values())
    return {"schema":"casebook-blender-coverage-report/v1","title":goal.get("title"),"methods":items,
            "accepted_count":count,"required_count":len(items),"release_allowed":count==len(items)}


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--goal",type=Path,required=True);p.add_argument("--candidates",type=Path,required=True)
    p.add_argument("--root",type=Path,required=True);p.add_argument("--out",type=Path,required=True)
    a=p.parse_args(argv)
    try:
        r=evaluate(read(a.goal),read(a.candidates),a.root)
        with a.out.open("x",encoding="utf8") as f:json.dump(r,f,ensure_ascii=False,indent=2)
    except (OSError,ValueError) as exc:
        print("blender coverage:",exc,file=sys.stderr);return 2
    print(f"{r['accepted_count']}/{r['required_count']} methods; "+("release allowed" if r["release_allowed"] else "release blocked"))
    return 0 if r["release_allowed"] else 1
