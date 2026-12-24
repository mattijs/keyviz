"""Validate the journal's editable data and offline references."""

import json
import re
from pathlib import PurePosixPath
from urllib.parse import urlsplit


FIXTURES = PurePosixPath("tests/fixtures/keyboards")
BOARD_ID = r"[a-z0-9]+(?:-[a-z0-9]+)*"
SOURCE_ID = r"[A-Za-z0-9][A-Za-z0-9-]*"
SPEC_LABELS = {
    "formFactor": "Form factor",
    "caseMaterial": "Case material",
    "finish": "Finish",
    "mount": "Mount",
    "pcb": "PCB",
    "pcbType": "PCB type",
    "plate": "Plate",
    "switches": "Switches",
    "switchType": "Switch type",
    "keycaps": "Keycaps",
    "stabilizers": "Stabilizers",
    "extras": "Other details",
}
OWNER_LABELS = {
    "model": "Model",
    "keycaps": "Keycaps",
    "color": "Case color",
    "testRequirement": "Requested feature",
    "note": "Owner note",
}
PALETTE_FIELDS = (
    "case", "alpha", "alphaLegend", "modifier", "modifierLegend", "accent", "accentLegend",
)
GEOMETRY_LABELS = {
    "existing-reference": "Reference available",
    "source-staged-import-pending": "Sources staged · import pending",
    "compatible-pcb-reference": "Compatible PCB reference",
    "approximate-existing-reference": "Approximate reference available",
}


def require(condition, path, message):
    if not condition:
        raise ValueError(f"{path}: {message}")


def object_fields(value, path, required, optional=()):
    require(isinstance(value, dict), path, "Expected an object.")
    missing = set(required) - value.keys()
    require(not missing, path, f"Missing fields: {', '.join(sorted(missing))}.")
    unknown = value.keys() - set(required) - set(optional)
    require(not unknown, path, f"Unknown fields: {', '.join(sorted(unknown))}.")


def text(value, path):
    require(isinstance(value, str) and value.strip(), path, "Expected a nonempty string.")


def pattern(value, regex, path, message):
    require(isinstance(value, str) and re.fullmatch(regex, value), path, message)


def text_list(value, path):
    require(isinstance(value, list) and value, path, "Expected a nonempty list.")
    for index, item in enumerate(value):
        text(item, f"{path}/{index}")
    require(len(set(value)) == len(value), path, "List entries must be unique.")


def source_url(value, path):
    text(value, path)
    require(not re.search(r"[\x00-\x20\x7f\\]", value), path, "Use an absolute HTTPS source URL.")
    url = urlsplit(value)
    domain = r"[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+"
    require(url.scheme == "https" and re.fullmatch(domain, url.netloc), path,
            "Use an absolute HTTPS source URL.")


def local_json(value, base, path):
    pattern(value, r"[A-Za-z0-9_.\-/]+\.json", path, "Use a relative JSON file path.")
    pieces = value.split("/")
    require(not any(piece in ("", ".", "..") for piece in pieces), path,
            "Use a relative JSON file path without traversal.")
    target = base.joinpath(*pieces).resolve()
    require(target.is_relative_to(base.resolve()) and target.is_file(), path,
            f"Missing or unsafe JSON file {value!r}.")


def load_json(path):
    def unique_fields(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result, path, f"Duplicate field {key!r}.")
            result[key] = value
        return result

    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_fields)


def check_layer_preview(preview, path):
    object_fields(preview, path, ("caption", "layers"))
    text(preview["caption"], f"{path}/caption")
    layers = preview["layers"]
    require(isinstance(layers, dict) and layers, f"{path}/layers", "Expected named layers.")
    for layer_id, layer in layers.items():
        layer_path = f"{path}/layers/{layer_id}"
        pattern(layer_id, r"0|[1-9][0-9]*", layer_path, "Use a numeric layer ID.")
        object_fields(layer, layer_path, ("name", "labels"))
        text(layer["name"], f"{layer_path}/name")
        require(isinstance(layer["labels"], dict), f"{layer_path}/labels", "Expected label assignments.")
        for key, label in layer["labels"].items():
            pattern(key, r"k[0-9]+", f"{layer_path}/labels/{key}", "Use a key ID.")
            require(isinstance(label, str), f"{layer_path}/labels/{key}", "Expected a string label.")


