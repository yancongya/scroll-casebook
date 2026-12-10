import hashlib,json,tempfile,unittest
from pathlib import Path
from PIL import Image
from modules.study_blender_coverage import evaluate

class CourseCoverageTests(unittest.TestCase):
    def test_missing_variant_blocks_whole_course(self):
        with tempfile.TemporaryDirectory() as temp:
            r=Path(temp)
            asset=r/'asset.blend'
            asset.write_bytes(b'test fixture, not a Blender file')
            proof=r/'proof.png';Image.new('RGB',(8,8)).save(proof)
            receipt=r/'verify.json'
            def receipt_set(motion):
                receipt.write_text(json.dumps({"part":6,"asset":"asset.blend","collection":"Hose","passed":motion,"checks":{"append_ok":True,"motion_ok":motion}}))
            obj={"asset":"asset.blend","sha256":hashlib.sha256(asset.read_bytes()).hexdigest(),"proof":"proof.png","receipt":"verify.json","collection":"Hose"}
            goal={"schema":"casebook-blender-coverage-goal/v1","methods":[
                {"id":"hose","part":6,"goal":"Hose endpoints track","checks":["append_ok","motion_ok"],"append_check":"append_ok"},
                {"id":"guard","part":6,"goal":"Guard bends","after":["hose"],"checks":["append_ok","motion_ok"],"append_check":"append_ok"}]}
            cand={"schema":"casebook-blender-coverage-candidates/v1","methods":{"hose":obj}}
            receipt_set(True)
            out=evaluate(goal,cand,r)
            self.assertEqual(out["accepted_count"],1)
            self.assertFalse(out["release_allowed"])
            self.assertEqual(out["methods"][1]["status"],"pending")
            cand["methods"]["guard"]=obj
            self.assertTrue(evaluate(goal,cand,r)["release_allowed"])
            receipt_set(False)
            out=evaluate(goal,cand,r)
            self.assertEqual(out["methods"][0]["stages"]["motion"],"needs_revision")
            self.assertEqual(out["methods"][1]["status"],"blocked")
            self.assertEqual(out["methods"][1]["stages"]["release"],"not_run")
            receipt_set(True);asset.write_bytes(b'changed candidate')
            self.assertFalse(evaluate(goal,cand,r)["release_allowed"])

    def test_reject_path_outside(self):
        from modules.study_blender_coverage import local_file
        with tempfile.TemporaryDirectory() as d,self.assertRaises(ValueError):
            local_file(Path(d),"../candidate.blend")
