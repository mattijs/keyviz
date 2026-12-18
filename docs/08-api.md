# 08 — Public API, integration and lifecycle

Proposed TypeScript contract; names may evolve until the 0.1 milestone. Use ES
modules from one package with subpath exports. All example types are design
sketches until implementation and docs tests exist.

See [controls](15-controls.md) and [appearance](16-theming.md). Examples
are independent and assume validated inputs unless demonstrating parsing.

## Functional API (pure core)

```ts
import { compileScene, defaultViewState, themes } from 'keyviz/core';
import { kleAdapter } from 'keyviz/adapters/kle';
import { qmkAdapter } from 'keyviz/adapters/qmk';
import { createRegistry, parseLayout } from 'keyviz/adapters';

const registry = createRegistry([kleAdapter, qmkAdapter]);
const result = parseLayout(input, { registry, format: 'qmk' }); // input: unknown
if (!result.ok) throw new Error(result.diagnostics.map(d => d.message).join('; '));
const layout = result.value;
const state = defaultViewState(layout);
const scene = compileScene({ layout, state, appearance: { theme: themes.default } });
```

`parseLayout` decodes JSON if input is text, or accepts parsed data. Explicit
format selection preferred; use `format: 'auto'` to detect with registry;
native parser separately available. Detection and parse errors use Result
union (05). Use `parseNative(input)` and `parseKeymap(input, layout)` for
native documents. Structural and semantic input failures return a failed
Result. compileScene takes layout, state and optional keymap, appearance and
systemMode. Invalid view, controller commands, lifecycle or export calls throw
KeyvizError with ordered diagnostics (promise rejection for async export).
Successful scene compilation exposes warnings in scene.diagnostics. Preserve
adapter diagnostics separately.

`defaultViewState(layout, keymap?)` resolves the default named layout, option
defaults and first logical layer if present. The core and its declarations
must work in Node without DOM globals or DOM type libraries.

