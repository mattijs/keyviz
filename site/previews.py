"""Reviewed catalog inputs and site-only preparation for the Sonsei example."""

import json

from catalog import FIXTURES, load_json, require


# Profile edits must not silently stage a different file under a reviewed citation.
WT60_ANSI = {
    "case": "wt60-ansi", "name": "WT60-D ANSI", "backend": "svg",
    "input": "wt60-d/qmk-keyboard.json", "source": "wt60-d/qmk-keyboard.json",
    "qmkLayout": "LAYOUT_60_ansi", "records": 61,
    "caption": "Compatible WT60-D ANSI reference · QMK LAYOUT_60_ansi · 61 switches",
    "description": "A 15 × 5u ANSI layout for a compatible PCB. This example does not establish the installed PCB, plate or layout.",
}
PREVIEWS = {
    "zoom65": {
        "case": "zoom65-standard", "name": "Zoom65 Standard", "backend": "svg",
        "input": "zoom65/native-knob.json", "source": "zoom65/qmk-keyboard.json",
        "caption": "Standard reference · Symbolic knob",
        "description": "The round top-right knob and the gap beside the arrow cluster belong to this Standard reference. The knob’s diameter is illustrative; this is not a claim about the installed PCB or a match for the older VIA definition.",
    },
    "prophet": {
        "case": "prophet-wkl", "name": "Prophet WKL", "backend": "html",
        "input": "prophet/native-wkl-reference.json", "source": "prophet/via-v3.json",
        "caption": "Native WKL reference · Owner variant unconfirmed",
        "description": "The winkeyless (WKL) bottom row puts two solid blockers around a 7u spacebar. This is a single native reconstruction with 58 switches; the blockers are not keys. No VIA choices or factory bindings are loaded.",
    },
    "sonsei": {
        "case": "dygma-sonsei", "name": "Dygma Sonsei", "backend": "svg",
        "input": "sonsei/native-approximate.json", "source": "sonsei/source-geometry.ts",
        "description": "What changes under your thumbs when you switch layers? Start with Enter on the inner right thumb, then try Navigation. The assignments are illustrative, not the owner’s settings or the factory layout.",
    },
    "fjell": WT60_ANSI,
    "salvation": WT60_ANSI,
    "klippe-t": {
        "case": "wt60-iso", "name": "WT60-D ISO", "backend": "svg",
        "source": "wt60-d/via-v3.json",
        "caption": "Native ISO reference · Composite Enter · 62 switches",
        "description": "The P4.1 native example includes the upper lip of the L-shaped Enter. QMK describes only its tall rectangle; this page does not import VIA. The owner’s actual PCB, plate and layout are unconfirmed.",
    },
    "hmkb75": {
        "case": "eon75", "name": "Eon75 ANSI", "backend": "svg",
        "input": "catalog/eon75-qmk.json", "sourceId": "qmk-eon75",
        "qmkLayout": "LAYOUT_ansi", "records": 83,
        "caption": "Eon75 PCB reference · QMK LAYOUT_ansi · 83 switches",
        "description": "The pinned Evyd13 ANSI reference has no key legends. No switch locations, legends or case variant are inferred for the owner’s HMKB 75.",
    },
    "jules": {
        "case": "wt65-f", "name": "WT65-F fixed ANSI", "backend": "svg",
        "input": "catalog/wt65-f-qmk.json", "sourceId": "qmk-wt65-f",
        "qmkLayout": "LAYOUT_65_ansi_blocker", "records": 67,
        "caption": "Fixed WT65-F PCB reference · QMK LAYOUT_65_ansi_blocker · 67 switches",
        "description": "This is the fixed wilba.tech WT65-F reference, not the variable WT65-FX. The owner’s PCB and plate are unconfirmed.",
    },
}
REFERENCES = {preview["case"]: preview for preview in PREVIEWS.values()}
COMPARE_BOARDS = ("fjell", "klippe-t", "salvation")
JULES_EXAMPLE_PATH = "assets/keymaps/jules-example.json"
SONSEI_RAW = "sonsei/native-keymap-synthetic.json"
SONSEI_EXAMPLE_PATH = "assets/keymaps/sonsei-example.json"
SONSEI_RAW_PATH = "assets/keymaps/sonsei-raw.json"

CASE_NAMES = {
    **{case: preview["name"] for case, preview in REFERENCES.items()},
    "planck-rev6": "Planck rev6",
    "lily58": "Lily58", "adafruit-macropad": "Adafruit MacroPad RP2040",
}


def layout_path(preview):
    return f'assets/layouts/{preview["case"]}.json'


