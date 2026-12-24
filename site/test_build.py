"""Offline checks for the generated catalog and its authoring boundary."""

import json
import shutil
import unittest
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urljoin, urlsplit

from build import SITE, build


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.anchors = set()
        self.ids = set()
        self.styles = set()
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if "id" in attributes:
            if attributes["id"] in self.ids:
                raise AssertionError(f'Duplicate HTML ID {attributes["id"]}')
            self.ids.add(attributes["id"])
        if tag == "a":
            self.anchors.add(attributes["href"])
        if tag == "link" and attributes.get("rel") == "stylesheet":
            self.styles.add(attributes["href"])
        if tag == "script":
            self.scripts.append(attributes)


class CatalogTests(unittest.TestCase):
    def setUp(self):
        workspace = TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.site = Path(workspace.name)
        self.data_path = self.site / "boards.json"
        self.output = self.site / "public"
        shutil.copyfile(SITE / "boards.json", self.data_path)
        shutil.copyfile(SITE / "style.css", self.site / "style.css")
        self.data = json.loads(self.data_path.read_text(encoding="utf-8"))

    def write_data(self):
        self.data_path.write_text(json.dumps(self.data), encoding="utf-8")

    def test_build_writes_only_the_index_profiles_and_styles(self):
        self.assertEqual(build(self.site), 8)
        expected = {
            "index.html", "style.css", "boards/zoom65.html", "boards/hmkb75.html",
            "boards/jules.html", "boards/prophet.html", "boards/fjell.html",
            "boards/klippe-t.html", "boards/salvation.html", "boards/sonsei.html",
        }
        self.assertEqual(
            {path.relative_to(self.output).as_posix() for path in self.output.rglob("*") if path.is_file()},
            expected,
        )

        parsed = {}
        for path in self.output.rglob("*.html"):
            links = Links()
            links.feed(path.read_text(encoding="utf-8"))
            parsed[path.relative_to(self.output).as_posix()] = links
            self.assertFalse(links.scripts, path)
        self.assertEqual({name for name in parsed["index.html"].anchors if name.startswith("boards/")},
                         {name for name in expected if name.startswith("boards/")})
        for path, links in parsed.items():
            self.assertEqual(len(links.styles), 1)
            for link in links.anchors | links.styles:
                resolved = urlsplit(urljoin(f"https://catalog.invalid/{path}", link))
                if resolved.netloc != "catalog.invalid":
                    self.assertIn(link, links.anchors)
                    self.assertEqual(resolved.scheme, "https")
                    continue
                target = resolved.path.lstrip("/")
                self.assertIn(target, expected, (path, link))
                if resolved.fragment:
                    self.assertIn(resolved.fragment, parsed[target].ids, (path, link))

    def test_displays_all_draft_specs_and_links_with_reference_status(self):
        build(self.site)
        for profile in self.data["profiles"]:
            with self.subTest(board=profile["id"]):
                output = (self.output / "boards" / f'{profile["id"]}.html').read_text(encoding="utf-8")
                for content in [*profile["spec"].values(), *profile["confirm"], profile["introDraft"],
                                profile["uniqueDraft"], "Owner-provided details", "Draft specifications",
                                "Draft for a future diagram", "Diagram pending", "Palette study · Approximate colors"]:
                    self.assertIn(escape(content), output)
                for source in profile["sourceIds"]:
                    self.assertIn(f'href="{escape(self.data["sources"][source]["url"])}"', output)
        hmkb = (self.output / "boards/hmkb75.html").read_text(encoding="utf-8")
        jules = (self.output / "boards/jules.html").read_text(encoding="utf-8")
        self.assertIn("LAYOUT_ansi</code> · 83 switch records", hmkb)
        self.assertIn("LAYOUT_65_ansi_blocker</code> · 67 switch records", jules)
        sonsei = (self.output / "boards/sonsei.html").read_text(encoding="utf-8")
        self.assertIn("Ownership confirmed", sonsei)
        self.assertIn("Planned read-only layer preview", sonsei)

    def test_escapes_edited_profile_text(self):
        label = 'A <script>alert("draft")</script> & B'
        self.data["profiles"][0]["introDraft"] = label
        self.write_data()
        build(self.site)
        output = (self.output / "boards/zoom65.html").read_text(encoding="utf-8")
        self.assertIn(escape(label), output)
        self.assertNotIn(label, output)

    def test_rejects_bad_content_and_preserves_a_previous_build(self):
        build(self.site)
        old_index = (self.output / "index.html").read_bytes()
        for keys, value, message in [
            (("profiles", 0, "id"), "../escape", "board ID"),
            (("profiles", 1, "id"), "zoom65", "Duplicate board ID"),
            (("profiles", 0, "geometry", "input"), "tests/fixtures/../bad.json", "without traversal"),
            (("profiles", 0, "geometry", "input"), "tests/fixtures/nonexistent.json", "Missing or unsafe"),
            (("profiles", 0, "geometry", "input"), "tests/fixtures/keyboards/sonsei/native-approximate.json", "does not belong"),
            (("profiles", 0, "spec", "switches"), [], "nonempty string"),
            (("profiles", 0, "sourceIds"), ["missing"], "Unknown source ID"),
            (("profiles", 0, "theme", "alpha"), "url(https://example.test/a)", "six-digit hex"),
            (("profiles", 2, "geometry", "expectedRecords"), 83, "must match the staged QMK reference"),
            (("sources", "zoom", "url"), "javascript:alert(1)", "absolute HTTPS"),
            (("sources", "zoom", "url"), "https://zoom65.com@tracking.example/", "absolute HTTPS"),
            (("sources", "qmk-eon75", "url"), "https://github.com/wrong/revision", "must match the staged source"),
        ]:
            with self.subTest(keys=keys, value=value):
                record = self.data
                for key in keys[:-1]:
                    record = record[key]
                previous = record[keys[-1]]
                record[keys[-1]] = value
                self.write_data()
                with self.assertRaisesRegex(ValueError, message):
                    build(self.site)
                self.assertEqual((self.output / "index.html").read_bytes(), old_index)
                self.assertFalse(list(self.site.glob(".stage-*")))
                record[keys[-1]] = previous

    def test_restaging_replaces_stale_files(self):
        build(self.site)
        (self.output / "stale.html").write_text("old", encoding="utf-8")
        build(self.site)
        self.assertFalse((self.output / "stale.html").exists())
        self.assertTrue((self.output / "index.html").is_file())


if __name__ == "__main__":
    unittest.main()
