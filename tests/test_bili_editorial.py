from collections import defaultdict
from datetime import datetime
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from bili_editorial import editorial_copy,title_series
from bili_daily_view import day_evidence

class Editorial(unittest.TestCase):
    def test_title_interpretation_only_when_consecutive_same_author(self):
        ts=datetime.fromisoformat("2026-12-07T10:21:00+08:00")
        rows=defaultdict(list)
        for i in [1,3,2,2]:
            rows[5].append(({"title":f"奇妙的小镇（{i}）今日短剧","author":"同一位"},ts))
        rows[5].append(({"title":"奇妙的小镇（4）同名短剧","author":"其他人"},ts))
        self.assertEqual([1,2,3],title_series(rows,[5])[0]["parts"])
        self.assertEqual(3,title_series(rows,[5])[0]["count"])

    def test_uncited_suggestions_omitted_and_source_taken_from_model(self):
        model={"period":"日","start":"2026-12-07","daily_focus":{"spotlight":[{"range":"10:00–12:00"}],
               "series":[{"id":"series-5-1","title":"示例系列","parts":[1,2]}]},
               "daily_checkin":{"following":{"items":[{"bvid":"BV1234567890","author":"示例UP","title":"测试新投稿"}]}}}
        sug={"title":"做个小样","action":"先拿一个片段试一下","result":"一份小笔记","source":"不可信引用"}
        editorial={"date":"2026-12-07","stations":{"10:00–12:00":"一站","18:00–20:00":"不存在"},
                   "suggestions":[{**sug,"ref":"不存在"},{**sug,"ref":"BV1234567890"},{**sug,"ref":"series-5-1"}]}
        built=editorial_copy(model,editorial)
        self.assertEqual(2,len(built["suggestions"]))
        self.assertIn("示例UP",built["suggestions"][0]["source"])
        self.assertEqual({"10:00–12:00":"一站"},built["stations"])
        with self.assertRaises(ValueError):
            editorial_copy(model,{**editorial,"date":"2026-12-08"})

    def test_curated_review_only_cites_available_bvid(self):
        model={"period":"日","start":"2026-12-07","daily_focus":{"review_candidates":[
            {"bvid":"BV1234567890","title":"示例","position":3,"duration":60}]},"daily_checkin":{"following":{"review_candidates":[
            {"bvid":"BV1234567891","title":"投稿","duration":300}]}}}
        d={"date":"2026-12-07","history_picks":[{"bvid":"BV1234567890","reason":"列为结构参考","position":999},
               {"bvid":"BV9999999999","reason":"不在证据内"}],"radar_picks":[{"bvid":"BV1234567891","reason":"实操演示"}]}
        r=editorial_copy(model,d)
        self.assertEqual([3],[v["position"] for v in r["history_picks"]])
        self.assertEqual([300],[v["duration"] for v in r["radar_picks"]])

    def test_playback_position_not_derived_from_duration_or_negative_status(self):
        stamp="2026-12-07T10:00:00+08:00"
        ids=["BV1234567890","BV1234567891","BV1234567892"]
        rows=[{"bvid":b,"viewed_at":stamp,"title":"示例"} for b in ids]
        meta=[{**row,"site_duration":60,"site_progress":pos} for row,pos in zip(rows,[12,-1,999])]
        r=day_evidence(rows,[datetime.fromisoformat(stamp)]*3,{},meta)
        self.assertEqual(1,r["progress_summary"]["available"])
        self.assertEqual(12,r["progress_summary"]["furthest"]["position"])
