"""Build the offline keyboard journal with the Python standard library."""

from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

from catalog import GEOMETRY_LABELS, OWNER_LABELS, SPEC_LABELS, load_json, validate_catalog
from palette import palette


SITE = Path(__file__).resolve().parent


def page(title, body, prefix, navigation):
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{escape(title)} · Keyboard journal</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="{prefix}style.css">
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="{prefix}index.html">Keyboard journal</a>
      {navigation}
    </div>
  </header>
  <main class="wrap" id="main" tabindex="-1">
    {body}
  </main>
  <footer class="site-footer"><div class="wrap">Personal keyboard collection</div></footer>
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
    return f'''<li class="build-card">
      <div class="palette-paper">{palette(profile["theme"])}</div>
      <div class="card-copy">
        <p class="eyebrow">{escape(profile["maker"])}</p>
        <h3><a href="{escape(url)}">{escape(profile["name"])}</a></h3>
        <p class="card-caption"><small>{caption}</small>{escape(owner_caps or profile["spec"]["keycaps"])}</p>
      </div>
    </li>'''


def index_page(data):
    profiles = data["profiles"]
    featured = next((profile for profile in profiles if profile["id"] == "fjell"), profiles[0])
    feature_url = escape(f'boards/{featured["id"]}.html')
    feature_facts = [featured["ownerProvided"][field]
                     for field in ("color", "keycaps") if field in featured["ownerProvided"]]
    feature_caption = " · ".join(feature_facts) or featured["maker"]
    other_profiles = "\n".join(build_card(profile) for profile in profiles if profile is not featured)
    reference_cases = "\n".join(f"<li>{escape(case)}</li>" for case in data["referenceFixtureCases"])
    nav = '''<nav aria-label="Collection"><a href="#builds">Browse builds</a>
        <a href="#references">Layout references</a></nav>'''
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
          <p>{escape(feature_caption)}</p>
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
      <h2 id="references-title">Layout references</h2>
      <p>These fixture cases support later layout comparisons. They are separate from the personal build profiles.</p>
      <ul class="reference-list">{reference_cases}</ul>
    </section>'''
    return page("Collection", body, "", nav)


def layout_placeholder(profile):
    geometry = profile["geometry"]
    label = GEOMETRY_LABELS[geometry["status"]]
    if "fixtureCase" in geometry:
        reference = f'<p class="reference-detail">Fixture case <code>{escape(geometry["fixtureCase"])}</code></p>'
    else:
        reference = (f'<p class="reference-detail">QMK layout <code>{escape(geometry["qmkLayout"])}</code>'
                     f' · {geometry["expectedRecords"]} switch records in the staged definition</p>')
    preview = ""
    if "layerPreview" in profile:
        preview = f'''<p>Planned read-only layer preview.</p>
        <p>{escape(profile["layerPreview"]["caption"])}</p>'''
    return f'''<section class="layout-status" id="layout-placeholder" aria-labelledby="layout-title">
      <div>
        <p class="eyebrow">Diagram pending</p>
        <h2 id="layout-title">Layout reference</h2>
        <p class="status-label">{escape(label)}</p>
      </div>
      <div>
        <p>{escape(geometry["notes"])}</p>
        {reference}
        {preview}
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
    nav = '<nav aria-label="Collection"><a href="../index.html#builds">← All builds</a></nav>'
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
      <div class="board-notes">
        <section class="story" aria-labelledby="story-title">
          <h2 id="story-title">Draft build notes</h2>
          <p class="lead">{escape(profile["introDraft"])}</p>
          <h3>Draft for a future diagram</h3>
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
      {layout_placeholder(profile)}
      <section class="board-sources" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources</h2>
        <ul>{links}</ul>
      </section>
    </article>
    <nav class="adjacent-builds" aria-label="Related builds">
      {adjacent_build(previous, "Previous build")}
      {adjacent_build(following, "Next build")}
    </nav>'''
    return page(profile["name"], body, "../", nav)


def build(site=SITE, root=SITE.parent):
    data = load_json(site / "boards.json")
    validate_catalog(data, root)
    profiles = data["profiles"]
    pages = {"index.html": index_page(data), "style.css": (site / "style.css").read_text(encoding="utf-8")}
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
            path.write_text(contents, encoding="utf-8")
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
    except (OSError, ValueError, KeyError) as error:
        raise SystemExit(f"Catalog build failed: {error}") from None
    print(f"Staged {count} build profiles in site/public/.")
