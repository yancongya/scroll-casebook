"""The original chart must stay in the illustration's two data insets."""
import base64
from html.parser import HTMLParser
from io import BytesIO
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image, ImageChops

sys.path[:0] = [str(Path(__file__).resolve().parents[1] / "scripts")]
from bili_daily_charts import COLORS
from draw_ticket import compose
from export_report_bundle import write_bundle
from steward import emit_report
from report_core import load_profile


class EmbeddedSheets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sheets = []

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "img" and fields.get("class") == "sheet":
            self.sheets.append(fields["src"])


def report(labels):
    rows, meta = [], []
    for i, label in enumerate(labels):
        row = {"bvid": f"demo-{i}", "viewed_at": "2025-12-31T19:52:00+08:00",
               "title": "公开测试", "author": "示例"}
        rows.append(row)
        meta.append({**row, "site_tag": label, "site_duration": 220, "site_progress": 0})
    snapshot = {"schema": "media-steward/snapshot-v1", "source": "bilibili",
                "synthetic": True, "coverage": "合成测试",
                "as_of": "2026-01-01T00:00:00+08:00",
                "verified_history_interval": {"start": "2025-12-31T00:00:00+08:00",
                                              "end_exclusive": "2026-01-01T00:00:00+08:00"},
                "items": rows, "meta": meta}
    return emit_report(snapshot, load_profile(), "日", "2025-12-31")


def panel_top(im):
    return next(y for y in range(im.height) if im.getpixel((64, y)) == (244, 240, 255)) - 5


class DailyPartitionLayout(unittest.TestCase):
    def test_seven_rows_and_empty_state_keep_artwork_intact(self):
        labels = [f"超长分区标题检查{i}还有一段用于截断" for i in range(6)] + [""]
        populated = compose(report(labels))
        empty = compose(report([]))
        a, b = panel_top(populated), panel_top(empty)
        # Center of the first and last chips is inside the ticket; no theme color
        # on the character between the lens and the ticket for either data state.
        for i, color in enumerate((*COLORS, "#D6DEEE")):
            y = a+113+round(350*.502)-3*24+i*24
            self.assertEqual(populated.getpixel((633,y)), Image.new("RGB",(1,1),color).getpixel((0,0)))
        bounds = (415, 145, 600, 429)
        layer = lambda im, y: im.crop((bounds[0], y+bounds[1], bounds[2], y+bounds[3]))
        self.assertIsNone(ImageChops.difference(layer(populated,a),layer(empty,b)).getbbox())

    def test_missing_illustration_uses_separate_chart_cards(self):
        with patch("draw_day_story.scene", return_value=Image.new("RGBA",(260,220))):
            im = compose(report(["动画"]))
        self.assertEqual(im.getpixel((421,panel_top(im)+200)), (251,248,255))

    def test_html_embeds_exactly_the_same_daily_pixels(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)/"sample"
            write_bundle(report(["动画","数码",""]),out)
            page=EmbeddedSheets()
            page.feed((out/"report.html").read_text(encoding="utf8"))
            with Image.open(out/"report.png") as im:
                y=0
                for data in page.sheets:
                    with Image.open(BytesIO(base64.b64decode(data.split(",",1)[1]))) as part:
                        self.assertIsNone(ImageChops.difference(im.crop((0,y,im.width,y+part.height)),part).getbbox())
                        y+=part.height
                self.assertEqual(y,im.height)
