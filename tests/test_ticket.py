from pathlib import Path
import sys
import tempfile
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from steward import SNAP,emit_report
from report_core import load_profile
from draw_ticket import render_ticket

class Ticket(unittest.TestCase):
    def test_calendar_and_sparse_month(self):
        rows=[{"bvid":str(i),"viewed_at":f"2026-12-0{i}T22:00:00+08:00","title":"Blender 渲染","author":"示例UP"} for i in (2,3,4)]
        raw={"schema":SNAP,"as_of":"2026-12-04T23:00:00+08:00","items":rows,
             "watch_later_duration_samples":[10,299,601,1201,-1,True]}
        m=emit_report(raw,load_profile(),"月")
        self.assertEqual([1,1,1,1],m["watch_later_structure"]["buckets"])
        self.assertEqual(31,len(m["charts"]["daily"]))
        self.assertEqual([None,1,1,1,None],[x["count"] for x in m["charts"]["daily"][:5]])
        self.assertEqual(["12/02","12/03","12/04"],[x["label"] for x in m["agent_evidence"]["date_focus"]])
    def test_hero_image_preserved_inside_calendar_png(self):
        try:from PIL import Image
        except ImportError:self.skipTest("PNG optional Pillow renderer")
        f=Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc")
        if not f.exists(): self.skipTest("local CJK font unavailable")
        raw={"schema":SNAP,"as_of":"2026-12-04T10:00:00+08:00","items":[]}
        m=emit_report(raw,load_profile(),"月")
        with tempfile.TemporaryDirectory() as td:
            p=Path(td); cover=p/"cover.png";out=p/"月报.png"
            Image.new("RGB",(1100,720),"#1142CC").save(cover)
            render_ticket(m,out,cover)
            with Image.open(out) as im:
                self.assertEqual((17,66,204),im.getpixel((990,313)))
                self.assertEqual(im.width,1100)
                self.assertGreater(im.height,2300)
