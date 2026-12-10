import contextlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import tempfile
from pathlib import Path
import threading
import unittest

from modules.study_engines import cli, origin, media_items
from modules.study_workflow import briefing


class EngineTests(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.root=Path(t.name)
        self.bundle=self.root/"bundle"
        self.bundle.mkdir()
        for i in range(1,3):
            p=self.bundle/f"item-{i:02}"
            p.mkdir()
            (p/"video.mp4").write_bytes(b"fixture")
        self.data={"schema":"casebook-study/v1","kind":"series","preset":"practical","items":[
            {"title":str(i),"type":"video","original":"video.mp4","evidence":[
                {"id":f"I{i:02}-F001","type":"frame","at":2},
                *[{"id":f"I{i:02}-S{j:03}","type":"subtitle","start":j,"text":"evidence"} for j in range(130)]
            ]} for i in range(1,3)]}
        (self.bundle/"evidence.json").write_text(json.dumps(self.data))

    def test_model_host_boundary(self):
        for url in ("http://evil.test","https://user@site.test","https://site.test/path","https://site.test/#x"):
            with self.assertRaises(ValueError):origin(url)
        with self.assertRaises(ValueError):origin("https://site.test",local_only=True)
        self.assertEqual(origin("http://127.0.0.1:9999"),"http://127.0.0.1:9999")

    def test_scope_and_bounded_brief(self):
        brief=briefing(self.bundle)
        self.assertEqual([x["id"] for x in brief["stages"]],["outline","write","review","render"])
        self.assertIn("分集",brief["scope_prompt"])
        self.assertEqual(brief["units"][0]["total_text_cues"],130)
        self.assertEqual(brief["units"][0]["brief_cues"],60)

    @unittest.skipIf(os.name == "nt", "Windows without developer mode cannot create symlinks")
    def test_outside_media_refused(self):
        src=self.bundle/"item-01/video.mp4"
        src.unlink()
        src.symlink_to(self.bundle/"item-02/video.mp4")
        with self.assertRaises(ValueError):media_items(self.bundle,[1])

    def test_upstream_receives_profile_and_atomic_output(self):
        script=self.root/"native.py"
        script.write_text("import sys,pathlib,json\na=sys.argv\np=pathlib.Path(a[a.index('-o')+1]);(p/'tutorial.md').write_text(json.dumps(a[1:]))")
        out=self.root/"o"
        common=["--bundle",str(self.bundle),"--item","2","--out",str(out)]
        self.assertEqual(cli(["vid2md",*common,"--script",str(script)]),0)
        args=json.loads((out/"item-02/tutorial.md").read_text())
        self.assertEqual(args[args.index("-i")+1],"6")
        self.assertIn("--no-desc",args)
        with contextlib.redirect_stderr(__import__("io").StringIO()):
            self.assertEqual(cli(["vid2md",*common,"--script",str(script)]),2)
            script.write_text("import sys\nraise SystemExit(2)")
            failed=self.root/"failed"
            self.assertEqual(cli(["vid2md","--bundle",str(self.bundle),"--out",str(failed),
                                  "--script",str(script)]),2)
            self.assertFalse(failed.exists())

    def test_wemm_real_http_contract_but_not_inference(self):
        received=[]
        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*args): pass
            def do_POST(self):
                payload=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                received.append((self.path,payload))
                content=json.dumps({"notes":[{"heading":"h","body":"b","refs":["I01-F001"]}]})
                body=json.dumps({"choices":[{"message":{"content":content}}]}).encode()
                self.send_response(200);self.end_headers();self.wfile.write(body)
        srv=ThreadingHTTPServer(("127.0.0.1",0),Handler)
        th=threading.Thread(target=srv.serve_forever,daemon=True);th.start()
        self.addCleanup(srv.server_close);self.addCleanup(srv.shutdown)
        out=self.root/"wemm"
        self.assertEqual(cli(["wemm","--bundle",str(self.bundle),"--item","1","--out",str(out),
                         "--api-url",f"http://127.0.0.1:{srv.server_port}"]),0)
        self.assertEqual(received[0][0],"/v1/chat/completions")
        video=received[0][1]["messages"][0]["content"][0]["video_url"]
        self.assertTrue(video["use_audio"])
        self.assertTrue(video["url"].startswith("data:video/mp4;base64,"))
        self.assertEqual(json.loads((out/"notes.json").read_text())["notes"][0]["refs"],["I01-F001"])
