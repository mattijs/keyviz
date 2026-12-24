---
id: ADR-0025
status: accepted
date: 2026-12-22
tags: [geometry, rendering, reuse]
---

# Keep geometry and picking in Keyviz

## Context

The [S02 experiment](../research/s02-geometry.md) evaluated KLE NG
019d17fe and Keymap Layout Tools 16182b20 against a negative rotated
key, an ISO contour and a rotary encoder.

## Decision

Use the upstream projects as references. Own the board-space transforms,
physical contours, hit testing and thin renderers. Reuse no upstream
component from either pinned revision. Leave selection of a union
primitive to S04.

## Rationale

Keymap Layout Tools matched the rectangle transform but only supplies
rectangle vertices. The KLE NG exporters use rich label semantics and
the Canvas hit tester accepts the corner outside a rotary encoder.
The independent views matched the physical probes and literal text.

## Alternatives considered

- Port the exporters and add an interactive overlay. The overlay still
  needs separate geometry, focus management and safe label handling.
- Extract the rectangle helper. It duplicates a small affine calculation,
  adds Lodash and leaves unions and circles to Keyviz.

## Consequences

### Positive

A single board-space definition can serve every backend and headless use.
The current choice adds no runtime dependency or copied code.

### Negative

Keyviz must maintain robust union validation and conformance tests.
The three-element experiment makes no performance or visual parity claim.

## Validation

Repeat the probes through production APIs at M2 and M3, adding arbitrary
angles, inverse transforms and viewport clipping. Revisit extraction if
a component supplies the missing shape semantics at lower maintenance cost.

## References

- [Pinned sources, license review and measurements](../research/s02-geometry.md)
- [Shared scene](../06-scene.md)
- [Geometry contract](../04-geometry.md)
