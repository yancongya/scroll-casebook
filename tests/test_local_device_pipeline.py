import base64
import copy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from modules.local_pipeline import plan, validate_result


class LocalPipelineTest(unittest.TestCase):
    def setUp(self):
        self.args = ["wechat-summary", "fixture-01", "daily", "2025-06-13T20:00:00Z",
                     "2025-06-14T20:00:00Z", "a" * 40]
        self.job = plan(*self.args)
        self.result = {
            "schema": "casebook-local-result/v1",
            "job_id": self.job["job_id"],
            "status": "ready",
            "artifact": {"name": "report.png", "sha256": "b" * 64, "bytes": 123},
        }

    def test_deterministic_and_scope_bound(self):
        self.assertEqual(self.job, plan(*self.args))
        self.assertEqual(self.job["mode"], "demo")
        self.assertNotEqual(self.job["job_id"], plan(*self.args, "live")["job_id"])
        self.assertEqual(validate_result(self.job, self.result), self.result)

    def test_rejects_untrusted_targets_or_windows(self):
        for index, value in [(0, "https://other.example"), (1, "../chat"),
                             (2, "annual"), (3, self.args[4]), (5, "main")]:
            with self.subTest(index=index):
                args = self.args.copy()
                args[index] = value
                with self.assertRaises(ValueError):
                    plan(*args)

    def test_offline_is_blocked_not_empty_report(self):
        blocked = {"schema": self.result["schema"], "job_id": self.job["job_id"],
                   "status": "blocked", "reason": "device-unavailable"}
        self.assertEqual(validate_result(self.job, blocked), blocked)
        blocked["reason"] = "free-form private logs"
        with self.assertRaises(ValueError):
            validate_result(self.job, blocked)

    def test_rejects_tampering_and_private_payloads(self):
        for key, value in [("job_id", "another-job"), ("context", "raw messages"),
                           ("artifact", {"name": "../../context.json", "sha256": "a" * 64, "bytes": 1}),
                           ("artifact", {"name": "report.png", "sha256": "a" * 64, "bytes": True})]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                validate_result(self.job, {**self.result, key: value})
        job = copy.deepcopy(self.job)
        job["binding"] = "unexpected"
        with self.assertRaises(ValueError):
            validate_result(job, self.result)

    def test_cli_plan_and_validate(self):
        root = Path(__file__).resolve().parents[1]
        cli = [sys.executable, str(root / "casebook.py"), "local-pipeline"]
        args = [self.args[0]]
        for key, value in zip(("binding", "period", "start", "end", "revision"), self.args[1:]):
            args.extend(("--" + key, value))
        job = subprocess.check_output([*cli, "plan", *args], text=True)
        self.assertEqual(json.loads(job), self.job)
        with tempfile.TemporaryDirectory() as tmp:
            a, b = (Path(tmp) / f"{n}.json" for n in ("job", "receipt"))
            a.write_text(job, encoding="utf-8")
            b.write_text(json.dumps(self.result), encoding="utf-8")
            ready = subprocess.check_output([*cli, "validate-result", str(a), str(b)], text=True)
            self.assertEqual(json.loads(ready)["status"], "ready")
            png = Path(tmp) / "report.png"
            png.write_bytes(base64.b64decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlF6P8AAAAASUVORK5CYII="))
            self.result["artifact"].update(bytes=png.stat().st_size,
                                           sha256=hashlib.sha256(png.read_bytes()).hexdigest())
            b.write_text(json.dumps(self.result), encoding="utf-8")
            subprocess.check_call([*cli, "validate-result", str(a), str(b), "--artifact", str(png)],
                                  stdout=subprocess.DEVNULL)
            png.write_bytes(png.read_bytes()[:-1] + b"X")
            tampered = subprocess.run([*cli, "validate-result", str(a), str(b), "--artifact", str(png)],
                                      capture_output=True)
            self.assertEqual(tampered.returncode, 2)
            b.write_text('{"status":"ready","status":"blocked"}', encoding="utf-8")
            failed = subprocess.run([*cli, "validate-result", str(a), str(b)], capture_output=True)
            self.assertEqual(failed.returncode, 2)


if __name__ == "__main__":
    unittest.main()
