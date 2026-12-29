# 04 — Geometry contract

## Coordinate conventions

- Units: keyboard unit u; x increases right, y increases down. Angle is degrees,
  positive clockwise. Pose x/y describes the unrotated top-left reference
  location. Shapes are defined in element-local coordinates; a custom shape
  can extend beyond its local origin. Rotation pivot is unrotated board-space
  (default = pose x/y), regardless of backend. Do not silently rotate at center.
- Imported positions and pivots retain negative values. Never offset or scale
  source coordinates destructively to fit a viewport; view transforms are derived.
- Native shapes are rect, circle, rect-union, polygon. KLE secondary geometry
  is preserved as a union of local rectangles (or different visual surfaces
  where a stepped key needs separate cap and base). SVG path or CSS string
  does not belong in the canonical model.

## Affine transforms

Represent affine matrices as tuple [a,b,c,d,e,f], point mapping
(x',y') = (ax + cy + e, bx + dy + f). For local point q and pose translation p,
pivot o, angle a:

```text
M = T(o) * R(a) * T(-o) * T(p)
R(a) = [cos(a), sin(a), -sin(a), cos(a), 0, 0]
```

Reduce whole turns and convert degrees to radians for sin/cos.
`compose(left, right)` applies the rightmost transform first. Use
`applyPoint(M, q)` to map local to world and `applyPoint(inverse, world)` to
map world to local.
For q=(0,0), p=(2,1), o=(1,1), angle=90°, the world point is (1,2).
For q=(1,0) the result is (1,3). Include this deterministic golden test.
Store both M and its inverse (rigid transforms are nonsingular). `invert`
returns null if the determinant is zero or the inverse cannot be computed
with finite arithmetic. Do not add renderer-specific translation/rotation a
second time.

Shared public helpers: `compose`, `applyPoint`, `invert`, `poseMatrix`,
`outline`, `elementBounds`, `unionBounds`, `resolveGeometry`,
`containsLocalPoint`, `pickElement`, `fitViewport`.

## Shapes and drawing areas

Compute local geometry once. Rect uses its four vertices; circle uses analytic
center and radius; rect-union produces a boundary of merged rectangles; polygon
uses ordered vertices. Use identical outline for picking and bounds. For two
rectangles, an orthogonal edge-tracing algorithm or small polygon-union helper
is enough. Test touching versus overlapping, concavity, and internal edges
removed. Do not draw separately rounded rectangles for an ISO Enter as this
leaves seams. For stepped caps, distinguish physical outline from optional
theme's cap-face decorations. Path generation (SVG d, CSS clip-path polygon,
Canvas path) is serialization from common outlines, not source geometry.

Clamp theme corner radii and insets to the dimensions of rectangles and
circles. Paint polygons, including concave shapes, along their continuous
outline without rounding or inset. Physical bounds and hit regions do not
change with the theme.

## Outline validation

M1 model validation owns a pure shape-checking module with no imports from
geometry, scene or the browser. Geometry uses the same edge traversal to
emit the rectangle union boundary. [S04](research/s04-shape-union.md) compared
it with polygon-clipping. Validate all shapes,
including inactive choices. A union can have up to 32 rectangles. Test
containment, a shared edge, a corner-only join, duplicates, three overlapping
rectangles, a four-strip ring and the maximum count. Reject disconnected
or holed results at M1 even if the outline drawing algorithm is chosen at M2.
For deterministic contours remove internal seams and redundant collinear
vertices, order clockwise in y-down space and start at the smallest (y,x).
Use an implicit closing segment. Preserve the original document for round trips.

## Bounds

Given active elements, transform all polygon boundary vertices and take min/max
of each axis. For circles in rigid transforms, transform center and extend by
radius; avoid bounding a rotated square around a circle. Bounds is
{minX,minY,maxX,maxY}; width = maxX-minX; height = maxY-minY. Do not initialize
extrema at zero; first element can be positive, or all may be negative. A layout
without visible elements returns explicit empty bounds; renderers render an empty
scene with contentBounds null and final bounds (0,0)–(1,1) u, no further
padding and no pick. A zero-sized host suspends fit, drawing and pointer
mapping until resize supplies a positive viewport. Never invert zero scale.

`resolveGeometry` takes validated active elements in draw order and returns
their immutable outlines, transforms, inverses, bounds and diagnostics.
`unionBounds` returns null for an empty list. Geometry takes the active
selection from its caller.

