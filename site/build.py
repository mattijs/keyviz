"""Build the offline keyboard journal with the Python standard library."""

import json
from html import escape
from pathlib import Path
from subprocess import CalledProcessError, run
from tempfile import TemporaryDirectory

from catalog import GEOMETRY_LABELS, OWNER_LABELS, SPEC_LABELS, load_json, validate_catalog
from palette import palette
from previews import (CASE_NAMES, COMPARE_BOARDS, JULES_EXAMPLE_PATH, PREVIEWS, REFERENCES,
                      SONSEI_EXAMPLE_PATH, SONSEI_RAW_PATH, layout_path, preview_assets)


SITE = Path(__file__).resolve().parent


def page(title, body, prefix="", *, preview=False, build_page=False):
    builds = "#builds" if not prefix and title == "Collection" else f"{prefix}index.html#builds"
    back = "← All builds" if build_page else "Builds"
    nav = f'''<nav aria-label="Collection">
        <a href="{builds}">{back}</a>
        <a href="{prefix}layouts/index.html">Layout references</a>
        <a href="{prefix}compare.html">Compare 60%</a>
        <a href="{prefix}embed.html">Embed recipe</a>
      </nav>'''
    resources = ""
    scripts = ""
    if preview:
        imports = {"keyviz/core": "core", "keyviz/adapters": "adapters", "keyviz/viewer": "viewer",
                   "keyviz/renderers/svg": "svg", "keyviz/renderers/html": "html",
                   "keyviz/adapters/qmk": "qmk"}
        assets = json.dumps({"imports": {k: f"{prefix or './'}lib/{v}.js" for k, v in imports.items()}})
        resources = f'''<link rel="stylesheet" href="{prefix}lib/html.css">
  <link rel="stylesheet" href="{prefix}lib/controls.css">
  <script type="importmap">{assets}</script>'''
        scripts = f'<script type="module" src="{prefix}js/preview.js"></script>'
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{escape(title)} · Keyboard journal</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="{prefix}style.css">
  {resources}
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="{prefix}index.html">Keyboard journal</a>
      {nav}
    </div>
  </header>
  <main class="wrap" id="main" tabindex="-1">
    {body}
  </main>
  <footer class="site-footer"><div class="wrap">Personal keyboard collection</div></footer>
  {scripts}
