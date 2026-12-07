from pathlib import Path
import sys
from datetime import datetime
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from bili_checkin import assemble,list_diff
from bili_daily_charts import run_segments,category_slices
from bili_read_checkin import following,operation_snapshot

class Daily(unittest.TestCase):
    def test_curve_does_not_bridge_missing(self):
        data=[{"count":n,"state":"unknown" if n is None else "verified"} for n in [0,3,None,0,None]]
        r=run_segments(data)
        self.assertEqual([[0,1],[3]],[[p[0] for p in v] for v in r])
        self.assertEqual(r[1][0][1],0)
    def test_separate_unknown_and_other(self):
        tags=[(str(i),2) for i in range(6)]
        v=category_slices(15,tags,12)
        self.assertEqual([("其他平台分区",2),("未知分区",3)],[(x["label"],x["count"]) for x in v[-2:]])
        self.assertEqual(15,sum(x["count"] for x in v))
    def test_snapshots_have_both_complete_same_scope(self):
        def q(ts,bv,done=True):
            return {"scope":"watch-later-default-v1","total":1,"items":{bv:"sample"},"complete":done,
                    "observed_at":f"2026-12-07T{ts}:00:00+08:00"}
        a=q("08","BV0000000001");b=q("10","BV0000000002")
        self.assertEqual(1,list_diff(b,a)["added"])
        self.assertEqual(1,list_diff(b,a)["removed"])
        self.assertIsNone(list_diff(a,b))
        self.assertIsNone(list_diff(q("10","BV0000000002",False),a))
    def test_following_omits_untyped_cards_and_separates_seen(self):
        a={"bvid":"BV0000000001","published_at":"2026-12-07T12:12:00+08:00","title":"示例","author":"测试","type":"video_post"}
        b={**a,"bvid":"BV0000000002","type":"forward"}
        out=assemble({"daily_following":{"state":"sample","items":[a,a,b]}},[a],datetime.fromisoformat(a["published_at"]))
        self.assertEqual(out["following"]["count"],1)
        self.assertTrue(out["following"]["items"][0]["seen_in_today_history"])

    def test_feed_walks_to_midnight_and_ignores_non_video(self):
        pages=[
            {"items":[{"dynamic_type":"DYNAMIC_TYPE_AV","video_bvid":"BV0000000001","published_at":"2026-12-07T11:00:00+08:00"}],"next_offset":"1"},
            {"items":[{"dynamic_type":"DYNAMIC_TYPE_FORWARD","published_at":"2026-12-06T23:58:00+08:00"}],"next_offset":"2"},
        ]
        r=following(lambda *_:pages.pop(0),datetime.fromisoformat("2026-12-07T12:00:00+08:00"),lambda _:None)
        self.assertEqual(2,r["pages"])
        self.assertTrue(r["crossed_start"])
        self.assertEqual(1,len(r["items"]))
    def test_queue_changed_after_read_does_not_commit_baseline(self):
        pages=[
            {"count":2,"items":[{"bvid":"BV0000000001"}]},
            {"count":2,"items":[{"bvid":"BV0000000002"}]},
            {"count":2,"items":[{"bvid":"BV0000000003"}]},
        ]
        r=operation_snapshot(lambda *args:pages.pop(0),[],datetime.fromisoformat("2026-12-07T12:00:00+08:00"),lambda _:None)
        self.assertFalse(r["complete"])
