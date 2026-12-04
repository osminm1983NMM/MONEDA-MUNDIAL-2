#!/usr/bin/env python3
"""Synthetic only; no database connections."""
import importlib.util
import os
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

path = Path(__file__).resolve().parents[2] / "scripts/check-demo-recovery-identity.py"
spec = importlib.util.spec_from_file_location("identity", path)
identity = importlib.util.module_from_spec(spec)
spec.loader.exec_module(identity)


def response(value):
    return subprocess.CompletedProcess([], 0, value, "")


class IdentityTests(unittest.TestCase):
    def setUp(self):
        patcher = patch.dict(os.environ, {"CODESPACES": "false", "GITHUB_ACTIONS": "false"})
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_distinct(self):
        with patch.object(identity.subprocess, "run", side_effect=[response("123,170011,on\n"), response("456,170012,on\n")]) as run:
            identity.check()
            self.assertEqual(run.call_count, 2)
            for call, service in zip(run.call_args_list, identity.SERVICES):
                self.assertIn("--dbname=service=" + service, call.args[0])
                self.assertIn("--no-password", call.args[0])
                self.assertTrue(call.kwargs["input"].startswith("BEGIN READ ONLY;"))
                self.assertTrue(call.kwargs["check"])

    def test_same(self):
        with patch.object(identity.subprocess, "run", return_value=response("123,170011,on\n")):
            with self.assertRaisesRegex(ValueError, "Same cluster"):
                identity.check()

    def test_wrong_major(self):
        with patch.object(identity.subprocess, "run", side_effect=[response("123,170011,on\n"), response("456,180002,on\n")]):
            with self.assertRaisesRegex(ValueError, "major mismatch"):
                identity.check()

    def test_bad_output(self):
        for raw in ("", "123,170011,off\n", "123,170011,on\n456,170011,on\n", "0,170011,on\n", "9999999999999999999,170011,on\n"):
            with self.subTest(raw=raw), patch.object(identity.subprocess, "run", return_value=response(raw)):
                with self.assertRaises(ValueError):
                    identity.inspect(identity.SERVICES[0])

    def test_permission_failure(self):
        with patch.object(identity.subprocess, "run", side_effect=subprocess.CalledProcessError(1, "psql")):
            with self.assertRaises(subprocess.CalledProcessError):
                identity.check()

    def test_cloud(self):
        for flag in ("CODESPACES", "GITHUB_ACTIONS"):
            with self.subTest(flag=flag), patch.dict(os.environ, {flag: "true"}), patch.object(identity.subprocess, "run") as run:
                with self.assertRaisesRegex(ValueError, "cloud"):
                    identity.check()
                run.assert_not_called()

    def test_wrong_service(self):
        with patch.object(identity.subprocess, "run") as run:
            with self.assertRaises(ValueError):
                identity.inspect("other")
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main(verbosity=2)
