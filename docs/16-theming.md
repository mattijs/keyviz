# 16 — Appearance, themes and color mode

**R16 · M2–M3 and M6.** A page can switch from light to dark while a
keyboard keeps its theme. Both DOM renderers draw flat or with depth as of
P3.4. Try the [appearance example](17-expo.md#worked-appearance-example)
using host-owned controls or the [mixed controls example](m3c.md#review-in-expo)
with the browser preference bridge. Export behavior is planned separately. See [ADR-0016](adr/0016-appearance.md) and
[controls](15-controls.md).

## Inputs and defaults

| Axis | Owner | Default | Changes |
| --- | --- | --- | --- |
| Renderer | Mounted view | Caller chooses | SVG, HTML/CSS or Canvas drawing technology |
| Style | Controller or compilation input | `flat` | Face inset, bevel and decoration |
| Theme | Controller or compilation input | `themes.default` | Semantic colors, typography and spacing |
| Color mode | Controller or compilation input | `light` | Selects light or dark palette. `system` follows browser preference when connected |
| Per-key overrides | Consumer | Empty | Scoped role and optional paint hints |

```ts
type Mode = 'light' | 'dark';
type ColorMode = Mode | 'system';
type Role = 'alpha' | 'modifier' | 'accent' | 'encoder' | 'decal' | 'blocker';
type Color = string; // six-digit #RRGGBB in v1
type Swatch = { fill: Color; text: Color };
interface Palette {
  background: Color | null;
  roles: Record<Role, Swatch>;
  stroke: Color;
  focus: Color;
  selected: Color;
  highlights: Record<string, Swatch & { stroke: Color }>;
}
interface Metrics {
  inset: number; radius: number; strokeWidth: number;
  legendPadding: number; fontSize: number; bevel: number;
}
interface Theme {
  id: Id;
  name: string;
  light: Palette;
  dark: Palette;
  metrics?: Partial<Metrics>;
}
interface KeyOverride {
  layout: Id; id: Id; role?: Role; fill?: Color; text?: Color;
}
interface Appearance {
  theme: Theme;
  style: 'flat' | 'keycap';
  colorMode: ColorMode;
  overrides: readonly KeyOverride[];
}
type AppearanceInput = Partial<Appearance>;
type AppearanceSnapshot = Appearance & { resolvedColorMode: Mode };
```

Both palettes are complete, even if they use the same colors. Require every
role and the same set of named highlight styles in both modes, including
`shortcut` and `secondary`. Reject missing fields, a legacy `shared` property,
or incomplete swatches. Use own properties for style lookup. Metrics remain
optional and use the reference measurements for omitted fields. Authors
can reuse ordinary objects or spread a default palette when creating a theme.

The public input accepts data only. Validate all supplied branches, including
the inactive palette. Normalize hex case for equality. Reject unknown style,
mode, role, invalid colors, duplicate or unknown override targets and nonfinite
metrics with `INVALID_APPEARANCE` and a path. Reject negative metrics and zero
font size. Cap each metric at 1u by validation. Clone caller data. Supplying a
theme replaces the previous theme, never merging two named themes. An overrides
array replaces the old array, with `[]` clearing it. Omitted top-level appearance
fields retain their values during updates.

## Pure resolution

1. Resolve the requested mode using an explicit `systemMode` input when needed.
   Default to light without a signal. Save both requested and resolved modes.
2. Select exactly `theme[resolvedColorMode]`. A missing theme on creation
   uses `themes.default`. A null background means transparent. Never merge
   palettes across modes or with a previous theme.
3. Resolve the role from kind (ordinary key → alpha), valid element role,
   then scoped consumer role. Get that swatch. Apply element fill and individual
   legend colors, then explicit consumer fill/text. A consumer role override
   intentionally replaces source fill with its role swatch. Keep inactive
   overrides dormant. The site owns mappings from fixture IDs to roles.
4. Apply the winning [highlight](06-scene.md#highlights-and-binding-queries)
   swatch to fill, all legend text and stroke. Keep the group marker inside
   the outline. Check contrast with the final colors.
5. Apply state indicators last. Hover strengthens the inner edge, press lowers
   the face within its outline, selection adds an inset mark and focus adds a
   distinct ring. Preserve simultaneous selection and focus. Provide a contrasting
   backing for the ring on conflicting fills. See [DOM appearance](07-renderers.md#dom-appearance)
   for edge, press and forced-colors behavior.
6. Compile concrete paint and local text boxes once. Renderers use resolved
   values. Appearance may affect visual padding, never the physical outline,
   source IDs, address resolution or the picking region. Controls use the
   resolved mode and scoped styles without changing the document root.

### Reference palette

Swatches give fill followed by text. These defaults provide a reproducible
first comparison. Any intentional change should update the visual review.

| Token | Light | Dark |
| --- | --- | --- |
| background | #F5F6F8 | #15191F |
| alpha | #FFFFFF / #202630 | #323A45 / #F7FAFF |
| modifier | #DDE3EB / #202630 | #465260 / #FFFFFF |
| accent | #2455A6 / #FFFFFF | #96C2FF / #12223A |
| encoder | #374353 / #FFFFFF | #CBD5E1 / #182230 |
| decal | #E9EDF2 / #354052 | #28303B / #E2E8F0 |
| blocker | #6A7482 / #FFFFFF | #1C232D / #E2E8F0 |
| stroke / focus / selected | #536276 / #1243AD / #922D00 | #A7B4C6 / #FFDA72 / #8FDDFF |

Default highlight swatches use fill / text / stroke order.

| Name | Light | Dark |
| --- | --- | --- |
| shortcut | #2563EB / #FFFFFF / #173B85 | #93C5FD / #101926 / #DBEAFE |
| secondary | #F59E0B / #111827 / #92400E | #FCD34D / #111827 / #FEF3C7 |

### Reference measurements

All distances are in u. Start with inset 0.035 per edge, radius 0.07,
stroke width 0.02, legend padding 0.06, font size 0.20 and bevel 0.055.
Use system sans-serif with a pinned local test font in visual tests.
Flat style uses zero bevel. Keycap style shows a lower edge and raised face
on rectangles and circles. Use a flat, continuous contour on irregular shapes
with zero radius, inset and bevel until offsets are proven. Keep all decoration
inside the outline in 0.1.
Clamp inset, stroke, padding and bevel to available space so sizes never go
negative. Clamp radius to half the smaller remaining face dimension.
A 1u square at default flat settings has a 0.93u face and a 0.81u inner
legend region before slot allocation. Physical hit width remains 1u.

## Appearance updates

```ts
import { themes } from 'keyviz/core';
import { createKeyboard } from 'keyviz/controller';

const alpha = { fill: '#223C59', text: '#F3CD62' };
const { light, dark } = themes.default;
const ocean = {
  id: 'ocean', name: 'Ocean',
  light: { ...light, roles: { ...light.roles, alpha } },
  dark: { ...dark, background: '#101926', roles: { ...dark.roles, alpha } }
};
const keyboard = createKeyboard({
  layout, keymap, layer: 'base',
  appearance: { theme: ocean, style: 'keycap', colorMode: 'light' }
});
keyboard.setColorMode('dark');  // alpha stays blue
keyboard.setStyle('flat');      // palette stays unchanged
keyboard.setTheme(themes.default);
keyboard.configure({ layer: 'nav', appearance: { theme: ocean, colorMode: 'system' } });
```

The pure core accepts `systemMode?: Mode` at creation or compilation, and
hosts can feed `keyboard.setSystemMode('dark')` themselves. Changing a
controller's appearance updates its attached views, without setting page
classes or remounting keys. Changing an independent keyboard requires a
separate host command.

### Browser preference and planned export behavior

- The browser viewer calls `connectSystemColorMode(keyboard)` before
  mounting its renderer. Composed consumers can call the same helper.
  Use one preference source per controller. No implicit global listeners in
  core, renderers or controls.
- The helper samples `matchMedia('(prefers-color-scheme: dark)')` and follows
  changes, falling back to light when unavailable. Retain the latest signal
  even during explicit mode. A signal with no effect on resolved appearance
  does not notify. Returning to system uses the latest value immediately.
  An explicit light → system-light transition still changes requested state.
- Return an idempotent disconnect function. Disconnect removes the listener
  and retains the last signal. Controller disposal also releases the connection.
  Repeated connections for one keyboard share a listener until the last
  disconnect. Keyviz never writes storage, cookies or page theme classes.
- Exports capture the resolved palette and style at invocation. An explicit
  export background, including null, wins over the captured background. The
  export must not re-query system settings, depend on host CSS or mutate the
  live appearance. See [export contract](08-api.md#export-convenience).

## Visual review before baselines

At M3 inspect Zoom65, Prophet and Sonsei at 375 and 1280 CSS px. Include
flat plus keycap, light plus dark, focus with selection, long legends, knob,
blocked positions and overlapping thumbs. Inspect the dense layout at 200%
zoom. Require legible text, no seams, distinguishable active state, no clipped
ring and usable local scrolling. Target [4.5:1 contrast for ordinary meaningful
text](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
on actual fills. Flag low-contrast custom pairs with a warning, leaving the
author’s palette intact. Review reference screenshots before adopting them.
Repeat in Canvas at M6. Record the theme, viewport, font, DPR, browser,
review outcome and any deliberate per-backend differences.
