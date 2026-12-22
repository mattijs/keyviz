---
id: ADR-0005
status: accepted
date: 2026-12-15
tags: [rendering, exports, architecture]
---

# Implement independent SVG, HTML/CSS and Canvas renderers

## Context

The project calls for interactive browser layouts and static image outputs. Each rendering medium offers different accessibility, theming, export and integration strengths.

## Decision

Implement independent SVG DOM/vector export, HTML/CSS DOM and Canvas 2D/raster drawing paths over the same semantic scene. Canvas can be interactive with shared hit testing and suitable accessible controls; static PNG is the first raster export target.

## Rationale

Separate implementations demonstrate that the core is renderer-agnostic and let consumers pick the best medium. Raster export and interactive Canvas should not depend on screenshots of one of the DOM backends.

## Alternatives considered

- **SVG only, rasterize SVG for images.** Less implementation work and often good output, but lacks a genuine HTML renderer and independent raster drawing path.
- **HTML only with screenshots for PNG.** Convenient styling, but screenshot libraries have fidelity and browser restrictions.
- **Use one general-purpose graphics framework.** May provide editing tools but adds coupling and dependency weight.

## Consequences

### Positive

- Consumers choose native DOM, CSS or pixel output according to use case.
- Shared scene supports independent validation and static export.

### Negative

- Three code paths require conformance tests and maintenance.
- Fonts, shadows and bevels may look different; accessibility requires backend-specific care.

## Validation

At M3/M6, run side-by-side scene comparisons, SVG serialization and PNG alpha/dimension tests in supported browsers. Prove Canvas draws without SVG rasterization or DOM screenshots. Revisit added image-asset/screenshot features separately.

## References

- [Rendering backends](../07-renderers.md)
- [API](../08-api.md)
- [Testing](../11-testing.md)
- [Related ADR-0004](0004-shared-semantic-scene.md)
