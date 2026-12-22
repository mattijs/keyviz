---
id: ADR-0021
status: accepted
date: 2026-12-22
tags: [geometry, rendering, accessibility]
---

# Keep the viewport local to each view

## Context

A reader wants to see the whole Sonsei while examining just its thumb
cluster. Both diagrams need the same layer and selection.

## Decision

Store framing, zoom, pan, hard clipping and ID filtering per mounted view.
Share pure projection and inverse math. Apply the same visibility rules
to rendering, pointer hits and keyboard access. Exports take explicit bounds.

## Rationale

A camera change should be cheap and independent of bindings and sibling
views. A crop can include part of a neighbor while isolation hides it.

## Alternatives considered

Rewriting layout coordinates alters the source geometry. A shared viewport on
the controller couples independent mounts. CSS zoom alone leaves exported
regions and non-DOM picking underspecified.

## Consequences

### Positive

One immutable scene can serve both overview and detail views.

### Negative

Each view must reconcile focus when clipping or filtering hides a key.

## Validation

Run F28, F29 and F32. Revisit if linked viewport navigation becomes a
requirement that hosts cannot compose through the public functions.

## References

- [Projection and clipping](../04-geometry.md#viewport-operations)
- [Additional contract checks](../11-testing.md#additional-contract-checks)
