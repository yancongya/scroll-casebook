from pathlib import Path
import json
import shutil
import tempfile
import unittest
from modules.study import stable_bili,bili_part_url,cli
from modules.study_render import model_notes

ROOT=Path(__file__).resolve().parents[1]
class Study(unittest.TestCase):
    def test_url(self):
        self.assertEqual(stable_bili("https://www.bilibili.com/video/BV1234567890/?p=3&tracking=x"),
                         "https://www.bilibili.com/video/BV1234567890/?p=3")
        for invalid in ("https://www.bilibili.com@other.example/video/BV1234567890","https://www.bilibili.com/video/BV1234567890/?p=1&p=2"):
            with self.assertRaises(ValueError):stable_bili(invalid)
    def test_explicit_p1_and_conflicting_parts(self):
        self.assertTrue(bili_part_url("BV1234567890","1").endswith("?p=1"))
        with self.assertRaises(ValueError):
            bili_part_url("https://www.bilibili.com/video/BV1234567890/?p=2","1")

    def test_doctor_entrypoint(self):
        import subprocess,sys
        got=subprocess.check_output([sys.executable,str(ROOT/"casebook.py"),"doctor"],text=True)
        self.assertIn("pillow",json.loads(got))

    def test_unknown_citation_is_rejected(self):
        with self.assertRaises(ValueError):
            model_notes({"items":[{"evidence":[]}]},{"notes":[{"heading":"A","body":"B","refs":["invented"]}]})
    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"media CLI required")
    def test_build_and_rerender_preserves_video(self):
        with tempfile.TemporaryDirectory() as temp:
            out=Path(temp)/"p"
            self.assertEqual(cli(["build","--media",str(ROOT/"sample-data/lesson.mp4"),"--subtitle",
                str(ROOT/"sample-data/lesson.srt"),"--out",str(out),"--ocr","none"]),0)
            for n in ["report.png","report.html","report.md","contact-sheet.png","item-01/audio.wav","item-01/captions.vtt"]:
                self.assertTrue((out/n).stat().st_size)
            m=json.loads((out/"evidence.json").read_text())
            self.assertIn("不从软件常识",m["profile"]["prompt"])
            self.assertEqual(len([i for i in m["items"][0]["evidence"] if i["type"]=="frame"]),3)
            a=(out/"item-01/video.mp4").stat().st_mtime_ns
            notes=Path(temp)/"note.json";notes.write_text(json.dumps({"notes":[{"heading":"复做","body":"<script>文本</script>","refs":["I01-S0001"]}]}))
            self.assertEqual(cli(["render","--bundle",str(out),"--notes",str(notes)]),0)
            self.assertEqual((out/"item-01/video.mp4").stat().st_mtime_ns,a)
            self.assertIn("&lt;script&gt;文本", (out/"report.html").read_text())
    def test_course_article_without_phantom_subtitles(self):
        with tempfile.TemporaryDirectory() as temp:
            p=Path(temp)
            (p/"ok.txt").write_text("测试文章\n\n另一段。",encoding="utf8")
            (p/"m.json").write_text(json.dumps({"kind":"course","items":[{"type":"article","source":"ok.txt"},{"type":"article","source":"ok.txt"}]}))
            self.assertEqual(cli(["build","--manifest",str(p/"m.json"),"--out",str(p/"out"),"--preset","theory"]),0)
            m=json.loads((p/"out/evidence.json").read_text())
            self.assertEqual([i["type"] for i in m["items"]],["article","article"])
            self.assertFalse(list((p/"out").rglob("*.vtt")))
            self.assertNotIn("<video ",(p/"out/report.html").read_text())
