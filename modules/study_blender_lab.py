"""Optional, allowlisted Blender reproductions. No tutorial/Agent text is executable."""
import argparse
from hashlib import file_digest
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from .study_blender_goals import GOALS, run_goal

ROOT = Path(__file__).resolve().parents[1]
LOCAL_BLENDER = ROOT / "runtime" / "blender-path"
RECIPES = {"world-camera-color": ROOT / "scripts" / "blender_lab" / "world_camera_color.py"}


def verify_world_camera_color(folder, keep_diagnostics=False):
    from PIL import Image, ImageChops, ImageDraw
    blue, orange, control = [Image.open(folder / (n + ".png")).convert("RGB") for n in ("blue", "orange", "control")]
    if any(im.size != (320, 320) for im in (blue, orange, control)):
        raise ValueError("unexpected render dimensions")

    def mean_delta(a, b, box):
        diff = ImageChops.difference(a.crop(box), b.crop(box))
        return round(sum(diff.tobytes()) / (3 * diff.width * diff.height), 3)

    object_box = (120, 120, 200, 200)
    corner = (10, 10, 50, 50)
    scores = {
        "object_blue_vs_orange": mean_delta(blue, orange, object_box),
        "background_blue_vs_orange": mean_delta(blue, orange, corner),
        "object_blue_vs_control": mean_delta(blue, control, object_box),
    }
    passed = scores["object_blue_vs_orange"] <= 2 and scores["background_blue_vs_orange"] > 35 and scores["object_blue_vs_control"] > 20
    if keep_diagnostics:
        sheet = Image.new("RGB", (992, 372), "#182030")
        draw = ImageDraw.Draw(sheet)
        for i, (label, im) in enumerate(zip(("1. Camera only: BLUE", "2. Camera only: ORANGE", "3. Control: BLUE on all rays"), (blue, orange, control))):
            x = 8 + 328 * i
            sheet.paste(im, (x, 32))
            draw.text((x + 8, 9), label, fill="white")
        sheet.save(folder / "comparison.png")
    return {"passed": passed, "metrics": scores, "units": "mean absolute RGB pixel difference (0–255)",
            "scope": "Cycles, CPU, 320 px, same sphere/material/camera/seed; substitute scene, not the tutorial asset"}


def selected_blender(explicit=None):
    if explicit:
        return explicit
    from .runtime import tool
    if configured := tool("blender"):
        return configured
    if LOCAL_BLENDER.is_file():
        path = Path(LOCAL_BLENDER.read_text(encoding="utf8").strip())
        if not path.is_absolute():
            raise ValueError("runtime/blender-path requires an absolute executable path")
        return str(path)
    return "blender"


def file_sha256(path):
    with path.open("rb") as f:
        return file_digest(f, "sha256").hexdigest()


def run(recipe, blender, output, keep_diagnostics=False):
    if recipe not in RECIPES and recipe not in GOALS:
        raise KeyError(recipe)
    binary = shutil.which(selected_blender(blender))
    if not binary:
        raise ValueError("Blender CLI not found")
    blender = str(Path(binary).resolve())
    output = output.absolute()
    if output.exists() or output.is_symlink():
        raise ValueError("choose a fresh output directory")
    output.parent.mkdir(parents=True, exist_ok=True)
    if recipe in GOALS:
        return run_goal(recipe, blender, output, keep_diagnostics)
    recipe_path = RECIPES[recipe]
    version = subprocess.run([blender, "--version"], check=True, capture_output=True, text=True, timeout=20).stdout.splitlines()[0]
    with tempfile.TemporaryDirectory(prefix=".blender-lab-", dir=output.parent) as d:
        stage = Path(d) / "result"
        stage.mkdir(mode=0o700)
        with (stage / "blender.log").open("w", encoding="utf-8") as log:
            p = subprocess.run([blender, "--background", "--factory-startup", "--disable-autoexec", "--threads", "2",
                                "--python-exit-code", "21", "--python", str(recipe_path), "--", str(stage)],
                               cwd=stage, stdout=log, stderr=subprocess.STDOUT, timeout=180)
        report = {"recipe": recipe, "blender": version}
        if p.returncode:
            report.update(passed=False, error="Blender render failed", exit_code=p.returncode)
        else:
            report.update(verify_world_camera_color(stage, keep_diagnostics))
            if report["passed"]:
                project = stage / "camera-background.blend"
                # Verify the saved .blend through Blender rather than only checking the original render.
                with (stage / "blender.log").open("a", encoding="utf8") as log:
                    reopened = subprocess.run([blender, "--background", "--disable-autoexec", str(project),
                                               "--threads", "2", "--render-output", "//reopened-",
                                               "--render-frame", "1"], cwd=stage, stdout=log,
                                              stderr=subprocess.STDOUT, timeout=120)
                rendered = stage / "reopened-0001.png"
                from PIL import Image, ImageChops
                if reopened.returncode == 0 and rendered.is_file():
                    with Image.open(rendered) as first, Image.open(stage / "blue.png") as second:
                        match = first.size == second.size and ImageChops.difference(
                            first.convert("RGB"), second.convert("RGB")).getbbox() is None
                else:
                    match = False
                report["reopened_render_matches"] = match
                report["passed"] = match
                if match:
                    report["project"] = {"file":project.name, "sha256":file_sha256(project)}
                else:
                    report["error"] = "Saved project could not reproduce the verified render"
        publish = stage if keep_diagnostics else Path(d) / "publish"
        if not keep_diagnostics:
            publish.mkdir(mode=0o700)
            if report["passed"]:
                (stage / "camera-background.blend").rename(publish / "camera-background.blend")
        report["diagnostics_retained"] = keep_diagnostics
        (publish / "verification.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        if output.exists() or output.is_symlink():
            raise ValueError("output appeared while Blender was running; refusing to replace it")
        publish.rename(output)
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("recipe", choices=tuple(RECIPES)+tuple(GOALS))
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--blender", help="override local Blender runtime")
    parser.add_argument("--keep-diagnostics", action="store_true", help="also retain raw renders, comparison and log")
    options = parser.parse_args(argv)
    try:
        report = run(options.recipe, options.blender, options.out, options.keep_diagnostics)
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as exc:
        print(f"Blender verification failed: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
