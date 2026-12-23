# keyviz

Keyboard Visualizer

Keyviz is a planned, framework-independent library for turning diverse keyboard
layout files into interactive browser visualizations and static images. A single
normalized physical model feeds SVG, HTML/CSS and Canvas-based raster renderers.

The development scaffold is available. The runtime library and keyboard
renderers are still planned.

**Package policy.** The repository is public. The Keyviz package stays
private and is built locally. There is no registry publication step.
Examples such as `keyviz/core` refer to the [local package exports](docs/02-architecture.md#private-package).

Follow [PLAN.md](PLAN.md) for the current checkpoint and the
[maintainer checklist](docs/18-review-checkpoints.md) for review steps.

## Run locally

Use [fnm](https://fnm.vercel.app/) and the [development guide](docs/19-development.md)
to select the pinned Node and npm versions and install Chromium for browser
tests. Run `npm ci` and `npm run dev`, then open the URL printed by Vite. Choose **Check package
privacy** to verify the playground is reading the package configuration.

To browse the planned examples, [stage Expo](expo/README.md#local-preview).
The [M0 reports](docs/research/trials/README.md) include separate instructions
for reproducing the parser, renderer and schema experiments.

## Design documentation

Start with [the scope](docs/01-scope.md), [architecture](docs/02-architecture.md)
and [implementation roadmap](docs/12-roadmap.md). The full documentation index
is in [docs/README.md](docs/README.md). Significant design decisions and their
rationale are documented in the [ADRs](docs/adr/README.md).

Start implementation planning with the [early assignments](docs/12-roadmap.md#early-assignments)
and [expected examples](docs/11-testing.md#first-contract-cases).
The [controls](docs/15-controls.md) and [theming](docs/16-theming.md)
specifications show how an application can own its UI. Review the
[public entry points](docs/02-architecture.md#entry-points),
[host state](docs/08-api.md#host-owned-state), [viewports](docs/04-geometry.md#viewport-operations)
and [highlight groups](docs/06-scene.md#highlights-and-binding-queries)
before implementing interactive views.

Three consumers serve different purposes.

- [Expo](expo/README.md) has a searchable topic index. Runnable examples start at E1.
- The [personal keyboard catalog](site/README.md) demonstrates a collection site.
- The [playground](docs/08-api.md#playground) helps developers inspect inputs and debug rendering.

The project is licensed under [MIT](LICENSE).
