# Keyviz • Maintainer review checklist

[Current assignments and approval status](../PLAN.md) · Internal 0.1

[Roadmap](12-roadmap.md) · [Testing](11-testing.md) · [Accepted ADRs](adr/README.md) · [Expo](17-expo.md) · [Catalog](14-catalog-example.md)

## How to use this list

The eight milestones M0–M7 are the roadmap's review gates. The smaller assignments give Sol a stopping point and a way to show its work. Review reports at M0–M2 and reserve hands-on time for M3–M7. Check M3a early to catch rendering mistakes before visual polish. Use these checkboxes in the PR review. Record the decision in the plan so this checklist can be reused.

- **You** judge the behavior, visual quality, authoring experience, acceptable trade-offs and accuracy of your board descriptions.
- **Sol** supplies repeatable tests, exact outputs, negative cases and a working example for every new user-facing capability. Treat an unrun check as unknown.
- **Identifiers** use P for implementation work, E for Expo, C0–C5 for catalog stages, C01–C08 for control tests, F for fixtures and S for research experiments.

### Evidence for every handoff

- [ ] Commit or PR, assignment, requirements, matching tests and updated roadmap boxes.
- [ ] Commands run, outcomes, regressions, skipped checks and unresolved decisions. Include one failure case and how the application recovers.
- [ ] For a user-facing change, open the Expo link directly. Change something, inspect the result, reset twice and repeat. Check that the displayed source is the source that ran. A screenshot alone cannot prove interaction.
- [ ] Ask for the built-package example and a test run with outside requests blocked. Internal-only changes need relevant regression checks.
- [ ] If an accepted decision needs to change, review a replacement ADR. Leave the existing decision intact.

**Review note to reuse**

- Milestone / commit
- What I tried
- Expected and actual result
- Evidence or issue link
- Outcome — pass / fix and repeat / explicitly defer with documented limitation

## M0a setup review

This is the first approval point. The expected result is a working development environment. The keyboard renderers come later.

- [ ] Follow the [setup instructions](19-development.md) from a clean checkout. Check `npm ci` with the exact CI pair and with Node 26 and its bundled npm. Both should leave the lockfile unchanged. Verify that a Node version below the minimum fails with `EBADENGINE`.
- [ ] Run `npm run lint` and verify that both Oxlint and Oxfmt pass. Run `npm run format` in the clean checkout and confirm `git diff` stays empty.
- [ ] Run `npm run dev` and open the URL Vite prints. Choose **Check package privacy** and expect **Keyviz is a private package.** Verify that `npm run test:browser` covers the same interaction in the production build.
- [ ] Review the privacy guard and its failures for missing, false and string values. Check that CI has no publication or deployment step.
- [ ] Confirm there are no runtime dependencies or premature parser, rendering, Expo or catalog features.
- [ ] Record approval or requested changes in the PR. After approval and merge, resume with M0b.

## M0 — Can we build this reproducibly?

