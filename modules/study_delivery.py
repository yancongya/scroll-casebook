"""Atomically published study output with a common revision identity."""
import json
from .study import filehash

SCHEMA="casebook-study-delivery/v1"
FORMATS={"markdown":"lesson.md","html":"lesson.html","long_image":"lesson-long.png",
         "quick_image":"lesson.png","canonical":"lesson.json","evidence":"evidence.json"}

def manifest(folder):
    lesson=folder/FORMATS["canonical"]
    files={}
    for kind,name in FORMATS.items():
        p=folder/name
        if p.is_symlink() or not p.is_file():
            raise ValueError(f"missing generated study output: {name}")
        files[kind]={"file":name,"sha256":filehash(p),"bytes":p.stat().st_size}
    with (folder/"delivery.json").open("x",encoding="utf8") as f:
        json.dump({"schema":SCHEMA,"revision":files["canonical"]["sha256"],"files":files},f,indent=2)
        f.write("\n")

def verify(folder):
    from .study import read_json
    r=read_json(folder/"delivery.json")
    if r["schema"]!=SCHEMA or set(r["files"])!=set(FORMATS) or r["revision"]!=r["files"]["canonical"]["sha256"]:
        raise ValueError("invalid study delivery manifest")
    for kind,name in FORMATS.items():
        p=folder/name;expected=r["files"][kind]
        if expected["file"]!=name or p.is_symlink() or not p.is_file() or p.stat().st_size!=expected["bytes"] or filehash(p)!=expected["sha256"]:
            raise ValueError(f"study delivery file changed: {name}")
    lesson=read_json(folder/FORMATS["canonical"])
    for name,digest in lesson.get("replication",{}).get("files",{}).items():
        from .study_blender_coverage import local_file
        file=local_file(folder.resolve(),name)
        if file is None or filehash(file)!=digest:
            raise ValueError("replication evidence changed: "+name)
    return r
