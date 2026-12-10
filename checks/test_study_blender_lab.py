"""Fast tests for validation and opt-in recipe boundaries; no Blender needed."""
import tempfile
import unittest
from pathlib import Path
from PIL import Image, ImageDraw
from modules.study_blender_lab import RECIPES, run, verify_world_camera_color


class BlenderLabTests(unittest.TestCase):
    def test_only_builtin_recipe(self):
        with self.assertRaises(KeyError):
            run("/tmp/script.py", "blender", Path("unused"))
        self.assertTrue(RECIPES["world-camera-color"].is_file())

    def test_control_required(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            for name, bg, fg in [
                ("blue", (0, 0, 230), (110, 110, 110)),
                ("orange", (230, 85, 0), (110, 110, 110)),
                ("control", (0, 0, 230), (18, 25, 160)),
            ]:
                im = Image.new("RGB", (320, 320), bg)
                ImageDraw.Draw(im).rectangle((100, 100, 220, 220), fill=fg)
                im.save(folder / (name + ".png"))
            self.assertTrue(verify_world_camera_color(folder)["passed"])
            (folder / "control.png").write_bytes((folder / "blue.png").read_bytes())
            self.assertFalse(verify_world_camera_color(folder)["passed"])


if __name__ == "__main__":
    unittest.main()
