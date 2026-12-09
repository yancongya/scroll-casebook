"""Trusted, local host resources; presets never load this module's profile."""
from contextvars import ContextVar
from dataclasses import dataclass, field
import json
import os
from pathlib import Path
import stat
from types import MappingProxyType
from typing import Mapping

TOOLS = frozenset(("bili", "bili-report", "bili-activity", "ffmpeg", "ffprobe",
                   "tesseract", "whisper", "blender"))


@dataclass(frozen=True)
class Runtime:
    tools: Mapping[str, Path] = field(default_factory=lambda: MappingProxyType({}))
    auth_home: Path | None = None
    report_state: Path | None = None
    disabled: frozenset[str] = frozenset()


ACTIVE = ContextVar("casebook_runtime", default=Runtime())


def _absolute(obj, label):
    if not isinstance(obj, str) or not obj or "\0" in obj or not Path(obj).is_absolute():
        raise ValueError(f"{label} must be an absolute local path")
    return Path(obj)


def _private(st):
    return os.name != "posix" or (st.st_uid == os.getuid() and not st.st_mode & 0o077)


def load(path, plugin_ids):
    if path.is_symlink():
        raise ValueError("runtime profile must not be a symlink")
    try:
        flags = os.O_RDONLY | getattr(os,"O_NOFOLLOW",0) | getattr(os,"O_NONBLOCK",0)
        with os.fdopen(os.open(path,flags),"rb") as f:
            st = os.fstat(f.fileno())
            if not stat.S_ISREG(st.st_mode) or not _private(st) or st.st_size > 32_768:
                raise ValueError("runtime profile must be a small private file (chmod 600 on Linux/macOS)")
            data = json.loads(f.read(32_769))
    except (UnicodeError, json.JSONDecodeError):
        raise ValueError("invalid runtime profile JSON") from None
    except OSError:
        raise ValueError("runtime profile is unavailable") from None
    if not isinstance(data, dict) or data.get("schema") != "casebook-runtime/v1" or set(data) - {
        "schema", "tools", "bilibili", "state", "disabled_plugins"
    }:
        raise ValueError("unknown runtime profile schema or keys")
    raw_tools, bili, state = (data.get(k, {}) for k in ("tools", "bilibili", "state"))
    if (not all(isinstance(v, dict) for v in (raw_tools, bili, state)) or
        set(raw_tools) - TOOLS or set(bili) - {"auth_home"} or set(state) - {"report"}):
        raise ValueError("unknown tool, account, or state key; no credential values are accepted")
    off = data.get("disabled_plugins", [])
    if not isinstance(off, list) or any(not isinstance(k, str) or k not in plugin_ids for k in off):
        raise ValueError("unknown disabled plugin")
    return Runtime(
        MappingProxyType({k: _absolute(v,k) for k,v in raw_tools.items()}),
        _absolute(bili["auth_home"],"bilibili.auth_home") if "auth_home" in bili else None,
        _absolute(state["report"],"state.report") if "report" in state else None,
        frozenset(off),
    )


def tool(name, fallback=None):
    """Resolve one named executable without rewriting PATH or exporting secrets."""
    p = ACTIVE.get().tools.get(name)
    if p is None:
        return fallback
    if not p.is_file() or not os.access(p, os.X_OK):
        raise ValueError(f"configured tool unavailable: {name}")
    return str(p)


def private_dir(path, label):
    if path is None:
        return None
    if not path.is_dir() or not _private(path.stat()):
        raise ValueError(f"{label} must be an existing private directory")
    return str(path)


def has_arg(args, flag):
    return any(x == flag or x.startswith(flag+"=") for x in args)


def value_args(args, flag):
    for i, x in enumerate(args):
        if x == flag and i+1 < len(args):
            yield args[i+1]
        elif x.startswith(flag+"="):
            yield x.split("=", 1)[1]


def report_subcommand(args):
    # The cron parser puts global flags before its action.
    flags = {"--state","--auth-home","--binary","--activity-binary"}
    i = 0
    while i < len(args):
        name, sep, _ = args[i].partition("=")
        if name not in flags:
            return args[i]
        i += 1 if sep else 2
    return None


def defaults_report(args):
    if args[:1] != ["cron"] or len(args) < 2 or {"-h","--help"}.intersection(args):
        return args
    rt = ACTIVE.get()
    states = list(value_args(args[1:], "--state"))
    homes = list(value_args(args[1:], "--auth-home"))
    # Keep a shared identity and its private ledger paired; never merge accounts.
    for values, pinned, label in ((states,rt.report_state,"state"),(homes,rt.auth_home,"account")):
        if pinned is not None and any(Path(v).resolve() != pinned.resolve() for v in values):
            raise ValueError(f"report {label} conflicts with the runtime profile; use a separate profile")
    extra = []
    if rt.report_state is not None and not has_arg(args,"--state"):
        extra += ["--state", private_dir(rt.report_state,"report state")]
    if report_subcommand(args[1:]) in {"run","probe"}:
        if not has_arg(args,"--auth-home") and rt.auth_home is not None:
            extra += ["--auth-home", private_dir(rt.auth_home,"Bilibili account home")]
        for flag, key in (("--binary","bili-report"),("--activity-binary","bili-activity")):
            if not has_arg(args,flag) and (resolved := tool(key)):
                extra += [flag,resolved]
    return [args[0],*extra,*args[1:]]


def defaults_study(args):
    if not args or {"-h","--help"}.intersection(args):
        return args
    rt = ACTIVE.get()
    sub = args[0]
    live = sub == "source" or (sub in {"build","pipeline"}
            and "--allow-download" in args and any(has_arg(args,k) for k in ("--bili","--manifest")))
    extra = []
    if live or sub == "purchased":
        if rt.auth_home is not None:
            if any(Path(v).resolve() != rt.auth_home.resolve() for v in value_args(args,"--auth-home")):
                raise ValueError("study account conflicts with the runtime profile; use a separate profile")
            if not has_arg(args,"--auth-home"):
                extra += ["--auth-home",private_dir(rt.auth_home,"Bilibili account home")]
        if live and not has_arg(args,"--bili-bin") and (resolved := tool("bili")):
            extra += ["--bili-bin",resolved]
    if sub in {"build","pipeline"} and any(has_arg(args,k) for k in ("--media","--manifest","--bili")):
        for key in ("ffmpeg","ffprobe","tesseract","whisper"):
            if key == "tesseract" and "none" in value_args(args,"--ocr"):
                continue
            if key == "whisper" and "whisper" not in value_args(args,"--asr"):
                continue
            if not has_arg(args,"--"+key) and (resolved := tool(key)):
                extra += ["--"+key,resolved]
    return [*args,*extra]
