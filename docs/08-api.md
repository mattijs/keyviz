# 08 — Public API, integration and lifecycle

Proposed TypeScript contract; names may evolve until public release. Use ES
modules from one package with subpath exports. All example types are design
sketches until implementation and docs tests exist.

## Functional API (pure core)

```ts
import { parseNative, compileScene, defaultViewState, themes } from 'keyviz/core';
import { kleAdapter } from 'keyviz/adapters/kle';
import { qmkAdapter } from 'keyviz/adapters/qmk';
import { createRegistry, parseLayout } from 'keyviz/adapters';

const registry = createRegistry([kleAdapter, qmkAdapter]);
const result = parseLayout(input, { registry, format: 'qmk' }); // input: unknown
if (!result.ok) throw new Error(result.diagnostics.map(d => d.message).join('; '));
const layout = result.value;
const state = defaultViewState(layout);
const scene = compileScene({ layout, state, theme: themes.flat });
```

`parseLayout` decodes JSON if input is text, or accepts parsed data. Explicit
format selection preferred; use `format: 'auto'` to detect with registry;
native parser separately available. Detection and parse errors use Result
union (05). `compileScene` returns `Scene` for validated inputs; invalid view
selection or keymap mismatch raises typed KeyvizError with diagnostics
(or a separate validateView helper before compilation). Never silently fail.
`defaultViewState` resolves default named layout, options and optional first
logical layer if provided. Pure methods support Node tests and potential
server-side static rendering without importing browser-only modules.

## Renderer interface

```ts
interface RendererCapabilities {
  interactive: boolean;
  svgExport: boolean;
  rasterExport: boolean;
  htmlExport: boolean;
}
interface KeyEvent {
  type: 'activate' | 'enter' | 'leave' | 'focus' | 'blur' | 'press' | 'release';
  layout: Id;
  elementId: Id;
  address?: Address;
  boardPoint?: Point;
  input: 'pointer' | 'keyboard';
}
interface MountOptions {
  interactive?: boolean;
  onEvent?: (event: KeyEvent) => void;
}
interface Renderer {
  readonly capabilities: RendererCapabilities;
  mount(container: HTMLElement, scene: Scene, options?: MountOptions): void;
  update(scene: Scene): void;
  dispose(): void;
}
```

Each renderer instance has one mount target. Constructor may be imported in
Node without immediate DOM access; calling mount requires browser. Mount on
already mounted instance rejects until dispose; dispose idempotent. update while
unmounted rejects. The renderer creates and owns one subtree, preserves unrelated
host contents, removes only its own DOM/listeners/observers/RAF/object URLs.
No automatic window-wide listeners. KeyEvent reports source backend through
host closure if consumer needs it. Errors categorized:
`INVALID_INPUT`, `AMBIGUOUS_FORMAT`, `UNKNOWN_LAYOUT`, `UNKNOWN_OPTION`,
`INCOMPATIBLE_KEYMAP`, `UNSUPPORTED_FEATURE`, `EXPORT_LIMIT`,
`EXPORT_FAILED`, `INVALID_LIFECYCLE`.

Separate optional export functions consume scene. SVG can expose
`renderSvg(scene, options): string` using safe serializer; Canvas
`renderImage(scene, options): Promise<Blob>`; optional HTML
`renderHtml(scene, options): string`. Browser-required functions document
requirements. Export functions use precompiled scene and do not mutate mount.

## Controller and multiple synchronized views

