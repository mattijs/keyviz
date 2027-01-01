# Keyviz Expo

The index lists 13 topics. Filter by title or description. Three examples
show structured results using the [M1 API](../docs/m1.md) and [M2 APIs](../docs/m2.md).
The renderer example mounts the same paired scene in interactive SVG and HTML views.
The keycaps in the header are decorative artwork.

- [Expo specification and example inventory](../docs/17-expo.md)
- [E0–E7 delivery checklist](../docs/12-roadmap.md#expo-delivery-track)
- [Browser checks](../docs/11-testing.md#expo-browser-checks)
- [Definition of done](../docs/12-roadmap.md#workflow-and-definition-of-done)

## Local preview

Follow the [development setup](../docs/19-development.md) and run these
commands from the repository root.

```sh
npm run stage:expo
python3 -m http.server 8001 --bind 127.0.0.1 --directory expo/public
```

Open [Keyviz Expo](http://127.0.0.1:8001/). Activate **Browse topics**, enter
`Keymaps` and expect one matching topic. **Clear** restores all 13 and returns
focus to the search field. Try a word that has no matches, then clear again.

- [Embed a keyboard in plain HTML](http://127.0.0.1:8001/integrations/plain-html/)
  uses only a native data object, core and the SVG renderer. Read a host
  activation, switch between two physical layouts and dispose/remount. Copy
  the two source files to a blank local HTTP root with the built modules;
  follow the [copy walkthrough](../docs/17-expo.md#copy-a-plain-html-embed).
- [Import a named QMK layout](http://127.0.0.1:8001/imports/qmk/) starts with
  the pinned Planck at 47 keys and a 2u center key. Choose the 48-key grid,
  try an unknown default name and reset. See the [P4.2 walkthrough](../docs/m4.md#review-in-expo).
- [Keyboard anatomy](http://127.0.0.1:8001/layouts/anatomy/) examines the
  WT60-D ISO Enter lip, notch and stem on both the independently authored
  native layout and the QMK import. Select a key to inspect its bounds,
  pivot and matrix, or enter your own probe point.
- [Compare keyboards at one scale](http://127.0.0.1:8001/layouts/comparison/)
  shows WT60-D and Planck at the same CSS pixels per u. Switch named layouts,
  select keys independently and choose Compact or scroll the drawings on a
  phone. See the [E4 walkthroughs](../docs/m4.md#e4--keyboard-anatomy-and-common-scale-comparison).
- [Compact authoring](http://127.0.0.1:8001/layouts/compact/) expands four keys.
  Change the space width to zero. Expect `INVALID_SHAPE` at `/keys/2/w`.
  Restore 6.25, expand again and inspect the circular encoder.
- [Keymaps and variants](http://127.0.0.1:8001/keymaps/split-space/) starts with
  four bodies on Base. Split the spacebar to reveal Backspace. Switch to
  Navigation to see Delete, then try the invalid target. The last valid
  view survives the error. Detach the map to see the physical legends.
- [Scene inspector](http://127.0.0.1:8001/layouts/scene-inspector/) checks
  pivots, outline picks, viewports, highlights and the host reducer. Follow
  the [M2 review steps](../docs/m2.md#review-in-expo).
- [Compare SVG and HTML](http://127.0.0.1:8001/renderers/keyboard/) starts
  on Base with four keys in each view. Click the tilted Enter lip in SVG
  and expect `SVG · k2 · pointer · 1 activation` and selection in both
  views. Try the notch and the corners outside the knob: the count should
  stay put. Click or use the keyboard in HTML next. Switch to Navigation
  and choose Split, then resize and reset. Follow the
  [renderer walkthrough](../docs/m3a.md#review-in-expo) for expected results
  and copying the standalone example with its stylesheet.
- [Switch layers in synchronized views](http://127.0.0.1:8001/keymaps/layer-switching/)
  uses `createKeyboard` and `attach`. Toggle either view's highlight without
  changing the shared revision. Toggle **Hold first key in SVG** to set a
  local hold from the host without activating or selecting the key. Hover,
  hold Space and check the focus ring in each view; only selection is
  shared on release. Switch to Navigation
  to drop the Enter highlight but keep the physical one. Change Home to Top
  and try the invalid target. Both views keep
  Top on rejection, then show Home on restore. Try Escape from a focused key
  and reset twice. See the [expected actions](../docs/17-expo.md#worked-example-and-acceptance-test).
- [Theme studio](http://127.0.0.1:8001/appearance/themes/)
  compares flat SVG and HTML keyboards in Light and Dark. Set the first key
  role to Accent, change the active accent fill and inspect the live swatches.
  Try the incomplete dark palette while in Light: the last valid theme and
  layer survive. Copy the applied theme JSON, restore the draft or reset.
  See the [appearance walkthrough](../docs/17-expo.md#worked-appearance-example).
- [Share a keyboard across controls](http://127.0.0.1:8001/controls/shared-keyboard/)
  mixes viewer, standalone and host UI. Pick Navigation, repeat it for zero
  extra revisions, and try the amber sidebar select, map replacement and
  System mode. Compare the SVG spacebar highlight and HTML Enter highlight. Follow the [M3c walkthrough](../docs/m3c.md#review-in-expo).
- [Frame an overview and detail](http://127.0.0.1:8001/views/overview-detail/)
  shares layer and selection without sharing zoom, pan, crop or isolation.
  Choose Split, isolate both spaces and crop through them. The sibling remains
  unchanged. Check the selected view's restrictions, then clear crop and
  isolation separately. Try Tab and pointer input after clipping.
- [Highlight keys and bindings](http://127.0.0.1:8001/interaction/highlights/)
  compares a physical chord and an exact Enter query. Use the checkbox matrix
  to choose a different group in each view. Choose Navigation to see Enter
  matches disappear, then change the palette or mode and compare the swatches.
  An unrelated selection stays selected. Use the
  [M3v walkthrough](../docs/m3v.md#review-in-expo) for both routes.
- Each page has a source panel and a standalone example. Reset restores
  the original inputs. Use **View source** to inspect and copy each file.

The staging script builds the package and replaces the generated
`expo/public/` directory. Edit the sources here and stage again to preview
changes. Serve only the generated directory. The stage bundles the public
entries under `lib/` and keeps the original page HTML as `example.html`.
The source viewer fetches those bytes and the same modules and JSON used
by the example.
Run `npm run test:browser` to rebuild and test both Expo and the playground.

## Adding an example

1. Pick one question a consumer wants to answer. Extend an existing page
   if it already teaches that task. Give a new page a stable, descriptive
   path such as `keymaps/layer-switching/`.
2. Use ordinary HTML and a small ES module with the locally built Keyviz
   exports. Keep navigation and source-viewer code separate. Include the
   minimum input JSON and styles needed to reproduce the example.
3. Explain the starting state, one action and its visible result. Show the
   runnable source, reset behavior, API reference and limitations. Use
   keyboard-operable controls with visible focus.
4. Register the page in the Expo index, link it to the relevant requirement
   and add a browser check. Record the route, action, expected result and
   test outcome with the implementation task.

## Inventory and routes

The [inventory](inventory.json) supplies topic titles, descriptions and
ready pages. Keep proposals in the [specification](../docs/17-expo.md)
until a page and its tests are ready. Each entry in `pages` needs a unique
`id`, a `title`, an existing `topic` ID, a relative `route` of the form
`topic/slug/`, requirement IDs in `requirements`, a unique browser `testId`
and all local files in `sources`. Store those files at `expo/pages/<route>`.
Include `index.html`, the executed `example.js` and any page CSS or data.
Source paths are relative to the page directory.

Register a behavior check under the same `testId` in
[the browser suite](../tests/browser/expo.spec.ts). Staging checks the
file inventory and ordinary local HTML links. Browser tests check requests,
reloads and behavior. Keep the two in sync when renaming a route.

Use the served files for the copyable source panel. Stage only supported entries and their dependencies under
`lib/`. Include necessary notices. Never import from `src/`, stage a private
keymap or copy the fixture tree. Keep Expo out of the private package.
