"""Synthetic offline regression cases; no database access or real capture data."""
import csv
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("compare-demo-restore-privileges.py")
HEADER = ["category", "role_name", "object_count", "comparison_digest"]
ROWS = [[category, role, "1", "a" * 64]
        for category in ("schema", "relation", "column", "sequence", "routine")
        for role in ("anon", "authenticated", "authenticator", "service_role")]


class CompareCases(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.source = Path(self.temp.name) / "source.csv"
        self.restored = Path(self.temp.name) / "restored.csv"
        self.write(self.source, ROWS)
        self.write(self.restored, ROWS)

    def write(self, path, rows, header=HEADER):
        with path.open("w", encoding="utf-8", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(header)
            writer.writerows(rows)

    def compare(self, restored=None):
        result = subprocess.run(
            [sys.executable, str(SCRIPT), str(self.source),
             str(self.restored if restored is None else restored)],
            capture_output=True, text=True, timeout=10, check=False)
        self.assertNotIn("a" * 64, result.stdout + result.stderr)
        self.assertNotIn("b" * 64, result.stdout + result.stderr)
        return result

    def test_equal_reordered(self):
        self.write(self.restored, list(reversed(ROWS)))
        self.assertEqual(self.compare().returncode, 0)

    def test_fingerprint_difference(self):
        rows = [r[:] for r in ROWS]
        rows[0][3] = "b" * 64
        self.write(self.restored, rows)
        result = self.compare()
        self.assertEqual(result.returncode, 1)
        self.assertIn("schema/anon", result.stdout)

    def test_count_difference(self):
        rows = [r[:] for r in ROWS]
        rows[0][2] = "2"
        self.write(self.restored, rows)
        self.assertEqual(self.compare().returncode, 1)

    def test_invalid_groups(self):
        for rows in (ROWS[:-1], ROWS + [ROWS[0]],
                     [["unexpected", *ROWS[0][1:]]] + ROWS[1:]):
            with self.subTest(size=len(rows)):
                self.write(self.restored, rows)
                self.assertEqual(self.compare().returncode, 2)

    def test_invalid_fields(self):
        for index, value in [(2, "0"), (2, "-1"), (3, "invalid")]:
            with self.subTest(index=index, value=value):
                rows = [r[:] for r in ROWS]
                rows[0][index] = value
                self.write(self.restored, rows)
                self.assertEqual(self.compare().returncode, 2)

    def test_invalid_header(self):
        self.write(self.restored, ROWS, list(reversed(HEADER)))
        self.assertEqual(self.compare().returncode, 2)

    def test_same_capture(self):
        self.assertEqual(self.compare(self.source).returncode, 2)

    def test_invalid_encoding_and_size(self):
        for data in (b"\xff", b"x" * 65537, b""):
            self.restored.write_bytes(data)
            self.assertEqual(self.compare().returncode, 2)

    def test_missing_capture(self):
        self.restored.unlink()
        self.assertEqual(self.compare().returncode, 2)


if __name__ == "__main__":
    unittest.main()