```ts
import { createKeyboard } from 'keyviz/core';
import { SvgRenderer } from 'keyviz/renderers/svg';
import { HtmlRenderer } from 'keyviz/renderers/html';
import { CanvasRenderer } from 'keyviz/renderers/canvas';
import 'keyviz/renderers/html.css';

const keyboard = createKeyboard({ layout, keymap, theme: themes.flat });
const svg = new SvgRenderer();
const html = new HtmlRenderer();
const canvas = new CanvasRenderer();
const detach = [
  keyboard.attach(svg, document.querySelector('#svg')!),
  keyboard.attach(html, document.querySelector('#html')!),
  keyboard.attach(canvas, document.querySelector('#canvas')!,
                  { interactive: false })
];

keyboard.select(['k1']);
keyboard.setLayer('nav');
keyboard.setChoice('spacebar', 'split');
keyboard.setTheme(themes.keycap);
detach.forEach(fn => fn());
keyboard.dispose();
```

`attach` is convenience in browser-facing viewer/controller integration
(the DOM type is type-only; core state and geometry remain Node-safe).
It mounts with current scene, subscribes to snapshots, forwards key events to
optional listeners, and enables default selection only via explicit
`selectOnActivate` option (default false). The example uses select programmatically.
It returns idempotent unsubscribe/dispose. For bare custom state management, call
renderer.mount/update directly. Do not attach a single renderer instance twice.
Commands validated atomically: setLayout, setChoice, setLayer, select, setPressed,
setHover, setFocus, setTheme/override and replaceKeymap. Provide subscribe(fn)
returning unsubscribe; getSnapshot() returns immutable current scene/state.
Do not expose mutable internal maps or arrays. Dispose clears subscribers and
attached views, and makes mutating commands reject typed lifecycle error.

## Export convenience

```ts
import { renderSvg } from 'keyviz/renderers/svg';
import { renderImage } from 'keyviz/renderers/canvas';

const cleanScene = keyboard.exportScene({ includeInteractionState: false });
const svgString = renderSvg(cleanScene);
const png = await renderImage(cleanScene, {
  mimeType: 'image/png', pixelsPerUnit: 120, background: null
});
```

Export defaults are explicit. Return Blob, not surprise browser download;
consumer handles download or preview and revokes object URL. Use requested
pixel density or target width (derive height), preserve padded bounds.
Provide typed diagnostics for allocation, fonts, unsupported asset/CORS errors.

## Web component (after core works)

Opt-in `registerKeyvizElement()` registers custom element idempotently. Example:

```html
<script type="module">
  import { registerKeyvizElement } from 'keyviz/viewer';
  registerKeyvizElement();
</script>
<keyviz-layout id="board" renderer="svg" theme="flat"></keyviz-layout>
<script type="module">
  const view = document.querySelector('#board');
  view.layoutData = layout; // assign validated LayoutDocument via JS
  view.addEventListener('keyviz-activate', e => console.log(e.detail.elementId));
</script>
```

The element is optional; primary API works without it. Use attributes for simple
strings, JS properties for model/adapter/renderer instances. Future src attribute
fetches only explicit URL, with abort on change/disconnect and visible errors;
local data is default. No automatic remote lookup. Connected/disconnected
callbacks mount/dispose idempotently; attributes are validated; events
CustomEvent with semantic detail and bubbles/composed as appropriate. CSS
variables and exposed parts documented. Never put arbitrary JSON strings in
innerHTML. Works in Alpine/HTMX, static HTML and common frameworks.

## Playground

Vanilla TypeScript + Vite dev app. File input/paste JSON, explicit format and
auto detection, named layout & variant controls, layer and theme selectors,
three synchronized view panes (responsive stack on small screen), clickable key
inspector (ID, position, matrix, binding), canonical JSON & diagnostic panel,
SVG/PNG export buttons. Load bundled synthetic fixtures, no external services.
Read locally in browser; no persisting uploaded data by default. Invalid input
keeps last valid view with clear warning. Include simple bare-HTML example
using built ESM and CSS, without bundler or app framework.

In addition to the diagnostic playground, build the [personal keyboard catalog
example](14-catalog-example.md) using plain HTML/CSS/JavaScript and the built
public package. It demonstrates normal multi-page consumer usage, themed
build pages, independent and synchronized views where appropriate, and image
exports. Catalog content and component metadata remain outside the public
layout/model schema.
