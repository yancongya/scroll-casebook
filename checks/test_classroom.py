import os
import tempfile
from pathlib import Path
import unittest
from modules.classroom import LIST,DETAIL,EP,existing_cookie,list_owned,verify_course

class ClassroomTests(unittest.TestCase):
    def test_pagination_and_minimum_output(self):
        def get(path,args):
            self.assertEqual(path,LIST)
            start=(args["pn"]-1)*20
            return {"total":21,"data":[{"id":i,"title":f"C{i}","order_id":"exclude","url":"https://example.net"}
                      for i in range(start+1,min(21,start+20)+1)]}
        d=list_owned(get,21)
        self.assertEqual(d["observed"],21)
        self.assertTrue(d["complete"])
        self.assertEqual(set(d["courses"][0]),{"season_id","title","url"})
        self.assertTrue(d["courses"][0]["url"].endswith("/ss1"))
    def test_course_metadata_is_not_export_permission(self):
        def get(path,args):
            return {DETAIL:{"user_status":{"payed":1}},EP:{"items":[{}],"page":{"total":10}}}[path]
        r=verify_course(get,{"courses":[{"season_id":7}]},7)
        self.assertTrue(r["purchase_verified"])
        self.assertFalse(r["export_verified"])
        self.assertEqual(10,r["total_episodes"])
        with self.assertRaises(ValueError):verify_course(get,{"courses":[]},7)
    @unittest.skipIf(os.name == "nt", "Windows chmod does not expose POSIX group/other permission bits")
    def test_refuses_insecure_or_malformed_sessions(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); p=root/".config/bilibili-cli/auth.json";p.parent.mkdir(parents=True)
            p.write_text('{"sessdata":"test-only"}',encoding="utf8")
            p.chmod(0o644)
            with self.assertRaises(ValueError):existing_cookie(root)
            p.chmod(0o600)
            self.assertEqual(existing_cookie(root),"SESSDATA=test-only")
            p.write_text('{"sessdata":"abc;def"}',encoding="utf8")
            with self.assertRaises(ValueError):existing_cookie(root)
