#!/usr/bin/env python3
"""Scroll Casebook feature router; feature packages are imported only on use."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import shutil
import sys

from modules.plugin_registry import REGISTRY, routes
from modules.runtime import ACTIVE, Runtime, load
# Compatibility for integrations; derived from the single registry.
FEATURES = {p.id:p.label for p in REGISTRY}
ALIASES = {a:p.id for p in REGISTRY for a in p.aliases}


def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    registered = routes()
    parser = argparse.ArgumentParser(description="刷案簿 · 报告与课程插件", allow_abbrev=False)
    parser.add_argument("--profile", type=Path, help="private shared runtime profile (before feature)")
    parser.add_argument("feature", choices=[*registered, "doctor", "plugins", "local-pipeline"])
    parser.add_argument("args", nargs=argparse.REMAINDER)
    if not args:
        parser.print_help()
        return 0
    a = parser.parse_args(args)
    try:
        if a.feature == "local-pipeline":
            from modules.local_pipeline import cli
            return cli(a.args)
        rt = load(a.profile, {p.id for p in REGISTRY}) if a.profile else Runtime()
        manifest = {p.id: {"label": p.label, "api": p.api, "enabled": p.id not in rt.disabled,
                           "aliases": list(p.aliases)} for p in REGISTRY}
        if a.feature == "plugins":
            print(json.dumps(manifest,ensure_ascii=False,indent=2))
            return 0
        if a.feature == "doctor":
            if not a.profile:
                previous = Path(__file__).resolve().parent.parent/"bilibili-daily/go-cli/bili-periods"
                print(json.dumps({"bili":shutil.which("bili") or (str(previous) if os.access(previous,os.X_OK) else None),
                                  **{x:shutil.which(x) for x in ("ffmpeg","ffprobe","tesseract","whisper")},
                                  "pillow":importlib.util.find_spec("PIL") is not None,
                                  "features":{p.id:p.label for p in REGISTRY}},ensure_ascii=False,indent=2))
                return 0
            account = rt.auth_home
            print(json.dumps({
                "runtime_profile":True,
                "tools":{k: bool(v.is_file() and os.access(v,os.X_OK)) for k,v in rt.tools.items()},
                "bilibili_session_file_present": bool(account and (account/".config/bilibili-cli/auth.json").is_file()),
                "report_state_present":bool(rt.report_state and rt.report_state.is_dir()),
                "login_checked_online":False, "plugins":manifest,
            },ensure_ascii=False,indent=2))
            return 0
        p = registered[a.feature]
        if p.id in rt.disabled:
            raise ValueError(f"plugin disabled in runtime profile: {p.id}")
        token = ACTIVE.set(rt)
        try:
            return p.run(a.args)
        finally:
            ACTIVE.reset(token)
    except ValueError as exc:
        print(f"casebook: {exc}",file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
