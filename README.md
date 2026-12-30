# keyviz

Keyboard Visualizer

Keyviz reads keyboard layouts and keymaps in JavaScript and TypeScript.
Load a native v1 document or expand a small compact layout, then try
different physical options and logical layers. Compile a scene, inspect its
geometry and exercise viewports and highlights. Mount that scene in the
browser with `keyviz/renderers/svg` or `keyviz/renderers/html`. Use the
[optional controller and `attach`](docs/08-api.md#multiple-synchronized-views)
to share selection and layer changes across views. Add standalone controls
from `keyviz/controls` or opt into a toolbar with `createViewer` from
`keyviz/viewer`. Canvas and image export follow in later milestones.

**Package policy.** The repository is public. The Keyviz package stays
private and is built locally. There is no registry publication step.
Examples such as `keyviz/core` refer to the [local package exports](docs/02-architecture.md#private-package).

Follow [PLAN.md](PLAN.md) for the current checkpoint and the
[maintainer checklist](docs/18-review-checkpoints.md) for review steps.

## Run locally

With Node.js 24 or 26 and npm 11 or newer, run `npm ci` and `npm run dev`.
Open the URL printed by Vite and choose **Check package privacy** to verify
the playground configuration. The [development guide](docs/19-development.md)
covers fnm, dependency version limits, the exact CI setup and Chromium.

For the working examples, [stage Expo](expo/README.md#local-preview).
After `npm run build`, try the compact parser in Node from the repository root.

```js
import { parseCompact } from "keyviz/adapters/compact";

const result = parseCompact({
  name: "One key",
  keys: [{ id: "esc", x: 0, y: 0, label: "Esc" }],
});
console.log(result.ok ? result.value.layouts[0] : result.diagnostics);
```

See the [M1 API guide](docs/m1.md) for native JSON and validation, and the
[M2 walkthrough](docs/m2.md) for scenes, viewports and host-owned state. The
[M3a walkthrough](docs/m3a.md) shows how to mount, compare and verify
both renderers. The [M3c walkthrough](docs/m3c.md) shows two views sharing
a viewer toolbar, standalone selectors and page-owned inputs. The
[M3v walkthrough](docs/m3v.md) adds independent cameras and highlight groups
to synchronized views.

The [M0 reports](docs/research/trials/README.md) include separate instructions
for reproducing the parser, renderer and schema experiments.

## Design documentation

Start with [the scope](docs/01-scope.md), [architecture](docs/02-architecture.md)
and [implementation roadmap](docs/12-roadmap.md). The full documentation index
is in [docs/README.md](docs/README.md). Significant design decisions and their
rationale are documented in the [ADRs](docs/adr/README.md).

Follow the [early assignments](docs/12-roadmap.md#early-assignments)
and [expected examples](docs/11-testing.md#first-contract-cases).
The [controls](docs/15-controls.md) and [theming](docs/16-theming.md)
specifications show how an application can own its UI. Review the
[public entry points](docs/02-architecture.md#entry-points),
[host state](docs/08-api.md#host-owned-state), [viewports](docs/04-geometry.md#viewport-operations)
and [highlight groups](docs/06-scene.md#highlights-and-binding-queries)
before implementing interactive views.

Three consumers serve different purposes.

- [Expo](expo/README.md) shows compact authoring, keymaps, scene inspection
  and a side-by-side comparison of interactive SVG and HTML keyboards.
- The [personal keyboard catalog](site/README.md) demonstrates a collection site.
- The [playground](docs/08-api.md#playground) currently checks the private package configuration.

The project is licensed under [MIT](LICENSE).
