import sys, unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from bili_account_card import read_current
from bili_profile_assets import avatar_url,fetch_total

class ProfileAssetsTest(unittest.TestCase):
    def test_bad_count_is_not_zero(self):
        with patch("bili_profile_assets.read_public",return_value=b'{"code":0,"data":{}}'):
            self.assertIsNone(fetch_total("123"))
        with patch("bili_profile_assets.read_public",return_value=b'{"code":0,"data":{"video":0}}'):
            self.assertEqual(fetch_total("123"),0)
    def test_avatar_only_bilibili_cdn(self):
        valid="https://i0.hdslb.com/bfs/face/avatar.jpg"
        self.assertEqual(avatar_url(valid),valid)
        for bad in ("http://i0.hdslb.com/bfs/face/a.jpg","https://i0.hdslb.com.evil.test/bfs/face/a.jpg","https://i0.hdslb.com:8080/bfs/face/a.jpg"):
            self.assertIsNone(avatar_url(bad))
    def test_own_account_id_used_for_total_and_private_avatar_callback(self):
        avatar="https://i0.hdslb.com/bfs/face/avatar.jpg"
        def query(args):
            if args==["me","status"]:
                return {"authenticated":True,"user":{"id":"123","name":"测试","avatar":avatar}}
            return {"user":{"id":"999","avatar":"https://i0.hdslb.com/bfs/face/wrong.jpg"},"relation":{"follower":999}}
        calls=[]
        out=read_current(query,"2026-12-08T15:01:00+08:00",
                         fetch_total=lambda uid:calls.append(uid) or 92,save_avatar=calls.append)
        self.assertEqual(calls,["123",avatar])
        self.assertIsNone(out["followers"])
        self.assertEqual(out["published_videos"],92)
