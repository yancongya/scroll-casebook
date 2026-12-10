import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from modules.daily import AggregateRequest, RenderRequest, render_snapshot

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "tests/fixtures/bili-review-synthetic.json"


class DailyModuleTests(unittest.TestCase):
    def invoke(self, *args):
        return subprocess.run(
            [sys.executable, "-m", "modules.daily", *map(str, args)],
            cwd=ROOT, capture_output=True, check=False,
        )

    def test_fixture_renders_svg_through_cli(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / "report.svg"
            run = self.invoke("render", FIXTURE, "--out", out)
            self.assertEqual(run.returncode, 0, run.stderr.decode())
            self.assertIn("<svg", out.read_text(encoding="utf-8")[:250])

    def test_cron_show_reads_no_account_and_does_not_create_state(self):
        with tempfile.TemporaryDirectory() as temp:
            state = Path(temp) / "state"
            run = self.invoke("cron", "--state", state, "show")
            self.assertEqual(run.returncode, 0, run.stderr.decode())
            self.assertIn("periods", json.loads(run.stdout))
            self.assertFalse(state.exists())

    def test_adapters_can_be_replaced_and_model_is_removed(self):
        calls = []
        with tempfile.TemporaryDirectory() as temp:
            src = Path(temp) / "normalized.json"
            src.write_text("{}", encoding="utf-8")
            request = AggregateRequest(src, "周")
            output = RenderRequest(Path(temp) / "report.svg")

            def aggregate(args, model):
                calls.append(("aggregate", model))
                self.assertEqual(args, request)
                model.write_text("private test model", encoding="utf-8")
                return 0

            def render(model, args):
                calls.append(("render", model))
                self.assertEqual(args, output)
                self.assertEqual(model.read_text(encoding="utf-8"), "private test model")
                return 0

            self.assertEqual(render_snapshot(request, output, aggregate=aggregate, render=render), 0)
            self.assertEqual([call[0] for call in calls], ["aggregate", "render"])
            self.assertFalse(calls[0][1].parent.exists())

    def test_adapter_failure_stops_pipeline(self):
        def fail(*_):
            return 43

        def must_not_render(*_):
            self.fail("rendering ran after aggregation failed")

        with tempfile.TemporaryDirectory() as temp:
            output = RenderRequest(Path(temp) / "report.svg")
            self.assertEqual(render_snapshot(AggregateRequest(FIXTURE), output, aggregate=fail, render=must_not_render), 43)
            self.assertFalse(output.output.exists())


    def test_fixture_sets_synthetic_in_private_copy(self):
        with tempfile.TemporaryDirectory() as temp:
            out = RenderRequest(Path(temp) / "report.svg")
            touched = []

            def aggregate(request, model):
                touched.append(request.snapshot)
                self.assertNotEqual(request.snapshot, FIXTURE)
                self.assertIs(json.loads(request.snapshot.read_text())["synthetic"], True)
                model.write_text("{}", encoding="utf-8")
                return 0

            self.assertEqual(render_snapshot(AggregateRequest(FIXTURE), out, aggregate=aggregate, render=lambda *_: 0), 0)
            self.assertFalse(touched[0].exists())

    def test_fixture_renders_pixel_png_if_pillow_available(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow unavailable")
        if not Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc").exists():
            self.skipTest("Noto CJK fonts unavailable")
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / "report.png"
            run = self.invoke("render", FIXTURE, "--template", "pixel", "--out", out)
            self.assertEqual(run.returncode, 0, run.stderr.decode())
            with Image.open(out) as img:
                self.assertEqual(img.width, 1100)
