import unittest
from modules.study_blocks import normalize, render, html_text

class BlockTests(unittest.TestCase):
    def test_layouts_differ_and_escape_text(self):
        b=normalize("practical",[{"type":"route","items":["[[光程]]","<script>"]}])[0]
        html=render(b)
        self.assertIn("<svg",html)
        self.assertIn("<mark>光程</mark>",html)
        self.assertIn("&lt;script&gt;",html)
        self.assertNotIn("<script>",html)
        self.assertIn('kind-relation', render(normalize("theory",[{"type":"relation","items":["A","B"]}])[0]))
        self.assertIn('choice-grid', render(normalize("case",[{"type":"comparison","choices":[{"name":"A","body":"A"},{"name":"B","body":"B"}]}])[0]))
    def test_reject_wrong_blocks(self):
        with self.assertRaises(ValueError):normalize("case",[{"type":"route","items":["A","B"]}])
        with self.assertRaises(ValueError):normalize("case",[{"type":"comparison","choices":[42,{}]}])