def check_geometry(profile, path, root, cases, staged_sources):
    geometry = profile["geometry"]
    require(isinstance(geometry, dict), path, "Expected a geometry reference.")
    status = geometry.get("status")
    require(isinstance(status, str) and status in GEOMETRY_LABELS, f"{path}/status",
            "Unknown geometry status.")
    if status == "source-staged-import-pending":
        fields = ("qmkSourceId", "viaSourceId", "qmkLayout", "expectedRecords")
        object_fields(geometry, path, ("status", "notes", *fields))
        for field in ("qmkSourceId", "viaSourceId"):
            source_id = geometry[field]
            text(source_id, f"{path}/{field}")
            require(source_id in profile["sourceIds"] and source_id in staged_sources,
                    f"{path}/{field}", "Expected a linked, staged source.")
        qmk = staged_sources[geometry["qmkSourceId"]]["reference"]
        via = staged_sources[geometry["viaSourceId"]]["reference"]
        records = geometry["expectedRecords"]
        require(type(records) is int and records > 0 and records == qmk.get("records"),
                f"{path}/expectedRecords", "Count must match the staged QMK reference.")
        qmk_layout = geometry["qmkLayout"]
        require(isinstance(qmk_layout, str) and qmk_layout == qmk.get("qmkLayout"),
                f"{path}/qmkLayout", "Layout must match the staged QMK reference.")
        require("rows" in via, f"{path}/viaSourceId", "Expected a staged VIA definition.")
    else:
        object_fields(geometry, path, ("status", "notes", "fixtureCase", "input"),
                      ("keymap", "qmkLayout", "viaChoicesFromCase"))
        case_id = geometry["fixtureCase"]
        text(case_id, f"{path}/fixtureCase")
        require(case_id in cases, f"{path}/fixtureCase", "Unknown fixture case.")
        case = cases[case_id]
        inputs = {str(FIXTURES / case["folder"] / file) for file in case["files"]}
        for field in ("input", "keymap"):
            if field in geometry:
                local_json(geometry[field], root, f"{path}/{field}")
                require(geometry[field] in inputs, f"{path}/{field}", "File does not belong to this fixture case.")
        if "qmkLayout" in geometry:
            layout_id = geometry["qmkLayout"]
            text(layout_id, f"{path}/qmkLayout")
            require(layout_id == case.get("qmkLayout"), f"{path}/qmkLayout",
                    "Layout must match the fixture case.")
        if "viaChoicesFromCase" in geometry:
            require(geometry["viaChoicesFromCase"] is True and "viaChoices" in case,
                    f"{path}/viaChoicesFromCase", "Expected a fixture case with VIA choices.")
    text(geometry["notes"], f"{path}/notes")


def validate_catalog(data, root):
    object_fields(data, "boards", ("description", "version", "profiles", "referenceFixtureCases", "sources"))
    require(type(data["version"]) is int and data["version"] == 1, "boards/version",
            "Use catalog version 1.")
    text(data["description"], "boards/description")

    fixture_root = root / FIXTURES
    cases = {case["id"]: case for case in load_json(fixture_root / "cases.json")["cases"]}
    case_ids = data["referenceFixtureCases"]
    text_list(case_ids, "boards/referenceFixtureCases")
    require(set(case_ids) == cases.keys(), "boards/referenceFixtureCases",
            "List each pinned fixture case once.")

    sources = data["sources"]
    require(isinstance(sources, dict) and sources, "boards/sources", "Expected source records.")
    for source_id, source in sources.items():
        path = f"boards/sources/{source_id}"
        pattern(source_id, SOURCE_ID, path, "Use a source ID.")
        object_fields(source, path, ("title", "url"), ("blobSha",))
        text(source["title"], f"{path}/title")
        source_url(source["url"], f"{path}/url")
        if "blobSha" in source:
            pattern(source["blobSha"], r"[a-f0-9]{40}", f"{path}/blobSha", "Use a Git blob ID.")

    catalog_root = fixture_root / "catalog"
    staged_sources = {source["sourceId"]: source for source in load_json(catalog_root / "sources.json")}
    for source_id, staged in staged_sources.items():
        path = f"boards/sources/{source_id}"
        local_json(staged["file"], catalog_root, f"{path}/file")
        source = sources.get(source_id)
        require(source and source["url"] == staged["sourceUrl"] and source.get("blobSha") == staged["blobSha"],
                path, "URL and blob ID must match the staged source.")

    profiles = data["profiles"]
    require(isinstance(profiles, list) and profiles, "boards/profiles", "Expected build profiles.")
    ids = set()
    fields = ("id", "name", "maker", "ownerProvided", "spec", "geometry", "theme",
              "introDraft", "uniqueDraft", "confirm", "sourceIds")
    for index, profile in enumerate(profiles):
        path = f"boards/profiles/{index}"
        object_fields(profile, path, fields, ("layerPreview",))
        board_id = profile["id"]
        pattern(board_id, BOARD_ID, f"{path}/id", "Use a lowercase, hyphenated board ID.")
        require(board_id not in ids, f"{path}/id", "Duplicate board ID.")
        ids.add(board_id)
        for field in ("name", "maker", "introDraft", "uniqueDraft"):
            text(profile[field], f"{path}/{field}")
        text_list(profile["confirm"], f"{path}/confirm")
        text_list(profile["sourceIds"], f"{path}/sourceIds")
        require(set(profile["sourceIds"]) <= sources.keys(), f"{path}/sourceIds", "Unknown source ID.")
        object_fields(profile["ownerProvided"], f"{path}/ownerProvided", ("model",), OWNER_LABELS)
        object_fields(profile["spec"], f"{path}/spec", SPEC_LABELS)
        for group in ("ownerProvided", "spec"):
            for field, value in profile[group].items():
                text(value, f"{path}/{group}/{field}")
        object_fields(profile["theme"], f"{path}/theme", PALETTE_FIELDS, ("encoder", "blocker"))
        for role, color in profile["theme"].items():
            pattern(color, r"#[a-fA-F0-9]{6}", f"{path}/theme/{role}", "Use a six-digit hex color.")
        if "layerPreview" in profile:
            check_layer_preview(profile["layerPreview"], f"{path}/layerPreview")
        check_geometry(profile, f"{path}/geometry", root, cases, staged_sources)
