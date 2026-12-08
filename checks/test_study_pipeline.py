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
