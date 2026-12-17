from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import mock
import json
import sys
import unittest

BASE = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(BASE / "scripts"), str(BASE)]

import export_report_bundle
import sync_landing_artifacts as sync


class PublicDailyDemo(unittest.TestCase):
    def test_builds_synthetic_daily_from_versioned_inputs(self):
        assets = sync.public_daily_assets()
        self.assertEqual("示例手账", assets["label"])
        model = sync.build_public_daily_model(assets)
        self.assertIs(model["synthetic"], True)
        self.assertEqual("2025-06-14", model["start"])
        self.assertEqual("2025-06-15", model["end_exclusive"])
        self.assertEqual(78, model["agent_evidence"]["count"])
        self.assertEqual("示例手账", model["account_profile"]["name"])
        self.assertEqual("虚构账号 · 仅用于公开展示", model["account_profile"]["bio"])

        editorial = model["daily_editorial"]
        self.assertEqual("从旧站台走到逐格工作台", editorial["title"])
        self.assertEqual(2, len(editorial["notes"]))
        self.assertEqual(1, len(editorial["history_picks"]))
        self.assertEqual(1, len(editorial["radar_picks"]))
        self.assertEqual(1, len(editorial["suggestions"]))
        self.assertEqual("先保留两个可复做的观察题：纸白和夜景曝光。", editorial["radar_note"])
        self.assertIn("rhythm", editorial["section_notes"])

        dumped = json.dumps(
            {
                "account_profile": model["account_profile"],
                "daily_editorial": editorial,
                "draft_narrative": model["draft_narrative"],
            },
            ensure_ascii=False,
        )
        for forbidden in ("烟囱鸭", "SESSDATA", "bili_jct", "DedeUserID"):
            self.assertNotIn(forbidden, dumped)

    def test_render_explicitly_passes_public_cover_avatar_and_label(self):
        assets = sync.public_daily_assets()
        calls: dict = {}

        def fake_write_bundle(model, out, cover=None, avatar=None, label=None):
            calls.update(cover=cover, avatar=avatar, label=label, model=model)
            out.mkdir(parents=True, exist_ok=True)
            (out / "report.json").write_text('{"synthetic": true}', encoding="utf-8")
            (out / "report.md").write_text("# B 站日度手账\n", encoding="utf-8")
            (out / "report.html").write_text(
                '<img src="data:image/png;base64,AAAA">', encoding="utf-8"
            )
            (out / "report.png").write_bytes(b"png")

        with TemporaryDirectory() as tmp, mock.patch.object(
            export_report_bundle, "write_bundle", side_effect=fake_write_bundle
        ):
            item = sync._render_public_daily(Path(tmp) / "daily", assets)

        self.assertEqual(assets["cover"], calls["cover"])
        self.assertEqual(assets["avatar"], calls["avatar"])
        self.assertEqual("示例手账", calls["label"])
        self.assertIn("daily_editorial", calls["model"])
        self.assertIn(
            "__ASSET_BASE__/skill-media/casebook/daily/slices/slice-00.png",
            item["html"],
        )
        self.assertNotIn("data:image/png;base64", item["html"])

    def test_missing_cover_reports_path_and_never_falls_back_to_orbit(self):
        original = sync.PUBLIC_DAILY_COVER
        try:
            sync.PUBLIC_DAILY_COVER = BASE / "assets" / "__missing_public_cover__.png"
            with self.assertRaises(RuntimeError) as ctx:
                sync.public_daily_assets()
        finally:
            sync.PUBLIC_DAILY_COVER = original
        message = str(ctx.exception)
        self.assertIn("__missing_public_cover__.png", message)
        self.assertIn("orbit", message)


if __name__ == "__main__":
    unittest.main()
