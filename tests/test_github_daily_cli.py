from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from modules import github_daily as daily


class GitHubDailyEntryTest(unittest.TestCase):
    def test_private_output_cannot_be_in_a_checkout_or_overwrite(self):
        with TemporaryDirectory() as temp:
            base = Path(temp)
            repo = base / "checkout"
            (repo / ".git").mkdir(parents=True)
            (repo / ".git" / "HEAD").write_text("ref: refs/heads/main\n", encoding="ascii")
            with self.assertRaisesRegex(ValueError, "outside Git"):
                daily._absent_destination(repo / "report")
            with self.assertRaisesRegex(ValueError, "already exists"):
                daily._absent_destination(repo.parent)
            with self.assertRaisesRegex(ValueError, "outside Git"):
                daily._absent_destination(daily.ROOT / "future")

    def test_agent_keeps_lookalike_avatar_urls_offline(self):
        with patch.object(daily, "build_opener") as opener:
            for url in ("http://avatars.githubusercontent.com/u/1",
                        "https://avatars.githubusercontent.com.evil.example/u/1",
                        "https://avatars.githubusercontent.com@other.example/u/1",
                        "https://avatars.githubusercontent.com:8080/u/1",
                        "https://avatars.githubusercontent.com/other/1", None):
                self.assertIsNone(daily._avatar_bytes(url))
            opener.assert_not_called()

    def test_existing_snapshot_does_not_recollect_and_creates_report(self):
        with TemporaryDirectory() as temp:
            base = Path(temp)
            snapshot = base / "existing.json"
            snapshot.write_text(json.dumps({"account": {}, "edition_date": "2026-01-01"}), encoding="utf-8")
            out = base / "private"

            def local_script(script, *args, **kwargs):
                if script == "github_daily_live.py":
                    self.assertEqual(args[0], "validate")
                else:
                    self.assertEqual(script, "render_github_daily.py")
                    path = Path(args[args.index("--output-dir") + 1])
                    (path / "report.html").write_text("<h1>Fictional test</h1>", encoding="utf-8")

            with patch.object(daily, "_script", side_effect=local_script), redirect_stdout(StringIO()):
                self.assertEqual(daily.cli(["daily", "--out", str(out), "--snapshot",
                                            str(snapshot), "--html-only"]), 0)
            self.assertTrue((out / "report.html").is_file())
            self.assertEqual(list(base.glob(".github-daily-*")), [])

    def test_required_editorial_rejects_missing_snapshot_or_draft_before_capture(self):
        with TemporaryDirectory() as temp:
            output=Path(temp)/"private"
            with patch.object(daily, "_script") as mocked:
                with self.assertRaisesRegex(ValueError, "needs both"):
                    daily.cli(["daily", "--out", str(output), "--require-editorial"])
                mocked.assert_not_called()
            self.assertFalse(output.exists())

    def test_required_editorial_rejects_different_capture_hash(self):
        with TemporaryDirectory() as temp:
            root=Path(temp)
            snapshot=root/"source.json"
            snapshot.write_text(json.dumps({"account":{},"edition_date":"2026-01-01"}))
            draft=root/"editorial.json"
            draft.write_text(json.dumps({"snapshot_sha256":"wrong"}))
            with patch.object(daily,"_script"):
                with self.assertRaisesRegex(ValueError, "exact snapshot SHA-256"):
                    daily.cli(["daily","--out",str(root/"out"),"--snapshot",str(snapshot),
                               "--editorial",str(draft),"--require-editorial"])
            self.assertFalse((root/"out").exists())

    def test_failed_render_never_leaves_partial_report_directory(self):
        with TemporaryDirectory() as temp:
            base = Path(temp)
            snapshot = base / "snapshot.json"
            snapshot.write_text("{}", encoding="utf-8")
            out = base / "out"
            with patch.object(daily, "_script", side_effect=ValueError("input failed validation")):
                with self.assertRaisesRegex(ValueError, "input failed validation"):
                    daily.cli(["daily", "--out", str(out), "--snapshot", str(snapshot), "--html-only"])
            self.assertFalse(out.exists())
            self.assertEqual(list(base.glob(".github-daily-*")), [])
