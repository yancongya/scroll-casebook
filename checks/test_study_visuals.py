import json
import tempfile
import unittest
from pathlib import Path
from PIL import Image
from checks.test_study_lesson import make
from modules.study_lesson import publish
from modules.study_visuals import normalize_visuals


class VisualTheoryTests(unittest.TestCase):
    def test_reject_untrusted_extension_paths_and_widget_code(self):
        for file in ("../image.png","x.svg","https://ex/image.png"):
            with self.assertRaises(ValueError):
                normalize_visuals([{"type":"image","origin":"generated","file":file,"caption":"示意"}])
        with self.assertRaises(ValueError):
            normalize_visuals([{"type":"threshold","caption":"test","script":"dont run"}])

    def test_single_source_static_and_interactive_exports(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);model,draft=make();unit=root/"item-01";unit.mkdir()
            Image.new("RGB",(128,80)).save(unit/"frame-001.jpg")
            (root/"visuals").mkdir()
            Image.new("RGB",(36,24),"pink").save(root/"visuals"/"draw.png")
            draft["chapters"][0].update(illustration="I01-F1",visuals=[
                {"type":"threshold","caption":"阈值演示"},
                {"type":"image","origin":"generated","file":"draw.png","caption":"示意插画"}])
            model["items"][0]["url"]="https://www.bilibili.com/video/BV1stuvW4XYZ/"
            (root/"evidence.json").write_text(json.dumps(model))
            author=root/"draft.json";author.write_text(json.dumps(draft))
            out=root/"out";publish(root,author,out)
            html=(out/"lesson.html").read_text();md=(out/"lesson.md").read_text()
            self.assertIn('data-threshold-demo',html);self.assertIn('threshold-play',html)
            self.assertIn('?t=2',html);self.assertIn('章节时间轴',html)
            self.assertIn('AI 辅助插画',html);self.assertIn('原理模拟（非原片、非实渲）',md)
            self.assertTrue((out/"visuals/chapter-1-1.png").is_file())
            self.assertTrue((out/"lesson-long.png").is_file())
            self.assertFalse((out/"item-01/video.mp4").exists())
