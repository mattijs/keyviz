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

Convert degrees to radians for sin/cos. Rightmost transform applies first.
For q=(0,0), p=(2,1), o=(1,1), angle=90°, the world point is (1,2).
For q=(1,0) the result is (1,3). Include this deterministic golden test.
Store both M and its inverse (rigid transforms are nonsingular). Do not add
renderer-specific translation/rotation a second time.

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

For v1 theme inset on regular rectangles and circles: clamp corner radii and
insets relative to dimensions. For concave shape bevels, use flat fill/stroke
until offset geometry is validated. If HTML needs its polygon shape and cannot
faithfully round a concave corner, document a sharp-corner appearance difference;
physical bounds and hit region must still match.

## Outline validation

M1 model validation owns a pure shape-checking module with no imports from
geometry, scene or the browser. Geometry reuses it. Validate all shapes,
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

## Hit testing

Map pointer from CSS viewport to world using inverse V; then to element local
space using inverse M. Check actual shape (polygon point-in-polygon with
boundary-inclusive policy, union of rects, distance to circle center).
Choose topmost active interactive item by explicit scene draw order, with
reverse traversal of active elements in document order. Last wins, including
shared edges. Decals, blockers and overlays are noninteractive. Overlap
between valid active keys is diagnosable and picking order deterministic.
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
