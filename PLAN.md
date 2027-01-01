# Keyviz implementation plan

**Current checkpoint** · M4 — resolved QMK board geometry and detection

**Status** · [M4 PR #11](https://github.com/mattijs/keyviz/pull/11) awaiting maintainer review. [C1](https://github.com/mattijs/keyviz/pull/10) approved and merged at `e2c22ed`; [main CI passed](https://github.com/mattijs/keyviz/actions/runs/53146307445). [M3d](https://github.com/mattijs/keyviz/pull/9) approved and merged at `ee4f69b`; [main CI passed](https://github.com/mattijs/keyviz/actions/runs/52996573879). [M3v](https://github.com/mattijs/keyviz/pull/8) approved and merged at `2e15055`; [main CI passed](https://github.com/mattijs/keyviz/actions/runs/52821324056). [M3c including M3b](https://github.com/mattijs/keyviz/pull/7) approved with ADRs 0029–0030 and merged at `52ca3cb`; [main CI passed](https://github.com/mattijs/keyviz/actions/runs/52604272508). [M3a](https://github.com/mattijs/keyviz/pull/6) approved and merged at `d7c74ec`. [M2](https://github.com/mattijs/keyviz/pull/5) approved and merged at `5467413`.

**Next checkpoint** · M5 after M4 approval and merge.

The [roadmap](docs/12-roadmap.md) defines scope, dependencies and technical
completion. This file records assignments, review status and handoffs.
Use the [maintainer checklist](docs/18-review-checkpoints.md) for hands-on
verification. Keep each result with the commit that was actually tested.

## Checkpoints

Work through each row in the listed order, one assignment at a time.
Group related changes in one checkpoint PR. The IDs link work to the
[early assignments](docs/12-roadmap.md#early-assignments) or the later
milestone checklists. E means Expo and C means catalog.

| Checkpoint | Assignments in this PR | What the maintainer decides | Status |
| --- | --- | --- | --- |
| M0a | P0.1–2 | Is the private package reproducible from a clean checkout? | Approved |
| M0 | M0b, M0c, M0d, M0e, E0 | Are fixtures, parser comparison, geometry reuse and schema choices justified? | Approved |
| M1 | M1a–M1f, E1, finish C0 | Do compact and native layouts agree, and do maps, layers and variants validate? | Approved |
| M2 | M2a–M2d, M2p, M2e–M2g, E2 | Do geometry, viewport math, highlights and pure state match independent examples? | Approved |
| M3a | P3.1–2 | Do unstyled SVG and HTML agree on geometry and picking? | Approved |
| M3c | M3b, M3c | Can built-in and external controls share configuration and selection while keeping interaction local? | Approved |
| M3v | P3.7 | Can we zoom, crop, isolate and highlight independently across views? | Approved |
| M3d | M3s, M3d, finish E3 | Do host and managed results agree, and are visual baselines ready? | Approved |
| C1 | First catalog pages, finish M3 | Does the Sonsei read-only preview feel familiar? Review Zoom65 and Prophet too. | Approved |
| M4 | P4.1–4, E4, C2 | Do QMK detection, named layouts and ISO differences match the sources? | Awaiting maintainer review |
| M5 | P5.1–5, E5, C3 | Are embedded VIA/Vial rows, choices, blockers and encoders correct? | Pending |
| M6 | P6.0–5, E6, C4 | Do real PNG and SVG files pass checks outside the viewer? Review the Node trial. | Pending |
| M7 | P7.1–4, E7, C5 | Can a clean consumer use the private package and reproduce the docs? | Pending |

After M0a, prepare E0 before adding user-facing features. C0 may start
during M0 and carry over to M1. Add each Expo example with its feature,
including throughout M3. M8+ stays in the [optional backlog](docs/12-roadmap.md#m8--optional-extensions-prioritized-independently)
until separately assigned. No checkpoint includes registry publication.

## How to resume

1. Check the latest branch, PR, commits and review comments against this
   file. An open checkpoint branch can be ahead of main. If a PR was
   merged after the last update, record its approval and merge in the next
   checkpoint. Never infer approval from a passing test.
2. Open one feature branch from current main per checkpoint. Open a draft
   PR with the first commit. Read [AGENTS.md](AGENTS.md), the relevant
   [accepted decisions](docs/adr/README.md) and task evidence before work.
3. The coordinator briefs Sol (GPT-6.2 Sol, high reasoning) on one bounded
   assignment. Sol implements, tests and reports failures and skipped checks.
   The coordinator reviews the diff independently, reruns affected checks
   and sends findings back for correction. Record evidence before taking
   another assignment. During an active session report meaningful progress.
4. After technical review, mark the PR ready and pause for the maintainer.
   Only the maintainer approves a checkpoint. Explicit approval is required
   before merging or advancing. Record review findings, fixes and retests.
   A scope change that conflicts with an accepted ADR needs a replacement ADR.

Use **Pending → In progress → Ready for technical review → Awaiting
maintainer review → Approved**. Use **Changes requested** for failed review
and return to In progress for fixes. Log a blocker and the next viable step
when a check cannot run. A checked roadmap task records technical completion
only. A maintainer can still request changes.

## M0a handoff

- **Scope** · P0.1–2, R10/R12. Follow ADRs 0006, 0012 and 0019.
- **Base** · [65beb73](https://github.com/mattijs/keyviz/commit/65beb7330f76f76b509ddd26a91f4c0198b8590901ad83bee591219b1ab6633e)
- **Implementation** · Sol (high) built the private scaffold and migrated linting and formatting. The coordinator added the fnm setup and pin checks, reviewed the diff and tested a clean checkout matching [2f1a81d](https://github.com/mattijs/keyviz/commit/2f1a81db791c77f3f33af245ebd71b713d4d1e918edb5197ed5a740a2035f892). No runtime dependencies or public API. Expo is inapplicable to this tooling change.
- **Review changes** · The maintainer requested [fnm](https://github.com/mattijs/keyviz/pull/2#discussion_r5023093467), [Oxlint](https://github.com/mattijs/keyviz/pull/2#discussion_r5023249422) and [Oxfmt](https://github.com/mattijs/keyviz/pull/2#discussion_r5023257425). The results below cover the revised setup.
- **Reproduce** · Follow the [development guide](docs/19-development.md). Run `npm run dev`, open `/` and choose **Check package privacy**. Expect **Keyviz is a private package.** Reload to reset.

| Independent check | Result |
| --- | --- |
| P0.1 · Environment | MIT, scaffold version `0.0.0`. A fresh fnm 1.39.0 installation selected Node 24.24.0 with npm 11.21.3. `npm ci` preserved the lockfile. The original exact engine checks were relaxed during [M0 review](#m0-handoff). |
| P0.2 · Privacy | `npm run check:privacy` accepted boolean true. Missing, false, string `"true"` and numeric `1` failed in temporary copies. Restoring true passed. |
| P0.2 · Tooling | Typecheck, lint, formatting, all seven unit tests and build passed. Oxlint rejected explicit `any`. Oxfmt caught and fixed a formatting error. Formatting a clean checkout left every tracked file unchanged. Local pack dry run contained only JS, declarations, manifest, README and license. |
| P0.2 · Fixtures | The offline verifier passed all eight records and 16 upstream files. |
| P0.2 · Browser | The production smoke passed on Chromium 158.0.8127.0 via `KEYVIZ_CHROMIUM_PATH` after the pinned download returned HTTP 403 locally. In development, keyboard activation showed both success and failure with temporary manifests. Reload reset the status. |
| P0.2 · CI | [GitHub Actions passed](https://github.com/mattijs/keyviz/actions/runs/51159462103), including installation and the production smoke with Playwright's pinned Chrome 161.0.8219.4. |

- **Maintainer** · Approved after tooling changes. [PR #2](https://github.com/mattijs/keyviz/pull/2) merged at [1b53deb](https://github.com/mattijs/keyviz/commit/1b53debf146c43490719b321cf9b302b0e88ee2914723d4b95898de86be3f255).

## M0 handoff

[PR #3](https://github.com/mattijs/keyviz/pull/3) · [M0 checklist](docs/18-review-checkpoints.md#m0--can-we-build-this-reproducibly)

- **M0b · P0.6 · R01/R02/R12** · [Independent expectations](https://github.com/mattijs/keyviz/commit/c841ac78d2d64b16915670d1d1edf19df02300c56abe1209b9c2448f943c490c) preceded all parser comparisons. Review corrected the positions of KLE slots 9 and 10 using the original diagram. Two translated layouts share a 3u × 1u box but cover 3u² and 2u². Probe (1.5, 0.5) falls in the gap of the latter. The [fixture guide](tests/fixtures/synthetic/README.md) explains the cases. All 29 tests passed, including paired views and negative input recipes. The offline verifier passed eight cases and 16 upstream files.

- **M0c · P0.3 · R06** · [S01](docs/research/s01-kle.md) compared both KLE parsers. Replayed both Node projections, strict imports and browser entries. The original misplaced every F06 key. The fork passed the valid projections but requires a source build. No caller mutation observed. [ADR-0024](docs/adr/0024-kle-parser.md) records the deferral.

- **M0d · P0.4 · R02/R03** · [S02](docs/research/s02-geometry.md) matched seven physical picks and keyboard activation in both disposable views. The extracted Canvas hit tester incorrectly included the encoder corner. Keep contour ownership in Keyviz.

- **M0e · P0.5 · R01** · [S03](docs/research/s03-validation.md) matched all eight single-case outcomes in Node and Chromium. Browser-side compilation failed under CSP. The precompiled Ajv validator passed. The review also found that multiple simultaneous faults require explicit ordering in M1.

- **E0 · R17** · [Stage Expo](expo/README.md#local-preview). Open `/`, filter to Keymaps, clear, try a missing topic, clear and reload. All 13 topics return. The inventory has zero ready examples until E1. Staging rejects unlisted or missing sources and broken local HTML references. The browser suite requires each ready route to have a behavior check.

**Independent review** · Sol implemented each assignment under supervision.
The coordinator reviewed the changes, checked fixture arithmetic, tested the
upstream extractions and browser policy, built the Expo index and replayed
the [three trials](docs/research/trials/README.md) in a fresh temporary directory.
The trial dependencies stay out of Keyviz. A clean checkout matching
[3c0d48f](https://github.com/mattijs/keyviz/commit/3c0d48fe021371b7cbf562c3de1bbd3ef46a41494bc9cf96ca5fb4c316100ce2)
passed `npm ci`, privacy, typecheck, lint, all 50 unit tests, build, offline
fixtures and all five browser tests. Local checks used Chromium 158 via
`KEYVIZ_CHROMIUM_PATH`. Formatting left the checkout unchanged. The local
pack dry run contained only JS, declarations, manifest, license and README.

**Maintainer review** · [ADR-0024](docs/adr/0024-kle-parser.md),
[ADR-0025](docs/adr/0025-owned-geometry.md),
[ADR-0026](docs/adr/0026-schema-generation.md) and
[ADR-0027](docs/adr/0027-compact-authoring.md) were accepted. ADR-0024
replaces ADR-0014. Full type generation and multiple-error ordering remain
M1 checks.

**Scope revision** · The maintainer requested compact input in M1f, QMK
in M4 and optional standalone KLE at M8+. M5 retains internal row decoding
for VIA and Vial, with no parser selected yet. Sol revised the E0 topic
descriptions and Expo plan. The coordinator updated the contracts, catalog
plan and checkpoint checks. The revised index passed 50 unit and five
browser tests, including filtering, reset and package exclusion. No M1
implementation is included.

**M0a review fix · P0.1–2** · Reproduced `EBADENGINE` with Node 26.15.1
and the exact CI npm version. Sol changed the package and lockfile to
minimums of Node 24.0.0 and npm 11.0.0 and added regression tests.
The coordinator verified clean installs, unchanged lockfiles, privacy,
typecheck, lint, 52 unit tests, build and fixtures on the following pairs.

| Node | npm | Browser checks |
| --- | --- | --- |
| 24.0.0 | 11.0.0 | Install and non-browser checks only |
| 24.24.0 | 11.21.3 | Five passed on local Chromium 158 |
| 26.0.0 | 11.12.1 | Install and non-browser checks only |
| 26.15.1 | 11.21.3 | Five passed on local Chromium 158 |

Node 22.24.0 with npm 11.21.3 and Node 24.24.0 with npm 10.9.9 each
failed with `EBADENGINE` as expected. Keep the exact fnm and CI references
for [reproducible builds](docs/19-development.md#reproduce-ci). No runtime
or Expo changes are needed for this tooling fix.

**Approved** · [PR #3](https://github.com/mattijs/keyviz/pull/3) merged into main
at [82637db](https://github.com/mattijs/keyviz/commit/82637db0d697067a6202cf615a0f88d52a4e6e6d521c289d0ccd919272739f2b)
after the maintainer verified the checks.

## M1 handoff

The coordinator assigns one task at a time to Sol (high), reviews each
change and reruns the affected checks. The maintainer reviews M1 as a
whole, including [Expo](docs/17-expo.md) and [catalog preparation](docs/14-catalog-example.md).
Keep unverified board details pending.

| Assignment | Evidence and independent checks |
| --- | --- |
| M1a · P1.1 | Generated types and validators from draft-07 schemas. Repeated generation was byte-identical. All 14 native samples passed in Node, and Chromium under a strict CSP accepted the pair and rejected both negative cases. Fixed inferred validator declarations after review. 72 tests passed. |
| M1b · P1.3 | Validated the corpus and 4,095 grid masks against a flood-fill oracle. All 24 additional malformed cases failed as expected without getter execution. Added count checks before schema validation after review. 120 tests, typecheck, lint, build, fixtures and CSP passed. |
| M1c · P1.2 | 143 tests passed. Independently checked 32 map cases, all four paired configurations and all 560 synthetic Sonsei assignments. Scoped index keys now use layout ordinals to avoid repeating long IDs. A 2,000-key stress check passed under a 96 MiB heap limit. |
| M1d · P1.4 | 155 tests and 500 independent seeded transitions passed. Verified four label sets, wraparound, sticky IDs, no map, conflicts and rollback. Fixed missing replacement-map validation and detached snapshot handling after review. |
| M1e · P1.5 | 168 tests. Verified native and ambiguous formats, strict JSON, invalid geometry and getter rejection. Added missing adapter error fallback. An isolated Node 26 consumer compiled with only ES2022 types and loaded the local tarball. See E1 for the split-space example. |
| M1f · P1.6 | 205 tests passed, including the independent four-key golden, F01 projection, native reload, source budgets and ordered compact diagnostics. Node resolved the built subpath. E1 verified the golden and zero-width recovery in Chromium. |
| E1 | [Compact](expo/README.md#local-preview) matched the native golden, rejected zero width at `/keys/2/w` and recovered to the same output. [Split space](expo/README.md#local-preview) revealed Backspace on Base and Delete on Navigation, preserved the previous view after `UNKNOWN_TARGET` and restored physical legends after detaching. Eight browser checks passed, covering both routes at 375px and 1280px, source copying, standalone use and recovery from missing data. The Node consumer and package exclusion also passed. |
| C0 | Built eight editorial profiles with separate owner details, draft specs, palette studies and diagram placeholders. Verified Eon75 and fixed WT65-F QMK/VIA references byte-for-byte, including layout counts and provenance. All five catalog build tests passed. Independent HTTP review covered every profile with JavaScript disabled at 375px and 1280px. |

### Verify M1

1. Check out [PR #4](https://github.com/mattijs/keyviz/pull/4) and follow the
   [development verification commands](docs/19-development.md#verification).
   Use the [M1 API guide](docs/m1.md) to try the native, keymap and compact
   examples against the built package.
2. Open the [Expo preview](expo/README.md#local-preview). Set the compact
   spacebar width to zero, check `/keys/2/w`, then restore 6.25u. In the keymap
   example, split the spacebar, switch to Navigation and submit the invalid
   target. Expect Delete on the right half and the previous view after the
   failure.
3. Build the [catalog preview](site/README.md#local-preview). Review the eight
   profiles, the separation of owner details from draft specifications, and
   the Eon75 and fixed WT65-F provenance for HMKB 75 and Jules.

Independent E1 verification used a clean Node 26.15.1 checkout and left the
lockfile unchanged. All 205 unit and eight Chromium checks passed, along
with the documentation examples and an isolated ES2022 types-only tarball
consumer. Run the [M1 maintainer checklist](docs/18-review-checkpoints.md#m1--can-the-model-describe-the-keyboard-correctly)
to record your decision.

The Expo examples show structured data. Geometry and renderers follow in
M2–M3. Catalog palettes are approximate and the actual build details marked
pending need owner review. The Sonsei layer preview follows at C1, and the
staged Eon75 and fixed WT65-F references await the QMK and VIA adapters in
M4–M5.

**Maintainer** · Approved after checking the layouts. [PR #4](https://github.com/mattijs/keyviz/pull/4) merged at [414a24e](https://github.com/mattijs/keyviz/commit/414a24ef2a6254bbce2b029d365cde071ef58a5b616a6555f217aa1eb74384f8).

## M2 handoff

**Technical review complete** · GPT-6.2 Sol (high) implemented M2a–M2g,
M2p and E2. The coordinator reviewed each assignment and reran the checks.
The [scene inspector](docs/m2.md#review-in-expo) shows numeric results.
M3a starts visual keyboard rendering with SVG and HTML.

**M2a · P2.1** · The 90° pivot and inverse passed, along with singular-matrix rejection and 512 seeded round trips. An independent sweep of 5,761 angles stayed within 1.4 × 10⁻¹⁴ u of the reference orbit. Node 24 passed privacy, typecheck, lint, all 212 tests, build and offline fixtures. These helpers are internal until E2.

**M2b · P2.2** · Replayed [S04](docs/research/s04-shape-union.md). The model grid preserves the ISO notch and a narrow slit lost in the alternative. [ADR-0028](docs/adr/0028-rectangle-union-tracing.md) records the accepted approach. All 228 tests and the same Node checks passed. An independent 511-mask sweep verified topology, area, perimeter and input reversal alongside the 4,095-mask suite.

**M2c · P2.3** · All 244 tests and the Node checks passed. Verified 43,326 split-board probes against separate equations for the two Enter rectangles, encoder and remaining keys. Covered F03, F06, F07, F15, F17 and both Sonsei overlaps. A fractional translation previously missed an edge. Its regression test passes.

**M2d · P2.4–5** · Independent compilation of all four paired views in light and dark modes matched bounds, actions and legends. Geometry was unchanged. Frozen paint and recompilation checks passed. The formatting issue in the label code was fixed. All 256 unit tests, privacy, typecheck, lint, build, offline fixtures and 43,326 pick probes passed. F15 and thin concavity regressions are covered. Browser inspection follows in E2.

**M2p · P2.9** · Verified the [F20–F27 fixtures](tests/fixtures/synthetic/README.md) independently against 497 interior probes across nine layouts. All bodies matched, with no unexpected overlap diagnostics. All 265 tests, privacy, typecheck, lint, build and offline fixtures passed. Restored two missing documentation changes after reconnecting and checked all 608 links.

**M2e · P2.6** · F28–F29 now preserve the shared edge when zoomed and filtered. Independent checks first caught 93 boundary failures across 500 host sizes and two more with a separately calculated anchor. Corrected midpoint alignment and pan rounding. All 12,072 boundary, nearby and anchor probes now pass, along with all 277 unit tests, privacy, lint, typecheck, build and fixtures.

**M2f · P2.7** · Verified F30 and F31 and 88 extra query and priority comparisons across all paired views. A disabled border initially hid the dashed highlight. The fallback now works for rectangles, the ISO key and the encoder. All 291 tests, privacy, types, lint, build, fixtures and 12,072 viewport checks passed.

**M2g · P2.8** · All 297 unit tests, including the host half of F34, and the same Node checks passed. Replayed 1,000 additional transitions including 260 no-ops and 141 rejected patches. Nine historical states recompiled unchanged after caller edits. Final assertions passed on rerun. E2 connects this implementation to the public entries. The controller comparison belongs to M3.

**E2** · [Implementation 4e48e42](https://github.com/mattijs/keyviz/commit/4e48e4265712351d3204e38e8a06676103ae67a67d2ae100aad4c2e2c3439f18)
exposes scenes, highlights and host state in `keyviz/core` and the projection
and picking functions in `keyviz/geometry`. Follow the
[local preview](expo/README.md#local-preview) to open the
[inspector](http://127.0.0.1:8001/layouts/scene-inspector/). The original
letterbox probe missed in both presets. At (525, 2), **Fit both spaces**
now picks `k2` and **Crop to both spaces** returns **No hit**. The browser
test checks both results. A separate recovery test now checks the cleared
alert even when the page hides it.

**Independent review** · Clean installs on Node 24 and 26 passed
`npm run check:privacy`, `npm ci --offline`, `npm run lint`,
`npm run typecheck`, `npm test` (297), `npm run build`,
`npm run test:fixtures` and `npm run test:browser` (9) with local Chromium 158.
The [CI run](https://github.com/mattijs/keyviz/actions/runs/51847867932) used
Playwright's pinned browser. Local `npm pack` checks and a separate TypeScript
and Node consumer verified the private package without DOM APIs. To repeat the
built consumer check, run `npm run build` and `node tests/consumer/native.mjs`.
No registry publication. At 375 and 1280 CSS pixels, the staged page and standalone
example agreed. Verified source contents, keyboard activation, light and dark
paint, invalid style rollback, all seven replay actions, two resets and
recovery from failed layout and keymap requests.

**Maintainer** · Approved M2 and [ADR-0028](docs/adr/0028-rectangle-union-tracing.md)
on 2026-12-27 and authorized merging [PR #5](https://github.com/mattijs/keyviz/pull/5).
The [walkthrough](docs/m2.md#review-in-expo) documents the reviewed behavior.

## M3a handoff

Branch `m3a-dom-renderers` · R03 and incremental R17 · [Review checklist](docs/18-review-checkpoints.md#m3--does-it-feel-right-to-use)

- [x] P3.1–2 second review · Sol (high) · Fit Ctrl and Backspace within existing boxes and use measured alphabetic baselines. Base → Split painted comparison failed before and passed after in all six browser/width combinations. Coordinator inspected WebKit desktop and Chromium phone-width captures and reran lint, typecheck, 297 unit, 29 Chromium and 6 focused cross-engine tests. Maintainer approved after retest.
- [x] P3.1 review correction · Sol (high) · Maintainer screenshot: SVG legends sat low and both lines on Q were clipped. Scale normal-sized glyphs into scene units. Independent rerun: 297 unit and 29 Chromium tests passed; painted legend checks passed on Chromium, WebKit and Firefox at 375/1280. Inspected WebKit Base → Split. Related WebKit failure reproduced with geometricPrecision, not the exact original offset. Maintainer retest identified the remaining clipping and offset addressed above.
- [x] P3.1 · Sol (high) · Responsive SVG, literal legends, activation and built-export Expo example. Independent review: 297 unit and 18 Chromium tests passed after fixing multi-touch focus ownership and using native type-ahead in the pre-existing macOS split-space test.
- [x] P3.2 · Sol (high) · Independent HTML buttons and CSS, same-scene comparison and unbundled smoke test. Review found a box focus ring crossing the ISO notch. Sol corrected both inner strokes and polygon focus, with a six-edge regression test.
- [x] Independent verification at `d18fe97` · Separate clean worktrees on Node 24.24.0 and 26.15.0 with npm 11.21.3 passed privacy, offline ci, lint, typecheck, 297 unit tests, build, fixture verification, 5 site checks and 27 Chromium tests each. Includes 0.5 CSS px projected landmarks and an isolated offline tarball with TypeScript, Node and unbundled browser ESM/CSS checks. [CI passed](https://github.com/mattijs/keyviz/actions/runs/52146295557).
- [x] Coordinator browser review · At 375 and 1280 CSS px in both Expo and standalone, checked independently projected lip/notch and knob points, Tab, Space, Enter, shared selection, Navigation, Split and double Reset. Inspected the corrected contour at both widths. Mobile emulation only, not a physical phone.
- **Maintainer review** · Approved on [PR #6](https://github.com/mattijs/keyviz/pull/6) at `cc57cfd` after both legend corrections. [CI passed](https://github.com/mattijs/keyviz/actions/runs/52169268397). No new ADR. Visual baselines remain a separate M3d decision.

## M3c handoff

Branch `m3c-controller-controls` · One review gate including M3b. Sol (high) implements one assignment at a time.

- [x] P3.3 · R04/R08 · Controller and browser attachment, C06. Independently passed lint, types, 302 unit, 36 Chromium and 15 cross-engine attach checks. At `/keymaps/layer-switching/` and standalone, Space selected in both views without focus transfer, Home → Top edit, rollback, Escape and reset passed at 375/1280.
- [x] P3.4 · R16 · Scoped styles, flat irregular fallback. Independent lint, types, 302 unit, 44 Chromium, 24 cross-engine checks passed. `/appearance/themes/` and standalone at 375/1280: Lagoon, Keycap, role change, selection, invalid rollback, both dark, independent layers and reset passed.
- [x] P3.6 · R15/R16 · Viewer, controls and preference bridge, C01–C05. Sol fixed toolbar wrapping and native form reset after resuming the interrupted assignment. Independent walkthrough at `/controls/shared-keyboard/` and standalone (375/1280) confirmed one layer change per action, zero on repeat, reorder, removal, invalid rollback, same-ID and unlisted themes, latest system mode, retained selection and double reset. Rechecked both other routes and standalone versions at both widths.
- [x] Independent checks at `2e1dd6b` · Clean Node 24.24.0 and 26.15.0, npm 11.21.3: privacy, offline ci, lint, types, 304 unit, build, fixtures, 5 site checks and 52 Chromium tests each including packed ESM, CSS and consumer declarations. 57 focused checks across Chromium, Firefox and WebKit. [Implementation CI](https://github.com/mattijs/keyviz/actions/runs/52366649766) passed after correcting the painted height check to count complete raster pixels, not center intervals. No threshold or fixture change. Phone emulation only; no physical devices or assistive technology. See the [walkthrough](docs/m3c.md#review-in-expo).
- [x] Review correction P3.4 · Sol high: flat only, no public style selector (ADR-0029). Removed only obsolete bevel from exact paint expectation. Independent lint, types, 306 unit, build, fixtures, 52 Chromium tests passed. Both appearance and mixed controls pages and standalone at 375/1280: role, theme, rollback, mode, shared layer and reset passed.
- [x] Review correction P3.3 · Sol high: local focus, hover, press and highlights; shared selection and configuration (ADR-0030). Attachment and mounted viewer own setPressed and setHighlights.
- [x] Independent retest at `eea00d0` · [Linux CI passed](https://github.com/mattijs/keyviz/actions/runs/52551947950). Clean Node 24 and 26: privacy, offline install, lint, types, build, fixtures, 5 site checks, 308 unit and 55 Chromium including packed consumer each. 66 focused Chromium/Firefox/WebKit passes. All three Expo routes above and standalone at 375/1280 passed; pixel comparisons on layer switching in both directions confirmed local focus, hold and highlight changes with identical sibling paint and unchanged revision, then shared selection on release. No hardware or assistive technology checks.
- **Maintainer review** · Approved 2026-12-29 at `6c9175b` after both corrections, including ADR-0029 and ADR-0030. [Final technical CI](https://github.com/mattijs/keyviz/actions/runs/52552604613).

## M3v handoff

Branch `m3v-independent-viewports` · Astra specifies and independently reviews. Sol (high) assigned P3.7 only. Maintainer approved PR #8.

- **Scope** · [P3.7 · R18/R19](docs/12-roadmap.md) only. Build on the existing viewport and highlight rules and [view-local state](docs/adr/0030-view-local-state.md). Leave F34, visual baseline approval and catalog work for later checkpoints.
- [x] Verified merged main, no open PRs, and reviewed ADR-0021/0022/0030, viewport contracts and F28–F32.
- [x] Exercise SVG and HTML overview/detail views: zoom, pan, fit, crop, isolate and reset one without changing the sibling. Hidden keys must not receive Tab focus or pointer input.
- [x] In Expo, demonstrate independent highlights and accessible descriptions. Change layers: query matches update while physical marks and unrelated selection persist.
- [x] Sol implementation and independent review at `337a980`: clean Node 24.24.0 and 26.15.0 with npm 11.21.3, offline ci, privacy, lint, types, build, fixtures, 5 site checks, 309 unit and 74 Chromium tests each. [Linux CI](https://github.com/mattijs/keyviz/actions/runs/52611506450) passed. 66 focused Chromium/Firefox/WebKit passes including F20–F32, packed ESM/CSS and both Sonsei orders.
- [x] Independent [Expo walkthrough](docs/m3v.md#review-in-expo) in shell and standalone at 375/1280. `/views/overview-detail/`: rejected fit, then split, zoom, pan, isolate, fit, crop and reset both ways. Sibling screenshots identical, selection restored. `/interaction/highlights/`: descriptions, layer match, dark palette, selection, invalid style rollback and reset passed.
- **Limitations** · Expanded renderer run: 129 passed, 12 failed. Reproduced all 12 on M3c `52ca3cb` in Firefox/WebKit: eight contour or hit assertions and four Chromium-only CDP touch cases. No threshold changes. No physical devices, screen reader checks or baseline approval.
- [x] Sol (high) · Clarified crop and isolation controls, added restriction status, per-view group checkboxes and live palette swatches. Independent lint, types, 309 unit, 80 Chromium and 30 focused Chromium/Firefox/WebKit checks passed. In Expo and standalone at 375/1280, verified both clear orders, target changes and all 16 group combinations using Space. See the [updated walkthrough](docs/m3v.md#review-in-expo).
- **Maintainer review** · [M3v review](docs/18-review-checkpoints.md) complete. Maintainer explicitly approved PR #8 and authorized merge. No new ADR. M3d not started.

## M3d handoff

Branch `m3d-renderer-review` · Astra coordinates; Sol (high) implements one assignment at a time.

- [x] M3s · P3.8 F34 and packed isolation. Independent lint, types, 310 unit tests, 18 focused cross-engine checks. `/interaction/controlled/` in shell and standalone at 375/1280: identical selection pruning, names, errors, counts, local marks, dark mode and double reset.
- [x] P3.5 · `/renderers/review/`: independent 27 cross-engine passes, geometry within 0.5 CSS px at 375/1280. Actual 200% Chromium zoom passed both modes on Zoom65, Prophet and Sonsei, SVG and HTML; scroll, Space and k56 layer change verified.
- [x] E3 · `268b434` · Independent shell and standalone checks at 375/1280: `/integrations/plain-html/` switched layouts, disposed and remounted twice with one event; `/appearance/themes/` rejected invalid color without replacing applied JSON and reset; `/keymaps/layer-switching/` changed only SVG paint on host hold.
- **Independent review** · [PR #9](https://github.com/mattijs/keyviz/pull/9), M3s `89d8abe`, P3.5 `b91d50c`, E3 `268b434`. Clean Node 24.24 offline install, privacy, lint, types, 310 unit tests, build, fixtures, five site tests, 104 Chromium and 54 focused Chromium/Firefox/WebKit checks passed. [CI passed](https://github.com/mattijs/keyviz/actions/runs/52944601210). Clipboard automation Chromium only; no physical phone or screen reader. See [walkthrough](docs/m3d.md) for limitations and review steps.
- [x] Maintainer approved M3d at `f0ac72a`, including the SVG and HTML visual references as separate baselines. No golden images added. C1 follows in a separate PR.

## C1 handoff

Branch `c1-catalog-previews` from `ee4f69b`. Astra coordinates; Sol (high) implements C1 only.

- [x] C1 · `c7eea47` · [Catalog walkthrough](docs/c1.md): Zoom65 SVG knob, Prophet native WKL HTML, Sonsei with named layers, separate numeric reference, layout navigation and standalone embed. Draft labels, notices and raw fixtures preserved.
- [x] Independent review · 375/1280 Chromium: inspected all three previews and exercised both Sonsei drawings with touch emulation, picker keyboard input, all ten layers, mode change and blocked sample map. k56 retained selection (Enter → Esc), k31 changed J → ←. Numeric Expo case still passes. Physical phone and screen reader not tested.
- [x] Clean Node 24.24 checkout · Offline install, privacy, lint, types, 310 unit tests, build, fixture verification, seven site tests, 110 Chromium and 18 focused Chromium/Firefox/WebKit checks passed. The first local run omitted the prerequisite build and failed site staging; reran in documented order. [CI passed](https://github.com/mattijs/keyviz/actions/runs/53003846998).
- [x] Maintainer approved C1 at `21a55b6` and authorized merge. Sonsei vertical scrolling showed no horizontal drift across 56 keys in SVG or HTML at 375/1280 in Chromium, Firefox and WebKit. No rendering change requested. M4 not started.

## M4 handoff

Branch `m4-qmk-import` from `e2c22ed`. Astra coordinates; Sol (high) implements one assignment at a time.

- [x] P4.1 · Independent F01 and WT60-D native row/matrix comparisons. Only native Enter hits (13.625, 1.5); both hit # at (13.625, 2.5). Lint, types, 314 unit tests, fixture verification and seven site checks passed before implementation.
- [x] P4.2 · Resolved QMK import. Proposed [ADR-0031](docs/adr/0031-resolved-qmk.md). Lint, types, 343 unit and six focused cross-engine checks passed: `/imports/qmk/` at 375/1280 shell and standalone, 47 ↔ 48 keys, invalid import recovery and blocked fixture.
- [x] P4.3 · Explicit selection, detection and actionable diagnostics, including ambiguous candidates and unsupported inputs. Lint, types, 352 unit tests and six cross-engine import and offline package checks passed. Registry limits still cover both source and normalized output.
- [x] P4.4 · Lint, types and 42 focused Chromium/Firefox/WebKit checks passed: source order, rendered landmarks within 0.5 CSS px before/after resize, pivots and hit points. Separate pre-existing WebKit F17 shared-edge discrepancy retained, see [evidence](docs/m4.md).
- [x] E4 · `/imports/qmk/`, `/layouts/anatomy/`, `/layouts/comparison/`: lint and 15 cross-engine checks passed at 375/1280, shell and standalone. Verified ISO lip/notch picks, matching 18/40/56 CSS px/u, independent selection, errors and recovery.
- [x] C2 · [Catalog references and walkthrough](docs/m4.md#c2--catalog-pcb-and-format-references): independent WT60-D ANSI viewers, native ISO, Eon75 and WT65-F references, Jules synthetic controls, local notices and failure recovery. Installed parts remain unconfirmed.
- [x] Independent final checks on `104d99a` from clean index exports: Node 24.24.0 and 26.15.0 each passed offline npm ci, privacy, lint, types, build, fixture verification, eight site tests, 352 unit and 136 Chromium tests. Node 26 also passed 78 focused Chromium/Firefox/WebKit checks including E4 and C2 at 375/1280 and the packed consumer. Not a full Firefox/WebKit run; no physical device, screen reader or actual browser zoom checks.
- [ ] [Maintainer review](docs/18-review-checkpoints.md#m4--can-the-library-import-resolved-qmk-board-layouts), including proposed ADR-0031. Stop before merge and M5.

## Handoff template

Copy this block for each checkpoint. Add one evidence row per assignment
and link to longer logs in the PR. Keep private maps and secrets out of logs.

| Assignment and requirements | Commit or PR | Commands and results | Example, action and expected result | Findings and retest |
| --- | --- | --- | --- | --- |
| Task ID | Link | Include a failure case | Route or reason inapplicable | Open issues or resolved |

- **Independent review** · Reviewer, tested revision, skipped checks and reasons.
- **Maintainer review** · Checklist, decision, evidence and any agreed limitations.
- **Resume** · Next assignment or specific blocking issue.
