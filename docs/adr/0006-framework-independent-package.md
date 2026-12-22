---
id: ADR-0006
status: proposed
date: 2026-12-15
tags: [tooling, architecture, api]
---

# Use framework-independent TypeScript/ESM and one npm package initially

## Context

The target is a browser library that works from vanilla HTML/CSS/JavaScript and can also be used by application frameworks. There are several logically separate modules, but no established need for independently versioned releases.

## Decision

Use strict TypeScript and ESM, with declarations and explicit subpath exports for the [public modules](../02-architecture.md#entry-points), including separate geometry, controller and UI imports. Start with one private npm package and enforce module dependency directions. Browser-specific modules must be safe to import without accessing DOM globals at module evaluation.

## Rationale

TypeScript helps enforce cross-module contracts while generated JavaScript works in browser consumers. Subpaths provide selective imports without introducing a workspace and independent release overhead before there are users who need it.

## Alternatives considered

- **Build as a React/Vue/etc. component library.** Faster for that framework, but imposes a framework on ordinary JavaScript consumers.
- **Start with a monorepo and independent npm packages.** Allows separate releases but adds tooling, versioning and integration complexity early.
- **Plain JS without TypeScript contracts.** Lightweight authoring, but weaker cross-adapter/backend checks.

## Consequences

### Positive

- Vanilla JS and framework hosts can consume the same library.
- One local build workflow. Logical boundaries can evolve into private packages later.

### Negative

- Need to maintain declarations, exports and bundling discipline.
- Subpaths alone do not guarantee bundle isolation; test packed output.

## Validation

M0/M7: verify Node/ESM import and plain browser usage, declaration resolution, selective bundles, and npm pack contents. Consider a workspace split if independent releases or consumption provide measurable benefits.

## References

- [Architecture and boundaries](../02-architecture.md)
- [Dependency research](../research/10-packages.md)
- [Roadmap](../12-roadmap.md)
- [Private packaging ADR-0019](0019-private-package.md)
