# S04 — Rectangle union contours

M2b · P2.2 · R02 · [Accepted decision](../adr/0028-rectangle-union-tracing.md)

## Compared paths

- Keyviz reuses its M1 grid of distinct rectangle edges. It follows the
  clockwise exposed edges from the uppermost, then leftmost, vertex and
  emits only turns. The model still owns topology and input limit checks.
- The isolated comparison uses `polygon-clipping` 0.15.7 (MIT), with
  `robust-predicates` 3.0.3 (Unlicense) and `splaytree` 3.2.4 (MIT) from the
  existing [trial lock](trials/trials-lock.json). The wrapper supplies closed
  rectangle rings, requires one exterior and no holes, and rotates the
  returned ring to the same start vertex. It preserves the candidate's winding.

## Results

| Probe | Keyviz trace | polygon-clipping wrapper |
| --- | --- | --- |
| F03 ISO | Same six vertices as the golden, clockwise, 2.5u², no seam. Lip and stem hit. Notch misses. | Same |
| F04 stepped Caps | 1.75u × 1u physical base, including (1.5, 0.5). Production geometry leaves the stepped and ghost flags on the source element. | Same contour and probe |
| Fractional shared edge, containment with a duplicate, three overlaps | Matches each hand-authored contour including collinear-edge removal | Same |
| Corner contact, disconnected rectangles, four-strip ring | Rejects before making a contour | Produces multiple polygons or a hole, which the wrapper rejects |
| One rectangle whose width collapses to zero when added to its origin | Rejects the union | Drops the collapsed rectangle and returns the other one |
| Two rectangles separated by an exact positive gap of 2⁻⁵⁴u next to zero | Rejects the disconnected union | Snaps the gap closed and produces a rectangle |
| Valid union with an open slit of width 2⁻⁵⁴u | Preserves the slit. Its midpoint lies outside. | Fills the slit. Its midpoint lies inside. |
| 32 rectangles in a staircase | 128 corners, clockwise, 16u² | Same count, winding and area |

The comparison uses test-only point membership against each contour. M2c
checks production picking separately. M1 validation would catch the collapsed
rectangle and disconnected gap before either implementation runs. The open
slit is a valid single exterior, so prevalidation cannot recover it after
the candidate snaps near-zero coordinates together. The exhaustive 4 × 3
mask test also checks the Keyviz trace against independent flood fill and
the area of occupied cells.

## Cost and replay

Node 24.24.0 on Linux x86-64. These are medians of seven warmed runs over
200 elements, including tuple conversion and canonical ordering. The mixed
run contains 150 single rectangles, 40 F03 shapes and 10 staircases. Each
path resolves fresh contours. Layout parsing, rendering and styles are
outside the timing.

| Workload | Keyviz | polygon-clipping |
| --- | ---: | ---: |
| Mixed | 0.96 ms | 7.09 ms |
| All 32-rectangle staircases | 7.05 ms | 97.23 ms |

The candidate's shipped minified UMD file was 29,106 bytes and 9,346 bytes
with Node gzip level 9. This measures the artifact in isolation. The Keyviz
trace extends existing model code and adds no dependency, copied source or
requirement for a general polygon Boolean library. The grid for *r*
rectangles has at most `2r` coordinates on each axis. Topology and simple
contour requirements remain in [ADR-0018](../adr/0018-single-contour.md).

From the repository root, use a previously prepared [trial directory](trials/README.md).

```sh
npm run build
node docs/research/trials/s04.mjs "$work"
npm test -- tests/unit/geometry-outlines.test.ts tests/unit/union-grid.test.ts
```
