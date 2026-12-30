# M3d — Controlled state (M3s)

P3.8 compares a host-owned keyboard with one managed by the optional
controller. Both show the [same paired layout and keymap](examples/expectations.json)
with SVG, so the comparison changes state ownership, not renderer backend.

- **Host-owned:** call `createState` and `reduceState` from `keyviz/core`.
  Keep the returned state in the host, and compile and update the view only
  when the reference changes. Use the result of a separate `setHighlights`
  reduction to compile local paint without replacing the shared snapshot.
- **Managed:** call `createKeyboard` from `keyviz/controller` and `attach`
  from `keyviz/viewer`. The controller commits shared changes and notifies
  subscribers; the attachment applies `setHighlights` only to its view.
  Detach the view and unsubscribe before disposing the keyboard.

See the [host-owned API](08-api.md#host-owned-state), [controller contract](08-api.md#controller-contract)
and [view-local state decision](adr/0030-view-local-state.md).

## Review in Expo

Start the [local preview](../expo/README.md#local-preview). Open
[`/interaction/controlled/`](http://127.0.0.1:8001/interaction/controlled/)
at 375 and 1280 CSS px. Repeat in **View source → Open example on its own**
(`/interaction/controlled/example.html`). The diagrams stack on the phone
width and sit side by side on desktop. Tab to the labeled controls and use
Space to replay the steps. The diagrams are static; the text below each one
reports the current layer, choice, mode, selected IDs, and ordered key names.

| Action | Expected result |
| --- | --- |
| Open the page | Both start at Base, One space, Light, no selection. Host changes, managed revision and notifications are all zero. Q/Ctrl, Enter, Space and Vol appear in order. |
| **Select k1 and space**, then **Split spacebar** | Both keys are selected at first; after Split only `k1` stays selected. Backspace appears on the right. Revision and both counters reach 2. |
| **Set layer to nav**, then **Rename Navigation to Movement** | Home, End, the transparent marker, Delete and Vol appear. Renaming updates the layer name on both sides, not the `nav` ID, selection or legends. Revision and counters reach 4. |
| **Try unknown layer**, then **Repeat current layer** | Both report `UNKNOWN_LAYER` at `/layer` and keep Movement, the drawing, and the counters. The repeat clears the error without committing a change. |
| Check **Highlight k1 in host view**, then **Highlight k1 in managed view** | Each checkbox adds a blue mark to its own diagram only. Selection, revision and notifications stay put. |
| **Switch to dark**; try the rejection and repeat again, then clear the host highlight | Both backgrounds and highlight colors change. Selection stays at `k1`; revision and counters reach 5. Neither the rejection nor the repeat removes a mark. Clearing the host highlight removes only that mark without changing the counters. |
| **Reset** twice, then **Select k1 and space** | Each reset starts both snapshots over at Base/One/Light, clears both marks and the diagnostic, restores zero counts and keeps focus on Reset. The next selection produces exactly one managed notification. |

The source panel copies the actual starting HTML, JavaScript, shared CSS and
paired JSON. Serve them over HTTP with the import-map paths pointing to the
local built modules, or use the matching private package exports in a build.
If `keymap.json` is unavailable the page names it and retains the source and
navigation; restore the file and reload to recover.

## Technical checks

- [F34](11-testing.md#additional-contract-checks) checks the whole shared
  scene and state after every step, no-op identity, error code/path, exact
  notifications, caller edits after map replacement, and unchanged historical
  snapshots. The browser check extends the replay to view-local paint and dark
  mode, copies the staged source and exercises failure and reset.
- The offline [packed consumer](../tests/browser/renderer-package.spec.ts)
  runs the two state paths with no DOM or DOM type library. It also drives a
  standalone SVG using only the packed core and renderer, without loading the
  controller, viewer, controls or any stylesheet.

Reproduce the focused checks with:

```sh
npm test -- tests/unit/controller.test.ts tests/unit/keyboard-state.test.ts
npm run stage:expo
npx playwright test tests/browser/expo.spec.ts tests/browser/renderer-package.spec.ts --grep 'interaction/controlled/|Expo links all staged ready routes|packed viewer'
```

This walkthrough covers P3.8 only. The P3.5 renderer comparison and visual
baseline review are separate; these checks are not physical-device or
screen-reader review.
