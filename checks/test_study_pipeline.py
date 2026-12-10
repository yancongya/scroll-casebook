import json
from pathlib import Path
import tempfile
import unittest
from modules.study_source import trim
from modules.study_pipeline import validate_outline
from checks.test_study_lesson import make

class PipelineTests(unittest.TestCase):
    def test_metadata_minimum(self):
        v={"bvid":"BV1testABCDE","title":"test","description":"doc","owner":{"name":"UP","secret":"hidden"},
           "stats":{"view":5,"like":True}}
        c={"message":"why?","like":2,"author":{"uid":123}}
        d=trim({"ok":True,"data":{"video":v,"comments":[c]}},"BV1testABCDE")
        self.assertEqual(d["stats"],{"view":5})
        self.assertNotIn("author",d["comments"][0])
        self.assertEqual(d["comments"][0]["id"],"C01")
        self.assertNotIn("secret",str(d))
        with self.assertRaises(ValueError):trim({"ok":True,"data":{"video":v}},"BV1wrong0000")

    def test_outline_only_over_local_time(self):
        m,a=make("series")
        validate_outline(m,{"outline":a["outline"]})
        with self.assertRaises(ValueError):validate_outline(m,{"outline":a["outline"][:1]})
        a["outline"][1]["end"]=11
        with self.assertRaises(ValueError):validate_outline(m,{"outline":a["outline"]})

    def test_cli_resumes_only_missing_chapters(self):
        import subprocess
        import sys
        root=Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as tmp:
            stage=Path(tmp)
            bundle=stage/"bundle"
            bundle.mkdir()
            model,authored=make("series")
            (bundle/"evidence.json").write_text(json.dumps(model),encoding="utf8")
            sample=stage/"answers.json"
            sample.write_text(json.dumps(authored),encoding="utf8")
            trail=stage/"requests.jsonl"
            provider=stage/"provider"
            provider.write_text(
                f"#!{sys.executable}\n"
                "import json,sys\n"
                f"answer=json.load(open({str(sample)!r}))\n"
                "request=json.load(sys.stdin)\n"
                f"open({str(trail)!r},'a').write(json.dumps([sys.argv[1],request])+'\\n')\n"
                "if sys.argv[1]=='outline': print(json.dumps({'outline':answer['outline']}))\n"
                "else:\n"
                " target=request['target_chapters'][0]\n"
                " print(json.dumps({'summary':'原来的总结' if not request['completed_chapters'] else '',"
                "'chapters':[c for c in answer['chapters'] if c['id']==target]}))\n",encoding="utf8")
            provider.chmod(0o700)
            out=stage/"result"
            base=[sys.executable,"casebook.py","study","pipeline","--bundle",str(bundle),"--out",str(out),
                  "--agent-command",str(provider)]
            def invoke(*args):
                return subprocess.run(base+list(args),cwd=root,check=True,capture_output=True,text=True).stdout
            self.assertIn("awaiting-draft:chapter-2",invoke("--prompt-pack","blender"))
            checkpoint=json.loads((out/"draft.json").read_text())
            checkpoint["chapters"][0]["explain"]="已经人工校对"
            (out/"draft.json").write_text(json.dumps(checkpoint),encoding="utf8")
            plan=json.loads((out/"plan.json").read_text())
            plan["brief"]["overview_prompt"]["style"]="旧任务固定写作策略"
            plan["brief"]["prompt_stages"]["draft"]+="。旧版节点说明"
            (out/"plan.json").write_text(json.dumps(plan),encoding="utf8")
            self.assertIn("published",invoke())
            saved=json.loads((out/"draft.json").read_text())
            self.assertEqual(saved["chapters"][0]["explain"],"已经人工校对")
            self.assertEqual(saved["summary"],"原来的总结")
            self.assertTrue((out/"course"/"lesson.html").is_file())
            requests=[json.loads(line) for line in trail.read_text().splitlines()]
            self.assertEqual([x[0] for x in requests],["outline","draft","draft"])
            self.assertEqual(requests[-1][1]["target_chapters"],["chapter-2"])
            self.assertEqual([v["item"] for v in requests[-1][1]["brief"]["units"]],[2])
            self.assertIn("旧版节点说明",requests[-1][1]["stage_prompt"])
            self.assertEqual(requests[-1][1]["brief"]["overview_prompt"]["style"],"旧任务固定写作策略")
            self.assertEqual(requests[-1][1]["overview_context"]["chapter_count"],2)

    def test_sampling_and_replacement_prompt_are_independent(self):
        from modules.study_presets import composition, profile, workflow_prompts
        spec=composition("theory","practical",["blender","source-first"],True)
        self.assertEqual(spec["content"],"theory")
        self.assertEqual(profile("theory",sampling="practical")["frames"],14)
        self.assertIn("节点",spec["prompts"]["draft"])
        self.assertIn("真实证据",spec["prompts"]["draft"])
        self.assertNotIn("推导",spec["prompts"]["brief"])
        self.assertIn("课程目标",workflow_prompts()["scope"]["course"])
