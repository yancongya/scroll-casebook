import shutil
import tempfile
import unittest
from pathlib import Path

from modules.study_presets import FILE, composition, load, preset, styles


class BlenderDomainTests(unittest.TestCase):
    def test_composable(self):
        blender = composition("blender")
        self.assertEqual(blender["prompt_packs"], ["blender", "source-first"])
        self.assertEqual(blender["sampling_settings"]["frames"], 18)
        self.assertIn("色彩管理", blender["prompts"]["draft"])
        self.assertIn("comparison", preset("blender")["blocks"])
        self.assertEqual(composition("blender", "practical")["sampling_settings"]["frames"], 14)
        self.assertNotIn("blender", composition("practical")["prompt_packs"])
        self.assertIn("blender", styles())

    def test_remove_pack_leaves_general_presets_unchanged(self):
        with tempfile.TemporaryDirectory() as d:
            base = Path(d)
            for name in ("study.json", "study-prompts.json", "study-sampling.json"):
                shutil.copy2(FILE.parent / name, base)
            without = load(base / "study.json")["presets"]
            self.assertNotIn("blender", without)
            self.assertEqual(without["practical"], load()["presets"]["practical"])
            domain = base / "study-domains"
            domain.mkdir()
            shutil.copy2(FILE.parent / "study-domains" / "blender.json", domain)
            self.assertIn("blender", load(base / "study.json")["presets"])
            shutil.copy2(domain / "blender.json", domain / "duplicate.json")
            with self.assertRaisesRegex(ValueError, "duplicate"):
                load(base / "study.json")
