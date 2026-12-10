import datetime as dt
import sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from report_cron import TZ,atomic,aggregate,collect_daily_context
from report_core import build,load_profile

class DailyContextTest(unittest.TestCase):
    def test_morning_job_uses_report_day_not_current_day(self):
        day=dt.date(2026,12,7)
        now=dt.datetime(2026,12,8,8,30,tzinfo=TZ)
        def video(bv,t):
            return {"video_bvid":bv,"published_at":t,"dynamic_type":"DYNAMIC_TYPE_AV",
                    "title":"匿名样例","author":{"name":"匿名UP"}}
        def query(args):
            if args==["me","feed"]:
                return {"items":[video("BVaaaaaaaaaa","2026-12-08T07:30:00+08:00"),
                                 video("BVbbbbbbbbbb","2026-12-07T22:30:00+08:00"),
                                 video("BVcccccccccc","2026-12-06T23:30:00+08:00")]}
            if args==["me","status"]:return {"authenticated":True,"user":{"id":99,"name":"匿名账号"}}
            return {"user":{"id":99},"relation":{"follower":15},"published_videos":8}
        with tempfile.TemporaryDirectory() as tmp:
            state=Path(tmp)
            atomic(state/"history"/"2026-12-07.json",{"schema":"bili-cron-day/v1","date":str(day),"complete":True,"items":[],"meta":[]})
            collect_daily_context(state,query,day,now)
            z=aggregate(state,"日",day,now)
            report=build(z,z["meta"],load_profile(),"日",str(day))
            self.assertEqual(report["account_profile"]["followers"],15)
            self.assertEqual(report["daily_checkin"]["following"]["count"],1)
            self.assertEqual(report["daily_checkin"]["following"]["items"][0]["bvid"],"BVbbbbbbbbbb")
