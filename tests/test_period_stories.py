from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
import sys
import unittest

BASE=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(BASE/"scripts"),str(BASE/"tests/fixtures")]
from make_period_sample import sample
from steward import emit_report
from report_core import load_profile
from draw_ticket import compose

class PeriodStories(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source=sample()
        spec=load_profile()
        cls.models={p:emit_report(cls.source,spec,p,"2025-12-28") for p in "周月季年"}

    def test_separate_models_and_verified_calendar(self):
        k={"周":"segments","月":"creator_days","季":"month_mix","年":"chapters"}
        for p,m in self.models.items():
            data=m["period_story"]
            self.assertTrue(data["example"] and data["complete"])
            self.assertEqual({k[p]},set(k.values()) & set(data))
        self.assertEqual(31,len(self.models["月"]["period_story"]["calendar"]))
        self.assertEqual(12,len(self.models["年"]["period_story"]["month_span"]))

    def test_sparse_never_guesses_missing_days_or_shift(self):
        x=sample()
        x.pop("verified_history_interval")
        x["items"]=x["items"][-3:]
        w=emit_report(x,load_profile(),"周","2025-12-31")["period_story"]
        self.assertNotIn(0,[n for row in w["grid"] for n in row])
        self.assertIsNone(emit_report(x,load_profile(),"季","2025-12-31")["period_story"]["shift"])
        y=emit_report(x,load_profile(),"年","2025-12-31")["period_story"]
        self.assertIsNone(y["month_span"][0]["unique"])

    def test_distinct_keys_and_conservation(self):
        we,mo,qu,yr=[self.models[p]["period_story"] for p in "周月季年"]
        self.assertEqual(we["records"],sum(n or 0 for row in we["grid"] for n in row))
        self.assertTrue(all(v<=mo["active"] for _,v in mo["creator_days"]))
        self.assertTrue(all(v>=2 for _,v in mo["revisit_days"]))
        for month in qu["month_mix"]:
            self.assertEqual(sum(month["parts"]),month["total"])
            self.assertLessEqual(month["total"],month["identified"])
        self.assertGreater(sum(m["unique"] for m in yr["month_span"]),yr["unique"])
        self.assertEqual(12,yr["rediscovered"][0][1])

    def test_ticket_png_each_period(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("optional Pillow renderer")
        if not Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc").exists():
            self.skipTest("optional CJK font")
        for m in self.models.values():
            im=compose(m)
            self.assertEqual(im.width,1100)
            self.assertGreater(im.height,2000)

    def test_duration_and_list_evidence(self):
        for m in self.models.values():
            x=m["period_extra"]
            self.assertEqual(3,len(x["top_progress"]))
            nums=[t[1] for t in x["top_progress"]]
            self.assertEqual(sorted(nums,reverse=True),nums)
            self.assertGreaterEqual(x["runtime"],x["progress_seconds"])
            self.assertLessEqual(x["progress_count"],x["duration_count"])
            for v in (x["lists"]["favorites"],x["lists"]["queue"]):
                self.assertIsNotNone(v)
                self.assertEqual(v["total"],v["complete"]+v["unfinished"]+v["unknown"])
        x=sample(); x.pop("period_list_snapshots"); x["meta"]=[]
        m=emit_report(x,load_profile(),"周","2025-12-28")["period_extra"]
        self.assertEqual([],m["top_progress"])
        self.assertIsNone(m["lists"]["queue"])
        self.assertIsNone(m["lists"]["favorites"])

    def test_scope_change_blocks_queue_delta(self):
        x=sample()
        for s in x["period_list_snapshots"]:
            if s["kind"]=="queue" and s["at"].startswith("2025-12-22"):s["scope"]="different"
        x=emit_report(x,load_profile(),"周","2025-12-28")["period_extra"]
        self.assertIsNone(x["lists"]["queue"])
        self.assertIsNotNone(x["lists"]["favorites"])

    def test_export_metadata_md_and_safe_fields(self):
        from export_report_bundle import normalized, md
        from draw_repo_footer import QR_MATRIX, REPO_URL
        p=normalized(self.models["年"])
        self.assertIsNone(p["progress_delta"]["positive_seconds"])
        self.assertNotIn("equivalents",p["duration"])
        self.assertEqual(365,len(p["by_date"]))
        self.assertEqual(p["summary"]["records"],sum(v["records"] or 0 for v in p["by_date"]))
        self.assertIsNone(p["duration"]["actual_watch_seconds"])
        self.assertEqual(p["repository"]["url"],REPO_URL)
        self.assertTrue(all(len(row)==len(QR_MATRIX) for row in QR_MATRIX))
        self.assertIn("不等于实际观看时间",md(p))

    def test_account_metadata_and_shared_layout(self):
        from bili_account_card import account,read_current
        from draw_ticket import compose
        profile=account({"name":"示例\u202e昵称","bio":"片单手账","published_videos":0,"followers":21,"token":"not kept"})
        self.assertEqual(0,profile["published_videos"])
        self.assertNotIn("token",profile)
        self.assertIsNone(account({"published_videos":True})["published_videos"])
        def query(q):
            if q[0]=="me":return {"authenticated":True,"user":{"id":"123","name":"示例","sign":"签名"}}
            return {"user":{"id":"456"},"relation":{"follower":999}}
        self.assertIsNone(read_current(query,"2025-12-31T12:00:00+08:00")["followers"])
        marks=[]
        layout=compose(dict(self.models["季"],account_profile=profile),regions=marks)
        self.assertEqual((0,"封面与账号卡","hero"),marks[0])
        self.assertIn("live-calendar",[r[2] for r in marks])
        self.assertIn("tags",[r[2] for r in marks])
        self.assertLess(marks[-1][0],layout.height)

    def test_chart_dom_has_real_svg_controls_and_matching_regions(self):
        from draw_ticket import compose
        from draw_live_charts import svg_for,controls,STYLE
        from export_report_bundle import normalized
        model=self.models["季"]; first=[]; second=[]
        png=compose(model,regions=first)
        live=compose(model,regions=second,live_base=True)
        self.assertEqual(first,second)
        self.assertEqual(png.size,live.size)
        self.assertNotEqual(png.tobytes(),live.tobytes())
        data=normalized(model)
        grid=svg_for("live-calendar",540,data)
        self.assertEqual(92,grid.count('class="day-cell"'))
        self.assertIn('role="button"',grid)
        ring=svg_for("live-lens",680,data)
        self.assertEqual(len(data["partitions"]["top"]),ring.count('class="arc"'))
        self.assertIn('live-metric',controls("live-calendar",data))
        self.assertIn('prefers-reduced-motion',STYLE)
