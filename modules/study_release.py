"""Study-only contract between presets, the renderer and formal publication."""
from html.parser import HTMLParser
from pathlib import Path
from shutil import copyfile
import json

from .study_blender_coverage import checksum, evaluate, local_file, read
from .study_presets import preset


class ReleaseBlocked(ValueError):
    """The candidate is incomplete, not a completed course."""


def needs_replication(lesson):
    return preset(lesson["preset"]).get("delivery") == "tested-blender"


def tabs(lesson):
    if needs_replication(lesson):
        main, details, verification = preset(lesson["preset"])["sections"]
        return [("overview", "学习概要"), ("study", main), ("details", details),
                ("verification", verification), ("source", "原片与资料")]
    result = [("overview", "概要"), ("study", "笔记"),
              ("source", "原文与资料" if lesson["scope"] == "article" else "原片与字幕")]
    if any(lesson.get(k) for k in ("glossary", "discussion", "synthesis")):
        result.append(("reference", "术语与讨论"))
    return result


def source_parts(lesson):
    return {str(s["item"]): {"title": s["title"], "url": s["url"], "part": s["part"],
                             "duration": s["duration"]} for s in lesson["sources"]}


def check_outline_coverage(lesson):
    """Reject large timeline holes; this does not claim every spoken word was verified."""
    for source in lesson["sources"]:
        duration = source["duration"]
        if source["type"] != "video" or not duration or duration < 600:
            continue
        ranges = sorted((c["start"],c["end"]) for c in lesson["chapters"] if c["item"]==source["item"])
        cursor = 0
        largest = 0
        for start,end in ranges:
            largest = max(largest,start-cursor)
            cursor = max(cursor,end)
        largest = max(largest,duration-cursor)
        if largest > max(60,duration*.12):
            raise ReleaseBlocked(f"输入项 {source['item']} 的提纲留下约 {round(largest)} 秒未覆盖；补齐后重新验收")

def accept_replication(lesson, root):
    """Inspect trusted local receipts, never launch Blender or scripts from evidence."""
    if root is None or not Path(root).is_dir():
        raise ReleaseBlocked("缺 Blender Goal、候选组件和实测回执")
    root = Path(root).resolve(strict=True)
    paths = [local_file(root, x) for x in ("goals.json", "candidates.json")]
    if not all(paths):
        raise ReleaseBlocked("缺 goals.json 或 candidates.json")
    goal, candidates = map(read, paths)
    report = evaluate(goal, candidates, root)
    # Bind the verification to the exact source parts, not just the count.
    if goal.get("source_parts") != source_parts(lesson):
        raise ReleaseBlocked("Blender Goal 未绑定本次证据的来源与分 P")
    chapters = {c["id"]: c["item"] for c in lesson["chapters"]}
    if {m.get("chapter") for m in goal["methods"] if isinstance(m.get("chapter"), str)} != set(chapters):
        raise ReleaseBlocked("Blender Goal 未覆盖每个复做章节")
    for method in goal["methods"]:
        if not isinstance(method.get("chapter"), str) or chapters.get(method["chapter"]) != method["part"]:
            raise ReleaseBlocked("Blender Goal 章号与输入项不一致")
    if not report["release_allowed"]:
        missing = "；".join(f"{m['id']}: {m.get('reason', m['status'])}"
                           for m in report["methods"] if not m["passed"])
        raise ReleaseBlocked(missing)
    for method in report["methods"]:
        record = candidates["methods"][method["id"]]
        for key in ("asset", "receipt", "proof"):
            path = local_file(root, record[key])
            digest = record.get("sha256" if key == "asset" else key+"_sha256")
            if path is None or checksum(path) != digest:
                raise ReleaseBlocked(f"{method['id']} {key} 与验收版本不一致")
        receipt=read(local_file(root, record["receipt"]))
        if any(key in receipt and receipt[key] != record[field]
               for key,field in (("asset_sha256","sha256"),("proof_sha256","proof_sha256"))):
            raise ReleaseBlocked(f"{method['id']} 回执未绑定到该组件或验证截图")
        method.update(chapter=next(m["chapter"] for m in goal["methods"] if m["id"]==method["id"]),
                      files={k:"replication/"+Path(record[k]).as_posix() for k in ("asset","receipt","proof")})
    return goal, candidates, report


def copy_replication(root, out, verified):
    goal, candidates, report = verified
    dest = out/"replication"
    dest.mkdir()
    files = {}
    for name, obj in (("goals.json", goal), ("candidates.json", candidates), ("review.json", report)):
        target = dest/name
        target.write_text(json.dumps(obj, ensure_ascii=False, indent=2)+"\n", encoding="utf8")
        files["replication/"+name] = checksum(target)
    for record in candidates["methods"].values():
        for key in ("asset","receipt","proof"):
            original = local_file(root, record[key])
            target = dest/record[key]
            if target in (dest/"goals.json", dest/"candidates.json", dest/"review.json"):
                raise ReleaseBlocked("复做附件不能覆盖验收清单")
            target.parent.mkdir(parents=True, exist_ok=True)
            copyfile(original,target)
            digest = checksum(target)
            if digest != record.get("sha256" if key=="asset" else key+"_sha256"):
                raise ReleaseBlocked("验收附件在导出期间发生变化")
            files[target.relative_to(out).as_posix()] = digest
    return {"methods":report["methods"],"files":files}


class _Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tabs = []
        self.panes = set()
        self.anchors = set()
        self.links = set()
        self.overview_chapters = set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "data-panel" in a:
            self.tabs.append(a["data-panel"])
        if "data-pane" in a:
            self.panes.add(a["data-pane"])
        if tag == "article" and a.get("id"):
            self.anchors.add(a["id"])
        if tag == "a" and a.get("href"):
            self.links.add(a["href"])
        if "data-overview-chapter" in a:
            self.overview_chapters.add(a["data-overview-chapter"])


def verify_web(lesson, page):
    html = _Page()
    html.feed(page)
    chap = {c["id"] for c in lesson["chapters"]}
    expected = [x for x,_ in tabs(lesson)]
    if html.tabs != expected or html.panes != set(expected) or html.anchors != chap or html.overview_chapters != chap:
        raise ReleaseBlocked("网页未覆盖选定预设的栏目、全章概要索引或章锚点")
    evidence_links = {v for m in lesson.get("replication", {}).get("methods", []) for v in m["files"].values()}
    if not evidence_links <= html.links:
        raise ReleaseBlocked("验收页缺可打开的资产、截图或实测回执")
