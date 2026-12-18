"""Portable landing Chromium selection, no live accounts or private state."""
from pathlib import Path
import os
import tempfile
import unittest
from unittest.mock import patch
from subprocess import CompletedProcess

from scripts.sync_landing_artifacts import resolve_chromium,safe_write_text


class ChromiumSelection(unittest.TestCase):
    def executable(self, root, name):
        path = Path(root)/name
        path.write_text("fixture")
        path.chmod(0o700)
        return path

    def test_generated_text_is_lf_on_all_hosts(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"fixture.txt"
            safe_write_text(path,"a\nb\n")
            self.assertEqual(path.read_bytes(),b"a\nb\n")

    def test_explicit_override_wins(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=self.executable(tmp,"browser")
            with patch.dict(os.environ, {"CHROME_HEADLESS_BIN":str(path)}), patch(
                    "scripts.sync_landing_artifacts.subprocess.run") as run:
                self.assertEqual(resolve_chromium(),str(path.resolve()))
                run.assert_not_called()

    def test_bad_explicit_override_fails_without_silent_fallback(self):
        with patch.dict(os.environ,{"CHROME_HEADLESS_BIN":"/not/a/real/executable"}):
            with self.assertRaisesRegex(RuntimeError,"CHROME_HEADLESS_BIN"):
                resolve_chromium()

    def test_playwright_resolves_actual_installed_revision(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=self.executable(tmp,"browser-revision-changing")
            proc=CompletedProcess([],0,str(path)+"\n","")
            with patch.dict(os.environ,{"CHROME_HEADLESS_BIN":""}), patch(
                    "scripts.sync_landing_artifacts.subprocess.run",return_value=proc):
                self.assertEqual(resolve_chromium(),str(path.resolve()))

    def test_system_browser_and_actionable_missing_dependency(self):
        with patch.dict(os.environ,{"CHROME_HEADLESS_BIN":""}):
            with patch("scripts.sync_landing_artifacts.subprocess.run", side_effect=[
                    FileNotFoundError(), CompletedProcess([],0,"Chromium","")]), patch(
                    "scripts.sync_landing_artifacts.shutil.which",return_value="/usr/bin/chromium"):
                self.assertEqual(resolve_chromium(),"/usr/bin/chromium")
            with patch("scripts.sync_landing_artifacts.subprocess.run",side_effect=FileNotFoundError), patch(
                    "scripts.sync_landing_artifacts.shutil.which",return_value="/usr/bin/chromium"):
                with self.assertRaisesRegex(RuntimeError,"playwright install chromium"):
                    resolve_chromium()
            with patch("scripts.sync_landing_artifacts.subprocess.run",side_effect=FileNotFoundError), patch(
                    "scripts.sync_landing_artifacts.shutil.which",return_value=None):
                with self.assertRaisesRegex(RuntimeError,"playwright install chromium"):
                    resolve_chromium()