**Review the setup and dependency decisions.** Use the [M0 handoff](../PLAN.md#m0-handoff)
and [trial guide](research/trials/README.md). The drawings are isolated research
examples. Production keyboard rendering starts at M3.

- [ ] **M0a · P0.1–2** Review the clean-checkout results for the commands below, pinned environment, lockfile, smoke test and CI. Every first-party package declares `"private": true`. Confirm that missing, false and string values fail the guard. There is no publish job, registry credential or deployment step.
- [ ] **M0b · P0.6** Inspect one valid and one malformed [input](../tests/fixtures/synthetic/README.md). Check that expected answers preceded the comparison. Verify why the two packed variants have equal bounds and different coverage.
- [ ] **M0c · P0.3 · S01** Compare [both KLE parsers](research/s01-kle.md). Review the F06 rotation and packaging results. [ADR-0024](adr/0024-kle-parser.md) supersedes ADR-0014, keeping the research and postponing parser selection until M5.
- [ ] **M0d · P0.4 · S02** Check the [rotated key, encoder corner and Enter notch](research/s02-geometry.md). Review [ADR-0025](adr/0025-owned-geometry.md) on owning transforms and picking.
- [ ] **M0e · P0.5 · S03** Inspect [the exact error paths](research/s03-validation.md), including two simultaneous errors. Review [ADR-0026](adr/0026-schema-generation.md) on generating types and precompiling validators.
- [ ] **M1 scope** Review [compact authoring](adr/0027-compact-authoring.md) and its defaults before assigning M1.
- [ ] **E0** [Stage and open Expo](../expo/README.md#local-preview). Filter to Keymaps, clear, try a missing topic, clear and reload. Confirm there are no simulated examples and Expo stays out of the package.
- [ ] **C0 · M0–M1** Review your board details, switches, colors and draft introductions. Check Eon75 and WT65-F provenance or pending status. C0 can continue into M1 without blocking the M0 core gate.

**Pass when** a fresh checkout works, the three experiment reports explain the decisions and no speculative dependency has entered the runtime. Revisit estimates before assigning M2.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
python3 tests/fixtures/keyboards/tools/verify_fixtures.py
npm run test:browser
```

Use the development setup instructions for browser prerequisites. Review any skipped checks explicitly.

## M1 — Can the model describe the keyboard correctly?

Use the [sample layout](examples/layout.json), [map](examples/keymap.json) and [independent answers](examples/expectations.json). Expect structured output before a visual keyboard.

- [ ] **M1a · P1.1** Load and round-trip the native documents. IDs, dimensions, shape types, option choices and addresses survive.
- [ ] **M1b · P1.3** Change a width to zero. Expect `INVALID_SHAPE` at `/layouts/0/elements/0/shape/w`. Ask for coverage of duplicate IDs, invalid contours, oversized documents and unsupported versions.
- [ ] **M1c · P1.2** Confirm that Backspace at (1,1) is dormant with one spacebar and appears on the right when split. An undeclared address such as (1,99) fails. Encoder push and turn actions can coexist.
- [ ] **M1d · P1.4** Compare all four states below. Test a missing map, replacement, an invalid layer and an empty active layout. A rejected change leaves the previous state intact.
- [ ] **M1e · P1.5** Verify native JSON in Node without a DOM. Malformed, ambiguous or oversized inputs return useful diagnostics.
- [ ] **M1f · P1.6** Review [ADR-0027](adr/0027-compact-authoring.md). Expand the [four-key example](05-adapters.md#compact-authoring). Expect one layout, a 6.25u spacebar and a circular knob without inferred addresses. Check that the expanded JSON reloads unchanged.
- [ ] **C0** [Build the catalog](../site/README.md) and review the eight profiles. Check the owner-provided details and sample labels, especially the Eon75 and fixed WT65-F references. Unverified builds can remain pending.
- [ ] **E1** In Expo, change the compact spacebar width to zero. Expect `INVALID_SHAPE` at `/keys/2/w`. Restore 6.25 and compare the result with hand-authored native JSON. Confirm that you could fix the problem from the message alone.

| Choice | Layer | Active bodies | First key | Space position(s) |
| --- | --- | ---: | --- | --- |
| Single | Base | 4 | Q / Ctrl | Space |
| Split | Base | 5 | Q / Ctrl | Space, Backspace |
| Split | Navigation | 5 | Home | Transparent, Delete |
| Single | Navigation | 4 | Home | Transparent |

**Pass when** switching choices is reversible, labels follow the active layer and the parser rejects invalid data without guessing. [ADR-0017](adr/0017-binding-resolution.md) explains the spacebar test.

## M2 — Can we trust the geometry and shared state?

Review the [numeric examples](examples/expectations.json) and Expo inspector. Sol should demonstrate precise numbers now, before screenshots become the main review surface.

- [ ] **M2a · P2.1** Rotate the sample around its off-center pivot by 90°. The two local points (0,0) and (1,0) land at (1,2) and (1,3). Applying the inverse recovers the inputs.
- [ ] **M2b · P2.2 · S04** The paired concave key has area 2.5 square units and one exterior contour. Its missing corner never activates that key. Review the shape-union experiment and invalid rings.
- [ ] **M2c · P2.3** (4,0.5) hits the round encoder. (3.51,0.01) misses. Cover negative origins, empty boards, overlap and the shared edge between space keys.
- [ ] **M2d · P2.4–5** The example content spans (−0.5,0) to (4.5,3.5). With padding it measures 5.3 × 3.8 units. Repeated compilation gives the same scene. Both full theme palettes preserve geometry.
- [ ] **M2p · P2.9** Inspect the planned synthetic F20–F27 cases. Full-size ANSI/ISO have 104/105 keys, TKL has 87. Check Alice, 40%, JIS, two encoders, left numpad and portrait layouts. Prepare Alice and the encoders before M2f.
- [ ] **M2e · P2.6** In a 530 × 380 host, zoom 2× at (115,315), then pan (10,−5). At (125,310), the shared edge picks the right space. Isolate the left one and the same point picks left. An empty filter produces no hits.
- [ ] **M2f · P2.7** Query Backspace before and after splitting. Expect zero then one match. A Ctrl hold matches k1. Check overlapping group priority, independent selection and invalid style rollback.
- [ ] **M2g · P2.8** Replay F34 with host-owned state. A repeated action returns the same object. Invalid input preserves previous snapshots.
- [ ] **E2** Open `/layouts/scene-inspector/` and follow the [review steps](m2.md#review-in-expo). Compare the results with the hand-authored answers, then reset twice and try the standalone source.

**Pass when** core tests run without browser APIs. Expect pure math within approximately 10⁻⁸ keyboard units. Sol should demonstrate the underlying checks for F20–F31 and the host half of F34.

## M3 — Does it feel right to use?

**This is the most important hands-on review.** Start with the unstyled version at M3a. Return for a full review before approving screenshot baselines. Try a desktop browser and a phone.

- [ ] **M3a · P3.1–2** Follow the [renderer walkthrough](m3a.md#review-in-expo). Compare the same keyboard in SVG and HTML. Resize both views and pick keys around the edges of a rotated key, the ISO notch and the knob. Expect matching positions and hits, and exactly one activation from the initiating backend. Confirm HTML has real buttons and SVG has independent geometry. Review the local packed, unbundled ESM and CSS smoke results.
- [ ] **M3b · P3.3 · C06** Use the [synchronized layer example](17-expo.md#worked-example-and-acceptance-test). Hold Space on a focused key in each view: only that key shows a ring and held edge. Both views select on release, once. Toggle either highlight and watch only its view repaint with no shared revision; Navigation removes the Enter mark but keeps the physical mark. Change Home to Top, reject the invalid edit, then restore Home. Ask for simultaneous holds, cancellation, failed theme rollback and repeated disposal evidence.
- [ ] **M3c · P3.4/P3.6 · C01–C05** Follow the [mixed-controls walkthrough](m3c.md#review-in-expo) and [host-only appearance example](17-expo.md#worked-appearance-example). Try built-in, standalone and page-owned controls. One layer change updates them all once. Repeat the same choice for zero extra revisions. Remove or rename a layer. Scope one selector’s style without affecting its sibling. Try light, dark and system mode, then change the theme externally. Layer, selection and geometry should survive. Check the flat knob and the continuous ISO edge in Light and Dark.
- [ ] **M3v · P3.7** Follow the [two-view walkthrough](m3v.md#review-in-expo). Zoom one view, pan, fit a cluster, crop and isolate. The sibling keeps its framing. Tab and tap cannot reach hidden keys. Reset restores the board. Highlight a chord, select an unrelated key and switch layers. Physical highlights stay while the Enter query updates.
- [ ] **M3s · P3.8** Follow the [controlled state walkthrough](m3d.md#review-in-expo) with host-owned state and the controller. Look for identical IDs, labels, selection, paint and rejection behavior. Try local highlights and shared dark mode, then reset twice. Verify that the packed core pulls in no controller or UI.
- [ ] **M3d · P3.5** Follow the [renderer review walkthrough](m3d.md#renderer-review-in-expo-p35). Compare Zoom65, Prophet and Sonsei at 375 and 1280 CSS px, both modes and 200% browser zoom. Check legends, clipped rings, gaps, scrolling and selected versus focused states. Ask for measurements within 0.5 CSS px. Approve visual baselines separately per backend after reviewing them.
- [ ] **E3** Try the [layer walkthrough](17-expo.md#worked-example-and-acceptance-test) and the [additional examples](17-expo.md#additional-example-checks). Copy the minimal embed to a blank page. It must work without the Expo shell.
- [ ] **C1** Follow the [catalog walkthrough](c1.md). Review Zoom65’s symbolic knob, Prophet’s WKL blockers, Sonsei’s named layers, the separate layout references and the standalone embed. Check the catalog at desktop and phone widths. The catalog should feel like your collection without treating uncertain build details or geometry as confirmed.

### Sonsei acceptance walkthrough

1. Open `/boards/sonsei.html`. The keyboard and compact Layer picker should feel familiar to a Bazecor user. The surrounding page keeps the catalog design. Look for the example-map and approximate-thumb caption.
2. Select the inner right thumb, k56. Use the keyboard to switch **0 · Base → 1 · Navigation**. Enter becomes Esc, J becomes ← and k56 stays selected. Focus remains on the picker.
3. Switch light/dark mode. The layer and thumb selection survive. Go back to Base with touch or pointer. The original legends return. Try all ten sample layers.
4. Repeat in SVG and HTML. Check the two angled groups and eight thumb keys. Confirm all 56 keys can be reached and no device connection or editing controls are needed.
5. Block the named example map. Expect a readable article, a hidden picker and “Example layers unavailable”. In the separate layout reference case and Expo fixture, k56 should still show the raw 1056 → 1116 transition.

**Approval points** · Review M3a, M3c, M3v, M3d and C1 separately. Include M3b evidence at M3c and M3s evidence at M3d.

**Pass when** you would be comfortable embedding the diagram in your own site. Hold visual approval for wrong hit areas, stale labels, focus loss or unreadable mobile text, even when unit tests pass.

## M4 — Can the library import resolved QMK board layouts?

- [ ] **P4.1** Review independent native and QMK expectations for F01 and the WT60-D. Confirm the native ISO shape, stepped key, rotated cluster and literal legend tests still run.
- [ ] **P4.2** Choose QMK named layouts explicitly. The paired Planck example has 47 keys for the 2u center and 48 in the first layout. Check that the selected layout visibly changes.
- [ ] **P4.3** Try explicit and automatic format selection. Submit ambiguous or incomplete input and look for a diagnostic that explains the next step. Bare KLE rows must fail cleanly. No invented geometry.
- [ ] **P4.4** Compare the same imported scene across SVG and HTML. The WT60-D ANSI reference has 61 keys and 15 × 5 units of content. The QMK rectangular ISO Enter and native union differ at (13.625, 1.5). Only the union hits Enter. Review [known source differences](11-testing.md#source-comparisons).
- [ ] **E4** Follow the [Expo walkthroughs](m4.md#e4--keyboard-anatomy-and-common-scale-comparison). Inspect Enter alone and the full-board pick at the ISO lip and notch; check the selected key's pivot and matrix. Compare a 1u key on each board at the same CSS scale, switch layouts and confirm selections stay independent. Test the phone layout and reset twice.
- [ ] **C2** Follow the [catalog walkthrough](m4.md#c2--catalog-pcb-and-format-references). Verify the labels for compatible references, unconfirmed installed PCBs and pinned Eon75/WT65-F inputs. Inspect the native ISO lip, independent selections on the comparison page and Jules’s synthetic layer controls. Check format notes and notices without JavaScript.

**Pass when** the supported subsets are documented and every unexplained geometry difference has been investigated. Logical firmware saves remain future work.

## M5 — Can physical variants change safely?

- [ ] **P5.1–2 · S05** Inspect the internal row reader decision and packaging evidence. Load VIA and Vial definitions and confirm that metadata stays off keycaps. Standalone KLE rows remain unsupported. Cycle Planck choices through the expected 47/48/46/44 counts. Alternate keys should appear in place without stray keys off the board or shifting the entire drawing. Ask for translated-pivot, equal-bounds/different-gap and ambiguous-input cases.
- [ ] **P5.3** Try the MacroPad encoder. Press, clockwise and counterclockwise have separate actions. Its display stays inert. Check that the older Zoom65 VIA definition does not silently acquire a turn address.
- [ ] **P5.4** Switch Prophet to WKL. Confirm 58 active keys and two inert blockers. Neither blocker takes focus. When a selected key disappears, its selection clears. Returning to the original variant restores its binding.
- [ ] **P5.5 · C07** Use both library and external layout controls. Switching logical layers preserves the physical choice. An incompatible map leaves the previous layout, control values and focus intact.
- [ ] **E5 / C3** Exercise the variant configurator, Lily58 split layout, ISO Enter, Planck, Prophet, Zoom65 and MacroPad reference pages. Compare source limitations with the notes on screen.

**Pass when** invalid combinations fail visibly and safely. Watch for selection jumping to another key that reuses the same electrical address.

## M6 — Can I use the exported assets?

- [ ] **P6.0 · S07** Read the portable drawing report before freezing the interface. Look for a real Node raster trial, font and dependency details, platform limits, failures and cleanup. Production Node PNG is optional for 0.1.
- [ ] **P6.1–2** Compare Canvas with SVG and HTML. Look for matching positions and readable labels. Static Canvas is valid. Interactive Canvas needs an accessible keyboard companion and the same hit tests.
- [ ] **P6.3–4 · F33** Open downloaded PNG and SVG independently. At 120 px per unit the paired example is **636 × 456 px**. An explicit crop around both split spaces is **240 × 120 px**. Check transparent corners over a colored background. A high-DPI screen must not double the dimensions.
- [ ] **P6.4** Ask for the exact command and output from SVG generation in bare Node without browser globals. Confirm PNG works in a browser without mounting the view. A headless browser by itself does not prove bare Node support.
- [ ] **P6.5 · S06 · C08** Start an export and change layer, theme or OS mode immediately. The file retains the original scene. Check clean, highlighted, interaction-only and combined output. No toolbar appears. Ask Sol to demonstrate safe failure for an oversized image and report WebKit/mobile results.
- [ ] **E6 / C4** Use Image Studio and the three-renderer comparison. Review real catalog thumbnails and two builds with matching geometry but distinct palettes. Browse the catalog with JavaScript disabled.

**Pass when** the actual files work outside Keyviz and the rendering report states which environments were tested.

## M7 — Would I use this private package in a fresh project?

- [ ] **P7.1** Drop a valid file into the playground, inspect it, change a layer or variant, and export. Drop a bad file. Expect an actionable warning and the last usable view.
- [ ] **P7.2** Follow the quickstart in a separate clean consumer using the local tarball. Try plain HTML and TypeScript. Confirm exported paths, styles and declarations resolve. Check the packed manifest is private and the archive excludes site, Expo, playground, fixtures and secrets. Never test privacy by publishing.
- [ ] **P7.3** Request Chromium, Firefox and WebKit reports, plus real iOS Safari and macOS checks. Try keyboard-only use, screen reader labels, forced colors, 200% zoom and narrow screens. Review malformed and oversized inputs, license notices, the 200-key stress case and measured bundle size. Treat performance targets as provisional and examine misses.
- [ ] **P7.4** Compare documentation with the shipped API and limitations. Reconcile R01–R12 and R15–R21. Record explicit deferrals and their user impact. R13 and R14 are optional extensions.
- [ ] **E7** Compare the public capability list with the Expo inventory. Every ready route must load directly, run offline against local assets, expose the source it uses and pass its behavior checks. Try a copied embed in isolation.
- [ ] **C5** Browse all eight owned builds and eight reference cases. Check that your own introductions, switches and build details are accurate or clearly marked as drafts. Verify ordinary navigation, mobile layout, static fallback, no broken imports and no private mapping or device data.

**Pass when** a new consumer can build locally, use the public API and reproduce the docs. Record internal 0.1. No registry publication, release upload or deployment is required.

## M8+ — Optional follow-up decisions

These are separate scope decisions after 0.1. Choose each based on a real use case.

- [ ] Logical saves and Bazecor backups — verify board identity, sparse positions, unsupported actions and redacted inputs.
- [ ] Keycap assets — check rights, offline availability, scaling and irregular-shape fallback.
- [ ] Advanced overlays — verify combo connectors, heatmaps and labels preserve hit testing and accessible meaning.
- [ ] Additional formats — require representative fixtures and explicit conversion limitations.
- [ ] Bazecor-inspired standalone editor — prove local remapping, layer management, colors, undo and discard using public APIs. Keep device writes separate.
- [ ] Node PNG — use the S07 evidence to decide whether installation and font portability justify an optional adapter. Evaluate web components or extra packages separately.

## Preview commands once the pages exist

From the repository root, follow the staging instructions Sol supplies in the [Expo guide](../expo/README.md) and [catalog guide](../site/README.md). Run each server in its own terminal.

```sh
python3 -m http.server 8001 --bind 127.0.0.1 --directory expo/public
python3 -m http.server 8000 --bind 127.0.0.1 --directory site/public
```

Open [Expo](http://127.0.0.1:8001/) and the [Sonsei catalog page](http://127.0.0.1:8000/boards/sonsei.html) on the same machine. For real phone checks use a separate reachable test setup. Loopback on the phone points to the phone itself.
