import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from PIL import Image
from modules import study_adaptive as a
from checks.test_study_lesson import make

class AdaptiveStudyTests(unittest.TestCase):
    def test_valid_shot_must_be_inside_exact_chapter(self):
        m,d=make();d['editorial']={'shots':[{'chapter':'chapter-1','at':9,'why':'图'}]}
        with self.assertRaisesRegex(ValueError,'inside'):
            a.editorial(d,m)
        d['editorial']['shots'][0]['at']=2
        self.assertEqual(a.editorial(d,m)['shots'][0]['item'],1)

    def test_missing_video_uses_existing_real_timestamp(self):
        with tempfile.TemporaryDirectory() as tmp:
            w=Path(tmp);src=w/'s';src.mkdir();(src/'item-01').mkdir()
            Image.new('RGB',(40,40)).save(src/'item-01'/'frame-001.jpg')
            m,d=make();m['items'][0]['original']=None
            d['editorial']={'shots':[{'chapter':'chapter-1','at':2.5,'why':'按画面找入口'}]}
            dst,e,report=a.materialize(src,w,m,d,a.editorial(d,m))
            self.assertEqual(report['shots'][0]['status'],'existing_frame')
            self.assertEqual(report['shots'][0]['actual_at'],2)
            self.assertTrue((dst/'item-01'/'frame-001.jpg').exists())
            self.assertFalse(list(dst.rglob('adaptive-shot*')))

    def test_locked_blender_routing_keeps_specialized_rules(self):
        self.assertFalse(a.enabled('blender',{}))
        self.assertFalse(a.enabled('practical',{'composition':{'prompt_packs':['blender']}}))
        self.assertTrue(a.enabled('theory',{'composition':{'prompt_packs':['visual-theory']}}))
        self.assertNotIn('sections',a.loosen({'sections':['a'],'semantic_blocks':['b']}))

    def test_overview_profiles_have_different_editorial_goals(self):
        from modules.study_presets import overview_prompt
        self.assertIn("能动手",overview_prompt("practical")["style"])
        self.assertIn("不硬凑操作",overview_prompt("theory")["style"])
        self.assertIn("前后对照",overview_prompt("case")["style"])
        self.assertIn("Goal",overview_prompt("blender")["style"])
        self.assertIn("固定标题",overview_prompt("practical")["common"])
        from modules.study_workflow import style_brief
        self.assertIn("出现软件名不够",style_brief("auto")["instruction"])
        cooked=a.loosen({"prompt_stages":{"draft":"额外写作规则","evidence":"素材采集"}})
        self.assertEqual(cooked["prompt_stages"],{"draft":"额外写作规则"})

    @unittest.skipUnless(shutil.which("ffmpeg"),"FFmpeg required for live frame extraction")
    def test_auto_outline_prompt_reaches_draft_and_renders_new_frame(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);bundle=root/"source";bundle.mkdir(); (bundle/"item-01").mkdir()
            src=bundle/"item-01"/"video.mp4"
            subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","color=blue:s=160x100:d=10","-c:v","mpeg4",str(src)],check=True,timeout=15)
            m,d=make();m["items"][0]["url"]="https://www.bilibili.com/video/BV1abcdE2FGH/"
            m["items"][0]["evidence"]=[e for e in m["items"][0]["evidence"] if e["type"]=="subtitle"]
            (bundle/"evidence.json").write_text(json.dumps(m))
            o={"outline":d["outline"],"editorial":{
              "draft_prompt":"讲给第一次操作的人",
              "shots":[{"chapter":"chapter-1","at":2.25,"why":"看清画面"}]}}
            provider=root/"mock-agent"
            provider.write_text(f"#!{sys.executable}\n"
                "import sys,json\n"
                "x=json.load(sys.stdin)\n"
                "if sys.argv[1]=='outline':\n"
                " assert 'hard_requirements' in x['brief'] and 'sections' not in x['brief']\n"
                " assert 'overview_prompt' in x['brief']\n"
                f" print({json.dumps(o,ensure_ascii=False)!r})\n"
                "else:\n"
                " assert '概要遵循' in x['stage_prompt']\n"
                " assert x['overview_context']['chapter_count']==1 and x['overview_context']['last_batch']\n"
                " s=x['selected_visuals'][0]\n"
                " assert x['editorial_direction']['draft_prompt']=='讲给第一次操作的人'\n"
                " assert s['status']=='captured' and s['actual_at']==2.25\n"
                " assert any(e['id']==s['evidence_id'] for e in x['evidence_by_chapter'][0]['evidence'])\n"
                " print(json.dumps({'summary':'测试','chapters':[{'id':'chapter-1','explain':'正文','refs':['I01-S1']}]}))\n")
            provider.chmod(0o700)
            out=root/"out";repo=Path(__file__).resolve().parents[1]
            p=subprocess.run([sys.executable,"casebook.py","study","pipeline","--bundle",str(bundle),"--out",str(out),
                "--agent-command",str(provider),"--standalone"],cwd=repo,capture_output=True,text=True,timeout=25)
            self.assertEqual(p.returncode,0,p.stderr)
            self.assertIn("published",p.stdout)
            self.assertTrue(src.exists())
            self.assertEqual(len(list((out/"course").rglob("adaptive-shot*.jpg"))),1)
            self.assertFalse(list((out/"course").rglob("*.mp4")))
            h=(out/"course/lesson.html").read_text()
            self.assertIn("data:image/jpeg;base64,",h)
            self.assertIn("t=2",h)
