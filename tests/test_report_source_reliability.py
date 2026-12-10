import datetime as dt
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))

from bili_activity_collect import capture
from report_cron import TZ,aggregate,atomic,collect_daily_context,collect_activity,read
from steward import Stop


class SourceReliability(unittest.TestCase):
    def test_follower_fallback_retains_actual_time_and_account_boundary(self):
        day=dt.date(2026,12,9)
        now=dt.datetime(2026,12,10,8,30,tzinfo=TZ)
        stamp="2026-12-08T08:30:00+08:00"
        with tempfile.TemporaryDirectory() as tmp:
            state=Path(tmp)
            atomic(state/"daily-context/2026-12-08.json",
                   {"profile_subject":"7","account_profile":{"followers":31,"as_of":stamp}})
            def query(args):
                if args==["me","feed"]:return None
                if args==["me","status"]:return {"authenticated":True,"user":{"id":7,"name":"tested"}}
                raise Stop("platform read failed or returned an unexpected response")
            with patch("bili_profile_assets.fetch_total",return_value=2):
                collect_daily_context(state,query,day,now)
                p=read(state/"daily-context/2026-12-09.json")["account_profile"]
                self.assertEqual((p["followers"],p["followers_as_of"]),(31,stamp))
                def foreign(args):
                    if args==["me","status"]:return {"authenticated":True,"user":{"id":8,"name":"tested"}}
                    return query(args)
                collect_daily_context(state,foreign,day,now)
                p=read(state/"daily-context/2026-12-09.json")["account_profile"]
                self.assertIsNone(p["followers"])
            self.assertIsNone(__import__("report_cron").recent_followers(state,"7",day,now+dt.timedelta(days=8)))

    def test_favorites_network_error_does_not_block_queue_but_rate_limit_does(self):
        now=dt.datetime(2026,12,10,9,tzinfo=TZ)
        lo=now-dt.timedelta(days=1);hi=now
        calls=[]
        def queue(args):
            calls.append(args)
            return {"count":0,"items":[]}
        def unavailable(args):
            raise Stop("network_error")
        result=capture(unavailable,lo,hi,now,queue)
        self.assertEqual(result["favorites"]["state"],"unavailable")
        self.assertTrue(result["queue"]["complete"])
        self.assertEqual(result["source_errors"],{"favorites":"network_error"})
        self.assertEqual(len(calls),1)
        def limited(args):
            raise Stop("rate_limited")
        result=capture(limited,lo,hi,now,queue)
        self.assertIsNone(result["queue"])
        self.assertEqual(len(calls),1)

    def test_collection_resume_does_not_overwrite_complete_queue(self):
        day=dt.date(2026,12,9)
        now=dt.datetime(2026,12,10,9,tzinfo=TZ)
        with tempfile.TemporaryDirectory() as tmp:
            state=Path(tmp)
            queue={"complete":True,"scope":"watch-later-default-v1","at":now.isoformat(),"items":[]}
            path=state/"activity-history/2026-12-09.json"
            atomic(path,{"favorites":{"state":"unavailable"},"queue":queue})
            class Reader:
                def query(self,args,timeout):
                    if args==["me","fav"]:return []
                    raise AssertionError(args)
            collect_activity(state,Reader(),day,now)
            saved=read(path)
            self.assertEqual(saved["queue"],queue)
            self.assertEqual(saved["favorites"]["state"],"verified")

    def test_snapshot_is_not_a_comparison_without_earlier_valid_list(self):
        day=dt.date(2026,12,9)
        now=dt.datetime(2026,12,10,9,tzinfo=TZ)
        with tempfile.TemporaryDirectory() as tmp:
            state=Path(tmp)
            atomic(state/"history/2026-12-09.json",
                   {"schema":"bili-cron-day/v1","date":str(day),"complete":True,"items":[],"meta":[]})
            def queue(at,complete):
                return {"complete":complete,"scope":"watch-later-default-v1","at":at.isoformat(),"items":[]}
            atomic(state/"activity-history/2026-12-08.json",{"queue":queue(now-dt.timedelta(days=1),False)})
            atomic(state/"activity-history/2026-12-09.json",{"queue":queue(now,True)})
            atomic(state/"activity-history/initial-queue.json",queue(now-dt.timedelta(days=2,hours=10),True))
            result=aggregate(state,"日",day,now)
            self.assertEqual(result["sources"]["activity"]["queue"],"snapshot")
            self.assertNotIn("activity_compares",result)
            atomic(state/"activity-history/2026-12-08.json",{"queue":queue(now-dt.timedelta(days=1),True)})
            self.assertEqual(aggregate(state,"日",day,now)["sources"]["activity"]["queue"],"comparable")

    def test_unsent_report_is_refreshed_when_evidence_improves(self):
        from export_report_bundle import PIPELINE_VERSION,source_fingerprint
        from report_cron import refresh_bundle
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);dest=root/"report";dest.mkdir()
            old={"source_status":{"following":{"state":"unavailable"}}}
            new={"source_status":{"following":{"state":"sample"}}}
            atomic(dest/"report.json",{"pipeline_version":PIPELINE_VERSION,"source_fingerprint":source_fingerprint(old)})
            names=("report.md","report.html","report.json","report.png")
            calls=[]
            def render(model,to,assets,avatar):
                calls.append(model)
                to.mkdir()
                for name in names:
                    (to/name).write_text("new",encoding="utf8")
                atomic(to/"report.json",{"pipeline_version":PIPELINE_VERSION,"source_fingerprint":source_fingerprint(model)})
            with patch("report_cron.render_private",side_effect=render):
                refresh_bundle(old,dest,root,None,root,"daily-2026-12-09")
                refresh_bundle(new,dest,root,None,root,"daily-2026-12-09")
            self.assertEqual(calls,[new])
            self.assertEqual((dest/"report.md").read_text(),"new")
