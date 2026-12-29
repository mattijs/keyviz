# 15 — Composable controls

**R15 · M3 controls and M5/M7 follow-ups.** A keyboard can have zero,
one or several sets of controls. An application can mix supplied and custom
controls. Every change goes through the same [controller](08-api.md#controller-contract).
No renderer creates a toolbar. See [ADR-0015](adr/0015-composable-controls.md).

## Browser API

Use the [controller types](08-api.md#controller-contract) and renderer
interface. P3.3 provides [`attach`](08-api.md#multiple-synchronized-views)
from `keyviz/viewer` for a caller-owned keyboard and renderer. It defaults
to static rendering and leaves selection on activation off unless opted in.
P3.6 adds the viewer, the preference bridge and the M3 controls below. See
the [M3c walkthrough](m3c.md#review-in-expo) for the working mixed integration.

```ts
interface ControlOptions {
  label?: string;
  onError?: (error: KeyvizError) => void;
}
type LayerOptions = ControlOptions & { presentation?: 'select' | 'buttons' };
type ThemeOptions = ControlOptions & { themes: readonly Theme[] };
interface Control {
  mount(host: HTMLElement): void;
  dispose(): void;
}
interface ViewerOptions extends KeyboardOptions {
  renderer: Renderer;
  mountOptions?: MountOptions & { selectOnActivate?: boolean };
  controls?: {
    layers?: boolean;
    colorMode?: boolean;
    themes?: readonly Theme[] | false;
  };
}
interface Viewer extends Control {
  readonly keyboard: Keyboard;
  setHighlights(highlights: readonly Highlight[]): void;
  setPressed(ids: readonly Id[]): void;
}
declare function createViewer(options: ViewerOptions): Viewer;
declare function connectSystemColorMode(keyboard: Keyboard): () => void;
declare function attach(keyboard: Keyboard, renderer: Renderer, host: HTMLElement,
  options?: ViewerOptions['mountOptions']): Attachment;
```

Import `Control`, `ControlOptions`, `LayerOptions` and `ThemeOptions` from
`keyviz/controls` and `Attachment`, `Viewer` and `ViewerOptions` from
`keyviz/viewer`. Import the shared `KeyboardOptions` from `keyviz/controller`. The layout and
variant options listed below are planned for M5, not accepted in M3.

Each standalone constructor takes a Keyboard followed by optional ControlOptions.
LayerSelector accepts LayerOptions. ThemeSelector requires ThemeOptions.
The viewer uses the default presentation, standalone controls allow placement
and labels to vary. Supply `mountOptions` to configure viewer interaction.

## Three ways to use the same state

The examples assume validated layout and keymap data, an SVG renderer import
and existing HTML containers. Bundler imports below also work with staged ESM
and an import map. Load the optional controls stylesheet via a link in plain HTML.

### 1. Viewer with controls

```ts
import { createViewer } from 'keyviz/viewer';
import { SvgRenderer } from 'keyviz/renderers/svg';
import { themes } from 'keyviz/core';

const viewer = createViewer({
  layout, keymap, layer: 'base',
  renderer: new SvgRenderer(),
  appearance: { colorMode: 'system', theme: themes.default },
  controls: { layers: true, colorMode: true }
});
viewer.mount(document.querySelector<HTMLElement>('#board')!);
viewer.setHighlights([
  { id: 'space', label: 'Spacebar', keys: ['space'], style: 'shortcut' }
]);
viewer.keyboard.setLayer('nav'); // also updates the visible selector
// On page teardown
viewer.dispose();
```

The viewer owns its controller, renderer, controls and browser preference
connection. It exposes the same controller as `viewer.keyboard`. Pass a renderer
instance so importing the viewer need not include every backend. Call
`viewer.setHighlights` or `viewer.setPressed` after mount to affect that
viewer only. A sibling attachment needs its own local command; neither
command changes the shared controller revision. Size the
mount host for the drawing and toolbar, if enabled. Omitted controls default
to false. With none enabled, there is no toolbar container.

Dispose owned resources once in reverse mount order, including after a failed
mount. Do not pass the same renderer instance to another viewer or attachment
while it belongs to a viewer. Dispose is idempotent. A disposed viewer cannot
be mounted again.

### 2. Controls anywhere on the page

```ts
import { createKeyboard } from 'keyviz/controller';
import { attach, connectSystemColorMode } from 'keyviz/viewer';
import { LayerSelector, ColorModeToggle } from 'keyviz/controls';
import { SvgRenderer } from 'keyviz/renderers/svg';

const keyboard = createKeyboard({ layout, keymap, appearance: { colorMode: 'system' } });
const disconnect = connectSystemColorMode(keyboard);
const detach = attach(keyboard, new SvgRenderer(), document.querySelector<HTMLElement>('#board')!);
const layers = new LayerSelector(keyboard, { presentation: 'buttons' });
const mode = new ColorModeToggle(keyboard);
layers.mount(document.querySelector<HTMLElement>('#sidebar')!);
mode.mount(document.querySelector<HTMLElement>('#header')!);

function cleanup() {
  layers.dispose();
  mode.dispose();
  detach();
  disconnect();
  keyboard.dispose();
}
```

Each control accepts a keyboard and optional configuration, mounts once into
a host element and owns only its subtree, listeners and subscription.
Disposing a control leaves the keyboard, sibling views and host content intact.
Repeated disposal is harmless. Double mount or use after disposal raises
`INVALID_LIFECYCLE`. Caller-owned integrations run cleanup on page removal,
including HTMX swaps. A second control bound to the same keyboard observes the
same state without sharing DOM IDs.

### 3. Host controls only

A host can use an ordinary labeled select and its own appearance controls.
This JS example takes an existing controller and select. It also handles a
new keymap with new names under the same layer IDs.

```js
function bindLayerSelect(keyboard, select) {
  let previous;
  function sync({ layers, state }) {
    const signature = JSON.stringify(layers);
    if (signature !== previous) {
      select.replaceChildren(...layers.map(({ id, name }) => new Option(name, id)));
      previous = signature;
    }
    select.disabled = layers.length < 2;
    select.value = state.layer ?? '';
  }
  function onChange() {
    try { keyboard.setLayer(select.value); }
    finally { sync(keyboard.getSnapshot()); }
  }
  sync(keyboard.getSnapshot());
  const unsubscribe = keyboard.subscribe(sync);
  select.addEventListener('change', onChange);
  return () => {
    select.removeEventListener('change', onChange);
    unsubscribe();
  };
}
```

A host theme picker calls `keyboard.setTheme(theme)`. A site-wide mode switch
calls `keyboard.setColorMode(mode)` on each participating controller. Use
`getSnapshot().appearance` to initialize a custom control. Writing values back
to the DOM must never synthesize a change event. A host that already manages
state can [reduce actions](08-api.md#host-owned-state), compile a scene
and call `renderer.update` directly. Use ordinary host inputs in that flow.
The shipped controls expect a `Keyboard`. Never mirror host state into a
second independent store to use them.

## Shipped controls

Expose named exports from `keyviz/controls` and scoped, optional
`keyviz/controls.css`. Importing core or a renderer must not include them.
All controls accept a custom accessible label. Labels and option text are literal.

| Viewer option | Standalone control | Source and action | Availability |
| --- | --- | --- | --- |
| `layers: true` | LayerSelector | Ordered layer names keyed by ID, calls setLayer | M3. Hide with fewer than two layers |
| `colorMode: true` | ColorModeToggle | Light, dark, system, calls setColorMode | M3. Indicate the effective mode for system |
| `themes: [a, b]` | ThemeSelector | Host-supplied named themes, calls setTheme | M3. Hide with fewer than two choices including current |
| `layouts: true` | LayoutSelector | Named physical layouts, calls setLayout | M5. Hide with fewer than two layouts |
| `variants: true` | VariantSelector | One field per active option, calls setChoice | M5. Rebuild on named layout change, hide fixed options |

For a standalone ThemeSelector pass `{ themes: [a, b] }` as its second argument.
Reject duplicate theme IDs in that list. If a host sets a theme outside the
list, display it as the current item without mutating the supplied array.
Match by ID and always paint from the live theme. A single choice never forces
a controller change. Exports never include controls.

## Styling a selector

In `keyviz/controls.css`, both the viewer and standalone layer selects
inherit the host font and accept four optional CSS custom properties. Apply
`--keyviz-control-bg` and `--keyviz-control-fg` to the closed field,
`--keyviz-control-border` to its border and `--keyviz-control-focus` to
the visible focus ring. Fall back to the control's resolved mode defaults.
Leave the dropdown menu and keyboard behavior native. Respect forced colors.

A host can scope values to one wrapper, even when two selectors share the
same controller. Keep values across redraws. Allow a site to change them
with its own light/dark styles. Neither the scene nor exported images read
these properties. Use a [host control](#3-host-controls-only) for custom
markup. No renderer DOM selectors or board-specific themes are required.

## Interaction contract

- Use native labeled selects by default. LayerSelector also offers
  `presentation: 'buttons'` as a labeled radio group styled like buttons.
  Use native Space and arrow behavior, visible focus and a non-color checked
  indicator. A mode control must allow returning to system. Controls work
  inside forms: Enter on a radio does not submit the form, and a native form
  reset does not change the keyboard's state or the controls' current values.
- Render current state on mount, then subscribe. A successful action updates
  all attached controls and views from one snapshot. Do not trigger another
  action while reflecting a snapshot. Preserve focus on the initiating control,
  including when the keyboard redraws. If a focused control disappears, move
  focus to the next enabled control in that group or its labeled host. Never
  steal focus from an unrelated element.
- On rejection restore the previous value, report the diagnostic via the
  control's optional `onError(error)` callback and show a concise accessible
  error next to the control. Reject invalid initial options before mounting.
- A page may present a renderer picker, inspector, zoom tools or export buttons
  using public APIs. These are consumer examples outside the five required controls.

## Acceptance

Run [C01–C05](11-testing.md#composable-controls-and-appearance) for this
assignment, including an ordinary static HTML consumer and a caller-owned
controller. C06 covers attachment; C07–C08 apply at later milestones.
Verify teardown by changing state after detach. No hidden element should
remain tabbable and no document-wide shortcut should be installed.
