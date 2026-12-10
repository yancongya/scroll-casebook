import unittest
from modules.study_poster import normalize_poster

class DesignedPosterTests(unittest.TestCase):
    def test_requires_real_images_and_chapters(self):
        shape={"chapter":"one","title":"步骤","body":"动作"}
        clip={"ref":"I01-F001","label":"原片","crop":[0,.1,.4,.8]}
        source={"chapters":[{"id":"one"}]}
        evidence={"I01-F001":(1,{"type":"frame"}),"I01-S01":(1,{"type":"subtitle"})}
        data={"headline":"标题","dek":"导语","frames":[clip],"steps":[shape]}
        self.assertEqual(normalize_poster(data,source,evidence)["frames"][0]["ref"],"I01-F001")
        with self.assertRaises(ValueError):normalize_poster({**data,"frames":[{**clip,"ref":"I01-S01"}]},source,evidence)
        with self.assertRaises(ValueError):normalize_poster({**data,"steps":[{**shape,"chapter":"other"}]},source,evidence)
        with self.assertRaises(ValueError):normalize_poster({**data,"frames":[{**clip,"crop":[.5,0,.4,1]}]},source,evidence)
