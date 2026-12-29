"""Synthetic tests only; no emulator, network or production services."""
import importlib.util
from importlib.machinery import SourceFileLoader
from pathlib import Path
from unittest.mock import patch
import unittest

path = Path(__file__).with_name("mwd-host-memory-evidence.draft.py")
loader = SourceFileLoader("memory_evidence", str(path))
spec = importlib.util.spec_from_loader(loader.name, loader)
module = importlib.util.module_from_spec(spec)
loader.exec_module(module)

class MemoryEvidenceTests(unittest.TestCase):
    def test_nested_group(self):
        data = {"/proc/meminfo":"MemAvailable: 123 kB\nSwapFree: 0 kB\n",
                "/proc/self/cgroup":"0::/synthetic/nested\n",
                "/sys/fs/cgroup/synthetic/nested/memory.current":"42",
                "/sys/fs/cgroup/synthetic/nested/memory.max":"max",
                "/sys/fs/cgroup/synthetic/nested/memory.events":"oom 2\noom_kill 1\n"}
        with patch.object(module, "_read", side_effect=lambda p: data.get(str(p), "")):
            result = module.snapshot()
        self.assertEqual(result["host_kib"]["MemAvailable"], 123)
        self.assertEqual(result["cgroup_v2"]["memory.current"], 42)
        self.assertEqual(result["cgroup_v2"]["oom_kill"], 1)

    def test_missing(self):
        with patch.object(module, "_read", return_value=""):
            self.assertEqual(module.snapshot(), {"host_kib": {}, "cgroup_v2": {}})

    def test_delta(self):
        self.assertEqual(module.event_delta({"cgroup_v2":{"oom":2}}, {"cgroup_v2":{"oom":5}})["oom"], 3)

    def test_reset(self):
        self.assertIsNone(module.event_delta({"cgroup_v2":{"oom":5}}, {"cgroup_v2":{"oom":2}})["oom"])

    def test_escape(self):
        with patch.object(module, "_read", side_effect=lambda p: "0::/../../tmp\n" if str(p)=="/proc/self/cgroup" else "") as read:
            self.assertEqual(module.snapshot()["cgroup_v2"], {})
            self.assertFalse(any(str(c.args[0]).startswith("/tmp/") for c in read.call_args_list))

if __name__ == "__main__":
    unittest.main()
