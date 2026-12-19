import datetime as dt
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from report_cron import TZ, collect_daily_context, profile_context, read

class AvatarRefresh(unittest.TestCase):
    def test_refresh_cache_and_account_change(self):
        with tempfile.TemporaryDirectory() as temp:
            state=Path(temp)
            day=dt.date(2026,12,18)
            now=dt.datetime(2026,12,19,8,30,tzinfo=TZ)
            uid="1"
            def query(args):
                if args==["me","status"]:
                    return {"authenticated":True,"user":{"id":uid,"avatar":"https://i0.hdslb.com/bfs/face/test.png","sign":"test"}}
                return {"user":{"id":uid},"relation":{"follower":2},"published_videos":1}
            def save(url,path):
                path.write_bytes(b"test fixture")
                return True
            context=state/"daily-context"/f"{day}.json"
            with patch("bili_profile_assets.save_avatar",side_effect=save):
                collect_daily_context(state,query,day,now,feed_query=lambda _:None)
            self.assertEqual(read(context)["avatar_source"],"refreshed")
            self.assertIsNotNone(profile_context(state,day,day+dt.timedelta(days=1))[1])
            with patch("bili_profile_assets.save_avatar",return_value=False):
                collect_daily_context(state,query,day,now,feed_query=lambda _:None)
                self.assertEqual(read(context)["avatar_source"],"cached")
                uid="2"
                collect_daily_context(state,query,day,now,feed_query=lambda _:None)
                self.assertEqual(read(context)["avatar_source"],"unavailable")
                self.assertIsNone(profile_context(state,day,day+dt.timedelta(days=1))[1])
                collect_daily_context(state,query,day,now,feed_query=lambda _:None)
                self.assertIsNone(profile_context(state,day,day+dt.timedelta(days=1))[1])
