import argparse,io,json,pathlib,sys,tarfile,tempfile,xml.etree.ElementTree as ET,unittest
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"scripts"))
from report_core import build,load_profile,natural_window
from steward import Bili,Stop,SNAP,RELEASES,archive_binary,emit_report
from draw_report import render

class Flow(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
  self.root=pathlib.Path(self.tmp.name)
  self.bin=Bili(self.root)
 def test_calendar_boundaries(self):
  assert tuple(map(str,natural_window("周","2026-12-04T15:00:00+08:00")))==("2026-11-30","2026-12-07")
  assert tuple(map(str,natural_window("季","2026-12-04T15:00:00+08:00")))==("2026-10-01","2027-01-01")
 def test_archive_one_binary_only(self):
  def bundle(name):
   s=io.BytesIO()
   with tarfile.open(fileobj=s,mode="w:gz") as z:
    t=tarfile.TarInfo(name);t.size=4;z.addfile(t,io.BytesIO(b"test"))
   return s.getvalue()
  self.assertEqual(archive_binary(bundle("bili"),"bili",False),b"test")
  with self.assertRaises(Stop):archive_binary(bundle("../bili"),"bili",False)
  self.assertTrue(all(len(h)==64 for _,h in RELEASES.values()))
 def test_half_available_keeps_unknowns_and_scrubs_private_fields(self):
  replies={("me","history","--max","5"):{"items":[{"bvid":"BV1abcdefghj","viewed_at":"2026-12-04T10:00:00+08:00","author":"测试 UP","title":"测试","cookie":"do not keep","site_progress":65}]},
           ("me","fav"):[{"title":"测试夹","media_count":2,"secret":"do not keep"}]}
  def read(a):
   if tuple(a) in replies:return replies[tuple(a)]
   raise Stop("network_error")
  with patch.object(self.bin,"query",side_effect=read):
   s=self.bin.snapshot(5)
  self.assertEqual(s["schema"],SNAP)
  self.assertIsNone(s["queue"])
  self.assertEqual(s["sources"]["watch_later"]["state"],"unavailable")
  self.assertNotIn("do not keep",json.dumps(s))
 def test_report_and_svg(self):
  row={"bvid":"BV1abcdefghj","viewed_at":"2026-12-04T10:00:00+08:00","author":"测试 UP","title":"测试"}
  inp={"schema":SNAP,"as_of":"2026-12-04T16:00:00+08:00","items":[row,row],"meta":[{**row,"site_tag":"科技","site_progress":-1}],"coverage":"模拟覆盖","queue":3}
  m=emit_report(inp,load_profile(),"月")
  self.assertEqual(m["agent_evidence"]["count"],1)
  vals={x["id"]:x["value"] for x in m["dimensions"]}
  self.assertIsNone(vals["queue_change"]);self.assertIsNone(vals["max_progress"])
  f=self.root/"result.svg";render(m,f);self.assertTrue(ET.parse(f).getroot().tag.endswith("svg"))
  with self.assertRaises(ValueError):render(m,f)
 def test_video_boundary(self):
  for url in ("https://example.org/video/BV1abcdefghj","-x","https://bilibili.com/profile/1"):
   with self.assertRaises(Stop):self.bin.video(url)
  with patch.object(self.bin,"query",return_value={"title":"video","owner":{"name":"UP","token":"x"},"secret":"x"}) as q:
   self.assertEqual(self.bin.video("https://www.bilibili.com/video/BV1abcdefghj/"),{"title":"video","owner":{"name":"UP"}})
   q.assert_called_once_with(["video","BV1abcdefghj"])
 def test_cli_home_isolation(self):
  env=self.bin.env();self.assertEqual(env["HOME"],str(self.root/"account"));self.assertEqual(env["XDG_CONFIG_HOME"],env["HOME"])
if __name__=="__main__":unittest.main()
