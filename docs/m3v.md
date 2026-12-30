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
| `/views/overview-detail/`: try **Fit both spaces** before choosing **Split** | `INVALID_VIEWPORT`; both views retain their original framing. The controls report no crop or isolation for the HTML detail, and both clear buttons are disabled. |
| Choose **Split**, select Q/Ctrl in SVG and use **Zoom 2× at lower left**, then **Pan right and up** | The HTML detail moves. The SVG overview and shared revision stay put. |
| **Isolate both spaces**, **Fit both spaces**, then **Crop through spaces** | Only Space and Backspace are interactive in the detail. The crop cuts their paint and clipped portions miss. Both restrictions are listed and both clear buttons are enabled. Switch **Adjust view** to SVG and back: the status and buttons follow the chosen view without changing either camera. |
| **Clear isolation**, isolate again, then zoom, pan and **Clear crop** | Clear isolation keeps the framing and hard crop, so the other keys are still clipped. Clear crop returns to the starting frame, zoom and pan, but the isolation remains. The control for the restriction you cleared is disabled. |
| Switch to Navigation and **Reset camera** | Delete replaces Backspace. Home returns to the detail with the shared selection. Try isolation in SVG, then switch to One space: the isolated keys are no longer available, but you can still clear isolation. **Reset** restores Base, One space, both default cameras and no selection. |
| `/interaction/highlights/`: open on Base and inspect **Highlight groups by view** | Example/Light is active. SVG starts with both groups and HTML with neither. The chord marks k1/k2; k2 uses Enter's color and exposes both descriptions. |
| Check **Enter binding – matching action** under HTML, and uncheck it under SVG | HTML marks only k2 for Enter; SVG shows only the chord on k1/k2. Use Tab (Option+Tab in Safari if Tab skips the checkboxes) and Space. Group changes leave the shared revision unchanged. |
| Select unrelated Space and **Try invalid style**, then check the chord under HTML | Rejection leaves both checkbox combinations, marks, descriptions and selection intact. Checking the HTML chord recovers and shows both groups there; Enter still supplies k2's color. |
| Choose Navigation and change **Color mode** or **Highlight palette** | Space stays selected in both views. End keeps only the physical mark, even where the Enter binding box stays checked. Both swatches update with the palette and mode, including for groups that are off or do not match. Tab to End to compare the focus ring with the dashed highlight. |
| **Reset** | Base, Light and the Example palette return with SVG both groups checked, HTML neither, and no selection. |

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
