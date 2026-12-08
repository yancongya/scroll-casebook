import copy
import json
from pathlib import Path
import tempfile
import unittest
from PIL import Image
from modules.study_lesson import normal, publish
from modules.study_longimage import font, plain_lines, stamp, wrap


def make(scope="single"):
    is_video=scope!="article"
    n=2 if scope in ("series","course") else 1
    model={"schema":"casebook-study/v1","kind":scope,"preset":"practical","title":"测试","items":[]}
    authored={"schema":"casebook-lesson/v1","summary":"证据","outline":[],"chapters":[]}
    for i in range(1,n+1):
        prefix=f"I{i:02}"
        model["items"].append({"title":"源","type":"video" if is_video else "article",
            "duration":10 if is_video else None,"original":"video.mp4" if is_video else "article.txt","part":str(i),
            "evidence":[{"id":prefix+"-F1","type":"frame","at":2,"image":"frame-001.jpg"},
                        {"id":prefix+"-F2","type":"frame","at":5,"image":"frame-002.jpg"},
                        {"id":prefix+"-S1","type":"subtitle","text":"匹配<字>","start":1,"end":3}]
                     if is_video else [{"id":prefix+"-A1","type":"article","text":"原文有依据"}]})
        authored["outline"].append({"id":f"chapter-{i}","item":i,"heading":"章节","goal":"目标",
                                   **({"start":1,"end":7} if is_video else {})})
        authored["chapters"].append({"id":f"chapter-{i}","explain":"有证据的解释","points":["实际做法"],
           "refs":[prefix+"-F1",prefix+"-F2"] if is_video else [prefix+"-A1"]})
    return model,authored


class LessonTests(unittest.TestCase):
    def test_four_scopes_and_profiles(self):
        for s in ("single","series","article","course"):
            for profile in ("practical","theory","case"):
                m,a=make(s)
                m["preset"]=profile
                d,_=normal(m,a)
                self.assertEqual(len(d["chapters"]), 2 if s in ("series","course") else 1)
                if s=="article":self.assertIsNone(d["chapters"][0]["start"])

    def test_scope_validation(self):
        m,a=make("series");wrong=copy.deepcopy(a);wrong["chapters"][1]["refs"]=["I01-S1"]
        with self.assertRaises(ValueError):normal(m,wrong)
        wrong=copy.deepcopy(a);wrong["outline"][0]["end"]=100
        with self.assertRaises(ValueError):normal(m,wrong)
        m,a=make("article");a["outline"][0].update(start=0,end=1)
        with self.assertRaises(ValueError):normal(m,a)

    def test_inline_illustration_must_be_cited(self):
        model,authored=make()
        row=authored["chapters"][0]
        row["illustration"]="I01-F1"
        row["illustration_caption"]="节点局部"
        doc,_=normal(model,authored)
        self.assertEqual(doc["chapters"][0]["illustration"],"I01-F1")
        row["illustration"]="I01-S1"
        with self.assertRaises(ValueError):normal(model,authored)

    def test_alignment_and_distinct_players(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); bundle=root/"bundle";bundle.mkdir()
            m,a=make("series")
            for i in (1,2):
                unit=bundle/f"item-{i:02}";unit.mkdir()
                (unit/"video.mp4").write_bytes(b"fixture-not-playable")
                for k in (1,2):Image.new("RGB",(60,40)).save(unit/f"frame-{k:03}.jpg")
            (bundle/"evidence.json").write_text(json.dumps(m))
            authored=root/"lesson.json";authored.write_text(json.dumps(a))
            out=root/"out";publish(bundle,authored,out,standalone=True)
            html=(out/"lesson.html").read_text()
            self.assertIn("同刻字幕：匹配&lt;字&gt;",html)
            self.assertIn("该时点没有可对齐字幕",html)
            self.assertIn('data-unit="2" data-sec="2"',html)
            self.assertIn('data:video/mp4;base64,',html)
            self.assertIn('aria-label="章节时间轴"',html)
            self.assertIn('class="rail-time">P2 · 00:01',html)
            self.assertIn('class="rail-point" aria-hidden="true"',html)
            self.assertIn('class="rail-heading">',html)
            self.assertTrue((out/"lesson.png").is_file())
            with Image.open(out/"lesson-long.png") as long:
                self.assertEqual(long.width,1080)
                self.assertGreater(long.height,long.width)

    def test_long_image_wraps_without_leading_punctuation(self):
        f=font(29)
        text="入口收窄之后，[[待看列表]]就只剩一个通道；其余推荐位一律关掉。"
        lines=wrap(text,f,300)
        self.assertTrue(all(not line or line[0][0] not in "，。；：！？、》）」』%" for line in lines))
        self.assertEqual("".join(plain_lines(text,f,300)),"入口收窄之后，待看列表就只剩一个通道；其余推荐位一律关掉。")
        self.assertTrue(any(flag for line in lines for _,flag in line))
        self.assertEqual(stamp(75),"01:15")
        self.assertEqual(stamp(None),"原文")
