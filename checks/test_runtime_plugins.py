import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import casebook
from modules import runtime
from modules.plugin_registry import Plugin, routes

ROOT = Path(__file__).resolve().parents[1]


class HostContract(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.home = self.root/"account"; self.home.mkdir(mode=0o700)
        self.state = self.root/"ledger"; self.state.mkdir(mode=0o700)
        self.bin = self.root/"bili"; self.bin.write_text("#!/bin/sh\nexit 73\n"); self.bin.chmod(0o700)
        self.conf = self.root/"host.json"
        self.data = {"schema":"casebook-runtime/v1", "tools":{"bili":str(self.bin), "bili-report":str(self.bin)},
                     "bilibili":{"auth_home":str(self.home)}, "state":{"report":str(self.state)}}
        self.write()

    def write(self):
        self.conf.write_text(json.dumps(self.data)); self.conf.chmod(0o600)

    def cli(self,*args):
        return subprocess.run([sys.executable,str(ROOT/"casebook.py"),"--profile",str(self.conf),*args],
                              text=True,capture_output=True)

    def test_router_injects_same_account_only_into_live_paths(self):
        for command,flag in ((["daily","cron","probe"],"--binary"),
                             (["study","pipeline","--bili","BVexample","--allow-download","--out","test"],"--bili-bin"),
                             (["study","purchased"],None)):
            with patch("modules.plugin_registry.import_module") as m:
                m.return_value.cli.return_value=0
                self.assertEqual(casebook.main(["--profile",str(self.conf),*command]),0)
                args=m.return_value.cli.call_args.args[0]
                self.assertEqual(args[args.index("--auth-home")+1],str(self.home))
                if flag:self.assertIn(flag,args)
        self.assertEqual(runtime.ACTIVE.get().auth_home,None)

    def test_disabled_plugin_has_no_import_and_is_reloadable(self):
        self.data["disabled_plugins"]=["study"]; self.write()
        with patch("modules.plugin_registry.import_module") as m:
            self.assertEqual(casebook.main(["--profile",str(self.conf),"study","--help"]),2)
            m.assert_not_called()
        r=self.cli("daily","cron","plan","--only","日")
        self.assertEqual(r.returncode,0,r.stderr)
        json.loads(r.stdout)
        self.data["disabled_plugins"]=[]; self.write()
        r=self.cli("study","preset","list")
        self.assertEqual(r.returncode,0,r.stderr)

    def test_offline_does_not_need_account_or_optional_binary(self):
        self.home.rmdir()
        self.bin.unlink()
        r=self.cli("report","cron","plan")
        self.assertEqual(r.returncode,0,r.stderr)
        r=self.cli("study","pipeline","--out",str(self.root/"missing"),"--status")
        self.assertNotIn("Bilibili account",r.stderr)
        r=self.cli("study","source","--bundle","not-real","--out","also-not-real")
        self.assertIn("Bilibili account",r.stderr)

    def test_no_cross_account_ledger_and_no_secret_config(self):
        r=self.cli("report","cron","--auth-home=/abs/different","plan")
        self.assertEqual(r.returncode,2)
        self.assertIn("conflicts",r.stderr)
        r=self.cli("study","purchased","--auth-home=/abs/different")
        self.assertIn("conflicts",r.stderr)
        self.data["bilibili"]["token"]="never_echo_this"; self.write()
        r=self.cli("doctor")
        self.assertEqual(r.returncode,2)
        self.assertNotIn("never_echo_this",r.stderr)

    @unittest.skipUnless(os.name=="posix","POSIX permissions")
    def test_profile_and_diagnostics_are_private(self):
        r=self.cli("doctor")
        self.assertEqual(r.returncode,0,r.stderr)
        self.assertNotIn(str(self.home),r.stdout)
        self.conf.chmod(0o644)
        r=self.cli("plugins")
        self.assertEqual(r.returncode,2)
        self.assertIn("private file",r.stderr)

    def test_bad_registration_is_rejected(self):
        with self.assertRaises(ValueError):
            routes((Plugin("doctor","bad","bad"),))
        with self.assertRaises(ValueError):
            routes((Plugin("extra","bad","bad",api=2),))
