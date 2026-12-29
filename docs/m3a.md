# M3a · Compare SVG and HTML keyboards

Use `SvgRenderer` from `keyviz/renderers/svg` or `HtmlRenderer` from
`keyviz/renderers/html`. Give each host a width and height. With a bundler,
load `import 'keyviz/renderers/html.css'` for HTML; for a plain page, link the
file exposed by that export. SVG does not need the stylesheet. Both work
with a precompiled, immutable scene. Neither owns selection or layer state.

```js
import { compileScene, createState, reduceState } from 'keyviz/core';
import { SvgRenderer } from 'keyviz/renderers/svg';
import { HtmlRenderer } from 'keyviz/renderers/html';
import 'keyviz/renderers/html.css'; // with a bundler

// layout and keymap are validated; svgHost and htmlHost are sized elements.
let current = createState({ layout, keymap });
const views = [new SvgRenderer(), new HtmlRenderer()];
function onEvent(event) {
  if (event.type !== 'activate') return;
  const next = reduceState(current, { type: 'select', ids: [event.elementId] });
  if (next === current) return;
  current = next;
  const scene = compileScene(current);
  for (const view of views) view.update(scene);
}

const scene = compileScene(current);
views[0].mount(svgHost, scene, { interactive: true, onEvent });
views[1].mount(htmlHost, scene, { interactive: true, onEvent });
// On teardown: for (const view of views) view.dispose();
```

Omit `interactive: true` to display a static image without key buttons.
The two backends use independent drawing technology and share scene geometry,
input and lifecycle rules. Their strokes can look different, but each follows
both edges of the ISO Enter notch in the normal, selected and focused states.
See the [renderer contract](07-renderers.md) and
[API](08-api.md#renderer-interface). Managed state, viewport commands, themed
appearance and export are not part of M3a.

## Review in Expo

[Stage and serve Expo](../expo/README.md#local-preview). Open
[/renderers/keyboard/](http://127.0.0.1:8001/renderers/keyboard/) from the
**Renderers** topic. At 1280 CSS px the views sit side by side; at 375 CSS px
they stack without horizontal scrolling. Start on Base with four keys in each.

| Action | Expected result |
| --- | --- |
| On **Base**, choose **Split** and compare the legends at desktop and phone widths. Then use **Reset**. | Q and Ctrl are visible on separate lines. Ctrl and Backspace fit in both views without losing their first or last letters and are centered in their line boxes. Space and Vol sit at the same relative height in both views. |
| Click just inside the upper-left lip of the tilted **Enter** in SVG, above the inside corner. | `SVG · k2 · pointer · 1 activation`. Enter shows as selected in both views. |
| Click in the notch below the lip, just left of the lower stem. Then click the square corner outside **Vol**. | The count does not change. Try the same misses in HTML. |
| Click just inside the curved **Vol** edge in HTML, then just outside toward a corner. | `HTML · encoder-0 · pointer · 2 activations` after the inside click. The outside click leaves the result alone. |
| Tab to **Enter** in either view. Press Space, then Enter. | Each gesture adds exactly one activation. Both views show selection on Enter, but only the focused control has a focus ring. The ring follows the inside corner without boxing in the empty notch. |
| Choose **Navigation**, then **Split**. | Enter becomes End without moving or losing selection. Two space keys show up, including Delete on the right. Both views now have five keys. |
| Resize and use **Reset** twice. | Shapes fit without stretching. Both views return to Base, one spacebar and no selection. The status reads `No activation yet.` and the next gesture starts the count at one. |

Use **View source** to inspect the exact HTML, JavaScript and JSON. **Open
example on its own** removes the Expo shell. To copy the standalone example,
serve the two JSON files and `example.js` next to the HTML over HTTP; adjust
its shared stylesheet link, `lib/html.css` link and import map to point at
those locally hosted files. For an unbundled installation, serve the built
package's `dist` directory intact so relative ESM imports work. Map
`keyviz/adapters`, `keyviz/core`, `keyviz/renderers/svg` and
`keyviz/renderers/html` to the built JavaScript targets in `package.json`,
and link the CSS target. Do not serve the source tree or use a registry copy.

Run `npm run test:browser` for the comparison, standalone page, mobile taps
and double reset. The same suite compares physical landmarks to authored
expectations and installs a local tarball offline to verify native browser
ESM/CSS consumption separately from the Expo bundle. For the automated
plain HTML example, see [the packed consumer page](../tests/consumer/html.html)
and its [HTTP test](../tests/browser/renderer-package.spec.ts).
