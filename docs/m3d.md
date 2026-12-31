# M3d — Controlled state and renderer review

## Controlled state (M3s)

P3.8 compares a host-owned keyboard with one managed by the optional
controller. Both show the [same paired layout and keymap](examples/expectations.json)
with SVG, so the comparison changes state ownership, not renderer backend.

- **Host-owned:** call `createState` and `reduceState` from `keyviz/core`.
  Keep the returned state in the host, and compile and update the view only
  when the reference changes. Use the result of a separate `setHighlights`
  reduction to compile local paint without replacing the shared snapshot.
- **Managed:** call `createKeyboard` from `keyviz/controller` and `attach`
  from `keyviz/viewer`. The controller commits shared changes and notifies
  subscribers; the attachment applies `setHighlights` only to its view.
  Detach the view and unsubscribe before disposing the keyboard.

See the [host-owned API](08-api.md#host-owned-state), [controller contract](08-api.md#controller-contract)
and [view-local state decision](adr/0030-view-local-state.md).

## Review in Expo

Start the [local preview](../expo/README.md#local-preview). Open
[`/interaction/controlled/`](http://127.0.0.1:8001/interaction/controlled/)
at 375 and 1280 CSS px. Repeat in **View source → Open example on its own**
(`/interaction/controlled/example.html`). The diagrams stack on the phone
width and sit side by side on desktop. Tab to the labeled controls and use
Space to replay the steps. The diagrams are static; the text below each one
reports the current layer, choice, mode, selected IDs, and ordered key names.

| Action | Expected result |
| --- | --- |
| Open the page | Both start at Base, One space, Light, no selection. Host changes, managed revision and notifications are all zero. Q/Ctrl, Enter, Space and Vol appear in order. |
| **Select k1 and space**, then **Split spacebar** | Both keys are selected at first; after Split only `k1` stays selected. Backspace appears on the right. Revision and both counters reach 2. |
| **Set layer to nav**, then **Rename Navigation to Movement** | Home, End, the transparent marker, Delete and Vol appear. Renaming updates the layer name on both sides, not the `nav` ID, selection or legends. Revision and counters reach 4. |
| **Try unknown layer**, then **Repeat current layer** | Both report `UNKNOWN_LAYER` at `/layer` and keep Movement, the drawing, and the counters. The repeat clears the error without committing a change. |
| Check **Highlight k1 in host view**, then **Highlight k1 in managed view** | Each checkbox adds a blue mark to its own diagram only. Selection, revision and notifications stay put. |
| **Switch to dark**; try the rejection and repeat again, then clear the host highlight | Both backgrounds and highlight colors change. Selection stays at `k1`; revision and counters reach 5. Neither the rejection nor the repeat removes a mark. Clearing the host highlight removes only that mark without changing the counters. |
| **Reset** twice, then **Select k1 and space** | Each reset starts both snapshots over at Base/One/Light, clears both marks and the diagnostic, restores zero counts and keeps focus on Reset. The next selection produces exactly one managed notification. |

The source panel copies the actual starting HTML, JavaScript, shared CSS and
paired JSON. Serve them over HTTP with the import-map paths pointing to the
local built modules, or use the matching private package exports in a build.
If `keymap.json` is unavailable the page names it and retains the source and
navigation; restore the file and reload to recover.

## Technical checks

- [F34](11-testing.md#additional-contract-checks) checks the whole shared
  scene and state after every step, no-op identity, error code/path, exact
  notifications, caller edits after map replacement, and unchanged historical
  snapshots. The browser check extends the replay to view-local paint and dark
  mode, copies the staged source and exercises failure and reset.
- The offline [packed consumer](../tests/browser/renderer-package.spec.ts)
  runs the two state paths with no DOM or DOM type library. It also drives a
  standalone SVG using only the packed core and renderer, without loading the
  controller, viewer, controls or any stylesheet.

Reproduce the focused checks with:

```sh
npm test -- tests/unit/controller.test.ts tests/unit/keyboard-state.test.ts
npm run stage:expo
npx playwright test tests/browser/expo.spec.ts tests/browser/renderer-package.spec.ts --grep 'interaction/controlled/|Expo links all staged ready routes|packed viewer'
```

These P3.8 checks are not physical-device or screen-reader review.

## Renderer review in Expo (P3.5)

Start the [local preview](../expo/README.md#local-preview) and open
[`/renderers/review/`](http://127.0.0.1:8001/renderers/review/). Try 1280 and
375 CSS px in Light and Dark, then repeat in a desktop browser at actual
**200% browser zoom**. At the wider width SVG is on the left and HTML is on
the right; on a narrow window they stack. **Review** renders each board at
44 CSS px/u, **Detail** at 64 CSS px/u. These scales do not shrink with the
window, so scroll each frame to reach off-screen keys. The browser zoom and
Drawing scale are different controls. Use a trackpad, swipe, Shift+wheel or
Tab to a frame and press Left/Right. Tab again to enter its keys.

| Action | Expected result |
| --- | --- |
| Open the page | Zoom65 has 66 keys and a round Vol control; Prophet has 58 keys and two inert blockers; Sonsei has 56 keys. All pairs start in Light, Review scale, with no selection. |
| Scroll Zoom65 right in each backend | Read **Backspace** end to end. Click inside the knob and then in a corner outside its circle. Only the inside click selects `k14` and counts. The gap left of the bottom arrows is inert. |
| Tab to a key and hold Space; release, then Tab to the next key | Only the active view thickens the edge while held and shows focus. Release selects once in both views. After Tab, the selected inset edge remains on the first key and the outer focus ring moves to the next. Enter activates once; Escape clears selection without moving focus. |
| Scroll Prophet to inspect both bottom-row blockers | The blockers flank the 7u Space area; neither activates or takes focus. Check **Caps Lock** and **Backspace** in both renderers. |
| Select Sonsei's inner right thumb (`k56`) and choose `1 · Synthetic layer 1` | **1056 → 1116** in both drawings, their accessible names and the raw token readout. Selection stays on `k56`, focus stays on the layer picker, and Zoom65 and Prophet keep their own selections. At the tiny overlapping corners the topmost fixture keys (`k51`, `k57`) win in both renderers. |
| Switch to Dark, then Detail; resize | The controls apply the palette to all pairs explicitly. Detail redraws larger without changing key geometry, layer or selection. Inspect long labels, gaps and the complete focus ring at each end of the scroller. |
| Reset twice and activate again | Light, Review scale, no selection, zero activations and layer 0 return, with scroll frames at their left ends. Reset keeps focus and the next key activates once. |
| Block `sonsei-keymap.json` and open the route | Sonsei names the missing input and the layer picker is disabled. The other two pairs, navigation and source remain usable. Stop blocking and press **Retry Sonsei**. Only Sonsei loads, using the current page mode. |

**View source → Open example on its own** runs the same page without the
Expo shell (`/renderers/review/example.html`). The source panel copies the
actual module, HTML, CSS, native JSON and license texts. For another local
HTTP root keep the import-map paths to the built `lib/` files and copy the
styles and data beside the source as indicated. There are no vendor images,
raw definitions or device backups. The [fixture provenance](../tests/fixtures/keyboards/README.md#provenance-and-redistribution)
applies to the unmodified Zoom65 native knob, Prophet native WKL and Sonsei
native geometry. The knob diameter is symbolic and Sonsei uses approximate
rectangular thumbs. The Zoom65 and Prophet reading-order legends and role
assignments are Expo-only; the original synthetic Sonsei map is unmodified.

### Measurements and visual evidence

The [P3.5 browser checks](../tests/browser/renderer-review.spec.ts) compare
painted views, not two calls into the same geometry code. The oracle uses
fixture row extents plus the specified 0.15u padding and hand-derived Sonsei
corners (source coordinates divided by 65 and rotated about each group
pivot). Independently measure SVG hit-shape landmarks through the browser's
SVG screen transform and HTML landmarks from the actual button's transformed
DOM anchors. Measure each backend against the authored locations and against
its peer, within **0.5 CSS px**. Separate `elementFromPoint` and actual
pointer inputs test the round hit region, gap, blockers and thumb overlaps;
corner measurements on the knob describe its enclosing square, not its hit
region. A 64 px/u recheck exercises host resize. Backspace line boxes and
sampled legend/face pairs are also checked for horizontal fitting and at
least 4.5:1 contrast.

Measured maxima over all four 44 px/u combinations (375 and 1280 CSS px,
each Light and Dark), on macOS 27.3 with DPR 1, the default flat palettes
and local system sans-serif (no font file pinned for this exploratory review):

| Headless browser | Corner error (CSS px) | SVG–HTML difference (CSS px) |
| --- | ---: | ---: |
| Chromium 161.0.8219.4 | 0.0279 | 0.0031 |
| Firefox 162.0.1 | 0.0157 | 0.0115 |
| WebKit 27.2 | 0.0280 | 0.0031 |

Inspect the start, middle and end captures to see the entire board at each
width; the keyboard walkthrough also captures separated selection/focus
and the scrolled-to knob. The Chromium captures show intact Backspace and
Caps Lock, visible focused rings, crisp gaps and the expected Sonsei overlap.
The Firefox dark Zoom65 and WebKit knob focus spot checks agree. HTML small
text is visibly heavier than SVG in places in Chromium, most noticeably in
Dark. The focus backing is also more prominent in HTML. Native paint is not
pixel-identical; keep baselines separate. The review frame handles Left/Right
only while it has focus because native WebKit frame scrolling did not handle
those keys. Firefox returns an empty bounding box for the nonpainting clip
shape, so the test reads its rectangle geometry instead. Neither finding
required a renderer or fixture change. No screenshot goldens were made.

```sh
npm run stage:expo
npx playwright test tests/browser/expo.spec.ts --grep 'Expo links all staged ready routes'
KEYVIZ_REVIEW_SCREENSHOTS=1 npx playwright test tests/browser/renderer-review.spec.ts --browser=all
```

The screenshot switch writes local inspection artifacts under the Playwright
output directory, not snapshots to approve. Test widths and Detail scale are
not substitutes for actual browser zoom. Independent review used Chromium 161 on macOS, system-ui, actual tab zoom
200% (1280 → 640 CSS px, DPR 2). Both palettes and backends supported
local scroll, keyboard activation, shared selection and thumb layer changes.
The authored overlap at k56/k57 remains visible. Separate SVG/HTML baseline
decisions are reserved for the maintainer.
This review is not a physical-device, screen-reader or cross-platform font
assessment.

### P3.5 technical checklist

- [x] Stage and compare the three existing native fixtures through built public
  exports, one controller per pair; provide the raw Sonsei layer explorer.
- [x] Exercise 375/1280 CSS px, both palettes, rotation and shape hits, local
  scroll and focus, pointer and keyboard input, shared vs independent state,
  resize, failure recovery, and double reset. Inspect screenshots at DPR 1.
- [x] Register the page, source and behavior in the Expo inventory. Verify
  local-only execution and that the staged fixture bytes and notices match
  the originals. Results: 27 focused Chromium/Firefox/WebKit checks, 94 full
  Chromium checks, 310 unit tests and 5 catalog checks passed; lint, types,
  build, privacy and fixture verification passed.
- [x] Independent measurements and actual 200% browser zoom walkthrough.
- [x] Maintainer approved both the SVG and HTML visual references at `f0ac72a` as separate baselines. No golden images were committed.

## E3 Expo completion

The final E3 assignment adds examples and browser coverage only. It does
not change package exports, dependencies, renderer behavior, fixtures or
baselines. Start the [Expo preview](../expo/README.md#local-preview) and try
these actions at 375 and 1280 CSS px, both directly and using **View source →
Open example on its own**.

| Route and E3 coverage | Action and expected result |
| --- | --- |
| [`/integrations/plain-html/`](17-expo.md#copy-a-plain-html-embed) — minimal embed, host event, physical layout, lifecycle | Release Space on Esc: one keyboard activation and selection. Switch from Two keys to Single key: Esc and Tab are gone; Enter starts unselected. Click Enter for one pointer activation. Dispose twice, then Reset and mount twice: one live SVG returns, with no stale selection or handlers. Copy the exact two source files to a blank local HTTP root with the built `lib/`, without the Expo shell or its styles. Block `lib/svg.js`, check the diagnostic, restore it and reload. |
| [`/appearance/themes/`](17-expo.md#worked-appearance-example) — theme studio and host appearance | Set the first key role to Accent, apply `#71388D` in Light, and compare live swatches and both painted first keys. The independent keyboard does not change. Switch modes and back. Try invalid JSON, an invalid color and the incomplete inactive palette. They leave the last valid drawing, theme and layer intact. Copy applied JSON while the draft is invalid, restore the draft or reset the entire example. |
| [`/keymaps/layer-switching/`](17-expo.md#worked-example-and-acceptance-test) — synchronized layers, local input and external pressed state | Toggle **Hold first key in SVG**: only its edge thickens, with no activation, selection or revision change. Then use native Space and Escape; replace and restore the map; check that invalid targets roll back. Reset twice to clear the host hold and exercise the original walkthrough again. |
| [`/renderers/keyboard/`](m3a.md#review-in-expo) and [`/controls/shared-keyboard/`](m3c.md#review-in-expo) — SVG/HTML, resize, mixed controls and subscriptions | Compare shape hits and local resizing; verify paired selection and logical layer or spacebar changes. Switch layers from viewer, standalone and host controls; repeat a choice for no additional revision. Test system mode and an external theme change. |
| [`/views/overview-detail/`, `/interaction/highlights/`](m3v.md#review-in-expo) and [`/interaction/controlled/`](#review-in-expo) — independent camera and paint, external state | Frame one view independently, keep physical highlights across layer changes and remove stale binding matches. Replay the host/managed actions, rejection and reset with matching state. |
| [`/renderers/review/`](#renderer-review-in-expo-p35) — synthetic Sonsei explorer and independent boards | Select k56 and switch 0 → 1. Both backends retain selection and report the raw token **1056 → 1116**. The example and inputs are unchanged; the full P3.5 walkthrough still applies. |

The [browser suite](../tests/browser/expo.spec.ts) uses a separate local
HTTP origin for the copied embed. That server has only the files copied from
the clipboard and the built ESM, so no Expo asset can satisfy a hidden
runtime dependency. The theme check pastes the copied JSON back into the
editor and applies it, and forces a clipboard denial to exercise manual copy.
Appearance and embed checks assert both shell and standalone variants at each
width. The index walkthrough also checks all 12 ready routes, their sources
and local-only requests.

```sh
npm run test:browser -- --reporter=line
npx playwright test tests/browser/expo.spec.ts tests/browser/renderer-review.spec.ts --browser=all --grep 'plain-html/ works|appearance/themes/ works|synchronized layer switching also works|P3.5' --reporter=line
npm run lint && npm run typecheck && npm test && npm run check:privacy && npm run test:fixtures
```

The full local Chromium run passed 104 checks, including the isolated copy,
clipboard denial, interrupted asset loads and all ready routes. Another 54
checks passed across Chromium, Firefox and WebKit for the embed, theme
studio, layer walkthrough and complete P3.5 review. The native clipboard
checks ran in Chromium. Lint, typecheck, 310 unit tests, privacy, fixture
verification and five catalog regression checks also passed.

The minimal embed uses SVG and inline native data; SVG/HTML synchronization is
covered on the separate renderer and layer pages. The theme studio edits
one accent fill directly and accepts the entire theme in its JSON editor.
It inspects palette tokens rather than per-key paint resolution, and does
not persist themes. Clipboard writing depends on browser permission;
manual copy works without it. This is not physical-device, screen-reader
or visual baseline approval. C1 and the E7 inventory reconciliation remain
separate.
