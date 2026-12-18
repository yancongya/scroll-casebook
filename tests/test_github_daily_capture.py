import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from modules.github_daily import capture_png
from scripts.sync_landing_artifacts import rasterize_html_batch_with_chromium


@unittest.skipUnless(os.environ.get("GITHUB_VISUAL_CHROMIUM"), "browser required")
class TallScreenshotTest(unittest.TestCase):
    def test_both_paths_preserve_top_middle_bottom_beyond_texture_limit(self):
        from PIL import Image
        chrome = os.environ["GITHUB_VISUAL_CHROMIUM"]
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            html = root / "tall.html"
            # Distinct bands detect wrapping back to the first viewport past 16384 device pixels.
            html.write_text('<!DOCTYPE html><body style="margin:0">' +
                            ''.join(f'<div style="height:2500px;background:{c}"></div>'
                                    for c in ("#e01020", "#106020", "#2030d0")) +
                            '</body>', encoding="utf-8")
            private = root / "private.png"
            capture_png(html, private, 390, 3, chrome)
            public = root / "public.png"
            from unittest.mock import patch
            with patch.dict(os.environ, {"CHROME_HEADLESS_BIN": chrome}):
                rasterize_html_batch_with_chromium([{"htmlPath": str(html), "pngPath": str(public),
                                                    "width":390, "scale":3}])
            for result in (private, public):
                with Image.open(result) as im:
                    self.assertEqual(im.size, (1170, 22500))
                    self.assertEqual(im.getpixel((585, 1000)), (224, 16, 32))
                    self.assertEqual(im.getpixel((585, 11000)), (16, 96, 32))
                    self.assertEqual(im.getpixel((585, 21000)), (32, 48, 208))
