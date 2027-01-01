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
from previews import named_sonsei_map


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
        for directory in ("js", "embed", "keymaps"):
            shutil.copytree(SITE / directory, self.site / directory)
        self.data = json.loads(self.data_path.read_text(encoding="utf-8"))

    def write_data(self):
        self.data_path.write_text(json.dumps(self.data), encoding="utf-8")

    def test_build_preserves_local_navigation_and_stages_reviewed_inputs_and_notices(self):
        self.assertEqual(build(self.site), 8)
        expected = {
            "index.html", "style.css", "boards/zoom65.html", "boards/hmkb75.html",
            "boards/jules.html", "boards/prophet.html", "boards/fjell.html",
            "boards/klippe-t.html", "boards/salvation.html", "boards/sonsei.html",
        }
        expected |= {
            "layouts/index.html", "layouts/zoom65-standard.html", "layouts/prophet-wkl.html",
            "layouts/dygma-sonsei.html", "layouts/wt60-ansi.html", "layouts/wt60-iso.html",
            "layouts/eon75.html", "layouts/wt65-f.html", "compare.html",
            "embed.html", "embed-example.html", "js/preview.js",
        }
        files = {path.relative_to(self.output).as_posix() for path in self.output.rglob("*") if path.is_file()}
        self.assertEqual({name for name in files if not name.startswith(("assets/", "lib/"))}, expected)
        self.assertEqual({name for name in files if name.startswith("assets/")}, {
            "assets/layouts/zoom65-standard.json", "assets/layouts/prophet-wkl.json",
            "assets/layouts/dygma-sonsei.json", "assets/layouts/wt60-ansi.json", "assets/layouts/wt60-iso.json",
            "assets/layouts/eon75.json", "assets/layouts/wt65-f.json", "assets/keymaps/jules-example.json",
            "assets/keymaps/sonsei-example.json",
            "assets/keymaps/sonsei-raw.json", "assets/notices/index.html",
            "assets/notices/QMK-GPL-2.0.txt", "assets/notices/VIA-GPL-3.0.txt",
            "assets/notices/Bazecor-GPL-3.0.txt",
        })
        self.assertLessEqual({"lib/LICENSE", "lib/AJV-LICENSE", "lib/svg.js", "lib/html.js", "lib/viewer.js",
                              "lib/core.js", "lib/adapters.js", "lib/qmk.js", "lib/html.css", "lib/controls.css"}, files)
        fixtures = SITE.parent / "tests/fixtures/keyboards"
        for output, source in {
            "layouts/zoom65-standard.json": "zoom65/native-knob.json",
            "layouts/prophet-wkl.json": "prophet/native-wkl-reference.json",
            "layouts/wt60-ansi.json": "wt60-d/qmk-keyboard.json",
            "layouts/eon75.json": "catalog/eon75-qmk.json",
            "layouts/wt65-f.json": "catalog/wt65-f-qmk.json",
            **{f"notices/{name}.txt": f"LICENSES/{name}.txt" for name in (
                "QMK-GPL-2.0", "VIA-GPL-3.0", "Bazecor-GPL-3.0",
            )},
        }.items():
            self.assertEqual((self.output / "assets" / output).read_bytes(),
                             (fixtures / source).read_bytes())

        parsed = {}
        for path in self.output.rglob("*.html"):
            links = Links()
            links.feed(path.read_text(encoding="utf-8"))
            parsed[path.relative_to(self.output).as_posix()] = links
            if path.name == "index.html":
                self.assertFalse(links.scripts, path)
        self.assertEqual({name for name in parsed["index.html"].anchors if name.startswith("boards/")},
                         {name for name in expected if name.startswith("boards/")})
        for path, links in parsed.items():
            for link in links.anchors | links.styles | {script["src"] for script in links.scripts if "src" in script}:
                resolved = urlsplit(urljoin(f"https://catalog.invalid/{path}", link))
                if resolved.netloc != "catalog.invalid":
                    self.assertIn(link, links.anchors)
                    self.assertEqual(resolved.scheme, "https")
                    continue
                target = resolved.path.lstrip("/")
                self.assertIn(target, files, (path, link))
                if resolved.fragment:
                    self.assertIn(resolved.fragment, parsed[target].ids, (path, link))

    def test_displays_all_draft_specs_and_links_with_reference_status(self):
        build(self.site)
        for profile in self.data["profiles"]:
            with self.subTest(board=profile["id"]):
                output = (self.output / "boards" / f'{profile["id"]}.html').read_text(encoding="utf-8")
                for content in [*profile["spec"].values(), *profile["confirm"], profile["introDraft"],
                                profile["uniqueDraft"], "Owner-provided details", "Draft specifications",
                                "Palette study · Approximate colors"]:
                    self.assertIn(escape(content), output)
                for source in profile["sourceIds"]:
                    self.assertIn(f'href="{escape(self.data["sources"][source]["url"])}"', output)
        hmkb = (self.output / "boards/hmkb75.html").read_text(encoding="utf-8")
        jules = (self.output / "boards/jules.html").read_text(encoding="utf-8")
        self.assertIn("Eon75 PCB reference · QMK LAYOUT_ansi · 83 switches", hmkb)
        self.assertIn("Fixed WT65-F PCB reference · QMK LAYOUT_65_ansi_blocker · 67 switches", jules)
        sonsei = (self.output / "boards/sonsei.html").read_text(encoding="utf-8")
        self.assertIn("Ownership confirmed", sonsei)
        self.assertIn("Example layers · Approximate thumb shapes", sonsei)
        self.assertNotIn("Diagram pending", hmkb)
        self.assertNotIn("Diagram pending", jules)

    def test_c2_iso_stages_a_native_union_and_notices_distinguish_it_from_verbatim_qmk(self):
        build(self.site)
        layout = json.loads((self.output / "assets/layouts/wt60-iso.json").read_bytes())
        self.assertEqual(layout["id"], "wt60-d-native-iso")
        keys = layout["layouts"][0]["elements"]
        self.assertEqual(len(keys), 62)
        enter = next(key for key in keys if key["id"] == "enter")
        self.assertEqual(enter["pose"], {"x": 13.75, "y": 1})
        self.assertEqual(enter["shape"], {"type": "rect-union", "rects": [
            {"x": 0, "y": 0, "w": 1.25, "h": 2}, {"x": -.25, "y": 0, "w": 1.5, "h": 1},
        ]})
        notices = (self.output / "assets/notices/index.html").read_text(encoding="utf-8")
        sources = SITE.parent / "tests/fixtures/keyboards"
        wt60 = json.loads((sources / "sources.json").read_bytes())
        catalog = json.loads((sources / "catalog/sources.json").read_bytes())
        for source in [s for s in wt60 if s["file"].startswith("wt60-d/")] + [s for s in catalog if "qmkLayout" in s["reference"]]:
            self.assertIn(escape(source["sourceUrl"]), notices)
        self.assertIn("WT60-D ISO: independent P4.1 native ISO reference", notices)
        self.assertIn("Eon75 ANSI: verbatim QMK board definition", notices)

    def test_named_sonsei_map_joins_addresses_and_keeps_all_raw_bindings(self):
        build(self.site)
        fixtures = SITE.parent / "tests/fixtures/keyboards/sonsei"
        raw_bytes = (fixtures / "native-keymap-synthetic.json").read_bytes()
        self.assertEqual((self.output / "assets/keymaps/sonsei-raw.json").read_bytes(), raw_bytes)
        self.assertEqual((self.output / "assets/layouts/dygma-sonsei.json").read_bytes(),
                         (fixtures / "native-approximate.json").read_bytes())
        raw = json.loads(raw_bytes)
        layout = json.loads((fixtures / "native-approximate.json").read_bytes())
        preview = next(p["layerPreview"] for p in self.data["profiles"] if p["id"] == "sonsei")
        staged = json.loads((self.output / "assets/keymaps/sonsei-example.json").read_bytes())
        self.assertEqual([layer["name"] for layer in staged["layers"]], [
            "0 · Base", "1 · Navigation", "2 · Numbers", "3 · Symbols", "4 · Function keys",
            "5 · Media", "6 · Editing", "7 · Windows", "8 · Browser", "9 · Code",
        ])
        by_address = {element["address"]["index"]: element["id"] for element in layout["layouts"][0]["elements"]}
        self.assertEqual(set(by_address), set(range(60)) - {52, 53, 54, 55})
        for layer, original in zip(staged["layers"], raw["layers"], strict=True):
            self.assertEqual(layer["id"], original["id"])
            self.assertEqual(len(layer["bindings"]), 56)
            for binding, source in zip(layer["bindings"], original["bindings"], strict=True):
                self.assertEqual({k: v for k, v in binding.items() if k != "legends"}, source)
                element = by_address[source["target"]["index"]]
                label = preview["layers"][layer["id"]]["labels"].get(element, preview["layers"]["0"]["labels"][element])
                self.assertEqual(binding["legends"], [{"anchor": "center", "text": label}])
        raw["layers"][1]["bindings"].reverse()
        reordered = named_sonsei_map(layout, raw, preview)["layers"][1]["bindings"]
        thumb = next(binding for binding in reordered if binding["target"]["index"] == 56)
        self.assertEqual(thumb["raw"], "1116")
        self.assertEqual(thumb["legends"], [{"anchor": "center", "text": "Esc"}])

    def test_named_sonsei_map_rejects_mismatched_or_repeated_position_targets(self):
        fixtures = SITE.parent / "tests/fixtures/keyboards/sonsei"
        raw = json.loads((fixtures / "native-keymap-synthetic.json").read_bytes())
        layout = json.loads((fixtures / "native-approximate.json").read_bytes())
        preview = next(p["layerPreview"] for p in self.data["profiles"] if p["id"] == "sonsei")
        first, second = raw["layers"][0]["bindings"][:2]
        first["target"]["layout"] = "wrong"
        with self.assertRaisesRegex(ValueError, "position target"):
            named_sonsei_map(layout, raw, preview)
        first["target"] = second["target"]
        with self.assertRaisesRegex(ValueError, "unique"):
            named_sonsei_map(layout, raw, preview)
        raw["layers"][9]["id"] = "8"
        with self.assertRaisesRegex(ValueError, "layer IDs"):
            named_sonsei_map(layout, raw, preview)

    def test_escapes_edited_profile_text(self):
        label = 'A <script>alert("draft")</script> & B'
        self.data["profiles"][0]["introDraft"] = label
        fjell = next(profile for profile in self.data["profiles"] if profile["id"] == "fjell")
        fjell["name"] = label
        self.write_data()
        build(self.site)
        output = (self.output / "boards/zoom65.html").read_text(encoding="utf-8")
        self.assertIn(escape(label), output)
        self.assertNotIn(label, output)
        comparison = (self.output / "compare.html").read_text(encoding="utf-8")
        self.assertIn(f'aria-label="{escape(label)} keyboard diagram"', comparison)
        self.assertIn('id="fjell-preview"', comparison)
        self.assertNotIn(label, comparison)

    def test_rejects_bad_content_and_preserves_a_previous_build(self):
        build(self.site)
        old_index = (self.output / "index.html").read_bytes()
        old_map = (self.output / "assets/keymaps/sonsei-example.json").read_bytes()
        sonsei = next(i for i, profile in enumerate(self.data["profiles"]) if profile["id"] == "sonsei")
        for keys, value, message in [
            (("profiles", sonsei, "layerPreview", "layers", "0", "labels"), {"k56": "Enter"}, "Base labels"),
            (("profiles", sonsei, "layerPreview", "layers", "1", "labels"), {"k52": "Unknown"}, "unknown key"),
            (("profiles", sonsei, "layerPreview", "layers"), {"0": {"name": "Base", "labels": {}}}, "layer IDs"),
            (("profiles", sonsei, "layerPreview", "layers", "1", "labels"), {"k56": " "}, "nonempty"),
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
                self.assertEqual((self.output / "assets/keymaps/sonsei-example.json").read_bytes(), old_map)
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
