"""Static source and portable artifact invariants."""
import hashlib
import json
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path

from tools.package_site import FILES, ROOT, package, verify


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.references = []
        self.csp = ""

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta" and attrs.get("http-equiv") == "Content-Security-Policy":
            self.csp = attrs["content"]
        for key in ("src", "href"):
            if key in attrs:
                self.references.append(attrs[key])


class StaticTests(unittest.TestCase):
    def test_resources_and_network_boundary(self):
        parser = Resources()
        parser.feed((ROOT / "index.html").read_text(encoding="utf-8"))
        self.assertIn("connect-src 'none'", parser.csp)
        for path in parser.references:
            self.assertIn(path, FILES)
        for path in (ROOT / "src").glob("*.js"):
            source = path.read_text(encoding="utf-8")
            for network in ("fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon",
                            "https://", "http://", "localStorage", "sessionStorage"):
                self.assertNotIn(network, source)
            self.assertNotIn("innerHTML", source)

    def test_deterministic_artifact(self):
        with tempfile.TemporaryDirectory(dir=ROOT) as root:
            a, b = Path(root) / "first", Path(root) / "second"
            package(a)
            package(b)
            manifest = json.loads((a / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual((a / "manifest.json").read_bytes(), (b / "manifest.json").read_bytes())
            self.assertEqual({x["path"] for x in manifest}, set(FILES))
            verify(a)
            verify(b)
            (a / "index.html").write_text("changed", encoding="utf-8")
            with self.assertRaises(ValueError):
                verify(a)
            for item in manifest:
                self.assertEqual(hashlib.sha256((b / item["path"]).read_bytes()).hexdigest(),
                                 item["sha256"])


if __name__ == "__main__":
    unittest.main()