Failures expose `KeyvizError extends Error` with a readonly diagnostics array
and code matching its first error. A malformed command fails before any change.
[Browser helpers](15-controls.md#browser-api) live outside core.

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
  address?: MatrixAddress | PositionAddress;
  position?: PositionAddress;
  encoder?: EncoderAddress;
  boardPoint?: Point;
  input: 'pointer' | 'keyboard' | 'programmatic';
  pointerId?: number; // pointer press, release and cancellation
  key?: 'Enter' | ' '; // keyboard press and release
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
`EXPORT_FAILED`, `INVALID_LIFECYCLE`. See [model errors](03-model.md#diagnostics) for finer codes.

Separate optional export functions consume scene. SVG can expose
`renderSvg(scene, options): string` using safe serializer; Canvas
`renderImage(scene, options): Promise<Blob>`; optional HTML
`renderHtml(scene, options): string`. Browser-required functions document
requirements. Export functions use precompiled scene and do not mutate mount.

## Controller contract

These signatures use [model](03-model.md), [scene](06-scene.md) and
[appearance](16-theming.md) types. The public snapshot is recursively readonly.

```ts
interface KeyboardOptions {
  layout: LayoutDocument;
  keymap?: KeymapDocument;
  layer?: Id;
  appearance?: AppearanceInput;
  systemMode?: Mode;
}
interface Snapshot {
  revision: number;
  state: ViewState;
  layers: readonly { id: Id; name: string }[];
  layouts: readonly { id: Id; name: string; options: NonNullable<PhysicalLayout['options']> }[];
  appearance: AppearanceSnapshot;
  scene: Scene;
}
interface Keyboard {
  getSnapshot(): Snapshot;
  subscribe(fn: (next: Snapshot) => void): () => void;
  getLayers(): Snapshot['layers'];
  getLayer(): Id | undefined;
  setLayer(id: Id): void;
  nextLayer(): void;
  previousLayer(): void;
  replaceKeymap(map: KeymapDocument | null): void;
  setLayout(id: Id): void;
  setChoice(option: Id, choice: Id): void;
  setColorMode(mode: ColorMode): void;
  setSystemMode(mode: Mode): void;
  setTheme(theme: Theme): void;
  setStyle(style: Appearance['style']): void;
  configure(patch: { layer?: Id; appearance?: AppearanceInput }): void;
  select(ids: readonly Id[]): void;
  setPressed(ids: readonly Id[]): void;
  setHover(id?: Id): void;
  setFocus(id?: Id): void;
  exportScene(options?: { includeInteractionState?: boolean }): Scene;
  dispose(): void;
}
declare function createKeyboard(options: KeyboardOptions): Keyboard;
```

- Copy and validate inputs. Layout labels fall back to IDs, absent options
  to an empty list. Layer queries return ordered metadata and the current ID.
  See [layer transitions](03-model.md#layer-transitions).
- Initial revision is zero. Read getSnapshot() initially. Subscriptions do
  not replay. A change commits one snapshot and synchronously notifies current
  subscribers in registration order. A no-op keeps the snapshot and emits
  nothing. Compare normalized values including theme data under an unchanged
  ID. Each view renders a revision at most once.
- configure validates the whole patch before a single commit. Setters use the
  same path. Rejection preserves state, focus and revision. Reject reentrant
  mutations during notification with INVALID_LIFECYCLE. Report subscriber
  exceptions after delivery without undoing commits or skipping listeners.
- `replaceKeymap` compares binding content as well as IDs and names. A host
  can replace one legend in a copy of the map and submit it. Refresh the
  scene and accessible names together, retain selection and leave the prior
  snapshot untouched. An invalid replacement preserves the last good map.
  The host owns the source document and any edit history.
- Unsubscribe and dispose are idempotent. Controller disposal releases
  subscriptions and browser preference cleanup. Detach caller-owned views
  and controls first. Further commands, subscriptions and exportScene reject
  with INVALID_LIFECYCLE. Previously returned snapshots remain readable.

## Multiple synchronized views

```ts
import { createKeyboard } from 'keyviz/core';
import { attach } from 'keyviz/viewer';
import { SvgRenderer, renderSvg } from 'keyviz/renderers/svg';
import { HtmlRenderer } from 'keyviz/renderers/html';
import { CanvasRenderer, renderImage } from 'keyviz/renderers/canvas';
import 'keyviz/renderers/html.css';

const keyboard = createKeyboard({ layout, keymap, layer: 'base' });
const detach = [
  attach(keyboard, new SvgRenderer(), document.querySelector<HTMLElement>('#svg')!,
         { selectOnActivate: true }),
  attach(keyboard, new HtmlRenderer(), document.querySelector<HTMLElement>('#html')!),
  attach(keyboard, new CanvasRenderer(), document.querySelector<HTMLElement>('#canvas')!,
         { interactive: false })
];
keyboard.select(['k1']);
keyboard.setChoice('spacebar', 'split');
keyboard.configure({ layer: 'nav', appearance: { style: 'keycap', colorMode: 'dark' } });
try {
  const clean = keyboard.exportScene();
  const svgString = renderSvg(clean);
  const png = await renderImage(clean, { mimeType: 'image/png', pixelsPerUnit: 120, background: null });
} finally {
  detach.forEach(fn => fn());
  keyboard.dispose();
}
```

Browser-only attach accepts MountOptions plus `selectOnActivate` (default
false). It mounts the current scene, subscribes, bridges events to controller
state and optional callbacks, and returns an idempotent unsubscribe and view
disposer. Scope each press by view plus pointerId or key. Cancellation
emits release without activation. Mirrored state updates never emit input
events. Use enter/leave for pointer transitions and focus/blur for DOM focus. The same renderer instance cannot be attached twice. Encoder
activation identifies both optional push and turn address. Direction controls
belong to the host in 0.1. Activation never invents a turn or a push.

## Export convenience

`exportScene()` recompiles with focus, hover, press and selection cleared
before resolving paint. Opt in with includeInteractionState. Low-level
renderSvg and renderImage serialize the supplied snapshot as-is. Capture
before async work so later edits, disposal or OS changes cannot alter it.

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
<keyviz-layout id="board" renderer="svg" color-mode="system"></keyviz-layout>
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

## Interactive examples

[Expo](17-expo.md) teaches the supported API through small, reproducible
examples and combined showcases. Every new user-facing operation needs a
working example or an extension to one. Keep these examples usable outside
the Expo shell. See the [layer switching walkthrough](17-expo.md#worked-example-and-acceptance-test).

## Playground

Vanilla TypeScript + Vite dev app. File input/paste JSON, explicit format and
auto detection, named layout & variant controls, layer, theme and color mode selectors,
three synchronized view panes (responsive stack on small screen), clickable key
inspector (ID, position, matrix, binding), canonical JSON & diagnostic panel,
SVG/PNG export buttons. Load bundled synthetic fixtures, no external services.
Read locally in browser; no persisting uploaded data by default. Invalid input
keeps last valid view with clear warning. Include simple bare-HTML example
using built ESM and CSS, without bundler or app framework.

In addition to the diagnostic playground, build the [personal keyboard catalog
example](14-catalog-example.md) using plain HTML/CSS/JavaScript and the locally
built package. It demonstrates normal multi-page consumer usage, themed
build pages, independent and synchronized views where appropriate, and image
exports. Catalog content and component metadata remain outside the public
layout/model schema.
