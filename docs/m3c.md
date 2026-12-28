# M3c — Compose controls over one keyboard

P3.6 ships three optional controls from `keyviz/controls`: `LayerSelector`,
`ColorModeToggle` and `ThemeSelector`. The browser-only `keyviz/viewer` entry
provides `createViewer`, `attach` and `connectSystemColorMode`. Use any of
these with either DOM renderer. Import `keyviz/controls.css` in a bundler or
link to the built stylesheet in plain HTML. No controller, renderer or viewer
imports the stylesheet for you.

Use [the viewer](15-controls.md#1-viewer-with-controls) to give one mounted
keyboard a toolbar, [standalone controls](15-controls.md#2-controls-anywhere-on-the-page)
for placements outside the viewer, and [ordinary HTML inputs](15-controls.md#3-host-controls-only)
to keep the host's markup and styling. Even in a mixed integration, the state
belongs to one controller. Dispose external controls and detach sibling views
before disposing a viewer. Layout and variant controls are not part of M3.

## Review in Expo

```sh
npm run stage:expo
python3 -m http.server 8001 --bind 127.0.0.1 --directory expo/public
```

Open [Share a keyboard across controls](http://127.0.0.1:8001/controls/shared-keyboard/)
from the Controls topic or directly. Start with a light browser preference
and repeat at 1280 and 375 CSS px. The SVG viewer and attached HTML view start
on Base with Q/Ctrl on the first key. The page stays light even when the
keyboard changes mode.

| Action | Expected result |
| --- | --- |
| Tab to **Layer** in the SVG viewer and choose **Navigation**. In **Sidebar layer**, choose **Base**. | The first key in both views changes to Home, then to Q/Ctrl. All controls agree, and focus stays on the chosen select. The log counts 1, then 2. Only the sidebar field and its focus ring are amber. |
| Focus **Base** in **Layer buttons** and press Right. Choose **Base** in **Page layer**, then **Previous layer**. | Radio focus moves to Navigation; the page select changes both views back to Base; Previous wraps to Navigation. The count is now 5. **Repeat current layer** leaves the count, log and revision unchanged. |
| Choose **Rename Navigation**, then **Reverse layer order**. | The same active ID stays selected, now labeled **Navigation (renamed)** and listed first. Both views still say Home. The layer count stays at 5. |
| Choose **Remove active layer**, **Remove map**, **Install single layer**, then **Restore map**. | The first removal falls back to Base, and **Remove map** restores physical Q with no map layer. The library layer controls stay hidden with one or no layer, and **Page layer** is disabled. Restoring both layers brings all selectors back on Base, with count 8. |
| Try **Try duplicate binding** and then **Restore map**. | `DUPLICATE_BINDING` leaves the layer, revision and both drawings unchanged. Restore clears the error. |
| Activate Q/Ctrl with Space, choose **Lagoon** from **Theme**, and set **Key style** to **Keycap**. | Both boards retain selection on k1. Lagoon changes the accent fill and background. Only rectangular keys and the round knob gain depth; the tilted Enter stays flat. |
| Choose **Edit Lagoon under the same ID**, then **Use unlisted Orchid theme**. | The Lagoon option is renamed without appearing twice, and both boards repaint the accent. Orchid is added while it is current. Selecting Default removes Orchid from the choices. |
| In **Color mode**, choose **Light**. Change the browser's preference to Dark, then choose **System**. | In explicit Light, the preference change alone does not change the revision or paint. Returning to System immediately shows **System (dark)**. Changing only the preference in System now repaints both views. The selection and layer are unchanged. |
| Press **Reset** twice, then **Next layer**. | Both views return to Default, Flat, System, Base and no selection. The log clears each time. Next selects Navigation and adds exactly one entry. |

Use **View source** to inspect and copy the HTML, JS and input JSON, then
choose **Open example on its own** and repeat. Point the import map and CSS
links in the HTML at the staged files or the equivalent local package exports.
The page uses local HTTP, not `file://`. A missing input should show an error
without hiding source or navigation. The separate [host-only appearance example](17-expo.md#worked-appearance-example)
still ships no toolbar or controls stylesheet and demonstrates independent
palettes and layers.

## Repeat the checks

Run `npm run test:browser` for the staged example, C01–C05 and the offline
packed HTML/CSS/ESM and declarations checks. `npm test` also verifies the
preference bridge without a browser: fallback light, listener sharing,
explicit mode, the latest system signal, and disposal. Use
`npx playwright test --browser=all tests/browser/controls.spec.ts` after
staging to repeat the focused checks with installed Firefox and WebKit.
These checks do not establish screenshot baselines or cover physical phones
or assistive technology. C06 remains in the [M3b attachment checks](11-testing.md#browser-and-export-tests).
