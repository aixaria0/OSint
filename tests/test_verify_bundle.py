"""Cross-language offline verification and rejection tests."""
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from tools.verify_bundle import verify, verify_file

ROOT = Path(__file__).resolve().parents[1]


class EvidenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        script = (
            "const e=require('./src/evidence.js');"
            "const f=require('./tests/demo.json');"
            "process.stdout.write(JSON.stringify(e.bundle(f.scope,f.records)));"
        )
        output = subprocess.check_output(["node", "-e", script], cwd=ROOT)
        cls.bundle = json.loads(output)

    def test_js_bundle_independently_verified(self):
        checked = verify(self.bundle)
        self.assertEqual(checked["sha256"], self.bundle["manifest"]["sha256"])

    def test_tamper_and_network_denial(self):
        with patch("socket.socket", side_effect=AssertionError("network denied")):
            self.assertEqual(verify(self.bundle)["record_count"], 1)
            copied = json.loads(json.dumps(self.bundle))
            copied["records"][0]["notes"] = "changed"
            with self.assertRaises(ValueError):
                verify(copied)

    def test_file_size_and_duplicate_fields(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "test.json"
            path.write_text('{"schema":1,"schema":2}', encoding="utf-8")
            with self.assertRaises(ValueError):
                verify_file(path)
            path.write_bytes(b" " * (3 * 1024 * 1024 + 1))
            with self.assertRaises(ValueError):
                verify_file(path)
            path.write_text(json.dumps(self.bundle, ensure_ascii=False), encoding="utf-8")
            self.assertEqual(verify_file(path)["record_count"], 1)


if __name__ == "__main__":
    unittest.main()
