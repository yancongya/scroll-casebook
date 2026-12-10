import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from modules.study_delivery import verify

ROOT=Path(__file__).resolve().parents[1]

class SessionTests(unittest.TestCase):
    def cli(self,*args,code=0):
        proc=subprocess.run([sys.executable,"casebook.py","study","pipeline",*map(str,args)],cwd=ROOT,
                            check=False,text=True,capture_output=True,timeout=40)
        self.assertEqual(proc.returncode,code,proc.stderr)
        return proc.stdout

    def test_acquire_once_resume_and_revision_without_original(self):
        with tempfile.TemporaryDirectory() as d:
            folder=Path(d)
            article=folder/"a.md";article.write_text("真实教程内容。\n\n先确定要做什么，再验证结果。",encoding="utf8")
            manifest=folder/"input.json"; manifest.write_text(json.dumps({"kind":"article","items":[
                {"provider":"local","source":"a.md","title":"标题"}]}),encoding="utf8")
            run=folder/"job"
            self.assertIn("awaiting-outline",self.cli("--manifest",manifest,"--out",run))
            self.assertFalse((run/"capture"/"report.md").exists())
            article.unlink()
            evidence=run/"capture/evidence.json"
            shot=json.loads(evidence.read_text())["items"][0]["evidence"][0]["id"]
            outline=folder/"outline.json";outline.write_text(json.dumps({"outline":[
                {"id":"part-a","item":1,"heading":"起点","goal":"解释"}]}),encoding="utf8")
            draft=folder/"draft.json";draft.write_text(json.dumps({"summary":"原版","chapters":[
                {"id":"part-a","explain":"根据材料写笔记","refs":[shot]}]},ensure_ascii=False),encoding="utf8")
            self.assertIn("published",self.cli("--out",run,"--outline-file",outline,"--draft-file",draft))
            self.assertTrue(json.loads(self.cli("--out",run,"--status"))["delivery_verified"])
            self.assertEqual(json.loads((run/"session.json").read_text())["retention"],"evidence-only")
            old=verify(run/"course")["revision"]
            patch=folder/"patch.json";patch.write_text(json.dumps({"summary":"独立修订","chapters":[]},ensure_ascii=False),encoding="utf8")
            updated=folder/"v2"
            self.assertIn("no acquisition",self.cli("--revise-from",run,"--draft-file",patch,"--out",updated))
            self.assertEqual(verify(run/"course")["revision"],old)
            self.assertNotEqual(verify(updated/"course")["revision"],old)
            self.assertIn("独立修订",(updated/"course/lesson.md").read_text())
            self.assertFalse((updated/"capture").exists())
            (run/"course/lesson.md").write_text("意外改动",encoding="utf8")
            self.assertFalse(json.loads(self.cli("--out",run,"--status"))["delivery_verified"])
            self.cli("--revise-from",run,"--out",folder/"blocked",code=2)
            self.assertFalse((folder/"blocked").exists())
