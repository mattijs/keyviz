---
id: ADR-0004
status: proposed
date: 2026-12-15
tags: [architecture, scene, rendering]
---

# Compile a shared semantic scene and keep backends thin

## Context

SVG, HTML and Canvas require different drawing primitives, but must agree on physical placement, labels, active variants and interactions. The core should not become a browser-specific renderer or a generic graphics engine.

## Decision

Compile normalized layout, bindings, theme and state into an immutable renderer-facing semantic scene containing visible elements, shared shapes/transforms, resolved paint, label placements, bounds and interaction regions. Backends draw that scene and handle their own lifecycle and platform events.

## Rationale

The scene is the common boundary at which physical and logical meaning becomes visual intent. It allows platform-specific styling without duplicating interpretation of source formats, firmware addresses or geometry.

## Alternatives considered

- **Use SVG as the scene format.** Convenient for vector export but biases HTML and Canvas toward SVG concepts.
- **Give renderers raw normalized documents.** Fewer types but repeats variant selection, binding resolution and geometry.
- **Build a generic graphics-engine abstraction.** Flexible, but broader than the keyboard-specific project needs.

## Consequences

### Positive

- One scene can drive several synchronized views and exports.
- Core stays pure and supports deterministic unit tests.

### Negative

- Maintain an explicit scene contract and compile step.
- Backend-specific effects must stay within the shared physical semantics.

## Validation

At M2/M3, compile scene goldens without DOM APIs and demonstrate actual SVG and HTML rendering of the same scene. At M6, exercise Canvas without importing adapter or DOM renderer code.

## References

- [Architecture](../02-architecture.md)
- [Scene contract](../06-scene.md)
- [Rendering backends](../07-renderers.md)
