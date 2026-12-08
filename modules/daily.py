"""Daily report frontend. Offline processing and live/cron dispatch are separate."""

from __future__ import annotations

import argparse
import base64
import json
import subprocess
import sys
import tempfile
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Callable, Sequence

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
PERIODS = ("日", "周", "月", "季", "年")
TEMPLATES = ("auto", "pixel", "ticket", "scrapbook", "classic")


@dataclass(frozen=True)
class AggregateRequest:
    snapshot: Path
    period: str = "日"
    on: str | None = None
    profile: Path | None = None
    editorial: Path | None = None
    synthetic: bool = False


@dataclass(frozen=True)
class RenderRequest:
    output: Path
    template: str = "auto"
    avatar: Path | None = None
    cover_art: Path | None = None
    display_name: str | None = None
    account_profile: Path | None = None


AggregateFn = Callable[[AggregateRequest, Path], int]
RenderFn = Callable[[Path, RenderRequest], int]


def _run(script: str, argv: Sequence[str]) -> int:
    return subprocess.run([sys.executable, str(SCRIPTS / script), *argv], check=False).returncode


def _optionals(argv: list[str], *pairs: tuple[str, str | Path | None]) -> list[str]:
    for flag, value in pairs:
        if value is not None:
            argv.extend((flag, str(value)))
    return argv


def aggregate_existing(request: AggregateRequest, model: Path) -> int:
    argv = ["report", str(request.snapshot), "--period", request.period, "--out", str(model)]
    return _run(
        "steward.py",
        _optionals(argv, ("--on", request.on), ("--profile", request.profile), ("--editorial", request.editorial)),
    )


def render_existing(model: Path, request: RenderRequest) -> int:
    # Legacy pixel rendering loads an installed portrait even for synthetic
    # models. Give it a neutral local placeholder instead of reading that file.
    if request.template == "pixel" and json.loads(model.read_text(encoding="utf-8")).get("synthetic") is True:
        avatar = request.avatar
        if avatar is None:
            avatar = model.parent / "synthetic-avatar.png"
            avatar.write_bytes(base64.b64decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGZ0AAAAASUVORK5CYII="
            ))
        request = replace(request, avatar=avatar, display_name=request.display_name or "示例")
    argv = ["render", str(model), "--out", str(request.output), "--template", request.template]
    return _run(
        "steward.py",
        _optionals(
            argv,
            ("--avatar", request.avatar),
            ("--cover-art", request.cover_art),
            ("--display-name", request.display_name),
            ("--account-profile", request.account_profile),
        ),
    )


def render_snapshot(
    aggregate_request: AggregateRequest,
    render_request: RenderRequest,
    *,
    aggregate: AggregateFn = aggregate_existing,
    render: RenderFn = render_existing,
) -> int:
    """Only the output survives the pipeline; keep intermediate records private."""
    if render_request.output.exists():
        raise ValueError("choose a new output filename")
    if render_request.output.suffix.lower() not in {".png", ".svg"}:
        raise ValueError("render only supports .png or .svg")
    with tempfile.TemporaryDirectory(prefix="casebook-model-") as temp:
        model = Path(temp) / "report.model.json"
        fixture_dir = SCRIPTS.parent / "tests" / "fixtures"
        if aggregate_request.synthetic or aggregate_request.snapshot.resolve().is_relative_to(fixture_dir):
            src = aggregate_request.snapshot
            snapshot = json.loads(src.read_text(encoding="utf-8"))
            if not isinstance(snapshot, dict):
                raise ValueError("snapshot must be a JSON object")
            snapshot["synthetic"] = True
            pure = Path(temp) / "synthetic-snapshot.json"
            pure.write_text(json.dumps(snapshot, ensure_ascii=False), encoding="utf-8")
            aggregate_request = replace(aggregate_request, snapshot=pure)
        result = aggregate(aggregate_request, model)
        if result:
            return result
        if not model.is_file():
            raise ValueError("aggregation did not produce a report model")
        return render(model, render_request)


def delegate_cron(argv: Sequence[str]) -> int:
    """Pass the existing scheduler options through unchanged; never schedule here."""
    return _run("report_cron.py", argv if argv else ["--help"])


def cli(argv: list[str]) -> int:
    if argv[:1] == ["cron"]:
        return delegate_cron(argv[1:])
    parser = argparse.ArgumentParser(prog="casebook daily", description="Bilibili daily report workflow")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("cron", help="delegate to report_cron.py with unchanged flags")
    form = sub.add_parser("render", help="render a normalized snapshot offline (no CLI session needed)")
    form.add_argument("snapshot", type=Path, help="normalized snapshot JSON, including synthetic fixtures")
    form.add_argument("--out", required=True, type=Path, help="new output .png or .svg file")
    form.add_argument("--period", choices=PERIODS, default="日")
    form.add_argument("--on", help="ISO date inside the requested natural period")
    form.add_argument("--profile", type=Path)
    form.add_argument("--editorial", type=Path)
    form.add_argument("--synthetic", action="store_true", help="disable default private account metadata for a synthetic snapshot")
    form.add_argument("--template", choices=TEMPLATES, default="auto")
    form.add_argument("--avatar", type=Path)
    form.add_argument("--cover-art", type=Path)
    form.add_argument("--display-name")
    form.add_argument("--account-profile", type=Path)
    try:
        args = parser.parse_args(argv)
        return render_snapshot(
            AggregateRequest(args.snapshot, args.period, args.on, args.profile, args.editorial, args.synthetic),
            RenderRequest(args.out, args.template, args.avatar, args.cover_art, args.display_name, args.account_profile),
        )
    except (OSError, ValueError) as exc:
        print(f"{parser.prog}: {exc}", file=sys.stderr)
        return 1
    except SystemExit as exc:
        return int(exc.code or 0)


if __name__ == "__main__":
    raise SystemExit(cli(sys.argv[1:]))