</body>
</html>
'''


def facts(labels, data):
    return "\n".join(
        f"<div><dt>{escape(labels[name])}</dt><dd>{escape(value)}</dd></div>"
        for name, value in data.items()
    )


def palette_study(profile):
    return f'''<figure class="palette-study">
      <div class="palette-paper">{palette(profile["theme"])}</div>
      <figcaption>Palette study · Approximate colors</figcaption>
    </figure>'''


def build_card(profile):
    url = f'boards/{profile["id"]}.html'
    owner_caps = profile["ownerProvided"].get("keycaps")
    caption = "Owner-provided keycaps" if owner_caps else "Draft keycaps"
    status = "Live layout preview" if profile["id"] in PREVIEWS else "Diagram pending"
    return f'''<li class="build-card">
      <div class="palette-paper">{palette(profile["theme"])}</div>
      <div class="card-copy">
        <p class="eyebrow">{escape(profile["maker"])}</p>
        <h3><a href="{escape(url)}">{escape(profile["name"])}</a></h3>
        <p class="card-caption"><small>{caption}</small>{escape(owner_caps or profile["spec"]["keycaps"])}</p>
        <p class="card-status">{status}</p>
      </div>
    </li>'''


def index_page(data):
    profiles = data["profiles"]
    featured = next(profile for profile in profiles if profile["id"] == "sonsei")
    feature_url = escape(f'boards/{featured["id"]}.html')
    feature_facts = [featured["ownerProvided"][field]
                     for field in ("color", "keycaps") if field in featured["ownerProvided"]]
    feature_caption = " · ".join(feature_facts) or featured["maker"]
    other_profiles = "\n".join(build_card(profile) for profile in profiles if profile is not featured)
    body = f'''<section class="collection-hero" aria-labelledby="page-title">
      <div class="hero-copy">
        <h1 id="page-title">Keyboard<br class="desktop-break"> collection</h1>
        <p class="lead">A journal of mechanical keyboard builds, from classic tray mounts to a low-profile split-columnar board.</p>
        <p>Each profile records the details supplied by the owner alongside draft component choices and layout references.</p>
      </div>
      <article class="feature" aria-labelledby="featured-title">
        <div class="feature-copy">
          <p class="eyebrow">Featured build</p>
          <h2 id="featured-title"><a href="{feature_url}">{escape(featured["name"])}</a></h2>
          <p>{escape(feature_caption)} · Read-only layer preview</p>
        </div>
        {palette_study(featured)}
      </article>
    </section>
    <section class="collection-section" id="builds" aria-labelledby="builds-title">
      <div class="section-heading">
        <h2 id="builds-title">Build profiles</h2>
        <p>Approximate palette studies accompany the draft build notes.</p>
      </div>
      <ul class="build-grid">{other_profiles}</ul>
    </section>
    <section class="references" id="references" aria-labelledby="references-title">
      <h2 id="references-title">The layout library</h2>
      <p>Eight fixtures, separate from the owner’s builds. Browse the live layout and format references or start with the plain HTML embed.</p>
      <p><a href="layouts/index.html">Browse fixture cases →</a></p>
    </section>'''
    return page("Collection", body)


def mode_choice():
    return '''<label>Color mode <select data-mode-choice>
        <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
      </select></label>'''


def preview_panel(preview, title, caption, description, *, palette_tokens=None, keymap=None,
                  options="", comparison_board=None):
    prefix = "" if comparison_board else "../"
    section_id = f"{comparison_board}-preview" if comparison_board else "layout-preview"
    frame_name = f"{title} keyboard diagram" if comparison_board else "Keyboard diagram"
    layout = prefix + layout_path(preview)
    map_attr = f' data-keymap="{prefix}{keymap}"' if keymap else ""
    qmk = (f' data-qmk-layout="{preview["qmkLayout"]}" data-records="{preview["records"]}"'
           if "qmkLayout" in preview else "")
    theme_attr = f' data-palette="{escape(json.dumps(palette_tokens))}"' if palette_tokens else ""
    sonsei = keymap == SONSEI_EXAMPLE_PATH
    chooser = '''<label>Drawing <select data-drawing>
          <option value="svg">SVG</option><option value="html">HTML</option>
        </select></label>''' if sonsei else ""
    settings = (f'<div class="preview-settings" data-mode-settings hidden>{chooser}{mode_choice()}</div>'
                if not comparison_board else "")
    custom_layers = ""
    if keymap == JULES_EXAMPLE_PATH:
        custom_layers = '''<p class="preview-help">Synthetic two-layer example, not factory firmware or the owner’s map. Try Q and W, which become Home and End on Navigation.</p>
      <div class="preview-settings layer-buttons" role="group" aria-label="Example layer" data-custom-layers hidden>
        <button type="button" data-base-reset>Reset to Base</button>
      </div>'''
    return f'''<section class="layout-preview{' sonsei-preview' if sonsei else ''}" id="{section_id}"
      aria-labelledby="{section_id}-title" data-preview="{preview["case"]}" data-layout="{layout}"
      data-backend="{preview["backend"]}"{qmk}{map_attr}{theme_attr}>
      <header class="preview-heading">
        <div>
          <p class="eyebrow">Layout study</p>
          <h2 id="{section_id}-title">{escape(title)}</h2>
        </div>
        {settings}
      </header>
      <p class="preview-description">{escape(description)}</p>
      {custom_layers}
      <figure class="preview-figure">
        <div class="preview-frame" data-frame role="region" aria-label="{escape(frame_name)}"
          aria-describedby="{section_id}-help" tabindex="0" hidden></div>
        <figcaption>{escape(caption)}</figcaption>
      </figure>
      <p data-notice role="status">The live diagram requires JavaScript and local layout files.</p>
      <p data-selection class="key-selection" role="status" hidden></p>
      <p id="{section_id}-help" class="preview-help" data-help hidden>Tab to a key and press Enter or Space to inspect it. Press Escape in the drawing to clear selection. On narrow screens, swipe the drawing or focus its frame and use ← and →.</p>
      {options}
    </section>'''


def board_preview(profile, preview):
    name = escape(preview["name"])
    reference = f'<p class="preview-link"><a href="../layouts/{preview["case"]}.html">Layout case: {name}</a></p>'
    caption = profile["layerPreview"]["caption"] if profile["id"] == "sonsei" else preview["caption"]
    extra = ""
    if profile["id"] == "zoom65":
        extra = '''<dl class="knob-actions" aria-label="Illustrative knob actions">
          <div><dt>Push</dt><dd>Mute</dd></div>
          <div><dt>Clockwise</dt><dd>Volume up</dd></div>
          <div><dt>Counterclockwise</dt><dd>Volume down</dd></div>
        </dl><p class="preview-help">Illustrative actions only. Activating the knob selects it; nothing changes on your device.</p>'''
    if profile["id"] not in ("zoom65", "prophet", "sonsei"):
        extra = f'<p class="preview-help">{escape(profile["geometry"]["notes"])}</p>'
    maps = {"sonsei": SONSEI_EXAMPLE_PATH, "jules": JULES_EXAMPLE_PATH}
    return preview_panel(preview, "Try the layout", caption, preview["description"],
                         palette_tokens=profile["theme"], keymap=maps.get(profile["id"]),
                         options=extra + reference)


def compare_page(profiles):
    panels = []
    for profile_id in COMPARE_BOARDS:
        profile = profiles[profile_id]
        preview = PREVIEWS[profile_id]
        name = escape(profile["name"])
        related = (f'<p class="preview-link"><a href="boards/{profile_id}.html">{name} build profile</a>'
                   f' · <a href="layouts/{preview["case"]}.html">Layout case: {escape(preview["name"])}</a></p>')
        panels.append(preview_panel(preview, profile["name"], preview["caption"], preview["description"],
                                    palette_tokens=profile["theme"], options=related, comparison_board=profile_id))
    body = f'''<header class="reading-hero">
      <p class="eyebrow">Layout comparison</p><h1>Three 60% studies</h1>
      <p class="lead">Fjell and Salvation share the same compatible WT60-D ANSI geometry in different catalog palettes. Klippe T illustrates native ISO instead. None verifies what is installed.</p>
      <p>Color mode applies to this page. Key selection and scrolling belong to each drawing.</p>
      <div class="preview-settings" data-mode-settings hidden>{mode_choice()}</div>
    </header>
    {"".join(panels)}'''
    return page("Compare 60% layouts", body, preview=True)


def layout_index(data):
    cards = []
    for case in data["referenceFixtureCases"]:
        name = escape(CASE_NAMES[case])
        preview = REFERENCES.get(case)
        heading = f'<a href="{case}.html">{name}</a>' if preview else name
        status = ("Live QMK reference" if "qmkLayout" in preview else "Live native reference") if preview else "Live reference pending"
        cards.append(f'''<li id="{case}">
          <p class="eyebrow">{status}</p><h2>{heading}</h2><code>{case}</code>
        </li>''')
    body = f'''<section class="reading-hero" aria-labelledby="layouts-title">
      <p class="eyebrow">Reference library</p><h1 id="layouts-title">Keyboard layouts</h1>
      <p class="lead">Eight fixture cases, separate from the personal builds, plus two catalog PCB references.</p>
    </section>
    <ul class="case-grid" aria-label="Fixture cases">{"".join(cards)}</ul>
    <section class="board-sources" aria-labelledby="format-title">
      <h2 id="format-title">Format reference</h2>
      <dl>
        <dt>Resolved QMK board JSON</dt>
        <dd>These examples explicitly select a named layout: <a href="wt60-ansi.html">WT60-D ANSI</a>, <a href="eon75.html">Eon75 ANSI</a> and <a href="wt65-f.html">fixed WT65-F ANSI</a>. QMK board definitions supply switch geometry, not a firmware keymap.</dd>
        <dt>Keyviz native JSON</dt>
        <dd><a href="wt60-iso.html">WT60-D ISO</a> uses a native rectangle union for Enter. The QMK Enter is only a tall rectangle. The native example does not convert or extend the QMK import.</dd>
        <dt>Not imported here</dt>
        <dd>VIA/Vial definitions and option choices, standalone KLE rows and firmware saves. A source link is not a claim of format support or of an installed PCB.</dd>
      </dl>
      <p><a href="../assets/notices/index.html">Layout provenance and licenses</a></p>
    </section>'''
    return page("Layout references", body, "../")


def reference_page(preview, citations, profiles):
    case = preview["case"]
    raw = case == "dygma-sonsei"
    qmk = "qmkLayout" in preview
    description = ("The original synthetic map uses numeric test tokens, not firmware codes, readable assignments or a device backup. The inner right thumb k56 reads 1056 on layer 0 and 1116 on layer 1."
                   if raw else preview["description"])
    caption = "Original synthetic map · Approximate thumb shapes" if raw else preview["caption"]
    title = "Raw synthetic layers" if raw else "Resolved QMK geometry" if qmk else "Native geometry"
    links = f'<li><a href="../{layout_path(preview)}">{"QMK board JSON" if qmk else "Native layout JSON"}</a></li>'
    if raw:
        links += f'<li><a href="../{SONSEI_RAW_PATH}">Raw synthetic map (JSON)</a></li>'
    if case == "wt60-iso":
        links += f'<li><a href="../{layout_path(REFERENCES["wt60-ansi"])}">QMK board JSON for comparison (includes LAYOUT_60_iso)</a></li>'
    links += "".join(f'<li><a href="{escape(source["sourceUrl"])}">Pinned {escape(source["repository"])} source</a></li>'
                     for source in citations)
    related = " · ".join(f'<a href="../boards/{board}.html">{escape("Sonsei" if raw else profiles[board]["name"])} build profile</a>'
                         for board, item in PREVIEWS.items() if item["case"] == case)
    label = "Catalog PCB reference" if case in ("eon75", "wt65-f") else "Fixture reference"
    body = f'''<article>
      <header class="reading-hero">
        <p class="eyebrow">{label} · {case}</p><h1>{escape(preview["name"])}</h1>
        <p class="lead">A reference case, not a record of the owner’s keyboard.</p>
        <p>{related}</p>
      </header>
      {preview_panel(preview, title, caption, description, keymap=SONSEI_RAW_PATH if raw else None)}
      <section class="board-sources" aria-labelledby="source-title">
        <h2 id="source-title">Inputs and attribution</h2>
        <ul>{links}
          <li><a href="../assets/notices/index.html">Fixture and library notices</a></li>
        </ul>
      </section>
    </article>'''
    return page(preview["name"], body, "../", preview=True)


def notices_page(citations):
    notices = []
    for case, sources in citations.items():
        preview = REFERENCES[case]
        if "qmkLayout" in preview:
            kind = "verbatim QMK board definition from"
        elif case == "wt60-iso":
            kind = "independent P4.1 native ISO reference; outline and matrix references from"
        else:
            kind = "derived native fixture from"
        links = []
        for source in sources:
            license_file = Path(source["licenseFile"]).name
            links.append(f'''<a href="{escape(source['sourceUrl'])}">{escape(source['repository'])} at {escape(source['revision'][:12])}</a>
          · <a href="{license_file}">{escape(source['license'])}</a>''')
        notices.append(f'<li>{escape(preview["name"])}: {kind} {"; ".join(links)}.</li>')
    body = f'''<section class="reading-hero">
      <p class="eyebrow">Attribution</p><h1>Source notices</h1>
      <p>Board definitions and derived layouts retain applicable upstream terms and are separate from the library. Sonsei’s numeric map is synthetic test data; the named map adds original catalog legends. Jules’s two-layer map is also original sample data. None is a device backup.</p>
      <ul>{"".join(notices)}
        <li><a href="../../lib/LICENSE">Keyviz’s MIT license</a></li>
        <li><a href="../../lib/AJV-LICENSE">Ajv license</a></li>
      </ul>
    </section>'''
    return page("Source notices", body, "../../")


def embed_page(source):
    body = f'''<section class="reading-hero">
      <p class="eyebrow">Plain HTML recipe</p><h1>A two-key embed</h1>
      <p class="lead">A small SVG keyboard for a blog or documentation page, without the journal’s CSS, helpers, or layout files.</p>
      <p><a href="embed-example.html">Open the standalone example →</a></p>
    </section>
    <section class="embed-recipe" aria-labelledby="copy-title">
      <h2 id="copy-title">Run it on its own</h2>
      <ol>
        <li>Save the page below as <code>example.html</code>.</li>
        <li>Put the staged <code>lib/</code> directory next to it, keeping its chunks and notices. If you move it, adjust the two paths in the import map.</li>
        <li>Serve the folder over local HTTP. Tab to Esc or Tab and use Enter or Space. The host reports the selected key.</li>
      </ol>
      <p><a href="embed-example.html" download="example.html">Download the exact HTML source</a></p>
      <pre tabindex="0"><code>{escape(source)}</code></pre>
    </section>'''
    return page("Embed recipe", body)


def layout_placeholder(profile):
    geometry = profile["geometry"]
    label = GEOMETRY_LABELS[geometry["status"]]
    if "fixtureCase" in geometry:
        case = geometry["fixtureCase"]
        reference = (f'<p class="reference-detail">Fixture case '
                     f'<a href="../layouts/index.html#{escape(case)}">{escape(CASE_NAMES[case])}</a></p>')
    else:
        reference = (f'<p class="reference-detail">QMK layout <code>{escape(geometry["qmkLayout"])}</code>'
                     f' · {geometry["expectedRecords"]} switch records in the staged definition</p>')
    return f'''<section class="layout-status" id="layout-placeholder" aria-labelledby="layout-title">
      <div>
        <p class="eyebrow">Diagram pending</p>
        <h2 id="layout-title">Layout reference</h2>
        <p class="status-label">{escape(label)}</p>
      </div>
      <div>
        <p>{escape(geometry["notes"])}</p>
        {reference}
      </div>
    </section>'''


def adjacent_build(profile, label):
    return (f'<a href="{escape(profile["id"])}.html"><span>{label}</span>'
            f'<strong>{escape(profile["name"])}</strong></a>')


def board_page(profile, previous, following, sources):
    name = escape(profile["name"])
    owner_facts = profile["ownerProvided"].copy()
    if owner_facts.get("note") == "Owner confirmed during fixture selection":
        owner_facts["note"] = "Ownership confirmed"
    checks = "\n".join(f"<li>{escape(item)}</li>" for item in profile["confirm"])
    links = "\n".join(
        f'<li><a href="{escape(sources[source_id]["url"])}">{escape(sources[source_id]["title"])}</a></li>'
        for source_id in profile["sourceIds"]
    )
    preview = PREVIEWS.get(profile["id"])
    geometry = board_preview(profile, preview) if preview else layout_placeholder(profile)
    body = f'''<article>
      <section class="board-hero" aria-labelledby="board-title">
        <div class="hero-copy">
          <p class="eyebrow">{escape(profile["maker"])}</p>
          <h1 id="board-title">{name}</h1>
          <section class="owner-facts" aria-labelledby="owner-title">
            <h2 id="owner-title">Owner-provided details</h2>
            <dl>{facts(OWNER_LABELS, owner_facts)}</dl>
          </section>
        </div>
        {palette_study(profile)}
      </section>
      {geometry if preview else ""}
      <div class="board-notes">
        <section class="story" aria-labelledby="story-title">
          <h2 id="story-title">Draft build notes</h2>
          <p class="lead">{escape(profile["introDraft"])}</p>
          <h3>What to look for · Draft</h3>
          <p>{escape(profile["uniqueDraft"])}</p>
          <section class="confirmation" aria-labelledby="confirmation-title">
            <h3 id="confirmation-title">Pending owner review</h3>
            <ul>{checks}</ul>
          </section>
        </section>
        <section class="spec-card" aria-labelledby="spec-title">
          <h2 id="spec-title">Draft specifications</h2>
          <dl>{facts(SPEC_LABELS, profile["spec"])}</dl>
        </section>
      </div>
      {geometry if not preview else ""}
      <section class="board-sources" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources</h2>
        <ul>{links}</ul>
      </section>
    </article>
    <nav class="adjacent-builds" aria-label="Related builds">
      {adjacent_build(previous, "Previous build")}
      {adjacent_build(following, "Next build")}
    </nav>'''
    return page(profile["name"], body, "../", preview=bool(preview), build_page=True)


def build(site=SITE, root=SITE.parent):
    data = load_json(site / "boards.json")
    validate_catalog(data, root)
    profiles = data["profiles"]
    by_id = {profile["id"]: profile for profile in profiles}
    assets, citations = preview_assets(by_id, root, site)
    embed = (site / "embed/example.html").read_text(encoding="utf-8")
    pages = {
        "index.html": index_page(data), "layouts/index.html": layout_index(data),
        "compare.html": compare_page(by_id),
        "embed.html": embed_page(embed), "embed-example.html": embed,
        "style.css": (site / "style.css").read_text(encoding="utf-8"),
        "js/preview.js": (site / "js/preview.js").read_text(encoding="utf-8"),
        "assets/notices/index.html": notices_page(citations),
        **assets,
    }
    for case, preview in REFERENCES.items():
        pages[f'layouts/{case}.html'] = reference_page(preview, citations[case], by_id)
    for index, profile in enumerate(profiles):
        previous = profiles[index - 1]
        following = profiles[(index + 1) % len(profiles)]
        pages[f'boards/{profile["id"]}.html'] = board_page(profile, previous, following, data["sources"])

    output = site / "public"
    if output.is_symlink() or (output.exists() and not output.is_dir()):
        raise ValueError(f"Expected a generated directory at {output}.")
    with TemporaryDirectory(prefix=".stage-", dir=site) as directory:
        stage = Path(directory) / "public"
        for name, contents in pages.items():
            path = stage / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(contents if isinstance(contents, bytes) else contents.encode("utf-8"))
        run(["node", root / "scripts/stage-site-package.mjs", stage], cwd=root, check=True)
        previous_output = Path(directory) / "previous"
        if output.exists():
            output.rename(previous_output)
        try:
            stage.rename(output)
        except OSError:
            if previous_output.exists() and not output.exists():
                previous_output.rename(output)
            raise
    return len(profiles)


if __name__ == "__main__":
    try:
        count = build()
    except (OSError, ValueError, KeyError, CalledProcessError) as error:
        raise SystemExit(f"Catalog build failed: {error}") from None
    print(f"Staged {count} build profiles in site/public/.")
