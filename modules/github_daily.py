"""Private GitHub daily report orchestration; capture offline, never publish."""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import json
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
FOCUSES = ("auto", "inbox", "activity", "radar", "feed", "trending")
MAX_AVATAR = 1024 * 1024
AVATARS_HOST = "avatars.githubusercontent.com"


def _outside_checkout(path: Path) -> Path:
    path = path.expanduser().resolve()
    def git_marker(parent):
        dotgit = parent / ".git"
        return dotgit.is_file() or (dotgit / "HEAD").is_file()

    if path.is_relative_to(ROOT) or any(git_marker(part) for part in (path, *path.parents)):
        raise ValueError("GitHub live data must be outside Git checkouts")
    return path


def _absent_destination(path: Path) -> Path:
    path = _outside_checkout(path)
    if path.exists():
        raise ValueError("output already exists; choose a new path")
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    return path


def _script(name: str, *args: str, timeout: int = 300) -> None:
    try:
        subprocess.run([sys.executable, str(SCRIPTS / name), *args],
                       check=True, timeout=timeout)
    except (OSError, subprocess.SubprocessError) as exc:
        raise ValueError(f"{name} did not complete; no report was published") from exc


def _collect(path: Path, args) -> None:
    options = ["--date", args.date, "--output", str(path)]
    for opt, values in (("--repo", args.repo), ("--watch", args.watch), ("--topic", args.topic)):
        for value in values:
            options.extend((opt, value))
    _script("github_daily_live.py", "collect", *options, timeout=900)


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _avatar_bytes(url: str | None) -> bytes | None:
    if not isinstance(url, str):
        return None
    try:
        remote = urlsplit(url)
        if remote.scheme != "https" or remote.netloc != AVATARS_HOST or not remote.path.startswith("/u/"):
            return None
        request = Request(url, headers={"Accept": "image/png,image/jpeg,image/webp",
                                        "User-Agent": "Scroll Casebook GitHub Daily"})
        with build_opener(_NoRedirect).open(request, timeout=8) as response:
            raw = response.read(MAX_AVATAR + 1)
        if not 0 < len(raw) <= MAX_AVATAR:
            return None
        if raw.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")) or (
                raw.startswith(b"RIFF") and raw[8:12] == b"WEBP"):
            return raw
    except (OSError, ValueError):
        return None
    return None


