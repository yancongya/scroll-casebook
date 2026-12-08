#!/usr/bin/env python3
"""Scroll Casebook feature router. Features import independently."""
import argparse
import importlib
import importlib.util
import os
from pathlib import Path
import shutil
import sys

FEATURES = {"daily": "观看手账（原日报和 Cron）", "study": "视频／图文课程总结"}

def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    parser = argparse.ArgumentParser(description="刷案簿 · 双模块实验版")
    parser.add_argument("feature", choices=[*FEATURES, "doctor"], help=" / ".join(FEATURES.values()))
    if not args or args[0] in ("-h", "--help"):
        parser.print_help()
        return 0
    name = parser.parse_args(args[:1]).feature
    if name == "doctor":
        import json
        previous = Path(__file__).resolve().parent.parent/"bilibili-daily/go-cli/bili-periods"
        print(json.dumps({"bili":shutil.which("bili") or (str(previous) if os.access(previous,os.X_OK) else None),
                          **{x:shutil.which(x) for x in ("ffmpeg","ffprobe","tesseract","whisper")},
                          "pillow":importlib.util.find_spec("PIL") is not None,
                          "features":FEATURES},ensure_ascii=False,indent=2))
        return 0
    return importlib.import_module(f"modules.{name}").cli(args[1:])

if __name__ == "__main__":
    raise SystemExit(main())
