# S02 — Can we extract the geometry or renderers?

M0d · P0.4 · R02/R03 · [Replay](trials/README.md) · [Decision](../adr/0025-owned-geometry.md)

## Upstream trials

[extract.mjs](trials/extract.mjs) imports upstream modules without a store
or framework. It normalizes the first F06 key, the F03 Enter and a 1u
rotary encoder at (3.5,0), then invokes both exporters and renders on a real
Canvas. The table counts physical entry lines and esbuild input modules
excluding the wrapper. Input counts include files read before tree shaking.
Each gzip measurement is separate. Shared imports make the sizes non-additive.

| Upstream entry | Lines | Inputs | Gzip bytes | Observed boundary |
| --- | ---: | ---: | ---: | --- |
| [HTML exporter](https://github.com/adamws/kle-ng/blob/019d17fe5029018d9835197900b9ac2c6bfd651a/src/utils/layout-export/HtmlLayoutRenderer.ts) | 240 | 10 | 15,351 | Produces a standalone document with absolute key boxes |
| [SVG exporter](https://github.com/adamws/kle-ng/blob/019d17fe5029018d9835197900b9ac2c6bfd651a/src/utils/layout-export/SvgLayoutRenderer.ts) | 425 | 16 | 27,490 | Combines two rectangles with polygon-clipping. Imports rich label processing, SVG cache and measurement code |
| [Canvas renderer](https://github.com/adamws/kle-ng/blob/019d17fe5029018d9835197900b9ac2c6bfd651a/src/utils/canvas-renderer.ts) | 525 | 22 | 36,842 | Couples drawing with selection, label/link tracking, image caches, bounds and picking |
| [Keymap Layout Tools polygon transform](https://github.com/nickcoutsos/keymap-layout-tools/blob/16182b20803893736ce9c5b856b9762cbc016435/keymap-layout-tools/lib/geometry.js) | 136 | 122 | 8,776 | Rectangles, pixel scale and relative pivot. The module imports Lodash map |

At 80 px/u the Canvas bounds were (−260,−120) with size 620 × 280,
matching x = −3.25…4.5 and y = −1.5…2. The rotated center and ISO lip
hit, and the ISO notch missed. The encoder center hit as expected.
**The encoder corner also hit.** At (3.51,0.01) the squared distance to
(4,0.5) is 0.4802, outside a radius squared of 0.25. The upstream
[hit tester](https://github.com/adamws/kle-ng/blob/019d17fe5029018d9835197900b9ac2c6bfd651a/src/utils/utils/HitTester.ts)
uses rectangles. Keyviz needs picking against the physical contour.

The HTML and SVG exporters both changed the meaning of the literal
legend `<b>&</b>`. Neither document contained that literal text or any
key buttons. They serve static export use cases. Keyviz needs literal
legends, keyboard access and stable mounted nodes. Keep the idea of a
[shared input](https://github.com/adamws/kle-ng/blob/019d17fe5029018d9835197900b9ac2c6bfd651a/src/utils/layout-export/LayoutRendererTypes.ts)
but compute poses, contours and label anchors once, before backend styling.

## Small independent scene

[The disposable SVG and HTML implementations](trials/s02.mjs) use a shared
three-element scene at 64 px/u. The hand-computed F06 rectangle vertices
matched the Keymap Layout Tools transform within 1e-8u. Both browser views
matched the expected bounds within 0.5 CSS px and agreed on seven probes
including the notch, circular corner and gap. We sampled the gap at (−1,0)
because the original F06 gap at (0,0) now lies on the added ISO key.
Both retained literal text and exposed three keyboard stops. Real clicks,
Enter and Space produced the expected activation sequence. These probes
cover this scene only. The M2 geometry and M3 renderers remain separate work.

## Provenance and limits

Both pinned projects are MIT-licensed. [KLE NG](https://github.com/adamws/kle-ng/blob/019d17fe5029018d9835197900b9ac2c6bfd651a/LICENSE)
has exporter, Canvas, hit tester and bounds specs. [Keymap Layout Tools](https://github.com/nickcoutsos/keymap-layout-tools/blob/16182b20803893736ce9c5b856b9762cbc016435/LICENSE)
has no test command in the helper package. We ran the targeted trials,
not either complete application suite. Decimal.js 10.6.0, polygon-clipping
0.15.7 and Lodash 4.18.1 are isolated trial inputs. No upstream code or
artwork is copied into Keyviz. Any future extraction needs a new attribution
and dependency review. S04 still evaluates union algorithms separately.
