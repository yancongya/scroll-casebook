from pathlib import Path
import sys, unittest
from tempfile import TemporaryDirectory
import datetime as dt
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import report_cron as c

class ReportCron(unittest.TestCase):
    def test_due_and_rollovers(self):
        rules=dict(c.DEFAULT,periods=list(c.PERIODS))
        a=c.due(rules,dt.datetime(2027,1,1,8,30,tzinfo=c.TZ))
        self.assertEqual(["日","月","季","年"],[i["period"] for i in a])
        self.assertTrue(all(i["on"]=="2026-12-31" for i in a))
        now=dt.datetime(2026,12,7,8,30,tzinfo=c.TZ)
        self.assertEqual(["日","周"],[i["period"] for i in c.due(rules,now)])
        self.assertEqual([],c.due(dict(rules,paused=True),now))
        with self.assertRaises(ValueError):c.validate(dict(rules,channel="email"))

    def test_claim_blocks_double_dispatch(self):
        with TemporaryDirectory() as d:
            path=Path(d)
            job="daily-2026-12-07";now=dt.datetime(2026,12,8,8,30,tzinfo=c.TZ)
            self.assertTrue(c.choose(c.DEFAULT,path,now))
            self.assertTrue(c.claim(path,job))
            self.assertFalse(c.claim(path,job))
            self.assertEqual([],c.choose(c.DEFAULT,path,now))
            c.close(path,job,"release")
            self.assertTrue(c.claim(path,job))
            c.close(path,job,"commit")
            self.assertEqual("accepted",c.read(c.receipt_path(path,job))["status"])
            self.assertFalse(c.claim(path,job))
            with self.assertRaises(ValueError):c.claim(path,"../../other")

    def test_cursor_is_bounded_and_filter_excludes_today(self):
        day=dt.date(2026,12,7)
        def row(n,h):
            return {"bvid":"fixture"+str(n),"viewed_at":f"2026-12-{n:02d}T{h:02d}:00:00+08:00","site_duration":120}
        pages=[{"items":[row(8,1),row(7,23)],"cursor":{"max":19,"view_at":4,"business":"archive"}},
               {"items":[row(7,23),row(7,20),row(6,23)],"cursor":{}}]
        calls=[]
        def fake(args):
            calls.append(args)
            return pages[len(calls)-1]
        data=c.collect(fake,day,pause=lambda n:None)
        self.assertTrue(data["complete"]);self.assertEqual(2,len(data["items"]))
        self.assertIn("--cursor-max",calls[1])
        data=c.collect(lambda args:pages[0],day,pause=lambda n:None,max_pages=3)
        self.assertFalse(data["complete"]);self.assertEqual(2,data["pages"])

    def test_partial_history_not_converted_to_zero(self):
        with TemporaryDirectory() as d:
            root=Path(d)
            dates=("2026-12-02","2026-12-04")
            for day in dates:
                c.atomic(root/"history"/(day+".json"),{"schema":"bili-cron-day/v1","date":day,"complete":True,"items":[],"meta":[]})
            raw=c.aggregate(root,"月",dt.date(2026,12,31),dt.datetime(2027,1,1,8,30,tzinfo=c.TZ))
            self.assertNotIn("verified_history_interval",raw)

    def test_each_job_isolated_on_calendar_collision(self):
        with TemporaryDirectory() as d:
            root=Path(d)
            all_rules=dict(c.DEFAULT,periods=list(c.PERIODS))
            collide=dt.datetime(2029,1,1,20,tzinfo=c.TZ) # Monday, month, quarter, year.
            self.assertEqual(5,len(c.choose(all_rules,root,collide)))
            for period in c.PERIODS:
                jobs=c.choose(all_rules,root,collide,period)
                self.assertEqual(1,len(jobs))
                self.assertEqual(period,jobs[0]["period"])
