# 07 — Renderer specification

## Shared responsibilities and contract

All renderers accept the same Scene with local contours, affine transforms,
resolved colors, text placement, IDs, immutable state and world bounds. They
do not accept KLE/QMK/VIA inputs. Rendering and input interaction are separable:
static serialization requires no listener or attached DOM; mounted views can
emit typed events and are not the canonical state owner.

| Feature | SVG | HTML/CSS | Canvas (raster) |
| --- | --- | --- | --- |
| Independent geometry backend | yes | yes | yes |
| Interactive key identity | SVG elements + keyboard events | native buttons | static by default, accessible companion if interactive |
| Ideal appearance | vector diagram / overlays | themed CSS keys | raster imagery / exports |
| Exact flat contour | rect/circle/path | border radius or clip-path polygon | Path2D/drawing primitives |
| Vector export | native SVG | not native | no |
| Static image export | rasterize through explicit export | optional via scene/Canvas | native PNG, optional WebP/JPEG |
| Theme parity | resolved flat paint | resolved flat paint | resolved flat paint |

Three renderer implementations are required for M6. Changing a style within
one renderer is not a substitute for another. The visual differences should
be intentional, not geometry differences.

## Applying a viewport

Use [one fit and clip calculation](04-geometry.md#viewport-operations)
for drawing, interaction and accessibility. Filter IDs before hit testing.
Apply the view matrix outside element transforms. Clip to the host and
optional world crop. SVG uses a viewBox or outer transform and clip path,
HTML uses a clipped viewport and transformed board, and Canvas applies the
clip and matrix inside the display pixel ratio transform. Keep the scene
unchanged. A renderer may cache its own projection. It must not change a
sibling view. Project highlight markers from the same scene data in each
backend. Mounted SVG and HTML expose `ViewportControls` from P3.7. In each
backend the host and world crop enclose the entire transformed board, including
legends, selection and highlight strokes, and native hit regions. Only keys
with positive outline intersection are drawn and exposed as controls. Updates
retain keyed nodes and native focus for controls that remain visible. Gestures
and zoom toolbars belong to the host. See the [M3v walkthrough](m3v.md).

## SVG renderer

**Implemented in P3.1:** `SvgRenderer` from `keyviz/renderers/svg` mounts a
compiled scene. Give its HTML host a width and height. Native
`xMidYMid meet` fits the padded viewBox on resize; pointer events use the
shared fit and picker, so transparent face gaps are physical hits but notches,
encoder corners, decoration and letterbox margins are not hit regions. No
renderer stylesheet is required. Interactive mounts suspend input at zero size.

Each interactive group has a resolved name, a physical hit shape and a focus
ring distinct from selection. Clipped legends use literal text, with separate
local clips for the face and line box. State updates retain groups by ID within
the named layout. P3.4 adds [themed flat drawing](#dom-appearance).
For a custom camera, SVG applies the CSS-pixel projection to the outer
board and uses a world-space clip path for hard crops. Serialization is not
implemented here. Try the [Expo renderer example](../expo/README.md#local-preview).

1. By default create a namespace-aware root svg with viewBox from padded scene
   bounds; set width/height via responsive container. Use a wrapper only for
   styling or accessibility.
2. One group per element, data-key-id and transform="matrix(...)" from scene.
   Create path/rect/circle local geometry; reserve named subgroups for body,
   legends and state. Use merged contour for L-shaped body.
3. Use native `<text>` and `textContent` for literal strings. Lay out SVG text
   at a normal font size with geometric precision so glyph advances don't
   depend on viewport hinting. Scale around the resolved anchor and place the
   alphabetic baseline using the measured line metrics. Keep both clips in
   local key units and use internal IDs to avoid collisions across SVGs.
4. SVG hit region: actual outline, not text; pointer-events none on decorative
   layers; if gap inset separates visual body from physical pick region, include
   transparent hit path. Focusable interactive groups with role/button,
   tabindex, accessible name, Space/Enter handling, meaningful focus styling and
   selection state reflected where appropriate.
5. Reconcile by element ID on state-only updates; avoid wholesale innerHTML
   replacement and loss of focus. Event delegation or per-element listeners
   are both fine if disposals are tested.
6. Static export: `renderSvg` must work in bare Node at M6. Serialize from
   scene values and explicit font metrics or deterministic fallback without
   DOM construction, browser measurement, CSS, Canvas or a mounted view.
   Emit a detached SVG with XML namespace, explicit
   dimensions/viewBox, inline resolved presentation (no reliance on document
   stylesheet), sanitized literal text and self-contained resources. Omit
   focusability and hit targets in exported art unless requested. Unique IDs;
   no event handlers, scripts, remote references or embedded HTML.

Key risks: SVG text/baseline differences, clipPath IDs, composite shape seams
and transformed viewBox access. Test native bounding boxes against scene
geometry; use scene bounds as truth, never call getBBox to compute model.

## HTML/CSS renderer

**Implemented in P3.2:** Mount `HtmlRenderer` from `keyviz/renderers/html`
with `keyviz/renderers/html.css`. Load the stylesheet once and give the
host a width and height, including for static mounts. A `ResizeObserver`
fits the scene inside the host. Each interactive element is a native
`button type="button"`; decals, blockers and static elements are not
buttons. Its CSS box starts at the local outline bounds, inside a wrapper
transformed around its local `(0, 0)`. CSS clips the full physical button
with a circle or the resolved single polygon, separate from the inset
visual face. The scene picker still decides every pointer activation.

Legends are literal text clipped to the resolved face and line box. A separate
max-content text span anchors the line to its left, center or right position
before scaling so overflow cannot push it toward the start. Selection colors
the face edge; the focus ring sits on a noninteractive companion so the
shape clip cannot hide it. For polygons, positioned CSS segments follow every
edge of the resolved contour, including concave notches. The normal and
selected strokes are clipped inside the face; the focus segments are centered
on the same edges and retain their screen thickness on resize. These layers
are decorative and do not change the physical hit region. SVG has its own
drawing code. The backends share DOM reconciliation, event semantics,
lifecycle and the common measurements used in drawing. The renderer does not
own managed state or support serialization. The host clips the transform
and a CSS polygon clips the world crop on the board. See the
[M3a walkthrough](m3a.md).

### Layout and scope

Use positioned HTML elements in a relatively positioned board. Set board size
and offset from scene bounds; translate world origin through one shared viewport
transform. Each interactive key is an actual button type="button" with class,
data-key-id and accessible name, not a div masquerading as a button. Transform
local shape wrapper via matrix; set transform-origin to (0,0); board wrapper
handles scale. A rect can use border-radius, circle via radius; polygon/union
use local bounding box translated to outline origin with CSS clip-path polygon.
Keep translation of local bounds explicit so applying matrix to element wrapper
doesn't double-offset. Decorative children pointer-events none; never treat
concave cutout as active. Verify browser clip-path hit testing; if inconsistent,
delegate to shared hit-test and use exact scene region.

ResizeObserver belongs to view lifecycle; do not cause a layout feedback loop.
The importable stylesheet scopes its rules to the renderer so it does not
reset host controls. Static HTML serialization is optional: escape all
strings, inline or package CSS; no scripts unless explicitly requested by a
trusted integration.

## DOM appearance

P3.4 paints flat faces in both views. Rectangles and circles use an inset
face and an inner edge. Irregular shapes, including resolved rectangle
unions, use their continuous contour without inset. SVG clips the edge to
the face; HTML uses an inset shadow for rectangles and circles and clipped
segments for polygons. Face hints such as nubs and steps do not add decorations
in this pass.

Hover strengthens the inner edge; press strengthens it further. Neither
moves the face or its legends or changes the physical hit region.
Selection thickens and recolors the inner edge independently of the backed
focus ring at the physical outline. The focus ring sits behind the face so
it does not hide selection at narrow sizes. Managed scenes share selection,
not focus, hover or press. Each view paints its own highlight swatches and
interactive keys expose every matching label as an accessible description.
SVG draws a dashed stroke and HTML draws CSS dashes. Both inset the marker
and clip it to the physical outline without replacing selection or focus.
Focus comes from the actual DOM control. A pure host can still supply
interaction flags in its own single-view scene. Forced colors uses system
surface, text and indicator colors. HTML uses the opt-in stylesheet; SVG
embeds only a scoped forced-colors rule (if
inline stylesheets are blocked, its presentation attributes remain in effect).
There is no system color-mode listener in either renderer.

## DOM legend fitting

Both mounted renderers measure the same system font in a temporary, hidden
HTML probe. For each distinct new line, they measure the advance (layout
width) and where the alphabetic baseline sits relative to the line center.
They add all probes before reading any metrics, reuse measurements for
unchanged text, and don't remeasure on viewport resize. HTML centers its
line box directly; SVG places its alphabetic baseline at the corresponding
offset. The SVG text remains native and HTML does not load SVG or raster code.

Scale overflowing glyphs uniformly to fit the existing line width, down to
75% of the nominal size. Longer strings, tall glyphs and overhangs can still
be clipped by the line or face. Don't move the anchor, change the key shape,
wrap or truncate the source text, or change its accessible name. System font
fallbacks and antialiasing can differ between platforms.

## Portable raster drawing

**R07 and R21 · M6.** A raster renderer paints a scene. A target allocates
the surface and supplies font metrics. An encoder turns the finished pixels
into a file. PNG is the required format. See [ADR-0023](adr/0023-raster-targets.md).

```ts
// Internal boundary. Nothing here requires browser globals or native imports.
interface RasterTarget {
  open(width: number, height: number): Promise<RasterSurface>;
}
interface RasterSurface {
  context: RasterContext;
  readyFonts(): Promise<void>;
  encode(mime: string): Promise<{ bytes: Uint8Array; mime: string }>;
  dispose(): void;
}
```

Define `RasterContext` structurally in the drawing module. Restrict it to
operations used by the painter for save/restore, affine transforms, paths
(move, line, arc, close), clipping, fill, stroke, dashes, font settings,
text measurement and text drawing. Emit paths from scene primitives.
Keep DOM types, `Path2D` globals, file I/O and browser-only font loading
in adapters. Validate the minimum operations against two targets in
[S07](research/10-packages.md#s07--headless-raster-feasibility).

1. Capture the scene and calculate validated output dimensions before opening
   the target. Await font readiness with a documented fallback. Paint once
   with the same drawing routine used for the mounted canvas.
2. The browser target uses a detached canvas or a supported OffscreenCanvas.
   Check requested vs actual MIME before wrapping bytes as a browser Blob.
   A failed open, draw or encoding reports `EXPORT_FAILED`. Report an
   unavailable target as `UNSUPPORTED_FEATURE` and unsafe dimensions as
   `EXPORT_LIMIT`. Release the surface in a finally block after any successful
   open. Never resize a live view for export.
3. Prove portable drawing with a disposable Node adapter before finalizing
   M6. The experiment may use a locally reviewed dependency. A production
   Node PNG adapter, binary distribution and any `keyviz/node` export need
   a separate M8+ decision. No Node graphics dependency in the browser build.

## Canvas / raster renderer

A genuinely distinct drawing backend. Consume the same Scene and draw shapes,
legends and optional visual effects with CanvasRenderingContext2D. Use a canvas
element for interactive display and the portable target for export. Core imports must not depend on OffscreenCanvas or browser globals.

1. Compute CSS viewport fit; resize backing buffer to ceil(width*pixelRatio),
   ceil(height*pixelRatio) with allocation checks. Default display ratio from
   devicePixelRatio, export density explicit (e.g. 120 px/u).
2. Clear with identity transform, paint optional background, apply scale/DPR
   once. Then for each element save, multiply by scene transform, draw outline,
   fill/stroke and cap details, draw clipped literal text; restore. Draw world
   overlays in explicit order. Stroke, gap, rotation and local legend boxes
   follow same scene contract. No independent layout parsing or geometry.
3. Pick using inverse viewport transform and shared pickElement; account for
   boundingClientRect, CSS display scale and device pixels. Store current scene,
   not a stale geometry cache. Redraw on relevant changes, batch with one RAF,
   cancel on dispose. Keep Canvas static unless an accessible
   companion is provided. Reject an unsupported interactive mount.
4. Accessibility: a mounted interactive canvas must have a keyboard-reachable
   semantic list/grid of active keys and a way to announce selection/legends;
   default viewer can provide it. Static canvas can have role=img and accessible
   description plus optional textual keymap. Do not claim canvas alone exposes
   keys to assistive technology.
5. Export from a detached target. PNG preserves alpha. JPEG requires an
   explicit opaque background. Use toBlob/convertToBlob and check null,
   taint and unsupported formats. Report the actual MIME type. Allow fallback
   only with explicit permission. The controller prepares a clean scene by
   default. Low-level exporters draw the supplied scene. In 0.1 accept either
   positive integer width or positive finite pixelsPerUnit. Reject both
   together and use 120 px/u if neither is supplied. Before resizing enforce
   the provisional limits of 16 million pixels and 8192 px per dimension.
   Round derived dimensions to nearest integer with halves up, minimum 1 px.
   Preserve uniform scale within the rounded target, center any leftover
   fraction. Apply allocation checks to final dimensions. Display DPR never
   changes export dimensions. Apply the same sizing rule to static SVG.
   Optional physical DPI metadata later
   (pixel dimensions, not a DPI setting alone, determine printable resolution).

Images may be previewed using object URLs; revoke them when replaced or disposed.
Async exports capture immutable scene revision and can be aborted/stale-ignored.
Do not rely on screenshotting host DOM as primary PNG backend. A future
SVG-to-canvas rasterization utility may be useful for exact vector-style output,
but Canvas renderer must still run independently.

## Image assets and realistic skins (extension)

Alternative meaning of "image based": keycaps composed from raster assets or
sprites with programmatic legends. This is a skin/painter, not necessarily a
fourth backend. Begin by adding optional trusted local asset descriptors
(profile, size, anchors, tint, source rect, scale strategy) in theme, usable
by HTML backgrounds or Canvas drawImage (SVG image only if safe/self-contained).
No stretching a 1u cap to arbitrary width when texture should keep corners:
use size-specific sprites, nine-slice or deformation policy. For irregular
shapes, need matched assets or flat fallback. Define local asset/image geometry
independent of physical switch. Load explicitly, cache bounded, support offline,
handle missing asset and cross-origin taint; no fetching URLs from imported
layouts by default. Track rights, attribution and redistribution of each asset.
Possible fixtures: synthetic original gradients, own generated cap sprites.
Evaluate realistic appearance later; do not clone proprietary interfaces/assets.

## Backend conformance and extension

Renderer declares capabilities (interactive, exportSVG, exportPNG, themes),
mount/update/dispose, and independent export methods. Backends may reject
unsupported operation with a typed error. Conformance suite mounts all using
one scene, measures common coordinates, checks click/pick IDs, layer updates,
matrix identity, variant and export bounds. Pixel comparison within each
backend, geometry comparison across backends. Performance targets and security
cases in [testing](11-testing.md). API details in [08](08-api.md).
