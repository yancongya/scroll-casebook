import json
from pathlib import Path
import tempfile
import unittest

from modules.study_blender_transfer import PROFILES, read_plan

class P6TransferPlanTests(unittest.TestCase):
    def validate(self, mutate):
        profile=json.loads((PROFILES/"p6-dual-joint.json").read_text())
        mutate(profile)
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder)/"plan.json"
            p.write_text(json.dumps(profile))
            return read_plan(p)

    def test_shipped_plan(self):
        p=self.validate(lambda x:None)
        self.assertEqual(len(p["poses_deg"]),7)
        self.assertEqual(p["roles"]["moving_mount"],"Socket_Tip_Extended")

    def test_duplicate_role_fails(self):
        with self.assertRaisesRegex(ValueError,"four roles"):
            self.validate(lambda x:x["roles"].update(moving_mount=x["roles"]["fixed_mount"]))

    def test_disallows_arbitrary_payload(self):
        with self.assertRaisesRegex(ValueError,"unrecognized"):
            self.validate(lambda x:x.update(script="external.py"))

    def test_boolean_and_missing_pose_rejected(self):
        for mutate in (lambda x:x["poses_deg"].update(neutral=[True,0]), lambda x:x["poses_deg"].pop("boundary_right")):
            with self.subTest(mutate=mutate), self.assertRaisesRegex(ValueError,"seven distinct"):
                self.validate(mutate)

    def test_repeated_poses_not_a_range_test(self):
        with self.assertRaisesRegex(ValueError,"seven distinct"):
            self.validate(lambda x:x["poses_deg"].update(bend_left=x["poses_deg"]["bend_right"]))

    def test_sample_count_is_bounded(self):
        with self.assertRaisesRegex(ValueError,"interpolation_steps"):
            self.validate(lambda x:x.update(interpolation_steps=60000))
