# 01 — Scope and product requirements

## Purpose

Keyviz renders the physical arrangement of a keyboard from structured layout
data, independently of the firmware or logical keymap. It is a library first,
with a demo/playground proving that the library works; it is not a replacement
for a firmware configurator or CAD tool.

A consumer can import a JSON keyboard, display it on a website, inspect or
select individual keys, switch mappings or themes, and export an image. Any
format accepted by the core should be renderable by any conforming backend.

## Example consumers

- A developer exploring [Expo](17-expo.md) to learn one API, try a
  configuration and copy a working example into a local project.
- A keyboard collection website displaying standard and ergonomic layouts.
  Build the [personal catalog example](14-catalog-example.md) as a realistic
  plain-HTML consumer alongside the technical playground.
- A keymap editor using native HTML key buttons or an interactive SVG diagram.
- Documentation tooling producing reproducible SVG and transparent PNG assets.
- An analysis application overlaying heatmaps, finger assignments or combos.
- An existing Python/HTMX/Alpine page using standard JS modules (no framework).

## Requirements and priorities

| ID | Requirement | Target |
| --- | --- | --- |
| R01 | Native JSON model, [compact authoring](05-adapters.md#compact-authoring), strict runtime validation, actionable diagnostics | M1 |
| R02 | Arbitrary positions, fractional sizes, gaps, negative origins, rotations and composite shapes | M2 |
| R03 | Interactive inline SVG and HTML/CSS backends with same geometry and IDs | M3 |
| R04 | Independent keymaps, layers, themes and synchronized selected/pressed state | M3 |
| R05 | Resolved QMK board geometry and format detection | M4 |
| R06 | VIA/Vial definitions with embedded KLE rows, matrix IDs, encoders and physical options | M5 |
| R07 | Canvas backend, transparent PNG, explicit dimensions and resolution | M6 |
| R08 | Responsive, keyboard-accessible interactive views; semantic events; dispose | M3/M6 |
| R09 | Playground: import, diagnostics, renderer switch/comparison, variant/layer/theme, export | M7 |
| R10 | Format adapters and renderers independently importable; core no DOM/network | M7 |
| R11 | Static SVG export and optional standalone HTML export | M6/M7 |
| R12 | Documented supported subsets and fixture coverage per format | All |
| R13 | Logical keymap imports (QMK, VIA/Vial saves), exact matching to geometry | M8+ |
| R14 | Image keycap sprites/textures as optional theme assets | M8+ |
| R15 | [Composable controls](15-controls.md) for layers, appearance, named layouts and variants, with equivalent host APIs | M3/M5 |
| R16 | [Configurable appearance](16-theming.md), live light/dark/system mode and replaceable themes across views and exports | M2/M3/M6 |
| R17 | [Expo interactive documentation](17-expo.md) with runnable examples, showcases, actual source and browser checks for every user-facing capability | M0–M7 |
| R18 | [Per-view zoom, pan, fit, crop and isolation](04-geometry.md#viewport-operations) | M2/M3/M6 |
| R19 | [Themed highlights and binding queries](06-scene.md#highlights-and-binding-queries) independent of selection | M2/M3/M6 |
| R20 | [Pure host transitions](08-api.md#host-owned-state) with equivalent optional controller | M2/M3 |
| R21 | [Portable raster target](07-renderers.md#portable-raster-drawing), DOM-free SVG and Node feasibility check | M6 |

The milestones are cumulative (see [roadmap](12-roadmap.md)). R07 makes the
third renderer a real raster drawing backend. R14 is a separate extension: an
image-based skin is not automatically a distinct geometry or rendering engine.
The first release should ship three actual backends, not three styles of SVG.

## Physical coverage

Row-staggered (ANSI/ISO, 60%, TKL, full size), ortholinear, column-staggered,
split, angled and splayed columns, thumb clusters, macro pads, nonuniform caps,
ISO Enter or stepped shapes, optional keys/blockers and rotary encoders.
One board may contain disconnected clusters; a case outline is optional and
must not determine switch positions.

## Non-goals for first release

- Editing firmware, flashing, USB/WebHID, keycode simulation or typing capture.
- Complete layout design, drag/resize, undo/redo, CAD plates/cases or PCBs.
- A hosted service, backend/database, online layout registry or user accounts.
- 3D rendering, photographic accuracy, standalone KLE files or raw editor data, arbitrary SVG import.
- Universal lossless round-trip conversion between all source ecosystems.
- Implicitly guessing physical geometry or mapping a keymap without a definition.

These are possible consumers or later extensions, not dependencies of the core.

## Acceptance criteria for 0.1

1. Render an ordinary ANSI board, an ISO Enter shape, a split board with rotated
   thumbs, a VIA definition with packed choices, and an encoder fixture from
   locally supplied files. Preserve connector/physical IDs and source order.
2. The same resolved scene yields equal per-element transformed geometry and
   scene bounds in all three backends; no clipping when the layout extends
   left/above the origin. No renderer imports or understands firmware formats.
3. Select/focus keys in SVG or HTML using pointer and keyboard. Selection and
   layer/variant changes propagate to all mounted views. Canvas display supports
   picking and an accessible control alternative, or is explicitly static.
4. Export SVG and PNG with literal, safe labels, requested scale, background
   transparency and no transient selection/focus unless explicitly requested.
5. Fail invalid geometry or ambiguous keymap association with useful errors,
   not fabricated positions; surface unsupported source properties as warnings.
6. Build and test from a clean checkout; no network needed at runtime for local
   imports. Installable ES modules and CSS, with a vanilla JS example.
  Demonstrate the local build in the [personal catalog](14-catalog-example.md)
  without a runtime framework or application server.
7. Preserve the MIT license, track provenance of any reused code/data/assets,
   document tested browser support and the bounds of compatibility.
8. Switch layers using a built-in selector and an external control on the same
   controller. Confirm both reflect programmatic changes, no duplicate events
   fire and hosts may omit all controls.
9. Configure an initial layer, theme, style and color mode. Change them at
   runtime without remounting. A page-wide mode change preserves independent
   board themes. Detached exports retain the captured appearance.
10. Browse Expo locally, open any example by URL and reproduce its result
    using the displayed source and inputs. Every shipped user-facing
    capability is covered by a working example and a passing browser check.
11. Show a keyboard overview and independently zoomed detail. Isolate keys
    without moving them. Verify picking, focus and explicit crop exports.
12. Highlight a shortcut and matching bindings across modes and layers.
    Preserve selection and allow independent inclusion in exports.
13. Replay identical actions with host-owned state and the optional controller.
    Assert matching scenes and errors using the isolated package imports.
14. Serialize SVG in Node and PNG in a browser with no mounted view. Run
    the Node raster trial and record its limits. Shipping a Node PNG adapter
    remains optional after 0.1.

## Constraints and assumptions

The repository stays public and the package stays private. Every Keyviz
package manifest must declare `"private": true`. No milestone includes
publishing Keyviz to a registry. A version such as 0.1 is an internal
compatibility milestone. See the [package policy](02-architecture.md#private-package).

Modern evergreen browsers; TypeScript for the implementation, ES modules for
consumers, plain DOM/Canvas APIs; no required UI framework. The library owns
geometry and scene computation, not arbitrary application UI. These are proposed
defaults rather than user-mandated technology choices.