def capture_png(html: Path, destination: Path, width: int, scale: int, chromium: str | None):
    try:
        from playwright.sync_api import Error, sync_playwright
    except ImportError as exc:
        raise ValueError("PNG needs Python Playwright: install playwright, then install Chromium") from exc
    with sync_playwright() as p:
        options = {"headless": True, "timeout": 15000}
        if chromium:
            options["executable_path"] = str(Path(chromium).expanduser().resolve())
        try:
            try:
                browser = p.chromium.launch(**options)
            except Error:
                if chromium:
                    raise
                browser = p.chromium.launch(channel="chrome", **options)
            with browser:
                page = browser.new_page(viewport={"width": width, "height": 900},
                                        device_scale_factor=scale, reduced_motion="reduce",
                                        offline=True)
                page.goto(html.resolve().as_uri(), wait_until="load", timeout=15000)
                sizing = page.evaluate("""async () => {
                    document.body.classList.add("static-png-export");
                    await document.fonts.ready;
                    await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
                    return [document.documentElement.scrollWidth, document.documentElement.scrollHeight];
                }""")
                if not isinstance(sizing, list) or sizing[0] > width + 1:
                    raise ValueError(f"report overflows the {width}px viewport")
                if not 900 <= sizing[1] <= 14_000 or sizing[1] * scale > 30_000:
                    raise ValueError("report is too large to capture safely at the selected pixel ratio")
                # Capture in bounded tiles: some Chromium GPU/compositor paths repeat
                # content beyond the 16384-device-pixel texture boundary.
                import base64
                from io import BytesIO
                from PIL import Image
                height = int(sizing[1])
                result = Image.new("RGB", (width * scale, height * scale))
                cdp = page.context.new_cdp_session(page)
                probe = cdp.send("Page.captureScreenshot", {
                    "format":"png", "captureBeyondViewport":True, "fromSurface":True,
                    "clip":{"x":0,"y":0,"width":16,"height":16,"scale":1}
                })
                with Image.open(BytesIO(base64.b64decode(probe["data"]))) as frame:
                    native_factor = frame.width / 16
                clip_scale = scale / native_factor
                tile_height = max(1, 10000 // scale)
                for top in range(0, height, tile_height):
                    tile = min(tile_height, height - top)
                    shot = cdp.send("Page.captureScreenshot", {
                        "format":"png", "captureBeyondViewport":True,
                        "fromSurface":True,
                        "clip":{"x":0,"y":top,"width":width,"height":tile,"scale":clip_scale}
                    })
                    with Image.open(BytesIO(base64.b64decode(shot["data"]))) as frame:
                        if frame.size != (width * scale, tile * scale):
                            raise ValueError("Chromium returned an invalid tile size")
                        result.paste(frame.convert("RGB"), (0, top * scale))
                result.save(destination, format="PNG")
            with destination.open("rb") as f:
                hdr = f.read(24)
            if not hdr.startswith(b"\x89PNG\r\n\x1a\n") or int.from_bytes(hdr[16:20], "big") != width * scale:
                raise ValueError("Chromium returned a PNG at an unexpected size")
        except Error as exc:
            raise ValueError("failed to capture the private GitHub report; verify Chromium and fonts") from exc


def _collect_args(parser):
    yesterday = datetime.now(timezone(timedelta(hours=8))).date() - timedelta(days=1)
    parser.add_argument("--date", default=yesterday.isoformat(), help="China date, default yesterday")
    parser.add_argument("--repo", action="append", default=[], metavar="OWNER/REPO")
    parser.add_argument("--watch", action="append", default=[], metavar="OWNER/REPO[@REF]")
    parser.add_argument("--topic", action="append", default=[])


def cli(argv=None):
    parser = argparse.ArgumentParser(prog="casebook.py github", description="只读 GitHub 日报；私有输出，不发布。")
    subs = parser.add_subparsers(dest="command", required=True)
    snapshot = subs.add_parser("snapshot", help="collect a private live snapshot via gh")
    daily = subs.add_parser("daily", help="generate HTML + PNG from yesterday's data or an existing snapshot")
    verify = subs.add_parser("validate", help="validate a saved live snapshot")
    for sub in (snapshot, daily):
        _collect_args(sub)
        sub.add_argument("--out", required=True, type=Path)
    verify.add_argument("snapshot", type=Path)
    daily.add_argument("--snapshot", type=Path)
    daily.add_argument("--editorial", type=Path, help="edition-bound private editorial with evidence URLs")
    daily.add_argument("--require-editorial", action="store_true", help="require complete Agent section and per-project summaries")
    daily.add_argument("--focus", choices=FOCUSES, default="auto")
    daily.add_argument("--lang", choices=("zh", "en"), default="zh")
    daily.add_argument("--width", type=int, choices=(390, 560, 880), default=390)
    daily.add_argument("--scale", type=int, choices=(1, 2, 3), default=3)
    daily.add_argument("--chromium", default=os.environ.get("CHROME_HEADLESS_BIN"))
    daily.add_argument("--html-only", action="store_true")
    args = parser.parse_args(argv)
    if args.command == "validate":
        _script("github_daily_live.py", "validate", str(_outside_checkout(args.snapshot)))
        return 0
    if args.command == "daily" and args.require_editorial and not (args.snapshot and args.editorial):
        raise ValueError("--require-editorial needs both --snapshot and --editorial from the same capture")
    output = _absent_destination(args.out)
    if args.command == "snapshot":
        _collect(output, args)
        return 0

    with tempfile.TemporaryDirectory(dir=output.parent, prefix=".github-daily-") as workspace:
        tmp = Path(workspace)
        source = tmp / "snapshot.json"
        if args.snapshot:
            external = _outside_checkout(args.snapshot)
            if not external.is_file():
                raise ValueError("saved GitHub snapshot does not exist")
            shutil.copyfile(external, source)
        else:
            _collect(source, args)
        _script("github_daily_live.py", "validate", str(source))
        model = json.loads(source.read_text(encoding="utf-8"))
        delivery = tmp / "out"
        delivery.mkdir(mode=0o700)
        opts = ["--live-input", str(source), "--output-dir", str(delivery),
                "--focus", "radar" if args.focus=="feed" else args.focus, "--lang", args.lang]
        if args.editorial:
            editorial = _outside_checkout(args.editorial)
            if not editorial.is_file():
                raise ValueError("editorial draft does not exist")
            if args.require_editorial:
                draft = json.loads(editorial.read_text(encoding="utf-8-sig"))
                if draft.get("snapshot_sha256") != hashlib.sha256(source.read_bytes()).hexdigest():
                    raise ValueError("Agent editorial must bind the exact snapshot SHA-256")
            opts.extend(("--editorial-file", str(editorial)))
        if args.require_editorial:
            opts.append("--require-editorial")
        avatar = _avatar_bytes(model["account"].get("avatar_url"))
        if avatar:
            avatar_file = tmp / "avatar.bin"
            avatar_file.write_bytes(avatar)
            opts.extend(("--avatar-file", str(avatar_file)))
        _script("render_github_daily.py", *opts)
        for extension in ("html", "md", "json"):
            generated = delivery / f"github-daily-{model['edition_date']}.{extension}"
            if generated.is_file():
                generated.rename(delivery / f"report.{extension}")
        html = delivery / "report.html"
        if not html.is_file():
            raise ValueError("renderer did not create report.html")
        if not args.html_only:
            capture_png(html, delivery / "report.png", args.width, args.scale, args.chromium)
        if output.exists():
            raise ValueError("output appeared during rendering; refusing to overwrite")
        delivery.rename(output)
    print(output)
    return 0
