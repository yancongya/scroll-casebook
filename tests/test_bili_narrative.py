import datetime as dt
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from draw_report import wrap_text
from report_core import build, lines, load_profile


class Narrative(unittest.TestCase):
    def test_counts_and_ties(self):
        rows = [
            {"bvid": "a", "viewed_at": "2026-12-03T22:01:00+08:00", "author": "甲", "title": "Blender 建模"},
            {"bvid": "b", "viewed_at": "2026-12-03T23:59:00+08:00", "author": "乙", "title": "AE 调色"},
            {"bvid": "a", "viewed_at": "2026-12-02T23:35:00+08:00", "author": "甲", "title": "Blender 建模"},
            {"bvid": "c", "viewed_at": "2026-12-02T09:00:00+08:00", "author": "乙", "title": "动画"},
        ]
        meta = [{**row, "site_tag": "设计" if i < 3 else "动画"} for i, row in enumerate(rows)]
        report = {"as_of": "2026-12-06T10:00:00+08:00", "items": rows + rows[:1],
                  "queue": 7, "previous_queue": 6, "validated_start_snapshot": True, "folder_counts": []}
        model = build(report, meta + meta[:1], load_profile(), "周")
        e = model["agent_evidence"]
        self.assertEqual(e["peak_two_hours"], {"day":"2026-12-03", "hour":22, "count":2, "ties":1})
        self.assertEqual(e["top_tags_labelled"], 4)
        self.assertEqual(e["creator_leaders"]["ties"], 2)
        self.assertEqual(e["repeat"]["most"], 2)
        self.assertEqual(e["operations"]["queue_net_change"], 1)
        self.assertIn("并列", dict(lines(model))["看了什么"])
        self.assertIn("不能拆成", dict(lines(model))["做了什么"])
        self.assertIn("22:00–24:00", dict(lines(model))["活跃时段"])
        self.assertIn("Blender ×2", dict(lines(model))["关键词"])

    def test_empty_and_uncertain(self):
        m = build({"as_of":"2026-12-04T10:00:00+08:00", "items":[], "queue":0,
                   "previous_queue":0}, [], load_profile(), "日")
        copy = dict(lines(m))
        self.assertIsNone(m["agent_evidence"]["operations"]["queue_net_change"])
        self.assertIn("0 条待看", copy["做了什么"])
        self.assertIn("无法确认", copy["做了什么"])
        self.assertIn("未取得平台分区", copy["主要分区"])

    def test_annual_evidence_is_bounded(self):
        start = dt.datetime(2025, 1, 1, tzinfo=dt.timezone(dt.timedelta(hours=8)))
        rows = [{
            "bvid": f"test{i}", "title": "Blender 渲染 " + "长"*90, "author": f"UP{i%401:03d}",
            "viewed_at": (start+dt.timedelta(days=i//100, minutes=i%100)).isoformat()
        } for i in range(36500)]
        m = build({"as_of":"2025-12-31T23:59:00+08:00", "items":rows + rows[::100]}, [], load_profile(), "年")
        e = m["agent_evidence"]
        self.assertEqual(e["count"], 36500)
        self.assertEqual(e["creator_count"], 401)
        self.assertEqual(e["sample"]["days"], 365)
        self.assertLess(len(json.dumps(e, ensure_ascii=False).encode()), 6500)

    def test_wrap_retains_entire_narrative(self):
        s = "原有图表保留；总结按内容实际换行。" * 10
        self.assertEqual("".join(wrap_text(s)), s)
        self.assertGreater(len(wrap_text(s)), 3)
