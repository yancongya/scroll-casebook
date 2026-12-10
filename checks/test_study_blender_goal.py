import unittest
from modules.study_blender_goals import assess

class BlenderGoalTests(unittest.TestCase):
    def test_accept_only_if_all_measured_and_in_range(self):
        goal={"checks":[{"id":"motion","min":20,"revise":"fix motion"},
                        {"id":"append","min":1,"max":1,"revise":"fix asset"}]}
        self.assertEqual(assess(goal,{"motion":21,"append":1})["status"],"accepted")
        fail=assess(goal,{"motion":5})
        self.assertFalse(fail["passed"])
        self.assertEqual(fail["status"],"needs_revision")
        self.assertEqual(fail["revise"],["fix motion","fix asset"])
        self.assertFalse(assess(goal,{"motion":float("inf"),"append":True})["passed"])