Geometry bounds exclude theme effects. Scene adds declared uniform padding and
explicit stroke/overlay/shadow extents where required. Default 0.15u padding;
do not include inactive variants. Overlays must declare extents or be clipped
inside the scene's content bounds by explicit policy. No stroke clipping at
export edges. Keep world bounds and viewport transforms separate.

## Fit and render scale

For available CSS viewport W,H and padded scene bounds B:

```text
s = min(W / B.width, H / B.height)   # if both constrained
tx = (W - B.width*s)/2 - B.minX*s
ty = (H - B.height*s)/2 - B.minY*s
V = [s,0,0,s,tx,ty]
```

If only width specified, derive height from aspect ratio. Respect maximum
unscaled display size if configured. Scale target belongs to renderer options
not layout. Canvas backing resolution multiplies CSS coordinates by device
pixel ratio (or requested export density) once; not twice. HTML uses a
board-level transform or computed CSS pixel dimensions, SVG uses viewBox,
Canvas uses draw transform. They map the same board-space point to same
normalized viewport position.

## Viewport operations

**R18 · M2 math, M3 DOM, M6 Canvas and exports.** Each mounted renderer
has its own viewport. SVG and HTML expose these methods directly on the
mounted renderer. Keep physical poses, binding addresses and scene bounds
unchanged. See [ADR-0021](adr/0021-viewports.md).

```ts
interface Viewport {
  frame?: Bounds;                 // world units, default padded scene bounds
  crop?: Bounds;                  // hard clip in world units
  visibleKeys?: readonly Id[];    // absent = all, [] = none
  zoom: number;                   // 1 = fit
  pan: Point;                     // CSS px after scaling
}
interface ViewportControls {
  getViewport(): Viewport;
  setZoom(factor: number, anchor?: Point): void;
  panBy(dx: number, dy: number): void;
  fitKeys(ids: readonly Id[], options?: { padding?: number }): void;
  cropTo(bounds: Bounds | null): void;
  setVisibleKeys(ids: readonly Id[] | null): void;
  resetViewport(): void;
}
```

Import `Viewport` and `ViewportControls` as types from `keyviz/geometry`.
The same entry provides pure functions. `fitViewport(bounds, size)` returns
the fit matrix above. `resolveViewport(viewport, sceneBounds, size)` returns
`{ matrix, inverse, clip }` where clip is the visible board-space rectangle
intersected with the crop (null for no intersection). Both functions return
null for a zero-sized host. Size is `{ width, height }` in CSS pixels.
Geometry takes bounds and IDs from the caller and never imports the scene.
`fitViewport` raises `INVALID_VIEWPORT` for invalid bounds or host dimensions,
or when the result has no representable inverse.

Start a pure view with `createViewport()`. Apply an action with
`updateViewport(viewport, action, { bounds, elements, size })`, using the
current padded bounds, active elements and host size. Call
`reconcileViewport(viewport, previousLayout, { layout, elements })` on scene
changes to prune inactive filter IDs or reset the viewport for a named layout
change. Resizing supplies a new size to `resolveViewport` and keeps the view
snapshot.

- Start with zoom 1, pan (0,0), no frame, crop or filter. Fit the frame or
  padded scene to the host. A 2× zoom doubles the fitted pitch inside that
  host. To double the whole diagram's footprint, double the host dimensions.
  Export density and device pixel ratio are independent of zoom.
- Let C be the CSS center, F the fit transform and P the current pan. Map a
  world point q to `C + P + zoom * (F(q) - C)`. For absolute zoom z about
  CSS anchor A (default C), set `P' = A - C - (z/zoom) * (A - C - P)`.
  For an explicit anchor, solve that equation from the board point under A
  using the realized fit. This reduces cancellation in the pan and matrix
  translations.
  Positive pan moves the drawing right/down. On resize retain frame, crop,
  zoom and CSS pan and recompute fit. Suspend input at zero size.
- `fitKeys` stores a frame from the union of transformed world bounds of
  active, allowed keys or encoders plus padding (default 0.15u per edge).
  Clear the previous crop, reset zoom/pan and retain the filter. Other keys
  in that area remain visible. `cropTo` sets both frame and hard clip,
  resets zoom/pan and retains the filter. Null clears both rectangles.
  Clip even in the letterbox margins. Off-board areas show background.
