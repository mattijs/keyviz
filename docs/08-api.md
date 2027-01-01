# 08 — Public API, integration and lifecycle

The [M1 API guide](m1.md) covers layouts and keymaps. The [M2 walkthrough](m2.md)
covers the implemented scene, geometry and host state APIs. See the
[M3a walkthrough](m3a.md) for the DOM renderers and the [worked Expo example](17-expo.md#worked-example-and-acceptance-test) for synchronized views. This document also describes later APIs planned for the internal 0.1 milestone. Use ES
modules from one package with subpath exports.

See [controls](15-controls.md) and [appearance](16-theming.md). Examples
are independent and assume validated inputs unless demonstrating parsing.

## Functional API (pure core)

```ts
import { compileScene, defaultViewState, themes } from 'keyviz/core';
import { qmkAdapter } from 'keyviz/adapters/qmk';

// Decode strict JSON at the input boundary, before calling the adapter.
const result = qmkAdapter.parse(decoded, { defaultLayout: 'LAYOUT_60_ansi' });
if (!result.ok) throw new Error(result.diagnostics.map(d => d.message).join('; '));
const layout = result.value;
const state = defaultViewState(layout);
const scene = compileScene({ layout, state, appearance: { theme: themes.default } });
```

The [resolved QMK adapter](05-adapters.md#qmk-board-definition) takes a decoded
object. `defaultLayout` is a QMK layout name or a declared alias, independent
of the document ID override `layoutId`. Preserve and surface successful import
warnings, too.

Use `parseLayout` from `keyviz/adapters` for strict JSON text or plain JSON
objects. Its default registry recognizes native JSON only. To opt into QMK,
pass `registry: createRegistry([nativeAdapter, qmkAdapter])` and use
`format: 'qmk'` for an explicit import or `format: 'auto'` for structural
selection. If several candidates qualify, a failure at `/format` lists their IDs
in registry order; ask the user to choose one, then retry explicitly. See the
[registry contract](05-adapters.md#registry-and-format-selection) and the
[Expo walkthrough](m4.md#review-in-expo). Detection and parse errors use the
[Result union](05-adapters.md#adapter-contract). Use
`parseNative(input)` and `parseKeymap(input, layout)` for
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

## Compact authoring

At M1f, pass strict JSON text or a plain object to the explicit
[compact helper](05-adapters.md#compact-authoring). It returns the same
`Result<LayoutDocument>` as native parsing. Use the expanded value anywhere
a validated layout is accepted. Keep `parseNative` strict.

```ts
import { parseCompact } from 'keyviz/adapters/compact';

const result = parseCompact({
  name: 'Two keys',
  keys: [
    { id: 'esc', x: 0, y: 0, label: 'Esc' },
    { id: 'tab', x: 1, y: 0, w: 1.5, label: 'Tab' }
  ]
});
if (!result.ok) throw new Error(result.diagnostics[0].message);
const layout = result.value;
```

## Host-owned state

**R20 · M2–M3.** Use `compileScene` alone for static inputs. For interactive
hosts the public core also provides the pure transition used by the optional
controller. `KeyboardOptions` is defined below. All returned data is deeply
readonly. The complete input to a transition includes the documents needed
to validate addresses and choices, even when the changed field is small.

```ts
interface KeyboardState {
  layout: LayoutDocument;
  keymap?: KeymapDocument;
  state: ViewState;
  appearance: AppearanceSnapshot;
  systemMode: Mode;
}
type Patch = { layer?: Id; appearance?: AppearanceInput; highlights?: readonly Highlight[] };
type Action =
  | { type: 'setLayer'; layer: Id }
  | { type: 'nextLayer' | 'previousLayer' }
  | { type: 'replaceKeymap'; map: KeymapDocument | null }
  | { type: 'setLayout'; layout: Id }
  | { type: 'setChoice'; option: Id; choice: Id }
  | { type: 'setSystemMode'; mode: Mode }
  | { type: 'configure'; patch: Patch }
  | { type: 'setHighlights'; highlights: readonly Highlight[] }
  | { type: 'select' | 'setPressed'; ids: readonly Id[] }
  | { type: 'setHover' | 'setFocus'; id?: Id };
declare function createState(options: KeyboardOptions): KeyboardState;
declare function reduceState(current: KeyboardState, action: Action): KeyboardState;
```

```ts
import { createState, reduceState, compileScene, type Action } from 'keyviz/core';
import { HtmlRenderer } from 'keyviz/renderers/html';
import 'keyviz/renderers/html.css';

let current = createState({ layout, keymap });
const view = new HtmlRenderer();
function dispatch(action: Action) {
  const next = reduceState(current, action);
  if (next === current) return;
  const scene = compileScene(next);
  current = next;
  view.update(scene);
}
view.mount(host, compileScene(current), {
  interactive: true,
  onEvent(event) {
    if (event.type === 'activate') dispatch({ type: 'select', ids: [event.elementId] });
  }
});
dispatch({ type: 'setLayer', layer: 'nav' });
// On teardown
view.dispose();
```

The example handles activation only. Hosts own subscriptions and translate
events into actions. Keep a single authoritative state per keyboard. Each
transition validates the entire proposed change, returns the same reference
on a no-op, or throws without touching the old value. Preserve old snapshots
and never read the DOM, preferences or clocks. Setters for theme and color mode
translate to `configure` with one appearance field. An OS signal is explicit
input. Retain the latest signal even if the resolved colors stay
the same. An internal signal-only update produces no public revision. The pure state
has an updated `systemMode` for the next command. Use the same defaults and
validation as [appearance resolution](16-theming.md#pure-resolution).
`compileScene` accepts the result of `createState` or `reduceState` directly
and reads highlight groups from `state.highlights`. The [controlled state
walkthrough](m3d.md#review-in-expo) runs the same actions through this API and
the optional controller. When restoring a saved state, recompute its effective
mode from the requested mode and explicit signal. A resolved snapshot is never
accepted as a partial theme patch.
To replace a theme and remove or rename an active highlight style, supply
the replacement theme and groups in the same `configure` action.

## Renderer interface

M3a exposes `SvgRenderer` from `keyviz/renderers/svg` and `HtmlRenderer`
from `keyviz/renderers/html`. Both export `KeyEvent`, `MountOptions` and
`RendererCapabilities`. Either JavaScript entry can be imported in Node;
mount declarations use DOM types. Mount requires an HTML element from a
browser document with a nonzero width and height for drawing and input.
HTML also requires the scoped `keyviz/renderers/html.css` stylesheet. SVG
needs no stylesheet. Use `{ interactive: true, onEvent }` to opt in to
named key buttons and semantic events. The default mount is a static image.
Only interactive capability is available; export capability flags are all
`false`. These implementations provide `capabilities`, `mount`, `update`
and `dispose` with responsive fit only.

```ts
import { SvgRenderer } from 'keyviz/renderers/svg';

const view = new SvgRenderer();
view.mount(host, scene, {
  interactive: true,
  onEvent(event) {
    if (event.type === 'activate') console.log(event.layout, event.elementId);
  }
});
view.update(nextScene);
view.dispose();
```

Both backends activate on pointer release over the original key, Enter down,
or Space up, once per gesture. Pointer cancellation or releasing on another
region does not activate. A detail-zero click on a key (for example from
assistive technology) activates with `input: 'programmatic'`. Direct pointer
focus reports `pointer`; focus changes without a known source report
`programmatic`. Neither renderer emits hardware or encoder turn commands.
HTML suppresses the native button's keyboard-generated click for Enter and
Space so it cannot double-emit or activate with a modifier. The [working example](17-expo.md#additional-example-checks) uses the host to
translate activation into selection and redraws without remounting.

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
interface Renderer extends ViewportControls {
  readonly capabilities: RendererCapabilities;
  mount(container: HTMLElement, scene: Scene, options?: MountOptions): void;
  update(scene: Scene): void;
  dispose(): void;
}
```

`SvgRenderer` and `HtmlRenderer` implement the mounted
[viewport controls](04-geometry.md#viewport-operations) in interactive and
static mounts. Keep the renderer reference passed to `attach` or
`createViewer`; camera commands do not go through the controller or change the
shared revision. Before mount and after disposal, viewport calls raise
`INVALID_LIFECYCLE`. An invalid camera command raises `INVALID_VIEWPORT` and
retains the previous viewport snapshot.

```ts
// Two mounted renderers already sharing the Sonsei controller
detail.setVisibleKeys(['k48', 'k49', 'k50', 'k51']);
detail.fitKeys(['k48', 'k49', 'k50', 'k51'], { padding: 0.5 });
overview.setZoom(2);
overview.panBy(100, 50);
overview.resetViewport();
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

Separate export functions consume a scene. SVG must expose
`renderSvg(scene, options): string` using safe serializer; Canvas
`renderImage(scene, options): Promise<Blob>`; optional HTML
`renderHtml(scene, options): string`. Browser-required functions document
requirements. Export functions use precompiled scene and do not mutate mount.

## Controller contract

Import `KeyboardOptions`, `KeyboardPatch`, `Keyboard`, `SharedState` and
`Snapshot` as types from `keyviz/controller`. The similarly named pure options,
`KeyboardState`, `Action`, `Patch` and `Highlight` live in `keyviz/core`.
`Viewport` and `ViewportControls` live in `keyviz/geometry`.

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
interface KeyboardPatch {
  layer?: Id;
  appearance?: AppearanceInput;
}
interface SharedState {
  layout: Id;
  choices: Readonly<Record<Id, Id>>;
  layer?: Id;
  selected: readonly Id[];
}
interface Snapshot {
  revision: number;
  state: SharedState;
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
  configure(patch: KeyboardPatch): void;
  select(ids: readonly Id[]): void;
  exportScene(options?: { includeInteractionState?: boolean }): Scene;
  dispose(): void;
}
declare function createKeyboard(options: KeyboardOptions): Keyboard;
```

- Import `createKeyboard` from `keyviz/controller`. It wraps `createState`
  and `reduceState` and compiles the resulting scene. Add subscription
  management and revision counting here. It owns configuration and selection,
  not focus, hover, presses or [highlights](06-scene.md#highlights-and-binding-queries).
  `Snapshot.scene` contains no view-local state. Former controller options such
  as `highlights` are rejected, even if empty.
- Copy and validate inputs. Layout labels fall back to IDs, absent options
  to an empty list. Layer queries return ordered metadata and the current ID.
  See [layer transitions](03-model.md#layer-transitions).
- Initial revision is zero. Read getSnapshot() initially. Subscriptions do
  not replay. A change commits one snapshot and synchronously notifies current
  subscribers in registration order. A no-op keeps the snapshot and emits
  nothing. Compare normalized values including theme data under an unchanged
  ID. Each view renders a revision at most once.
- configure validates the whole patch before a single commit. Setters use the
  same path. Each attached view validates its local state against the candidate
  configuration before commit (for example, a theme must provide every retained
  highlight style). Rejection preserves the shared snapshot, drawings, focus
  and revision. Reject reentrant mutations during notification with `INVALID_LIFECYCLE`. If a subscriber
  throws, the command reports an `AggregateError` containing subscriber
  exceptions in delivery order, after all listeners receive the committed
  snapshot. Use `getSnapshot()` to read that commit.
- `replaceKeymap` compares binding content as well as IDs and names. A host
  can replace one legend in a copy of the map and submit it. Refresh the
  scene and accessible names together, retain selection and leave the prior
  snapshot untouched. An invalid replacement preserves the last good map.
  The host owns the source document and any edit history.
- Unsubscribe and dispose are idempotent. Controller disposal releases
  subscriptions. Detach caller-owned views and controls first. Further
  commands, subscriptions and `exportScene` reject with `INVALID_LIFECYCLE`.
  Snapshot and layer queries remain readable. Disposal also releases any
  connected browser preference listener.

## Multiple synchronized views

`attach` is available for the SVG and HTML views. Both paint [flat faces](07-renderers.md#dom-appearance)
using the resolved appearance from each snapshot. Try [host-owned appearance controls](17-expo.md#worked-appearance-example)
for a complete example or compose a toolbar with
[`createViewer`](15-controls.md#1-viewer-with-controls). The supplied DOM
renderer owns its viewport in either integration. The Canvas backend and
serializers are planned separately.

```ts
import { createKeyboard } from 'keyviz/controller';
import { attach } from 'keyviz/viewer';
import { SvgRenderer } from 'keyviz/renderers/svg';
import { HtmlRenderer } from 'keyviz/renderers/html';
import 'keyviz/renderers/html.css';

const keyboard = createKeyboard({ layout, keymap, layer: 'base' });
const detach = [
  attach(keyboard, new SvgRenderer(), document.querySelector<HTMLElement>('#svg')!,
         { interactive: true, selectOnActivate: true }),
  attach(keyboard, new HtmlRenderer(), document.querySelector<HTMLElement>('#html')!,
         { interactive: true, selectOnActivate: true })
];
detach[0]!.setHighlights([
  { id: 'enter', label: 'Enter binding', query: { tap: 'Enter' }, style: 'shortcut' }
]);
keyboard.select(['k1']);
keyboard.setChoice('spacebar', 'split');
keyboard.configure({ layer: 'nav', appearance: { colorMode: 'dark' } });
try {
  const clean = keyboard.exportScene(); // a Scene without transient state or highlights
} finally {
  detach.forEach(fn => fn());
  keyboard.dispose();
}
```

Browser-only `attach` takes a keyboard from `createKeyboard` and
`AttachOptions` (MountOptions plus `selectOnActivate`, default `false`). Set
`interactive: true` for input; omitting it keeps the built-in renderers static.
Give the host a width and height. Attachment mounts the scene in a dedicated
child of the host and receives shared updates. It returns a callable
`Attachment` from `keyviz/viewer`: call it to detach idempotently, retaining
the host's own DOM. The same renderer instance cannot be attached twice.

```ts
interface Attachment {
  (): void;
  setHighlights(highlights: readonly Highlight[]): void;
  setPressed(ids: readonly Id[]): void;
}
```

The local commands replace that view's list (`[]` clears it), work for both
interactive and static attachments, and reject after detachment or during
shared notification. The mounted built-in viewer exposes the same methods.
Focus, hover, hold and highlight changes do not advance the shared revision,
notify controller subscribers or repaint peers. Opted-in activation can
still change shared selection. To apply a group to multiple views, call each
view explicitly.

`setPressed` sets one programmatic owner in that view; the painted pressed IDs
are the union of this owner and that view's active pointer IDs and keyboard
keys. Cancellation releases only the relevant owner without activating. If a
viewport hides a key, physical input owners are canceled but a programmatic
owner stays latent until revealed or cleared. Hover comes from the view's own
pointer. Only the actual DOM-focused key receives the focus ring; there is no
managed `setFocus`. If a key disappears, focus
falls back only in its owning view. Unmodified Escape clears shared selection
only while an interactive view has focus. Encoder activation identifies its
optional push and turn addresses; it invents neither action.

## Export convenience

`keyboard.exportScene()` returns a clean shared scene, without selection or
any view-local state. `includeInteractionState: true` includes shared
selection only; the old `includeHighlights` option is rejected. Use pure
state and `compileScene` to explicitly include highlights or other state in a
scene intended for export. Low-level `renderSvg` and `renderImage` serialize
the supplied snapshot as-is. Capture
before async work so later edits, disposal or OS changes cannot alter it.

Browser image export returns a Blob without triggering a download. The
consumer handles download or preview and revokes object URL. Use requested
pixel density or target width (derive height), preserve padded bounds.
Provide typed diagnostics for allocation, fonts, unsupported asset/CORS errors.

### Output bounds and headless use

```ts
interface OutputOptions {
  width?: number;
  pixelsPerUnit?: number;
  background?: Color | null;
  crop?: Bounds;
  visibleKeys?: readonly Id[];
}
declare function renderSvg(scene: Scene, options?: OutputOptions): string;
declare function renderImage(scene: Scene, options?: OutputOptions & {
  mimeType?: 'image/png';
}): Promise<Blob>;
```

The M6 baseline is SVG text without a DOM and PNG from a browser raster
target without mounting. Default to the full padded scene. Use `crop` for
an explicit world rectangle and `visibleKeys` for isolation within it.
These use the [viewport rules](04-geometry.md#viewport-operations) and
[export sizing](07-renderers.md#canvas--raster-renderer). A filter alone
keeps the original dimensions. Empty isolation draws background only.
No implicit capture of a live zoom, pan, CSS size or device pixel ratio.
When exporting a detail pass the intended world bounds explicitly.

```ts
// Runs in Node with no browser or native graphics package.
import { compileScene, createState } from 'keyviz/core';
import { renderSvg } from 'keyviz/renderers/svg';

const scene = compileScene(createState({ layout, keymap }));
const svg = renderSvg(scene, { width: 1272, background: null });
```

Verify the SVG entry's runtime import and string output without browser
globals. Keep renderer mount types browser-facing. A future `keyviz/node`
adapter could return PNG bytes without a browser. It is not a 0.1 export.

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
