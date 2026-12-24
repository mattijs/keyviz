# Synthetic fixture corpus

P0.6 · R01/R02/R12. Keyviz contributors authored these inputs and the
[expected values](expectations.json) for this repository under its [MIT
license](../../../LICENSE). The inputs describe invented boards and names.
No upstream fixture bytes, firmware, or parser output were used. Format
references are the project [adapter contract](../../../docs/05-adapters.md),
[KLE serialized format](https://github.com/ijprest/keyboard-layout-editor/wiki/Serialized-Data-Format),
[KLE source-slot diagram](https://raw.githubusercontent.com/ijprest/keyboard-layout-editor/wiki/legend-layout.png),
and [VIA layouts](https://caniusevia.com/docs/layouts/).

| Case | Hand calculation or observation |
| --- | --- |
| F01 | Three unit squares on each of two rows give 3u × 2u. IDs in the expected file are comparison IDs joined by source order. The VIA strings carry the matrix addresses. They contribute no default visual legends. |
| F03 | The 1u × 2u stem and 1.5u × 1u lip overlap by 1u². The union is 2.5u² and has six vertices. World x = 0.25u is inside the upper lip and outside the lower stem. The overlap boundary is not an internal seam. |
| F04 | The 1.25u face lies within a 1.75u stepped body. The next x offset of 0.5u follows the 1.25u KLE advance. The decal remains inert despite inherited ghost styling. The later nub applies once. |
| F06 | The ±90° groups use board pivots (−2,−1) and (2,0.5). Swap signed offsets around each pivot to obtain the listed boxes and centers. The native position indices deliberately leave holes at 1, 3, 5 and 6. The KLE source itself has no positional addresses. |
| F07 | Rotate the thumb's corner offsets from (−3,−1.5) using sin 30° = 1/2 and cos 30° = √3/2. Top left supplies minimum y, bottom left minimum x, top right maximum x and bottom right maximum y. Rotate the center offset (1.5, 1.75) for the hit. The other sample lies outside the rotated body but inside its bounds. |
| F12 | Legacy data uses omitted alignment, inherited colors and legacy f/f2 sizes. Width and height apply to the first key only. Modern data uses explicit a=0, all twelve source slots, fa per-slot sizes, then a=7 for centered literals. Source sizes are KLE units. Native text separately preserves a real line break because KLE newline separators divide slots. |
| F14 | Strict JSON syntax, a non-string row item and overflow after decode are distinct failures. Reserved keys are only a fixture safety check. Do not execute anything from the inputs. The VIA/Vial common shape has no dialect-only fields, so a resolver must ask for a dialect if both match. |
| F15 | Positive and negative views each contain a 1.5u × 0.5u rectangle. Expand by 0.15u on all sides. Padding stays outside the pick region. The empty view has null content bounds and the 1u fallback with no extra padding. |
| F17 | The knob lies entirely over the first key. Its rightmost point (1.75,0.75) is inclusive. At (1.73,1.22), squared distance to the knob center is 0.4513u², above 0.25u². The vertical edge at x=2 belongs to both keys, so the later neighbor wins. The decal extends bounds to y=1.75 but its exposed strip stays inert. |
| Packed | Use the VIA `layouts.keymap` array directly for KLE source parsing. Choice 0 fills [0,3] × [0,1]. Choice 1 packs two unit keys at x=4 and x=6 on y=1. The translation (−4,−1) aligns the outer bounds but leaves [1,2] × [0,1] empty. The center sample (1.5,0.5) distinguishes coverage and rules out the alternate. |

For the F14 native mutations, start from a fresh F01 native document and
replace just the value at the listed pointer. The polygon's opposite
slanted edges intersect in their interiors. For the oversized input, encode
one KLE row containing one ASCII label as
`JSON.stringify([["x".repeat(2_097_147)]])`. The six JSON punctuation
bytes make the UTF-8 length 2,097,153, one byte over the default. Keep the
recipe small and check the byte limit before validating the individual label.

The S01 input uses the top-level arrays from each valid `.kle.json` file.
Feed identical fresh copies to each candidate and compare normalized output
against these values, recording any deviation from the format expectation.
Treat `f14/malformed.kle.txt` as bytes for the text-decoding check and run
the remaining malformed KLE files only as parser-ready arrays after
successful JSON decoding. The zero-width and polygon mutations and the
VIA/Vial ambiguity belong to the Keyviz validation contract.

The Node unit checks verify the data and the independent numeric expectations.
The [paired example](../../../docs/examples/expectations.json) keeps its
original input and expected data in the documentation. Future model and
geometry checks can use these same expectations against built library code.
