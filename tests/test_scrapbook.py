import tempfile
from pathlib import Path
import sys
import unittest
import xml.etree.ElementTree as ET
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from steward import SNAP,emit_report
from report_core import load_profile
from draw_scrapbook import render_scrapbook

class Scrapbook(unittest.TestCase):
    def test_five_windows_and_conservation(self):
        row={"bvid":"fixture-a", "viewed_at":"2026-12-03T22:32:00+08:00","title":"Blender调色","author":"样例"}
        b={**row, "viewed_at":"2026-12-04T14:32:00+08:00"}
        base={"schema":SNAP,"as_of":"2026-12-04T18:00:00+08:00","items":[row,b],"coverage":"部分覆盖"}
        for period,num in (("日",12),("周",7),("月",5),("季",3),("年",12)):
            m=emit_report(base,load_profile(),period)
            chart=m["charts"]
            self.assertEqual(num,len(chart["timeline"]))
            self.assertEqual(m["agent_evidence"]["count"],sum(x["count"] or 0 for x in chart["timeline"]))
            self.assertEqual(m["agent_evidence"]["count"],sum(x or 0 for x in chart["hours"]))
            self.assertTrue({"unknown","future"} & {x["state"] for x in chart["timeline"]})

    def test_verified_empty_and_svg(self):
        base={"schema":SNAP,"as_of":"2026-12-05T00:00:00+08:00","items":[],"coverage":"覆盖为人工合成",
              "verified_history_interval":{"start":"2026-11-30T00:00:00+08:00","end_exclusive":"2026-12-05T00:00:00+08:00"}}
        m=emit_report(base,load_profile(),"周")
        self.assertEqual([0,0,0,0,0,None,None],[x["count"] for x in m["charts"]["timeline"]])
        self.assertEqual("future",m["charts"]["timeline"][-1]["state"])
        with tempfile.TemporaryDirectory() as td:
            f=Path(td)/"weekly.svg";render_scrapbook(m,f)
            tree=ET.parse(f)
            texts=[x.text for x in tree.findall(".//{http://www.w3.org/2000/svg}text")]
            self.assertIn("24 小时活跃节律",texts)
            self.assertIn("完整行为复盘",texts)
            self.assertNotIn("完整覆盖",texts)
