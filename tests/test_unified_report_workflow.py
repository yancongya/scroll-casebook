from pathlib import Path
import sys,unittest,tempfile,datetime as dt
from unittest.mock import patch
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parents[1]/'scripts')]
import casebook
import report_cron as c

class UnifiedReport(unittest.TestCase):
    def test_registered_plugins_and_old_alias(self):
        self.assertEqual(set(casebook.FEATURES),{"report","study","github"})
        with patch("modules.daily.cli",return_value=0) as entry:
            casebook.main(["report","cron","probe"])
            casebook.main(["daily","cron","probe"])
            self.assertEqual(entry.call_count,2)

    def test_activity_is_merged_without_turning_missing_into_zero(self):
        now=dt.datetime(2026,12,8,8,30,tzinfo=c.TZ)
        day=dt.date(2026,12,7)
        with tempfile.TemporaryDirectory() as z:
            root=Path(z)
            c.atomic(root/"history"/(str(day)+".json"),{"schema":"bili-cron-day/v1","date":str(day),"complete":True,"items":[],"meta":[]})
            c.atomic(root/"activity-history"/(str(day)+".json"),{
                "favorites":{"state":"sample","from":"2026-12-07T00:00:00+08:00","to":"2026-12-08T00:00:00+08:00",
                             "items":[{"id":"BVabcdefghij","title":"匿名视频","at":"2026-12-07T12:00:00+08:00"}]},
                "queue":None})
            from steward import emit_report
            m=emit_report(c.aggregate(root,"日",day,now),c.load_profile(),"日",str(day))
            self.assertEqual(m["period_extra"]["activity_changes"][0]["added"],1)
            self.assertTrue(m["period_extra"]["activity_changes"][0]["partial"])
            self.assertEqual(m["source_status"]["activity"]["queue"],"unavailable")
            self.assertIsNone(m["progress_delta"]["positive_seconds"])

    def test_stale_output_wont_replace_claimed_receipt(self):
        with tempfile.TemporaryDirectory() as z:
            p=Path(z);dest=p/"output";dest.mkdir()
            c.atomic(dest/"report.json",{"pipeline_version":"old"})
            job="daily-2026-12-07"; c.claim(p,job)
            with patch("report_cron.render_private"):
                with self.assertRaises(c.Stop):c.refresh_bundle({},dest,p,None,p,job)
            self.assertEqual(c.read(dest/"report.json")["pipeline_version"],"old")
