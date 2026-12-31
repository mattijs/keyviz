"""Reviewed C1 inputs and site-only preparation for the Sonsei example."""

import json

from catalog import FIXTURES, load_json, require


# These three inputs have reviewed fixture provenance. A profile edit must not
# silently stage a different file under the same case citation and license.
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
}
SONSEI_RAW = "sonsei/native-keymap-synthetic.json"
SONSEI_EXAMPLE_PATH = "assets/keymaps/sonsei-example.json"
SONSEI_RAW_PATH = "assets/keymaps/sonsei-raw.json"

CASE_NAMES = {
    **{preview["case"]: preview["name"] for preview in PREVIEWS.values()},
    "wt60-ansi": "WT60-D ANSI", "wt60-iso": "WT60-D ISO", "planck-rev6": "Planck rev6",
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


def preview_assets(profiles, root):
    fixtures = root / FIXTURES
    records = {item["file"]: item for item in load_json(fixtures / "sources.json")}
    citations = {}
    assets = {}
    for profile_id, preview in PREVIEWS.items():
        profile = profiles[profile_id]
        geometry = profile["geometry"]
        require(geometry["fixtureCase"] == preview["case"] and geometry["input"] == str(FIXTURES / preview["input"]),
                profile_id, "Expected the reviewed native preview input.")
        assets[layout_path(preview)] = (fixtures / preview["input"]).read_bytes()
        source = citations[profile_id] = records[preview["source"]]
        license_path = fixtures / source["licenseFile"]
        assets[f"assets/notices/{license_path.name}"] = license_path.read_bytes()

    sonsei = profiles["sonsei"]
    require(sonsei["geometry"].get("keymap") == str(FIXTURES / SONSEI_RAW) and "layerPreview" in sonsei,
            "Sonsei", "Expected the reviewed raw map and catalog layer preview labels.")
    assets[SONSEI_RAW_PATH] = (fixtures / SONSEI_RAW).read_bytes()
    named = named_sonsei_map(load_json(fixtures / PREVIEWS["sonsei"]["input"]),
                             load_json(fixtures / SONSEI_RAW), sonsei["layerPreview"])
    assets[SONSEI_EXAMPLE_PATH] = json.dumps(named, ensure_ascii=False, indent=2) + "\n"
    return assets, citations
