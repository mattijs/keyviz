# 17 — Expo interactive documentation

**R17 · E0–E7.** The [local preview](../expo/README.md#local-preview)
includes the topic index, `/layouts/compact/` (R01, R10, R17) and
`/keymaps/split-space/` (R01, R04, R10, R15, R17). Both E1 pages show
structured output. The [layer switching example](#worked-example-and-acceptance-test)
adds synchronized interactive views and host controls in P3.3. The
[appearance example](#worked-appearance-example) demonstrates flat drawing
and scoped theme changes in P3.4. The [shared controls example](m3c.md#review-in-expo)
adds an opt-in viewer, standalone controls and system color mode in P3.6.
The [M3v examples](m3v.md#review-in-expo) add mounted viewport controls and
view-local highlight groups. The [controlled state example](m3d.md#review-in-expo)
replays the same transitions through a host store and the optional controller.
The [renderer review](m3d.md#renderer-review-in-expo-p35) compares three
boards in SVG and HTML and includes the synthetic Sonsei layer explorer.
E3 also includes the [plain HTML embed](#copy-a-plain-html-embed) and the
[theme studio](#worked-appearance-example). The [QMK import example](m4.md#review-in-expo)
starts E4 with a resolved input and a named layout picker (P4.2), then shows
explicit and automatic QMK/native selection and diagnostic recovery (P4.3).
The [E4 review](m4.md#e4--keyboard-anatomy-and-common-scale-comparison) adds
WT60-D ISO anatomy and an independent, same-scale WT60-D/Planck comparison.
[Expo](../expo/README.md) teaches a
developer how to use Keyviz. Start with a small, working keyboard, change
something, inspect what changed and copy the source into a plain HTML page.

| Surface | Question it answers | Home |
| --- | --- | --- |
| Expo | How do I use this capability in my app? | `expo/` |
| [Personal catalog](14-catalog-example.md) | What can a finished collection site look like? | `site/` |
| [Playground](08-api.md#playground) | What does this input produce and how can I debug it? | `examples/playground/` |

Share the built private package and reviewed fixtures. Keep navigation,
page code and controls for each consumer independent. A catalog page or
playground feature alone does not meet the [definition of done](12-roadmap.md#workflow-and-definition-of-done).

## Page contract

An **example** answers one focused question. A **showcase** combines
capabilities into a realistic task and links back to the relevant examples.
Several related actions can share a page if each has a direct link and a
testable result. Avoid duplicating a page for each setter or backend.

1. Lead with a task title, brief explanation, initial state and expected result.
   Provide a stable URL and ordinary links back to the topic index and related
   examples. Direct loads and reloads must work without a client router.
2. Show the live result beside or above labeled controls. On phones, stack
   sections and contain any scrolling inside the keyboard or code panel.
   Preserve keyboard access, focus and meaningful text for visual changes.
3. Include a reset action for stateful examples. Restore the original inputs,
   controls, layer, selection and appearance without reloading the document.
   Release subscriptions, views, media listeners and object URLs on teardown.
4. Offer copyable source tabs for relevant HTML, JavaScript, CSS and input
   data. Explain any local import map and paths needed in a fresh consumer.
   Include API names, known limitations and a link to the relevant contract.
5. Surface failures as actionable diagnostics. Preserve source and navigation
   if an example cannot initialize. A deliberate failure example must show
   the expected diagnostic and a way back to valid input.

## Keep the source and demo together

See [ADR-0020](adr/0020-executable-examples.md) for the accepted source and test policy.
Serve the same `example.js` as an ES module and as text for the source
panel. Read styles and fixture data from the actual staged files. Use a
standalone HTML document or extract the live example markup from a clearly
marked region before scripts run. Keep the source panel and navigation out of
the copied markup. Never maintain a second hand-written copy of the demo.

When a control changes configuration, derive a separate **Current configuration**
panel from the same normalized values used by the demo. Label static source
as the starting example. Where useful, let readers copy the current options
with code that uses them. Render code and user data as literal text. No
arbitrary code execution, external editor or remote asset service is needed.

Use a static index to list the ready examples and showcases. E0 defines a
[shared inventory](../expo/inventory.json) containing stable ID, title, topic, route, requirement
IDs, source paths and browser test ID. Use it for navigation and test
discovery. A planned item cannot count as a passing example. Keep drafts out
of the runnable index. Check for duplicate IDs, broken links and unlisted
example directories during staging.

## Example inventory

Organize by task, independent of implementation order. These are coverage
targets. A single working page can cover several related rows or actions.

| Topic | What the reader can try | First evidence |
| --- | --- | --- |
| Getting started | Load local native JSON, add a map, mount the smallest keyboard and select a key. Mount a second independent instance | E1 data, E3 visual |
| Layouts | Compare hand-authored native JSON with the native layout expanded by an explicit `parseCompact` call. Inspect positions, rotations, pivots, gaps and ISO contours. Compare WT60-D ANSI/ISO, Planck, Lily58 and Sonsei. Try WKL blockers, displays and encoders | E1 data, E2 numbers, E3–E5 views |
| Keymaps | Omit or replace a map, switch layers, inspect tap/hold, transparent, disabled and sparse positional bindings | E1 resolution, E3 controls |
| Renderers | Mount the same scene, resize and activate keys. Start with SVG, add independent HTML, then compare static Canvas | P3.1, P3.2, E6 |
| Controls | Choose viewer controls, mount a selector elsewhere or use host-only inputs. Change state programmatically. Style one [selector](15-controls.md#styling-a-selector) from its wrapper and compare the unstyled sibling | E3, E5 physical choices |
| Appearance | Change palette, role and per-key overrides, legend placement and light/dark/system mode across independent boards | E3 |
| Viewports | Show overview and detail. Zoom at a point, pan, fit, crop, isolate and reset without changing the other view | E2 math, E3 DOM, E6 Canvas |
| Highlights | Query an action or name several physical keys. Change palette, layer and selection independently | E2 matches, E3 DOM, E6 output |
| Controlled use | Replay the same actions with a host store and the optional controller | E2 pure, E3 comparison |
| Interaction | Inspect activation and focus, set pressed and selected IDs externally, subscribe, configure atomically, detach and remount | E3 |
| Imports | Select a named QMK layout. Load VIA and Vial definitions and inspect physical choices, blockers and encoders. Compare explicit and automatic format selection and recover from ambiguous or unsupported inputs | E4 QMK, E5 VIA/Vial |
| Exports | Preview standalone SVG and transparent PNG, control scale or width, export an active layer and theme without transient state | E6 |
| Integrations | Copy a plain HTML/JS embed and a TypeScript consumer using the local build. Demonstrate static HTML generated with Python | E3, E7 |

E5 decodes embedded KLE geometry inside the VIA and Vial adapters. Standalone
KLE import is an [optional M8+ extension](12-roadmap.md#m8--optional-extensions-prioritized-independently).

Optional Alpine.js and HTMX recipes should demonstrate external controls and
teardown during swaps. Isolate any framework dependencies to those recipes,
stage them locally with notices and keep the main site framework-free.
Add a Web Component recipe only if that API ships. Apply the same example
checks whenever an optional integration is included.

## Showcases

Build these from working example capabilities. The stage indicates when
all required inputs should be available. A showcase may extend an earlier
example without duplicating its implementation.

| Showcase | Observable result | Stage |
| --- | --- | --- |
| [Keymap explorer](m3d.md#renderer-review-in-expo-p35) | Use the original synthetic Sonsei map. Index 56 shows 1056 → 1116 across the first two layers. The separate [catalog plan](14-catalog-example.md#sonsei-layer-preview) uses readable legends | E3 |
| [Composable controls](m3c.md#review-in-expo) | A sidebar selector and host buttons update two synchronized renderers and an event log exactly once per effective layer change | E3 |
| [Theme studio](#worked-appearance-example) | Edit a palette, inspect live swatches, copy the applied theme JSON and recover from a rejected draft | E3 |
| [Keyboard anatomy](m4.md#e4--keyboard-anatomy-and-common-scale-comparison) | Compare the QMK ISO Enter rectangle with the independent native union. Inspect content and key bounds, pivots and matrix addresses. Probe Enter alone and the full board at the lip, notch and stem. The example owns the close-up graphics | E4 · `/layouts/anatomy/` |
| [Keyboard comparison](m4.md#e4--keyboard-anatomy-and-common-scale-comparison) | Compare WT60-D and Planck layouts at the same CSS pixels per u. Switch layouts and select keys independently. Use Compact for an overview or scroll each board locally | E4 · `/layouts/comparison/` |
| Layout configurator | Switch supported VIA choices, inspect inactive addresses and verify WKL blockers are inert | E5 |
| Renderer comparison | Compare SVG, HTML and Canvas from one controller. Show which views support interaction | E6 |
| Image studio | Preview and download SVG and PNG at a chosen size and background. Show an allocation error and recover | E6 |

## Additional example checks

Use the [paired data and operations](11-testing.md#additional-contract-checks).
Each row can extend an existing page. Register the URL and checks in the
inventory. Stage real code for every step and preserve reset behavior.

| Route | Requirements and stage | Action and result |
| --- | --- | --- |
| [`/integrations/plain-html/`](#copy-a-plain-html-embed) | R03/R08/R10/R17 · E3 | Copy just the HTML and JavaScript with the local build modules. Read the host activation, switch named layouts, dispose twice and remount with a clean keyboard. |
| `/renderers/keyboard/` | R03/R17 · P3.1–2 | In both SVG and HTML, click the rotated Enter lip (`k2`); its notch and the corners outside the knob miss. The status names the backend and counts once per click or keyboard activation. Both views select the same key without moving focus. Navigation changes Enter to End and Split reveals Delete. Resize, reset and open the standalone source. |
| [`/renderers/review/`](m3d.md#renderer-review-in-expo-p35) | R03/R04/R08/R16/R17 · P3.5 | Compare Zoom65's knob and gap, Prophet's inert blockers and Sonsei's overlapping thumbs. Switch light/dark, scroll locally and compare selection with focus. Select Sonsei k56 and switch layer 0 → 1 while retaining selection and changing both labels from 1056 to 1116. |
| `/layouts/scene-inspector/` | R02/R16/R18–R20 · E2 | Follow the [M2 review steps](m2.md#review-in-expo) for numeric geometry, split-space projections, group precedence and host state |
| [`/views/overview-detail/`](m3v.md#review-in-expo) | R18 · P3.7 | Choose Split, zoom one view to 2×, pan, fit and isolate the two space keys. Crop, review the chosen view's restrictions, and clear crop and isolation separately. The sibling keeps its framing and both share selection. |
| [`/interaction/highlights/`](m3v.md#review-in-expo) | R19 · P3.7 | Use the checkbox matrix to compare physical and binding highlights in SVG and HTML. Change to Navigation to remove Enter matches without changing the checkboxes. Switch palettes and modes to update the swatches while selection and focus remain distinct. Output comparisons are deferred to E6. |
| [`/interaction/controlled/`](m3d.md#review-in-expo) | R16/R17/R19/R20 · P3.8 | Replay F34 with host-owned and managed SVG diagrams. Compare labels, selected IDs and errors. A rejection, repeated layer and view-local highlight yield no new revision; dark mode changes both diagrams. |
| `/controls/shared-keyboard/` | R15–R17 · P3.6 | [Follow the M3c walkthrough](m3c.md#review-in-expo). Change and repeat a layer from mixed controls, replace the map, and compare scoped fields, system mode and theme changes in both views. |
| `/appearance/themes/` | R16/R17 · P3.4, E3 | [Inspect live colors and edit a complete theme](#worked-appearance-example). Reject an incomplete inactive palette, copy the last applied theme, restore the draft, and apply a page-wide mode without synchronizing layers or palettes. |
| [`/imports/qmk/`](m4.md#review-in-expo) | R01/R05/R10/R17 · P4.2–3 | Import pinned Planck with the MIT alias and switch from 47 to 48 keys. Inspect warnings, try ambiguous JSON and choose QMK to recover. Auto-detect native JSON, reject bare rows and reset to the original import. |
| [`/layouts/anatomy/`](m4.md#e4--keyboard-anatomy-and-common-scale-comparison) | R02/R03/R05/R08/R17 · E4 | At the lip only the native Enter hits. At the notch both Enter outlines miss and both full boards pick `#`. Inspect bounds, pivots and the selected key's matrix. Reject a blank coordinate without moving the probe, then recover or reset. |
| [`/layouts/comparison/`](m4.md#e4--keyboard-anatomy-and-common-scale-comparison) | R02/R03/R05/R08/R17 · E4 | Compare 15 × 5u WT60-D ANSI with 12 × 4u Planck. Switch layouts or change the scale; the 1u keys stay the same width across boards. Select a key on each without changing its sibling, then reset. |
| `/exports/headless/` | R07/R11/R21 · E6 | Generate an unmounted 636 × 456 PNG and cropped 240 × 120 SVG from split at 120 px/u. Include a runnable Node SVG script. Verify it in Node as well as displaying its output in the browser |

Keep the Node raster trial in the engineering report until a supported
adapter exists. The E3 renderer review uses raw Sonsei tokens; readable
catalog legends and catalog integration are separate work. Keep editor
workflows out of the 0.1 inventory.

## Copy a plain HTML embed

**Route** `/integrations/plain-html/` · **Requirements** R03, R08, R10, R17 · **Stage** E3.
The [standalone HTML](../expo/pages/integrations/plain-html/index.html) and
[module](../expo/pages/integrations/plain-html/example.js) use only
`keyviz/core` and `keyviz/renderers/svg`. There is no stylesheet, fetched
fixture, controller or viewer. The module supplies two small native layouts
and the host owns the state. Use the Expo source panel to copy `index.html`
and `example.js` into `demo/embed/` under a new local HTTP root. Put the
staged `expo/public/lib/` at that root as `lib/` (keep its relative module
chunks and notices). Open `/demo/embed/index.html`. The import map points
at `../../lib/`; adjust it if you choose a different folder depth. Do not
copy `source.js`, `example.css`, the Expo index or the inventory.

| Action | Expected result |
| --- | --- |
| Open the route, the standalone page or your copied page | Two keys, **Esc** and **Tab**, appear without selection. The copied page has no Expo header or source panel. |
| Focus **Esc** and hold Space, then release | No activation until release. Esc becomes selected and the host reports `Activation 1 · row · esc · keyboard`. |
| Use **Physical layout** to choose **Single key** | Enter replaces the row, with no selection. The picker keeps focus. Click Enter for `Activation 2 · single · enter · pointer`. Named layouts are not logical layers. |
| Press **Dispose keyboard** twice, then **Reset and mount** twice | The SVG and its key controls disappear on dispose. Reset restores one SVG, the two starting keys and no selection. The next activation counts once. |
| Temporarily make `lib/svg.js` unavailable | The page asks you to check the module and `lib/` paths. Restore the asset and reload. |

## Worked example and acceptance test

**Route** `/keymaps/layer-switching/` · **Requirements** R04, R08, R17, R19 · **Stage** P3.3.
The [standalone source](../expo/pages/keymaps/layer-switching/index.html) uses
one controller, an ordinary host layer select and attached SVG and HTML views.
It starts on Base using the [paired layout](examples/layout.json),
[keymap](examples/keymap.json) and [independent expectations](examples/expectations.json).

| Action | What the reader and browser test should observe |
| --- | --- |
| Open the route directly | Base shows Q/Ctrl. SVG marks Enter in blue; only HTML marks the spacebar in amber |
| Toggle **SVG highlight** and **HTML highlight** separately | Only the targeted view changes. The shared revision stays at zero |
| Toggle **Hold first key in SVG** on and off | The host calls `setPressed` on the SVG attachment. The first SVG key gets a held edge, not selection. HTML, the shared revision and the activation count do not change. |
| Hover k1 and Tab to k1 in each view. Hold and release Space | The edge thickens on hover and thickens further on hold only in that view. Only the focused key has a ring. Nothing is shared until release, which selects k1 in both and reports one activation |
| Choose Navigation | Both legends and accessible names change to Home; the select keeps focus. The SVG Enter mark disappears; the HTML physical mark stays |
| Choose Change Home to Top | Both views show and announce Top. Selection persists and the edit button keeps focus |
| Try invalid target, then Restore original map | `UNKNOWN_TARGET` does not alter the Top snapshot or revision; restoring changes both views back to Home |
| Focus a key and press Escape; turn on the host hold, reset twice and try again | Escape clears selection without moving focus. Reset restores Base and both marks, clears the host hold and reports no activation; the next activation counts once. |

Check the staged route and standalone source at desktop and phone widths.
For the mixed integration, see the [M3c walkthrough](m3c.md#review-in-expo).
The split example remains available in [the renderer walkthrough](m3a.md#review-in-expo).

## Worked appearance example

**Route** `/appearance/themes/` · **Requirements** R16, R17 · **Stage** P3.4, E3.
The [standalone source](../expo/pages/appearance/themes/index.html) uses two
controllers: a synchronized SVG/HTML pair and an independent SVG keyboard.
The page owns its controls and explicit mode changes; no library toolbar or
system preference bridge is used. The layout and keymap are the same inputs
as the layer example, with both space keys initially active.

| Action | Expected result |
| --- | --- |
| Open at 1280 and 375 CSS px, then switch **Keyboard mode** to Dark and back to Light | Rectangles and the round knob stay flat, and the tilted ISO Enter keeps its continuous edge. Ctrl and Backspace stay fitted and centered in their existing slots in both modes and views. |
| Focus the first key and press Space | Both views show selection; only the initiating key shows the focus ring. The independent keyboard stays unselected. |
| Set **First key role** to Accent and choose **Use Lagoon**. Enter `#71388D` in **Accent fill (active palette)** and apply | In Light, both first keys and the live Accent fill swatch turn purple without losing selection. The independent keyboard stays unchanged. In Dark, live colors and the edit field read the separate dark palette. |
| Edit `light.roles.accent.fill` in the full JSON without changing `id`, then apply; next try invalid JSON or an invalid accent color | A valid edit updates both views. Invalid edits leave the applied swatches and drawings unchanged. **Restore applied JSON** reloads the last accepted theme in the editor without resetting the views. |
| In Light try **Try incomplete dark palette** | `INVALID_APPEARANCE` at `/appearance/theme/dark/roles/encoder`; neither the theme nor the attempted layer change applies. **Apply theme** with valid JSON clears the error. |
| With a rejected draft, choose **Copy applied theme JSON** | The clipboard gets the complete last applied theme with both palettes, not the draft or page settings. If clipboard access is blocked, the read-only applied JSON opens with its text selected for manual copy. |
| Change **Keyboard mode**, then **Both light** or **Both dark** | Only the explicit two-keyboard command changes the comparison mode. Distinct themes, layers and selections survive it. |
| Press **Reset** twice, then activate a key again | The pair returns to Default, Light, Base; the comparison returns to Lagoon, Dark, Navigation. Both clear selection and the next action selects normally. |

Use **View source** to copy the HTML, module and paired JSON. Serve them
together over HTTP; point the import map and stylesheet links at the locally
staged files or the equivalent built package exports. Check the same actions
with **Open example on its own**. If a data file is missing, the diagnostic
names it and source and navigation remain available; restore the file and
reload.

## Staging and delivery

Use ordinary static HTML, CSS and browser ES modules. A small development-time
generator may prepare pages, but visitors need only a static HTTP server.
Stage into `expo/public/` with a topic index, individual routes, local ESM and
CSS under `lib/`, shared styles, reviewed fixtures and applicable notices.
For example, the worked route contains `index.html`, `example.js`, optional
`example.css` and local data or explicit relative references to shared data.
Keep code samples reproducible outside the Expo shell.

- Use only the [private package's supported exports](02-architecture.md#private-package).
  No imports from library internals, catalog helpers or the playground.
- Prefer small synthetic data. Stage only reviewed real inputs, keep applicable
  source notices and distinguish approximations from measured geometry.
  Never copy the fixture tree wholesale or include private mappings.
- Keep the site offline apart from its local server. No CDN, registry
  installation by name, publishing workflow or automatic deployment.
  Exclude all of `expo/` from package output.
- Follow the [E0–E7 checklist](12-roadmap.md#expo-delivery-track) and
  [browser checks](11-testing.md#expo-browser-checks). Record the route,
  action, expected result and test outcome alongside the implementation.
