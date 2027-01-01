# 12 — Implementation roadmap

The roadmap is dependency-ordered, test-led and intentionally small before
growing. Estimates are rough focused development days for one developer,
excluding review, upstream complications and optional features. Re-estimate
after M0; not a calendar commitment. Each milestone is a review gate covering smaller
changesets. Use the [early assignments](#early-assignments) for M0–M3.
Every assignment includes tests or reproducible evidence.
Track assignments and approval in [PLAN.md](../PLAN.md). Review each
checkpoint with the [maintainer checklist](18-review-checkpoints.md).
The checkboxes below track technical completion.
Two companion tracks follow the core milestones. The [personal catalog](14-catalog-example.md)
uses Keyviz in a collection site (C0–C5). [Expo](17-expo.md) teaches the
supported API through working examples (E0–E7). Both are separate from the
technical playground. The original estimates exclude catalog, Expo and the R18–R21 additions. Re-estimate these before assigning M2.

## Milestone overview

| Milestone | Deliverable | Dependencies | Rough effort |
| --- | --- | --- | --- |
| M0 | Repository setup and research spikes | docs | 2–4 days |
| M1 | Native model, bindings and compact authoring | M0 | 6–10 days |
| M2 | Pure geometry and scene foundations | M1 | 6–10 days |
| M3 | Interactive SVG and HTML, shared state and controls | M2 | 4–7 days |
| M4 | Resolved QMK board import and detection | M1/M2/M3 | 2–4 days |
| M5 | VIA/Vial embedded rows, variants and encoders | M4 | 3–6 days |
| M6 | Independent Canvas/raster renderer and SVG export | M3/M5 | 3–5 days |
| M7 | Expo, playground, local packaging, accessibility and internal 0.1 milestone | M4–M6 | 3–5 days |
| M8+ | Standalone KLE on demand, Bazecor-inspired editor, logical saves, assets, overlays, Node PNG | M7 | separate scope |

The original M0–M7 range of 22–39 focused days excluded controls and expanded
gates. Use these revised planning ranges for the next two checkpoints.
They assume a single developer and exclude review time. Revisit M4 and M5
together after M3. M5 now includes the embedded row decoder evaluation.

| Checkpoint | Focused days | What the estimate includes |
| --- | ---: | --- |
| M1 | 6–10 | 3–5 for native schema generation, diagnostics and mapping, 1 for compact authoring, 1–2 for E1 and 1–2 for C0 with pending board data clearly labeled |
| M2 | 6–10 | 3–5 for transforms, union and picking, 2–3 for viewport, highlights and pure state, 1–2 for E2 |

Revisit after M1 once full schema size and generation costs are known.
The [S02 probes](research/s02-geometry.md) cover one rotation and a small
number of contours. Preserve S04 and the independent viewport and picking
checks in M2. Defer extensive application features until SVG and HTML share
one scene. Three backends ship before 0.1.

## Expo delivery track

R17 is part of each matching milestone. Review [ADR-0020](adr/0020-executable-examples.md) at E0. Keep this checklist as the progress
record for [Expo](../expo/README.md). Work on one relevant example at a time.
Complete a stage when its pages meet the [Expo checks](11-testing.md#expo-browser-checks).
E0 establishes the infrastructure. E1 and E2 can show structured output from
the built core before a renderer is available. Keep browser code in Expo.

- [x] **E0 · M0** — After M0a, define the [static shell](../expo/README.md#local-preview), topic index, route and
      source conventions, local staging command and a browser smoke test for
      the index. Verify package exclusion. No simulated library behavior.
- [x] **E1 · M1** — Load native layout and keymap JSON through built exports.
      Show valid output, initial layer selection, a malformed example with
      its diagnostic path and recovery. Compare explicit compact expansion
      with native output, set space width to zero, then correct it.
      Do not wait for a visual renderer.
- [x] **E2 · M2** — Show geometry, pivots, bounds, picking and scene inspection.
      Compare numeric output against the paired expectations.
      Add viewport math, binding matches and pure state replay (R18–R20).
- [x] **E3 · M3** — The [plain HTML embed](17-expo.md#copy-a-plain-html-embed)
      runs on a blank local page and demonstrates host events, named layouts
      and disposal/remount. The [theme studio](17-expo.md#worked-appearance-example)
      inspects and edits live palettes, copies validated JSON and recovers
      from rejected drafts. The [E3 audit](m3d.md#e3-expo-completion) covers
      SVG/HTML, resize, layers, local host press, mixed controls, independent
      views, external state and the synthetic Sonsei explorer.
- [x] **E4 · M4** — Demonstrate QMK import, detection, named layouts and diagnostics.
      [Inspect QMK ISO and the independent native union, then compare independently
      selectable boards at a common scale](m4.md#e4--keyboard-anatomy-and-common-scale-comparison).
- [ ] **E5 · M5** — Demonstrate supported VIA and Vial choices, blockers,
      encoder turn/push identities, ambiguous definitions and the configurator.
- [ ] **E6 · M6** — Add Canvas to the renderer comparison, show static versus
      interactive capability, and verify SVG and transparent PNG in Image Studio.
      Include explicit crops, highlight flags and a tested Node SVG example.
- [ ] **E7 · M7** — Finish the [inventory and showcases](17-expo.md#example-inventory),
      integration recipes, source fidelity, navigation, accessibility, responsive
      review and clean local package checks. Run every ready route offline.
      Reconcile all shipped capabilities with the tested example index.

## Early assignments

Take one row at a time. Read the linked contract, requirement and associated
P items. Rows split or reorder P items without renumbering them. Check off
a P item only once all its evidence exists. The milestones below remain the
progress record. Include the matching Expo example with each user-facing
change. Keep unrelated catalog and showcase work in separate tasks.

| Task | Depends on | Scope and evidence to finish |
| --- | --- | --- |
| M0a · P0.1–2 · R10/R12 | Planning baseline | [Package boundaries](02-architecture.md#dependency-directions), [tooling](research/10-packages.md#build-and-test-tooling). Pin CI versions, allow compatible local tools, scaffold the private package, demo and [CI privacy check](11-testing.md#private-package-check). Show clean install, real smoke test, build and offline corpus check. No runtime dependency selection |
| M0b · P0.6 · R01/R02/R12 | M0a | [First cases](11-testing.md#first-contract-cases). Commit hand-calculated inputs and expectations before candidate comparisons. Include S01 edge cases and one packed option with equal bounds but unequal coverage |
| M0c · P0.3 · R06 | M0b | S01 only. Compare both parsers on identical data and verify caller input unchanged. Record failures as well as passes |
| M0d · P0.4 · R02/R03 | M0b | S02 only. Use disposable rotated, circle and ISO drawings. Record extraction cost and what to keep. No production renderer |
| M0e · P0.5 · R01 | M0c, M0d | S03 only. Compare one valid and several invalid inputs including exact error paths, schema generation, CSP and size. Review all three reports before M1 |
| M1a · P1.1 · R01 | M0 gate | [Native shapes and types](03-model.md#proposed-types). Prove version and schema round trip with one authority. Internal structural result only |
| M1b · P1.3 · R01 | M1a | [Outline checks](04-geometry.md#outline-validation), limits and diagnostics. Test ring, corner contact, bad ID, invalid address, unknown version and paths before exposing validated data |
| M1c · P1.2 · R04 | M1b | [Binding resolution](03-model.md#binding-resolution). Known, inactive and unknown targets, duplicate press, separate turn, positional holes and alias conflicts |
| M1d · P1.4 · R04/R15 | M1c | [Layer transitions](03-model.md#layer-transitions). Test default, explicit and absent layers, all example choices, replacement and rejection without a DOM |
| M1e · P1.5 · R01/R10 | M1d | [Adapter boundary](05-adapters.md#adapter-contract). Reject malformed text, excess input and ambiguous detection. Verify native-only Node consumer |
| M1f · P1.6 · R01/R10 | M1e | [Compact authoring](05-adapters.md#compact-authoring). Compare independent native expectations, defaults, source paths and [negative cases](11-testing.md#compact-input-checks) in Node and E1 |
| M2a · P2.1 · R02 | M1 gate | [Affine math](04-geometry.md#affine-transforms). Exact pivot example, inverse and seeded round trips |
| M2b · P2.2 · R02 | M2a | S04 and canonical contours. Verify area, winding, seam removal, maximum size and F03 against independent expectations |
| M2c · P2.3 · R02 | M2b | [Bounds and picks](04-geometry.md#bounds). F06/F07/F15/F17, analytic circles, overlap and shared-edge picks |
| M2d · P2.4–5 · R02/R04/R16 | M2c | [Scene](06-scene.md) and [appearance](16-theming.md). Review one complete numeric scene, labels, immutable outputs, light/dark modes and deterministic recompilation |
| M2p · P2.9 · R12 | M2c | Prepare [F20–F27](11-testing.md#fixture-matrix) in small batches. Keep vendor data separate |
| M2e · P2.6 · R18 | M2d | [Viewport operations](04-geometry.md#viewport-operations). Verify F28–F29 numeric examples and failures |
| M2f · P2.7 · R19 | M2d, M2p | [Highlight rules](06-scene.md#highlights-and-binding-queries). F30–F31 membership, ordered paint and all query cases |
| M2g · P2.8 · R20 | M2f | [Pure actions](08-api.md#host-owned-state). Run host half of F34. Retain identity on repeats |
| M3a · P3.1–2 · R03 | M2 gate | Draw the same minimal scene in both DOM backends before styling. Run the first unbundled ESM and CSS browser smoke test |
| M3b · P3.3 · R04/R08 | M3a | [Controller](08-api.md#controller-contract), browser attach and disposal. Verify two-view focus and press ownership, rollback and C06 |
| M3c · P3.4/P3.6 · R15/R16 | M3b | [Controls](15-controls.md) and browser preference bridge. Pass C01–C05, including host-only and mixed integration |
| M3v · P3.7 · R18/R19 | M3c | Mount the overview and detail, check clipping, focus and highlight descriptions in both views. F28–F32 |
| M3s · P3.8 · R20 | M3b | Replay F34 against both public paths and test subpath isolation |
| M3d · P3.5 · R03/R08 | M3v, M3s | Side-by-side harness and [visual review](16-theming.md#visual-review-before-baselines). Review both renderers before approving screenshots |

**Accepted decisions by milestone.** Follow the [current decisions](adr/README.md).
[ADR-0024](adr/0024-kle-parser.md) supersedes 0014 while retaining
geometry-first delivery. [ADR-0027](adr/0027-compact-authoring.md) covers M1f.
Use 0006, 0012 and 0019 for M0 tooling and fixture boundaries, 0007 for
evaluation policy, 0001–0003, 0008–0009, 0017–0018 and 0024–0027 before committing
the M1 model, then 0004–0005, 0010–0011, 0013, 0015–0016 and 0021–0022 for M2/M3.
Review 0023 before the M6 raster trial.
Record evidence and unresolved choices with the [decision index](adr/README.md).
If evidence conflicts with an accepted decision, propose a replacement ADR.

## M0 — Establish foundation and validate reuse

- [x] P0.1 Confirm MIT policy, browser baseline, internal versioning and
      local engine minima. Check the CI pair and Node 26.
      See [local development](19-development.md).
- [x] P0.2 Create the local `keyviz` package with `"private": true` and a lockfile.
      Set up strict TS, source directories, lint/format, Vite demo and fixtures.
      Commit minimal CI for the private manifest assertion, typecheck,
      test and build. Scripts: dev, build, typecheck, test, test:browser, lint.
- [x] P0.6 Before S01, add synthetic F01/F03/F06/F15 and relevant F04/F12/F14
      cases with provenance, explicit expected outputs and the paired example
      checks. Run the [real corpus](../tests/fixtures/keyboards/README.md)
      verifier independently of any UI framework.
- [x] P0.3 Run [S01](research/s01-kle.md) for both parsers. Record exact package,
      fixture results, imports, licenses and bundle. Retain the trial as
      evidence for M5. No production parser selection in M0.
- [x] P0.4 Run [S02](research/s02-geometry.md) (KLE NG, Keymap Layout Tools). Identify reusable source,
      dependency closure and provenance or decide clean implementation.
- [x] P0.5 Run [S03](research/s03-validation.md) validation spike. Choose source of truth for JSON Schema and
      TypeScript. Establish error/result contract.

- Gate: install/build/test succeeds from fresh clone, 3 written spike outcomes,
  committed decision records, no speculative runtime dependencies.
- [x] C0 Prepare `site/` content and review Eon75 / WT65-F acquisition.
      Mark unconfirmed profiles and unavailable inputs pending. This catalog
      task does not block the M0 core gate.

## M1 — Model, validation and mapping semantics

- [x] P1.1 Define canonical types + schema and validate parsed native object.
      Support rectangle/circle/rect-union/polygon, IDs, options, address kinds.
- [x] P1.2 Separate keymap doc schema, compatibility and target resolution.
- [x] P1.3 Validate dimensions, finite numbers, IDs, options, structural limits,
      cross-reference invariants; deterministic errors with paths; unsupported
      schema version and migration entry.
- [x] P1.4 Implement defaultViewState and variant selection resolution (no
      geometry yet), explicit layer validation. Add geometry-only mapping.
- [x] P1.5 Native adapter and registry/detection contract; strict JSON decode,
      input size and diagnostic handling, synthetic examples.
- [x] P1.6 Add explicit `parseCompact` in `keyviz/adapters/compact`.
      Validate the expansion through the native pipeline. Keep auto detection
      and native parsing strict. Test literal labels, encoder bodies and
      failures at the original compact paths without adding a dependency.
- Gate: compact and hand-authored native examples agree, native JSON and
  keymaps round-trip, malformed inputs reject, all
  unit tests pass without DOM (R01, foundations R04/R10). Verify no keymap and
  no-active-element cases.

## M2 — Geometry and scene foundations

- [x] P2.1 Affine utilities, pose transform, invert and world-point functions.
- [x] P2.2 Reuse M1 shape validation, resolve polygon and circle bounds and union
      S04 spike; preserve stepped visual metadata; golden ISO Enter tests.
- [x] P2.3 Resolve active element geometry, world bounds, inverse matrices and
      board viewport fit/negative positions. Picking by actual shapes and z-order.
- [x] P2.4 Scene compiler, layout binding resolution, semantic label boxes,
      flat theme paint, padding and optional inert decals/blockers.
- [x] P2.5 Include synthetic F07 arbitrary pivots and F17 overlap. Tests for transforms, union, empty/all-negative, rotations around
      nondefault pivot, stable ID/order, mapping and view selection.
- [x] P2.6 Implement the pure viewport functions in `keyviz/geometry`.
      Use F28–F29, including the shared-edge filter case.
- [x] P2.7 Resolve highlight groups and binding queries in the scene.
      Require complete light/dark palettes. Test F30–F31 before adding UI.
- [x] P2.8 Expose `createState` and `reduceState` in `keyviz/core`. Test
      [F34](11-testing.md#additional-contract-checks) with frozen inputs.
- [x] P2.9 Write synthetic F20–F27 and verify counts, bounds, picks and
      assignments with independent expectations. Split into small batches
      before the corresponding feature, including F22/F25 before P2.7.
- Gate: deterministic shared scene for F01/F03/F06/F07/F15, picking notch and
  circle correct. Pass F20–F31 pure cases and the host half of F34.
  No browser APIs in core (R02/R18/R19/R20).

## M3 — Two independent interactive renderers

- [x] P3.1 Minimal SVG renderer using scene transform/outline/legends; safe
      XML/text, responsive viewBox and key activation.
- [x] P3.2 Minimal HTML renderer (actual buttons, absolute placement, clip-path
      shapes, CSS transforms). Same scene and viewport tests; no SVG dependency.
- [x] P3.3 Controller actions/subscriptions, attach and dispose, local focus,
      hover, presses and highlights, shared selection, event payloads. Single-key selection and layered mapping demo.
- [x] P3.4 Scoped appearance API, flat keys without a style option,
      no global reset; literal labels with bounded overflow.
- [x] P3.5 Side-by-side development harness with one keyboard controller per pair;
      keyboard navigation, pointer interaction, resize, multi-instance tests.
      See the [renderer review walkthrough and evidence](m3d.md#renderer-review-in-expo-p35).
      Independent zoom review complete; maintainer approved separate SVG and HTML visual references.
- [x] P3.6 Ship opt-in layer, theme and color mode controls, standalone
      mounts, viewer composition and system mode bridge. Use public APIs.
- [x] P3.7 Integrate per-view controls and themed groups with both DOM
      backends. Verify F20–F32 where applicable, including keyboard access.
- [x] P3.8 Use `keyviz/controller` as a thin wrapper over the pure core.
      Compare controlled and managed results in F34 and check packed subpath
      isolation. See the [controlled state walkthrough](m3d.md#review-in-expo).
- [x] C1 Build the first Zoom65, Prophet and Sonsei previews in `site/` with
      public SVG and HTML imports, standalone embed and layout navigation.
      Keep the [named Sonsei preview](14-catalog-example.md#sonsei-layer-preview)
      separate from the numeric reference and pass the [catalog checks](11-testing.md#sonsei-catalog-check).
      See the [C1 walkthrough](c1.md) for technical evidence and maintainer checks.
- Gate: two actual code paths, same fixture geometry within tolerance and layer/
  selection sync, full keyboard access, no one-backend leak into scene.
  Pass C01–C06, F28–F32, F34 and the first visual review.
  Internal alpha only (R03/R04/R08/R15/R16/R18/R19/R20).

## M4 — QMK board geometry and detection

- [x] P4.1 Establish independent [QMK comparisons](11-testing.md#source-comparisons)
      before implementation. Reuse F01 and prepare native counterparts for
      WT60-D ANSI and ISO. Distinguish the ISO lip from QMK's rectangular Enter.
      Keep F03/F04/F06/F12 native geometry and legend tests in the suite.
      See [P4.1 evidence](m4.md#p41--independent-source-comparisons).
- [x] P4.2 QMK named layouts adapter; resolved JSON/API formats, matrix or
      position identities, source order, optional aliases, strict defaults.
      See [P4.2 evidence](m4.md#p42--resolved-qmk-adapter) and the
      [Expo import and named layout example](m4.md#review-in-expo).
- [x] P4.3 Explicit format selection/detection, errors with locations and warnings
      for unsupported metadata. Test native vs QMK and ambiguous candidates.
      Reject bare KLE rows, saved maps and unresolved geometry. Never infer missing
      layouts. See [P4.3 evidence](m4.md#p43--explicit-format-selection-and-detection).
- [x] P4.4 Compare expected geometry, source order and hit points in SVG
      and HTML. Include Planck named variants, Lily58, synthetic pivots and
      native-only coverage. See [P4.4 evidence](m4.md#p44--svg-and-html-geometry-parity).
- Gate: cover F01–F07 with applicable native and QMK inputs. Verify that
  both renderers agree for the same scene. Explain cross-source
  differences, including ISO, and document supported QMK inputs (R05).
  No KLE parser dependency, export or automatic detection.
- [x] C2 Use reviewed WT60-D ANSI, Eon75 ANSI and fixed WT65-F QMK inputs
      in the catalog, with a separate native ISO union for Klippe T. Exercise
      independent viewers and synthetic Jules layers. See the [C2 walkthrough
      and limitations](m4.md#c2--catalog-pcb-and-format-references).

## M5 — VIA/Vial physical layout choices

- [ ] P5.1 Evaluate a private [embedded row reader](05-adapters.md#embedded-kle-rows)
      against S01 and the clean consumer checks in [ADR-0024](adr/0024-kle-parser.md).
      Record the decision before adopting a parser. Decode geometry and
      metadata slots only within validated VIA and Vial definitions.
      Use separate dialect validators. Keep the shared decoder internal.
- [ ] P5.2 Run S05; collapse packed option geometry into canonical active
      location, translate pivot too. Cover defaults, toggles, multi-choice,
      optional blockers and incomplete choices. Diagnose unsupported cases.
- [ ] P5.3 Encoder body and turn address separate from optional push matrix;
      noninteractive decals, mapping diagnostics.
- [ ] P5.4 Variant selection in controller and test harness; fixtures F09–F11 and F19
      assures selection sync and bounds without inactive keys.
- [ ] P5.5 Add public layout and variant selectors. Pass C07 with independent
      host controls, WKL blockers and invalid-map rollback (R15).
- Gate: tested documented supported VIA/Vial examples, no misleading unsupported
  variant placement; same scene across backends (R06).
- [ ] C3 Cover all existing fixture families and meaningful physical variants in
      the catalog reference pages; demonstrate WKL, ISO, split and encoder.

## M6 — Independent raster renderer, exports

- [ ] P6.0 Run [S07](research/10-packages.md#s07--headless-raster-feasibility)
      first. Document a portable target, font handling and the Node trial
      before freezing the interface. Keep experimental dependencies local.
- [ ] P6.1 Canvas renderer maps same scene outlines, transforms, paint and text
      to the [portable drawing context](07-renderers.md#portable-raster-drawing).
      Verify F20–F32 projections, highlights, DPR and lifecycle.
- [ ] P6.2 Shared hit test for optional Canvas pointer interaction; accessible
      companion controls (or explicit static mode by default).
- [ ] P6.3 Export PNG from detached scene with width or pixels/u, transparency,
      allocation limits, safe Blob handling. Optional JPEG/WebP after PNG test.
- [ ] P6.4 Export self-contained static SVG from a clean scene in bare Node.
      Verify F33, explicit crops and both inclusion flags in SVG and PNG.
      Optional standalone HTML export if M3 foundation supports it.
- [ ] P6.5 Run S06, test dimension/alpha/text/clip, WebKit and mobile memory,
      three-way comparison, contrast, F16 stress and C08 captured appearance (R16).
- Gate: three backends conform to geometry, export SVG+PNG opens independently,
  clean output by default, interaction capability honest. Require F33 and
  recorded S07 evidence (R07/R08/R11/R18/R19/R21).
- [ ] C4 Generate Keyviz SVG/PNG illustrations and thumbnails, finish example
      exports and compare page; show independent Canvas alongside DOM views.

## M7 — Consumer experience and internal 0.1 milestone

- [ ] P7.1 Complete playground: local JSON/file drop, explicit/auto format,
      side-by-side renderers, layers/variants/themes, inspector/diagnostics,
      canonical JSON and export. Mobile-responsive.
- [ ] P7.2 Build and document local subpath exports, CSS, declarations,
      README quickstart, vanilla JS and TypeScript demos, optional custom
      element. Verify the [private manifest and local tarball](11-testing.md#private-package-check)
      in an isolated consumer. No registry lookup for Keyviz.
- [ ] P7.3 Browser matrix, screenshots, accessibility and security negative tests,
      performance and bundle checks, license/provenance/notice review.
- [ ] P7.4 Update design docs to implemented truth, compatibility table, limitations,
      changelog and test commands. Record internal 0.1 after acceptance gates.
- [ ] C5 Complete catalog build and reference pages, static server README,
      local package smoke checks, cross-browser/mobile and content review.
      See [consumer example acceptance checks](14-catalog-example.md#consumer-acceptance-checks).
- Gate: R01–R12 and R15–R21 requirements and [acceptance tests](01-scope.md)
  satisfied or explicitly deferred with user-facing limitation. Every shipped
  capability needs its working example and passing browser check. Keyviz remains
  private. No package publication, release upload or deployment step.

## M8+ — Optional extensions, prioritized independently

1. Logical import QMK keymap JSON, VIA and Vial saves, Bazecor Sonsei backups; board resolution and
   identity; catalogs and tap/hold/transparent labels.
2. Local keycap assets and sprites, nine-slice/tint/size policy; texture painter
   across HTML/Canvas, fallback for irregular caps.
3. Add connectors between combo keys, firmware combo interpretation,
   heatmaps, finger assignments and multi-layer sheets. Simple themed
   groups and binding queries already belong to R19.
4. External formats: ZMK converted physical tuples, Keymap Drawer inputs,
   Ergogen resolved geometry, KiCad. Offline layout registry if needed.
5. [Bazecor-inspired keyboard editor](#bazecor-inspired-keyboard-editor).
6. Optional `keyviz/node` PNG adapter after S07 and dependency review.
   Consider web components and additional private packages independently.
7. [Standalone KLE file import](05-adapters.md#standalone-kle-files) only
   for a concrete editor-export use case. Revisit font inheritance and
   parser distribution then. Raw editor syntax needs a separate decision.

### Bazecor-inspired keyboard editor

Future standalone consumer, separate from the [read-only Sonsei catalog
preview](14-catalog-example.md#sonsei-layer-preview) at C1. Start with a
local draft, key reassignment, layer names and ordering, per-layer colors,
undo/redo and discard. Keep application history outside Keyviz and prove
the editing loop using public actions, selection events, `replaceKeymap`
and appearance updates. Evaluate backup import/export after the logical
adapter is available. Device communication, firmware writes, geometry
editing and 3D each require separate decisions. No editor work blocks 0.1.

## Workflow and definition of done

For every implementation task, complete the following checks.

- Link requirement ID, milestone, dependencies and acceptance tests.
- Start from current docs and fixture (write test first if feasible).
- Implement smallest coherent change; keep boundary rules, no unrelated styling
  or dependency changes. Add/adjust docs, tests, notices and limitations.
- **R17 — Every new or changed user-facing library capability must have a
  working [Expo example](17-expo.md#page-contract).** Add one or extend an
  existing example in the same change. Use only supported exports from the
  local build and show the actual runnable source and required inputs.
- Register or update the route, requirement and browser test in the Expo index.
  Exercise a meaningful action, verify its visible result and check reset where
  stateful. Follow the [browser checks](11-testing.md#expo-browser-checks).
  Record the route, expected result, command and outcome with the task.
  A screenshot, code snippet or playground demo alone cannot close it.
- Internal-only tooling, research and refactors with unchanged public behavior
  need no new page. Run affected example checks for regressions.
- For shared features record the applicable [F20–F34 cases](11-testing.md#fixture-matrix)
  and compare controlled and managed use, independent views and clean
  exports. Include the bare Node command for any headless claim.
- Run affected tests, typecheck/build, and relevant browser/export checks.
- Commit reviewable changes with descriptive message. Record any architecture
  deviation in a [proposed ADR](adr/README.md); respect accepted ADRs and
  update the contract when a change is approved.

For M0a, reproduce the [development checks](19-development.md#verification)
from a clean checkout, including the offline corpus and browser smoke test.
Keep tests and fixtures outside package compilation. See the
[checkpoint handoff](../PLAN.md#m0a-handoff) for evidence and approval status.
