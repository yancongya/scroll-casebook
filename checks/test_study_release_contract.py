import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image
from test_study_lesson import make
from modules.study_blender_coverage import checksum
from modules.study_delivery import verify
from modules.study_lesson import normal
from modules.study_release import source_parts
from modules.study_source import context_links


class ReleaseContractTest(unittest.TestCase):
    def test_https_source_links_have_provenance(self):
        links=context_links("说明 https://docs.example.com/guide。 https://user@example.com/ignore",
                            [{"id":"C01","text":"同一份 https://docs.example.com/guide 和 https://example.org/help。"}])
        self.assertEqual(links,[{"from":"简介","url":"https://docs.example.com/guide"},
                                {"from":"C01","url":"https://example.org/help"}])

    def test_cli_holds_blender_until_real_receipt_inputs_exist(self):
        # Synthetic records test the gate, not Blender itself.
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp); bundle=root/"bundle"; bundle.mkdir()
            model,draft=make("series")
            model["preset"]="blender"
            for item in model["items"]:
                item["original"]=None
            model["items"][0]["url"]="https://www.bilibili.com/video/BV1abcdE2FGH/?p=1"
            model["items"][1]["url"]="https://www.bilibili.com/video/BV1abcdE2FGH/?p=2"
            draft["chapters"][1]["explain"]="第二段才出现的收尾检查。"
            def write(path,obj):
                path.write_text(json.dumps(obj,ensure_ascii=False),encoding="utf8")
            write(bundle/"evidence.json",model)
            write(root/"outline.json",{"outline":draft["outline"]})
            write(root/"draft.json",draft)
            output=root/"task"
            def cli(*args):
                return subprocess.run([sys.executable,"casebook.py","study","pipeline","--out",str(output),*map(str,args)],
                     cwd=Path(__file__).resolve().parents[1],capture_output=True,text=True,
                     env={**os.environ,"PYTHONDONTWRITEBYTECODE":"1"})
            run=cli("--bundle",bundle,"--outline-file",root/"outline.json","--draft-file",root/"draft.json")
            self.assertIn("awaiting-release-review",run.stdout,run.stderr)
            self.assertFalse((output/"course").exists())
            review=json.loads(cli("--status").stdout)
            self.assertEqual(review["awaiting"],"release-review")
            rep=output/"replication";rep.mkdir()
            goal={"schema":"casebook-blender-coverage-goal/v1","source_parts":source_parts(normal(model,draft)[0]),"methods":[]}
            cand={"schema":"casebook-blender-coverage-candidates/v1","methods":{}}
            for i in (1,2):
                ident=f"item-{i}"; asset=rep/f"{ident}.blend"; proof=rep/f"{ident}.png"; receipt=rep/f"{ident}.json"
                goal["methods"].append({"id":ident,"part":i,"chapter":f"chapter-{i}","goal":f"复做 {i}",
                    "checks":["append_ok","match"],"append_check":"append_ok"})
                asset.write_bytes(b"fixture")
                Image.new("RGB",(10,10)).save(proof)
                write(receipt,{"part":i,"collection":ident,"asset":asset.name,"passed":True,"checks":{"append_ok":True,"match":True}})
                cand["methods"][ident]={"collection":ident,"asset":asset.name,"proof":proof.name,"receipt":receipt.name,
                    "sha256":checksum(asset),"proof_sha256":checksum(proof),"receipt_sha256":checksum(receipt)}
            write(rep/"goals.json",goal)
            second=cand["methods"].pop("item-2")
            write(rep/"candidates.json",cand)
            self.assertIn("awaiting-release-review",cli().stdout)
            self.assertFalse((output/"course").exists())
            cand["methods"]["item-2"]=second
            write(rep/"candidates.json",cand)
            (rep/"item-2.json").write_bytes((rep/"item-2.json").read_bytes()+b" ")
            self.assertIn("awaiting-release-review",cli().stdout)
            second["receipt_sha256"]=checksum(rep/"item-2.json")
            write(rep/"candidates.json",cand)
            run=cli()
            self.assertEqual(run.stdout.strip(),"published",run.stderr)
            course=output/"course";html=(course/"lesson.html").read_text()
            for label in ("场景与操作步骤","节点、参数与易错点","结果对照与复做验收","第二段才出现的收尾检查"):
                self.assertIn(label,html)
            self.assertNotIn('data-panel="reference"',html)
            self.assertIn('href="replication/item-2.blend"',html)
            self.assertEqual(verify(course)["schema"],"casebook-study-delivery/v1")
            (course/"replication/item-2.blend").write_bytes(b"tampered")
            with self.assertRaises(ValueError):
                verify(course)

    def test_long_video_cannot_publish_using_only_the_start(self):
        from modules.study_release import ReleaseBlocked, check_outline_coverage
        model,draft=make()
        model["items"][0]["duration"]=1700
        lesson,_=normal(model,draft)
        with self.assertRaisesRegex(ReleaseBlocked,"未覆盖"):
            check_outline_coverage(lesson)
