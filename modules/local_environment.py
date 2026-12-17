"""Assemble the approved environment without copying credentials or user data."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile

from .local_pipeline import PLUGINS


ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "presets/local-environment-v1.json"
SCHEMA = "casebook-local-environment/v1"
PIN = re.compile(r"[A-Za-z0-9_-]+(?:\[[a-z]+\])?==[A-Za-z0-9.]+")
RECEIPT = "current.json"


def plan(target):
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    mac = data["mac"]
    packages = data["common"] + (mac["dependencies"] if target == "mac" else [])
    if data["schema"] != SCHEMA or not all(PIN.fullmatch(p) for p in packages):
        raise ValueError("invalid bundled environment lock")
    upstream = None
    if target == "mac":
        if not re.fullmatch(r"[a-f0-9]{40}", mac["revision"]):
            raise ValueError("invalid bundled source revision")
        upstream = {"repo": PLUGINS[mac["plugin"]].repo, "revision": mac["revision"]}
    return {"schema": SCHEMA, "target": target, "packages": packages, "upstream": upstream,
            "manual": ["authorized device connection", "private bindings and account authorization"]
            + (["official WeChat client", "Chinese fonts", "approved local analysis runtime"]
               if upstream else ["authorized Bilibili tools and account for live reports",
                                 "system FFmpeg/FFprobe for video and optional study engines"])}


def _call(args, *, cwd=None, capture=False):
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_CONFIG_NOSYSTEM": "1",
           "GIT_CONFIG_GLOBAL": os.devnull}
    try:
        result = subprocess.run([str(a) for a in args], cwd=cwd, env=env, check=True,
                                stdout=subprocess.PIPE if capture else sys.stderr,
                                text=True, timeout=600)
    except (OSError, subprocess.SubprocessError) as exc:
        raise ValueError(f"environment step failed: {Path(args[0]).name}") from exc
    return result.stdout.strip() if capture else None


def _root(path):
    if not path.is_absolute():
        raise ValueError("installation root must be an absolute path")
    path = Path(os.path.abspath(path))
    if path == Path(path.anchor) or any(p.is_symlink() for p in (path, *path.parents)):
        raise ValueError("installation root must not be a root directory or pass through a symlink")
    # Never replace installed Skill source, a profile, or a user checkout.
    if path == ROOT or path in ROOT.parents or ROOT in path.parents:
        raise ValueError("choose a private environment directory separate from Skill source")
    return path


def _python(venv):
    return venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def _read_receipt(root):
    p = root / RECEIPT
    if not p.exists():
        return None
    if p.is_symlink() or not p.is_file() or p.stat().st_size > 32768:
        raise ValueError("invalid environment receipt")
    data = json.loads(p.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not re.fullmatch(r"release-[a-z0-9_]+", data.get("release", "")):
        raise ValueError("invalid environment receipt")
    return data


def _verify(release, configuration):
    if release.is_symlink() or not release.is_dir():
        raise ValueError("missing environment release")
    upstream = configuration["upstream"]
    source = release / "wechat-mcp-macos"
    if upstream:
        if source.is_symlink() or _call(("git", "rev-parse", "HEAD"), cwd=source,
                                        capture=True) != upstream["revision"]:
            raise ValueError("WeChat dependency revision mismatch")
        if not (source / "scripts/chat-summary-workflow.sh").is_file():
            raise ValueError("missing WeChat summary entry point")
    venv = source / "backend/.venv" if upstream else release / ".venv"
    python = _python(venv)
    if not python.is_file():
        raise ValueError("environment interpreter missing")
    _call((python, "-m", "pip", "check"), capture=True)
    expected = [p.replace("[cli]", "") for p in configuration["packages"]]
    _call((python, "-I", "-c",
           "from importlib.metadata import version; import sys; from PIL import Image;"
           "assert Image.new('RGB',(1,1)).size==(1,1);"
           "assert all(version(x.split('==')[0])==x.split('==')[1] for x in sys.argv[1:])",
           *expected), capture=True)
    return python, source if upstream else None


def _result(root, receipt, configuration):
    release = root / receipt["release"]
    python, source = _verify(release, configuration)
    freeze = _call((python, "-m", "pip", "freeze"), capture=True)
    if hashlib.sha256(freeze.encode()).hexdigest() != receipt.get("freeze_sha256"):
        raise ValueError("environment dependency snapshot changed")
    return {"status": "installed-offline-verified", "target": configuration["target"],
            "python": str(python), "wechat_checkout": str(source) if source else None,
            "receipt": str(root / RECEIPT), "live_ready": False}


def setup(target, mode, root):
    configuration = plan(target)
    if mode == "plan":
        return configuration
    root = _root(root)
    if target == "mac" and sys.platform != "darwin":
        raise ValueError("the Mac/WeChat environment must be assembled on the target Mac")
    current = _read_receipt(root)
    if current and current.get("configuration") == configuration:
        return _result(root, current, configuration)
    if mode == "check":
        raise ValueError("requested environment version is not installed")
    if root.exists() and current is None and any(root.iterdir()):
        raise ValueError("choose a new empty directory for the first environment installation")
    if target == "mac" and not shutil.which("git"):
        raise ValueError("install Git or the Xcode command-line tools first")
    root.mkdir(parents=True, mode=0o700, exist_ok=True)
    if os.name == "posix" and root.stat().st_mode & 0o077:
        raise ValueError("environment directory must be private (chmod 700)")
    stage = Path(tempfile.mkdtemp(prefix="release-", dir=root))
    upstream = configuration["upstream"]
    try:
        if upstream:
            source = stage / "wechat-mcp-macos"
            source.mkdir()
            _call(("git", "init", "-q"), cwd=source)
            _call(("git", "fetch", "-q", "--depth=1", upstream["repo"], upstream["revision"]), cwd=source)
            _call(("git", "checkout", "-q", "--detach", "FETCH_HEAD"), cwd=source)
            venv = source / "backend/.venv"
        else:
            venv = stage / ".venv"
        _call((sys.executable, "-m", "venv", venv))
        _call((_python(venv), "-m", "pip", "--isolated", "install", "--disable-pip-version-check",
               "--index-url", "https://pypi.org/simple", *configuration["packages"]))
        python, _ = _verify(stage, configuration)
        freeze = _call((python, "-m", "pip", "freeze"), capture=True)
        (stage / "installed-dependencies.txt").write_text(freeze + "\n", encoding="utf-8")
        receipt = {"release": stage.name, "configuration": configuration,
                   "freeze_sha256": hashlib.sha256(freeze.encode()).hexdigest()}
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=root, delete=False) as f:
            json.dump(receipt, f, indent=2)
        os.replace(f.name, root / RECEIPT)
    except BaseException:
        # Clean only the exclusive release directory just created by this call.
        if not current or current["release"] != stage.name:
            shutil.rmtree(stage)
        raise
    return _result(root, receipt, configuration)


CASEBOOK_REPO = "https://github.com/yancongya/scroll-casebook.git"
REVIEW_REF = "refs/heads/main"


def _remote_tip(repo):
    """Read a public ref without fetching code, updating refs, or using credentials."""
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_CONFIG_NOSYSTEM": "1",
           "GIT_CONFIG_GLOBAL": os.devnull}
    for key in tuple(env):
        if key.startswith(("GIT_CONFIG_", "GIT_ASKPASS", "SSH_ASKPASS")) and key not in {
            "GIT_CONFIG_NOSYSTEM", "GIT_CONFIG_GLOBAL"
        }:
            env.pop(key)
    try:
        result = subprocess.run(
            ["git", "ls-remote", "--exit-code", "--refs", repo, REVIEW_REF],
            cwd=tempfile.gettempdir(), env=env, capture_output=True, text=True,
            check=True, timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    match = re.fullmatch(r"([a-f0-9]{40})\t" + re.escape(REVIEW_REF), result.stdout.strip())
    return match[1] if match else None


def _casebook_revision(fallback):
    # A freshly published clone must compare its own HEAD, not its parent.
    # Exports carry the equivalent source revision without a .git directory.
    if (ROOT / ".git").exists():
        try:
            head = _call(("git", "rev-parse", "HEAD"), cwd=ROOT, capture=True)
            if re.fullmatch(r"[a-f0-9]{40}", head):
                return head
        except ValueError:
            pass
    stamp = ROOT / "casebook-release.json"
    if stamp.is_file() and not stamp.is_symlink():
        revision = json.loads(stamp.read_text(encoding="utf-8")).get("revision", "")
        if re.fullmatch(r"[a-f0-9]{40}", revision):
            return revision
    return fallback


def update_check(target, root=None):
    config = plan(target)
    lock = json.loads(MANIFEST.read_text(encoding="utf-8"))
    base = _casebook_revision(lock["casebook_revision"])
    if not re.fullmatch(r"[a-f0-9]{40}", base):
        raise ValueError("invalid base revision in environment lock")
    sources = {"scroll-casebook": (CASEBOOK_REPO, base)}
    if config["upstream"]:
        spec = config["upstream"]
        sources["wechat-summary"] = (spec["repo"], spec["revision"])
    with ThreadPoolExecutor(max_workers=len(sources)) as executor:
        futures = {key: executor.submit(_remote_tip, repo)
                   for key, (repo, _) in sources.items()}
        result = {}
        for key, (_, locked) in sources.items():
            upstream = futures[key].result()
            state = ("unknown" if upstream is None else
                     "matches-lock" if upstream == locked else "review-required")
            result[key] = {"locked": locked, "remote": upstream, "status": state}
    local = None
    if root is not None:
        current = _read_receipt(_root(root))
        local = ("not-installed" if current is None else
                 "matches-lock" if current.get("configuration") == config else "different-lock")
    return {"target": target, "remote_ref": REVIEW_REF, "repositories": result,
            "installed_receipt": local, "auto_pull": False}


def cli(argv):
    parser = argparse.ArgumentParser(prog="casebook.py local-pipeline environment")
    parser.add_argument("mode", choices=("plan", "install", "check", "update-check"))
    parser.add_argument("--target", choices=("dot", "mac"), required=True)
    parser.add_argument("--root", type=Path, help="private installation root, outside Skill source")
    parser.add_argument("--offline", action="store_true", help="skip the public ref check when planning")
    options = parser.parse_args(argv)
    if options.mode in ("install", "check") and options.root is None:
        parser.error("--root is required for install/check")
    if options.offline and options.mode != "plan":
        parser.error("--offline only applies to plan")
    if options.mode == "update-check":
        result = update_check(options.target, options.root)
    else:
        result = setup(options.target, options.mode, options.root)
        if options.mode == "plan":
            result["upstream_updates"] = (
                {"status": "skipped-offline"} if options.offline else
                update_check(options.target, options.root)
            )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0