def position(address):
    if (isinstance(address, dict) and set(address) == {"kind", "layout", "index"}
            and address["kind"] == "position" and isinstance(address["layout"], str)
            and type(address["index"]) is int):
        return (address["layout"], address["index"])
    return None


def named_sonsei_map(layout, raw, preview):
    """Join the original bindings to names by position address, not LED or array order."""
    path = "Sonsei example map"
    physical = next(item for item in layout["layouts"] if item["id"] == layout["defaultLayout"])
    addresses = {position(key.get("address")): key["id"] for key in physical["elements"]}
    keys = set(addresses.values())
    require(len(physical["elements"]) == len(keys) == len(addresses) == 56 and None not in addresses
            and all(key["kind"] == "key" for key in physical["elements"]),
            path, "Expected 56 unique physical key positions.")
    layers = raw["layers"]
    layer_ids = {str(i) for i in range(10)}
    require(raw["layoutId"] == layout["id"], path, "Map must target the reviewed layout.")
    require(len(layers) == 10 and {layer["id"] for layer in layers} == layer_ids == set(preview["layers"]),
            path, "Expected ten matching string layer IDs (0–9).")
    base = preview["layers"]["0"]["labels"]
    require(base.keys() == keys, path, "Base labels must name all 56 physical keys exactly.")
    named = []
    for layer in layers:
        layer_id = layer["id"]
        entry = preview["layers"][layer_id]
        require(entry["labels"].keys() <= keys, path, f"Layer {layer_id} labels an unknown key.")
        labels = {**base, **entry["labels"]}
        bindings = []
        seen = set()
        for binding in layer["bindings"]:
            address = position(binding["target"])
            require(address in addresses, path, f"Layer {layer_id} has an unknown position target.")
            require(address not in seen, path, f"Layer {layer_id} must have unique targets.")
            seen.add(address)
            bindings.append({**binding, "legends": [{"text": labels[addresses[address]], "anchor": "center"}]})
        require(len(seen) == 56, path, f"Layer {layer_id} must name all 56 targets.")
        named.append({**layer, "name": f'{layer_id} · {entry["name"]}', "bindings": bindings})
    return {**raw, "layers": named}


def preview_assets(profiles, root, site):
    fixtures = root / FIXTURES
    records = {item["file"]: item for item in load_json(fixtures / "sources.json")}
    catalog_sources = {item["sourceId"]: item for item in load_json(fixtures / "catalog/sources.json")}
    for profile_id, preview in PREVIEWS.items():
        geometry = profiles[profile_id]["geometry"]
        case = preview["case"]
        if "sourceId" in preview:
            require(geometry.get("qmkSourceId") == preview["sourceId"]
                    and geometry.get("qmkLayout") == preview["qmkLayout"]
                    and geometry.get("expectedRecords") == preview["records"],
                    profile_id, "Expected the reviewed catalog QMK reference.")
        else:
            require(geometry.get("fixtureCase") == case
                    and geometry.get("input") == str(FIXTURES / preview.get("input", preview["source"]))
                    and geometry.get("qmkLayout") == preview.get("qmkLayout"),
                    profile_id, "Expected the reviewed fixture reference.")

    citations = {}
    assets = {}
    for case, preview in REFERENCES.items():
        if "sourceId" in preview:
            sources = [catalog_sources[preview["sourceId"]]]
            require(f'catalog/{sources[0]["file"]}' == preview["input"], case,
                    "Expected the reviewed catalog QMK input.")
        else:
            sources = [records[preview["source"]]]
            if case == "wt60-iso":
                sources.append(records[WT60_ANSI["source"]])
        citations[case] = sources
        if "input" in preview:
            assets[layout_path(preview)] = (fixtures / preview["input"]).read_bytes()
        for source in sources:
            license_path = fixtures / source["licenseFile"]
            assets[f"assets/notices/{license_path.name}"] = license_path.read_bytes()
    assets[JULES_EXAMPLE_PATH] = (site / "keymaps/jules-example.json").read_bytes()

    sonsei = profiles["sonsei"]
    require(sonsei["geometry"].get("keymap") == str(FIXTURES / SONSEI_RAW) and "layerPreview" in sonsei,
            "Sonsei", "Expected the reviewed raw map and catalog layer preview labels.")
    assets[SONSEI_RAW_PATH] = (fixtures / SONSEI_RAW).read_bytes()
    named = named_sonsei_map(load_json(fixtures / PREVIEWS["sonsei"]["input"]),
                             load_json(fixtures / SONSEI_RAW), sonsei["layerPreview"])
    assets[SONSEI_EXAMPLE_PATH] = json.dumps(named, ensure_ascii=False, indent=2) + "\n"
    return assets, citations
