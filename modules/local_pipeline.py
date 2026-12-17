"""Plan local-device jobs without importing or executing external code."""
import argparse
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re


@dataclass(frozen=True)
class LocalPlugin:
    repo: str
    platform: str
    periods: tuple[str, ...]
    artifact: str
    guide: str


# Reviewed declarations only. A job, preset or result cannot register code.
PLUGINS = {
    "wechat-summary": LocalPlugin(
        "https://github.com/yancongya/wechat-mcp-macos",
        "macos", ("daily", "weekly", "monthly"), "report.png",
        "references/local-plugins/wechat-summary.md",
    ),
}
JOB_SCHEMA = "casebook-local-job/v1"
RESULT_SCHEMA = "casebook-local-result/v1"
ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}")
SHA = re.compile(r"[0-9a-f]{64}")
REV = re.compile(r"[0-9a-f]{40}")
UTC = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z")
REASONS = {
    "blocked": {"device-unavailable", "not-installed", "authorization-required",
                "local-analysis-unavailable", "coverage-incomplete"},
    "failed": {"prepare-failed", "analysis-failed", "render-failed"},
}


def matches(pattern, value):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def fields(value, expected):
    if not isinstance(value, dict) or set(value) != set(expected):
        raise ValueError("unexpected or missing fields")


def timestamp(value):
    if not matches(UTC, value):
        raise ValueError("use an explicit UTC timestamp (YYYY-MM-DDTHH:MM:SSZ)")
    return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def plan(plugin, binding, period, start, end, revision, mode="demo"):
    if not isinstance(plugin, str) or plugin not in PLUGINS:
        raise ValueError("unregistered local plugin")
    spec = PLUGINS[plugin]
    if not matches(ID, binding):
        raise ValueError("binding must be an opaque ID, not a group name or path")
    if period not in spec.periods or timestamp(start) >= timestamp(end):
        raise ValueError("unsupported period or empty/reversed window")
    if not matches(REV, revision) or revision == "0" * 40:
        raise ValueError("pin a nonzero full upstream commit SHA")
    if mode not in ("demo", "live"):
        raise ValueError("unknown run mode")
    job = dict(schema=JOB_SCHEMA, plugin=plugin, binding=binding, period=period,
               start=start, end=end, revision=revision, mode=mode)
    # Bind the result to all job coordinates. Never include raw group data.
    job["job_id"] = hashlib.sha256(json.dumps(job, sort_keys=True).encode()).hexdigest()
    return job


def validate_result(job, result):
    fields(job, ("schema", "plugin", "binding", "period", "start", "end",
                 "revision", "mode", "job_id"))
    expected = plan(*(job[k] for k in ("plugin", "binding", "period", "start",
                                         "end", "revision", "mode")))
    if job != expected:
        raise ValueError("invalid job identity")
    common = ("schema", "job_id", "status")
    if not isinstance(result, dict) or result.get("schema") != RESULT_SCHEMA:
        raise ValueError("invalid result schema")
    if result.get("job_id") != job["job_id"]:
        raise ValueError("result is for a different job")
    status = result.get("status")
    if status == "ready":
        fields(result, (*common, "artifact"))
        artifact = result["artifact"]
        fields(artifact, ("name", "sha256", "bytes"))
        if (artifact["name"] != PLUGINS[job["plugin"]].artifact
            or not matches(SHA, artifact["sha256"])
            or type(artifact["bytes"]) is not int or not 0 < artifact["bytes"] <= 20 * 1024 * 1024):
            raise ValueError("invalid artifact metadata")
    elif isinstance(status, str) and status in REASONS:
        fields(result, (*common, "reason"))
        if not isinstance(result["reason"], str) or result["reason"] not in REASONS[status]:
            raise ValueError("unknown result reason")
    else:
        raise ValueError("unknown result status")
    return result


def verify_artifact(result, path):
    if result["status"] != "ready":
        raise ValueError("only ready results may have an artifact")
    expected = result["artifact"]
    if path.name != expected["name"] or path.is_symlink() or not path.is_file():
        raise ValueError("unexpected artifact path or type")
    digest = hashlib.sha256()
    size = 0
    with path.open("rb") as handle:
        if handle.read(8) != bytes.fromhex("89504e470d0a1a0a"):
            raise ValueError("artifact does not have a PNG signature")
        handle.seek(0)
        while chunk := handle.read(65536):
            size += len(chunk)
            if size > expected["bytes"]:
                raise ValueError("artifact size mismatch")
            digest.update(chunk)
    if size != expected["bytes"] or digest.hexdigest() != expected["sha256"]:
        raise ValueError("artifact size or hash mismatch")


def load_json(path):
    with path.open("rb") as handle:
        data = handle.read(32769)
    if len(data) > 32768:
        raise ValueError("contract JSON exceeds 32 KiB")
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("duplicate contract field")
            result[key] = value
        return result
    return json.loads(data, object_pairs_hook=unique)


def cli(argv):
    if argv and argv[0] == "environment":
        from .local_environment import cli as environment_cli
        return environment_cli(argv[1:])
    parser = argparse.ArgumentParser(prog="casebook.py local-pipeline")
    actions = parser.add_subparsers(dest="action", required=True)
    actions.add_parser("environment", help="assemble or verify a portable runtime")
    actions.add_parser("list", help="list reviewed local plugins (not installed status)")
    cmd = actions.add_parser("plan", help="emit a job without accessing the local device")
    cmd.add_argument("plugin", choices=PLUGINS)
    for key in ("binding", "period", "start", "end", "revision"):
        cmd.add_argument("--" + key, required=True)
    cmd.add_argument("--mode", choices=("demo", "live"), default="demo")
    cmd = actions.add_parser("validate-result", help="verify metadata before host delivery")
    cmd.add_argument("job", type=Path)
    cmd.add_argument("result", type=Path)
    cmd.add_argument("--artifact", type=Path, help="also check the bytes of an approved local PNG")
    a = parser.parse_args(argv)
    if a.action == "list":
        data = {key: vars(spec) for key, spec in PLUGINS.items()}
    elif a.action == "plan":
        data = plan(a.plugin, a.binding, a.period, a.start, a.end, a.revision, a.mode)
    else:
        try:
            data = validate_result(load_json(a.job), load_json(a.result))
            if a.artifact is not None:
                verify_artifact(data, a.artifact)
        except OSError as exc:
            raise ValueError("could not read contract JSON or artifact") from exc
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0
