# M3v — Independent viewports and highlights

P3.7 integrates [viewports](04-geometry.md#viewport-operations) and
[highlight groups](06-scene.md#highlights-and-binding-queries) into mounted
SVG and HTML. Share one controller for layout, layer, palette and selection.
Use the renderer reference for that camera and the attachment for that view's
highlights. Neither operation changes the shared keyboard revision.

```ts
// `overview` and `detail` are renderers attached to the same keyboard.
// `detailAttachment` is the result of attach() for the detail renderer.
const spaces = ["space-left", "space-right"];
detail.setVisibleKeys(spaces);
detail.fitKeys(spaces, { padding: 0 });
detailAttachment.setHighlights([
  { id: "space", keys: spaces, label: "Split spaces", style: "shortcut" },
]);
// Neither command changes the overview camera or the peer's highlights.
```

Fit frames the named bodies but can leave neighbors visible in the host
margins. Crop trims outlines and legends and prevents hits outside the cut.
Isolation also removes non-key decorations; it does not change scale or
compact gaps. The next visible key, previous visible key or labeled root
receives focus if the focused key disappears in a nonzero host. Hidden held
physical input is canceled without activation; a host's explicit `setPressed`
annotation may reappear, unless that owner releases it or the model removes it.
A partially visible key retains its keyboard control and can be picked only
on the visible portion. Reset does not change the layer or shared selection.

## Review in Expo

Start the [local preview](../expo/README.md#local-preview). At both 375 and
1280 CSS px, repeat these steps in the Expo shell and after choosing
**View source → Open example on its own**. Serve the starting HTML, JS and
paired data together over HTTP; use the built public import map and stylesheet
paths from the example. The source panel displays the executed files.

| Route and action | Expected result |
| --- | --- |
| `/views/overview-detail/`: try **Fit both spaces** before choosing **Split** | `INVALID_VIEWPORT`; both views retain their original framing. |
| Choose **Split**, select Q/Ctrl in SVG and use **Zoom 2× at lower left**, then **Pan right and up** | The HTML detail moves. The SVG overview and shared revision stay put. |
| **Isolate both spaces**, **Fit both spaces**, **Crop through spaces**, then **Show all keys** | Only Space and Backspace are interactive in the detail. Crop cuts their paint and clipped portions miss; Show all removes filtering but does not clear the crop. |
| Switch to Navigation and **Reset camera** | Delete replaces Backspace. Home returns to the detail with the shared selection. Change **Adjust view** to SVG to try the same camera operations there. **Reset** restores Base, One space, both default cameras and no selection. |
| `/interaction/highlights/`: open on Base and toggle **HTML groups** | SVG starts marked and HTML starts clean. The chord marks k1/k2; k2 uses Enter's color and exposes both descriptions. HTML gains the same groups without changing the revision. |
| Select unrelated Space, choose Navigation and change **Color mode** or **Highlight palette** | Space stays selected in both. End keeps only the physical group, and the palette recolors it. Tab to End to compare the focus ring with the dashed highlight. |
| **Try invalid style**, toggle **SVG groups**, then **Reset** | Rejection preserves the last valid groups and selection. Toggling affects only its own view. Reset restores Base/Light, the default palette, SVG marks and no selection. |

## Technical review

- [F28–F29](11-testing.md#additional-contract-checks) compares independently
  specified DOM landmarks and real pointer picks in both renderers, including
  the split shared edge, partial crop at DPR 2, empty and zero-sized views,
  focus fallback, rejected updates and overlapping or tangent outlines.
- F30–F31 exercises group precedence, invalid inactive palette and style,
  descriptions, dark recoloring, selection/focus and physical versus queried
  membership in both browser backends.
- F32 swaps both backends between Sonsei overview and k48–k51 detail. k56
  activates in the overview and stays selected across the raw 1056 → 1116
  layer change. It is absent from the detail's drawing, input and accessibility
  until reset, at which point the shared selection is visible there again.
- The packaged browser check verifies local unbundled ESM, viewport declaration
  types, HTML without SVG or controls CSS, and SVG without renderer CSS.

Canvas, file output, library gestures and visual-baseline approval are outside
this checkpoint. Browser tests exercise role, name, description, Tab, Space and
Enter; they do not substitute for physical-device or screen-reader review.
