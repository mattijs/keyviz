# 10 — Package and dependency evaluation

This is a selection plan, not a fixed lockfile. Versions below are observed
source-manifest versions only where stated; verify registry, security advisories,
current licenses, compatibility and bundle size before installing. Keep MIT
Keyviz distribution independent of copyleft application code. Record decision
and exact pin in an ADR after each spike.

## Runtime candidates

| Need | Candidates and references | Proposed decision |
| --- | --- | --- |
| KLE parser | [@ijprest/kle-serial](https://github.com/ijprest/kle-serial) (MIT; source 0.15.1); [adamws/kle-serial2](https://github.com/adamws/kle-serial2) (MIT; source 0.19.0) | Retain S01 evidence for M5. Evaluate internal VIA/Vial decoding before any adoption. |
| Strict JSON parsing | native JSON.parse, [JSON5](https://github.com/json5/json5) (MIT) | Strict JSON only for 0.1. Raw editor syntax requires separate review at M8+. |
| Native schema validation | [Zod](https://github.com/colinhacks/zod) (MIT), [Ajv](https://github.com/ajv-validator/ajv) (MIT), manual TS + JSON Schema | Prefer schema-first Ajv standalone/generated validator or Zod with schema generation. Compare before committing. Preserve JSON paths, avoid eval/CSP issues. |
| Polygon union | [polygon-clipping](https://github.com/mfogel/polygon-clipping) (MIT), local orthogonal union algorithm | Use narrow in-house rect-union if robust; spike polygon-clipping as KLE NG already uses it. |
| Affine transforms | local six-value matrix functions; [transformation-matrix](https://github.com/chrvadala/transformation-matrix) | Local small tested pure module; dependency only if more advanced operations arise. DOMMatrix only at browser boundary. |
| DOM SVG | native createElementNS; [SVG.js](https://github.com/svgdotjs/svg.js) (MIT), D3 selection | Native; few hundred nodes, no need for scene framework or charting package. |
| HTML | createElement, CSS, CustomEvent | Native; no React/Vue/Alpine dependency. Host frameworks can consume the library. |
| Canvas | native 2D APIs, [Konva](https://github.com/konvajs/konva) (MIT), [Fabric.js](https://github.com/fabricjs/fabric.js) (MIT) | Native 2D; shared picking and state are already core responsibilities. Re-evaluate for complex editing, not v1. |
| SVG export | XML escaping/serialization; [canvg](https://github.com/canvg/canvg) (MIT) for optional rasterization | Own safe vector serialization; Canvas is independent; do not require SVG rasterizer. |
| HTML screenshot | [html-to-image](https://github.com/bubkoo/html-to-image) (MIT), [html2canvas](https://github.com/niklasvh/html2canvas) (MIT) | Optional later if exact HTML appearance requested; foreignObject, fonts, browser support, CORS issues. Do not make these raster backend. |
| Download | browser Blob, URL.createObjectURL, anchor download; [FileSaver.js](https://github.com/eligrey/FileSaver.js) | Native, only add convenience if required by supported browsers. |
| YAML/Devicetree | [yaml](https://github.com/eemeli/yaml) (ISC) and ZMK parser research | Deferred; no permissive unsafe custom YAML tags or execution. |
| State | immutable object snapshots, subscriptions | Native; no state manager. |

These license labels are screening information, not legal clearance; check the
exact package tarball, direct/transitive licenses and source notices. Do not
include GPL VIA Reader, VIA app or firmware code in runtime distribution by
default; consult format documentation and independently implement required
behavior. Some board definitions/fonts/assets have distinct restrictions.

## Build and test tooling

- Strict TypeScript with exact optional fields and ES2022 output.
  [fnm](https://fnm.vercel.app/) and CI read the same Node LTS pin from
  `.node-version`. Keep the reference npm version in `packageManager`.
  Use minimum versions in `engines` and commit the matching npm lockfile.
  See [local setup](../19-development.md).
- [Vite](https://vite.dev/) for development playground and potentially library
  build; tsc for declarations/type checks; compare tsc-only unbundled ESM with
  Vite library mode for clean subpath exports. Bundle only what entry needs.
- [Vitest](https://vitest.dev/) for pure model/geometry/adapter tests; Node
  environment default, real Playwright browser for actual rendering.
- [Playwright](https://playwright.dev/) for Chromium, Firefox, WebKit browser
  geometry, events, screenshots, export. Use per-browser golden screenshots.
- [fast-check](https://github.com/dubzzz/fast-check) (optional) for generated
  affine/inverse/bounds tests; seed reproducibly and cap runs.
- [axe-core](https://github.com/dequelabs/axe-core) for accessibility checks
  (dev only; confirm license/terms), plus manual keyboard/screen reader checks.
- [Oxlint](https://oxc.rs/docs/guide/usage/linter) and
  [Oxfmt](https://oxc.rs/docs/guide/usage/formatter) provide development-only
  lint and format checks. CI also runs typecheck, unit, build and browser checks.
- Local [private package check](../11-testing.md#private-package-check) and
  npm pack inspection. Optionally inspect bundles for unintended framework,
  fixture or all-renderers dependency leakage.

## Timeboxed spikes (M0, M2, M5 and M6)

The candidate table above records the initial hypotheses. See the M0
results for [KLE](s01-kle.md), [geometry reuse](s02-geometry.md) and
[validation](s03-validation.md). [Replay the experiments](trials/README.md)
in a temporary directory.

Keep experiments in short-lived branches or research fixtures, not public API.

### S01 — KLE parser bake-off (0.5–1 day)
1. Fetch/pin original and fork; capture installability, dependency and license
   reports, ESM import under browser build, declaration ergonomics.
2. Run same cases: metadata, inherited colors/sizes, alignment and all 12
   legend slots, secondary geometry, rotation groups, fractional/negative
   offsets, stepped/decal/ghost/nub, malformed input and prototype edge cases.
3. Map output to native fixture and compare geometry/legend goldens. Measure
   compressed bundle delta and whether package mutates caller data.
4. Retain the comparison. Revisit the candidates at M5 for embedded
   geometry and metadata slots under [ADR-0024](../adr/0024-kle-parser.md).
   No parser selection is required to complete S01.

### S02 — Geometry and multi-renderer extraction (1 day)
1. Review exact paths in [project research](09-projects.md) and pin revisions.
   KLE NG export interface + union, Keymap Layout Tools rotation/polygon
   helpers, KLE NG Canvas key/label/bounds/hit pipeline.
2. Build tiny native scene with negative rotated keys, circle, concave ISO shape.
   Render using minimal owned SVG/HTML code; attempt isolated extraction of
   relevant upstream components behind same scene interface (not whole app).
3. Compare lines/dependencies, tests, geometric accuracy, imports, license
   provenance, accessible interaction and security.
4. Prefer implementation with less app coupling, fewer geometry assumptions and
   passing fixtures; if extraction needs framework/cache/markup machinery stop.
   Outcome: explicit reuse decision for each component; no copied code unless
   source and notice documented.

### S03 — Runtime validation (0.5 day)
Compare Ajv precompiled/standalone validator, Zod schema generation and small
manual native parser. Check strict unknown-field policy, discriminated shape
union, finite numbers, JSON Pointer diagnostics, schema sync, browser CSP,
size. Need cross-reference semantic validator regardless of package. Pick
one source of truth for schema, no two drifting handwritten representations.

### S04 — Shape union (M2, 0.5 day)
See the [trial results and replay](s04-shape-union.md).
Compare orthogonal edge tracing against polygon-clipping for 1–32 rectangles. Test ISO L,
stepped, touching, overlap, disconnected and malformed shapes at fractional
coordinates, including invalid rings rejected by M1. Confirm winding, no interior seams and stable point membership.
Select minimal reliable solution and benchmark 200 elements.

### S05 — VIA/Vial packed choices (M5, 1–2 days)
Read official format and compare KLE NG collapse implementation and layout
studio reference. Audit algorithm provenance including kbplacer. Create
synthetic packed ANSI/ISO, split backspace, toggles, WKL decal, multi-choice
bottom row, encoder cases; compare expected collapsed placement. Unsupported
ambiguous cases fail diagnostic, never guess. Verify matrix indexing, separate
encoder addresses. Do not use GPL VIA reader in Keyviz bundle.

### S06 — Export fidelity and mobile (M6, 0.5–1 day)
Draw one scene in all three backends; compare dimensions, alpha and text fit;
test SVG serialization independent of CSS, Canvas DPR and WebKit memory cap.
Evaluate optional image asset painter separately with local original asset.
Reject DOM screenshot library unless exact HTML image fidelity becomes a
specific consumer requirement.

### S07 — Headless raster feasibility

Run at the start of M6 before finalizing the painter interface. Use the
[paired example](../examples/expectations.json) and a pinned local font.
Run a real browser detached target and one disposable Node Canvas-compatible
target through the same painter. No DOM shim, browser process or browser
globals in the Node case. Render self-contained SVG in bare Node too.

Record versions, license, platform and binary requirements, install size,
font setup, context differences, any unsupported methods and cleanup on
failure. Decode both PNGs independently. Check 636 × 456 at 120 px/u,
transparent corners, known outline samples, text presence and marker export.
Check fallback metrics with the font unavailable. Compare geometry across
targets and record text differences. Exercise a rejected allocation before
opening any surface. Record evidence even on failure. If a candidate fails,
isolate platform assumptions and try another viable target or document the
remaining blocker for review before freezing the interface. Keep trial
dependencies outside the runtime and do not claim production Node support.

## Dependency adoption checklist

- [ ] Exact version/commit, reproducible install, lockfile and license verified.
- [ ] Runtime dependency actually needed and isolated to narrow import.
- [ ] Browser/Node ESM and TypeScript declaration smoke test passes.
- [ ] Bundle delta and transitive dependencies measured; known vulnerabilities
  reviewed with remediation or explicitly documented exceptions.
- [ ] Fixture tests prove correctness for requirements, especially corner cases.
- [ ] No unexpected network access, scripts, globals, markup parsing or eval in
  browser runtime; CSP-compatible path if possible.
- [ ] Third-party copied code includes original notice, upstream file/revision
  and modifications in THIRD_PARTY_NOTICES; assets/data rights tracked separately.
- [ ] Maintainability, release cadence and escape hatch documented.

Target budget (provisional): core + one renderer under 40 KiB gzip JS excluding
parser and font. Measure VIA/Vial decoding separately. No large graphics or UI
framework in essentials. Measure actual packed bundles in M7 before declaring
budget met; adjust only with documented rationale.
