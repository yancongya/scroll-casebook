import sys,unittest
from datetime import date,datetime,timezone,timedelta
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from bili_progress_delta import daily
tz=timezone(timedelta(hours=8))
day=date(2026,12,8)
def row(cid,p,d=8,bv="BVaaaaaaaaaa",hour=12):
    return {"bvid":bv,"site_cid":cid,"site_progress":p,"site_duration":1000,
            "viewed_at":f'2026-12-{d:02d}T{hour:02d}:00:00+08:00'}
def snap(rows,d):return {"complete":True,"captured_at":f'2026-12-{d:02d}T08:00:00+08:00',"meta":rows}
class ProgressTest(unittest.TestCase):
    def test_matching_p_only_and_completion_not_duration(self):
        prev=snap([row(1,120,7),row(2,200,7),row(3,150,7)],8)
        now=snap([row(1,300),row(2,-1),row(3,100),row(4,600),row(None,900)],9)
        out=daily(prev,now,day,tz)
        self.assertEqual(out["positive_seconds"],180)
        self.assertEqual(out["comparable_parts"],2)
        self.assertEqual(out["completed_markers"],1)
        self.assertEqual(len(out["advanced_keys"]),1)
    def test_missing_dates_or_previous_capture_in_future_not_zero(self):
        now=snap([row(1,300,hour=7)],9)
        self.assertIsNone(daily(snap([row(1,120,7)],8),now,day,tz)["positive_seconds"])
        self.assertIsNone(daily({},now,day,tz)["positive_seconds"])
    def test_verified_no_advance_is_zero(self):
        self.assertEqual(daily(snap([row(1,120,7)],8),snap([row(1,120)],9),day,tz)["positive_seconds"],0)