- `setVisibleKeys` replaces the allowed IDs without moving the frame. Show
  only those active bodies and their legends. Omit all other elements,
  including decorations. Pass null to remove isolation. To isolate and fill
  the host, filter first, then fit. Never compact gaps. Frames are numeric
  snapshots. On variant changes intersect the filter with active IDs, so a
  hidden key cannot reappear unexpectedly. On named layout change or
  `resetViewport()` restore all defaults. Layer or theme changes keep the view.
- Validate before applying. Reject unknown, inactive or noninteractive IDs,
  a fit with no keys or a filtered-out target, unordered or zero-area bounds,
  nonpositive zoom, negative padding, nonfinite inputs or noninvertible
  results. Deduplicate IDs. Return immutable viewport data. Rejection raises
  `INVALID_VIEWPORT` and keeps the previous view. Creating a frame from
  existing bounds is valid while suspended. Reject anchored zoom until
  a positive size exists. A zoom without an explicit anchor continues to
  scale pan about the host center, including during suspension. If a retained
  camera has no representable projection after resize, drawing and input stay
  suspended until another resize or a valid camera operation restores it.

### Clipping and input

`visibleViewportElements` returns the ordered, allowed outlines with positive
intersection area against the resolved clip. Use the same clip when drawing
those outlines and their legends. `pickViewportElement` checks the host and
hard crop in CSS pixels, inverse-maps the point and tests eligible outlines
in reverse draw order. A point on a projected edge can recover an outline
extent within the rounding error of the viewport transform.

Clip each physical outline to the visible rectangle. Require positive
intersection area for keyboard navigation and Canvas companions. A fully
hidden item cannot be focused, picked or activated. Reject pointer events
outside the host or hard clip before inverse mapping. Skip excluded IDs
before resolving overlapping hits. Partially visible keys accept hits only
on the visible part. For focus loss follow the [focus rule](06-scene.md#interaction-and-state)
within the affected mount. Cancel renderer-owned pointer and keyboard presses
and hover only for keys that lose visibility. A zero-sized host suspends input
and blurs a focused key. Do not cancel explicitly host-owned pressed state:
it remains latent until revealed, unless the host clears it or the model
removes the target. Never clear shared selection or change another view's camera. Viewport updates alone
do not dispatch keyboard commands. Real blur and release events still apply.

## Hit testing

Map pointer from CSS viewport to world using inverse V; then to element local
space using inverse M. Check actual shape (polygon point-in-polygon with
boundary-inclusive policy, union of rects, distance to circle center).
Choose topmost active interactive item by explicit scene draw order, with
reverse traversal of active elements in document order. Last wins, including
shared edges. Decals, blockers and overlays are noninteractive. Overlap
between active interactive shapes raises an `OVERLAP` warning for a
positive-area intersection. Edge and corner contact alone are valid, and
diagnostics are capped at 100 warnings per resolution. The warning identifies
the later element and names the earlier one. Bounds only narrow the overlap
checks, which use the contours or analytic circles. Picks against transformed
edges account for affine round-off. An untransformed contour keeps its exact
boundaries, including narrow notches and slits.
Default interaction region is the full physical shape, including visible cap
gap. If visual-only hit testing is wanted later, define separate shared region.
CSS rectangular element bounds are not a sufficient hit test for an L-shape.
DOM events can use native hit regions but must satisfy equivalent picking
behavior, including gaps/concave cutouts. For touch, use pointer events and
browser scrolling behavior; no global preventDefault.

## Numerical and pathological cases

Tolerance for fixtures ~1e-8u absolute for math, up to 0.5 CSS px for measured
screen positions. Keep unrounded calculations, round only serialized output if
explicit. Test near 90/180°, arbitrary rotation origins, fractional dimensions,
mirrored source converted to canonical poses, huge coordinates and empty
scenes. Set input limits (see [testing](11-testing.md)); avoid unbounded polygon
union work. No auto-arrange, collision avoidance or physical splay inference
in core — adapters resolve coordinates; consumers may transform layouts.

## Reuse strategy

[Keymap Layout Tools](research/09-projects.md#keymap-layout-tools) has relevant
geometry and CSS helpers; KLE NG contains shared geometry, union paths,
bounds and hit testing. Compare against golden fixtures before borrowing.
A small owned affine module is preferable to importing a rendering stack.
