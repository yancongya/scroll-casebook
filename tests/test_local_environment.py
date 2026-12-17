from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from modules.local_environment import CASEBOOK_REPO, plan, setup, update_check


class EnvironmentTest(unittest.TestCase):
    def test_roles_and_pinned_source(self):
        dot = plan("dot")
        mac = plan("mac")
        self.assertIsNone(dot["upstream"])
        self.assertIn("Pillow==12.3.0", mac["packages"])
        self.assertEqual(len(mac["upstream"]["revision"]), 40)
        self.assertIn("wechat-mcp-macos==0.1.1", mac["packages"])

    def test_plan_neither_writes_nor_calls_external_tools(self):
        with tempfile.TemporaryDirectory() as tmp, patch("modules.local_environment._call") as run:
            root = Path(tmp).resolve() / "new"
            self.assertEqual(setup("mac", "plan", root)["target"], "mac")
            self.assertFalse(root.exists())
            run.assert_not_called()

    def test_never_installs_mac_backend_on_dot(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(sys, "platform", "linux"):
            root = Path(tmp).resolve() / "new"
            with self.assertRaisesRegex(ValueError, "target Mac"):
                setup("mac", "install", root)
            self.assertFalse(root.exists())

    def test_hands_off_existing_directories(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            existing = root / "existing.txt"
            existing.write_text("keep me")
            with self.assertRaisesRegex(ValueError, "empty"):
                setup("dot", "install", root)
            self.assertEqual(existing.read_text(), "keep me")
            with self.assertRaisesRegex(ValueError, "not installed"):
                setup("dot", "check", root)

    def test_update_check_separates_pins_from_remote_and_unknown(self):
        current = plan("mac")["upstream"]["revision"]
        def remote(repo):
            return current if repo != CASEBOOK_REPO else "1" * 40
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve() / "new"
            with patch("modules.local_environment._remote_tip", side_effect=remote):
                status = update_check("mac", root)
            self.assertEqual(status["repositories"]["wechat-summary"]["status"], "matches-lock")
            self.assertEqual(status["repositories"]["scroll-casebook"]["status"], "review-required")
            self.assertEqual(status["installed_receipt"], "not-installed")
            self.assertFalse(status["auto_pull"])
            self.assertFalse(root.exists())
        with patch("modules.local_environment._remote_tip", return_value=None):
            status = update_check("dot")
        self.assertEqual(list(status["repositories"]), ["scroll-casebook"])
        self.assertEqual(status["repositories"]["scroll-casebook"]["status"], "unknown")
