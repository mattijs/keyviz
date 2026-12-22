---
id: ADR-0010
status: proposed
date: 2026-12-15
tags: [state, api, architecture]
---

# Use immutable snapshots and an optional state controller

## Context

A single keyboard may be rendered in several backends simultaneously. Hosts may already use their own application state, while a plain JavaScript user needs straightforward interactions and lifecycle management.

## Decision

Keep scene compilation and core state transformations pure and expose immutable snapshots. Provide an optional instance-scoped controller for actions, subscriptions and synchronized views. Renderers emit semantic events; the host/controller decides how to update state.

Expose `createState` and `reduceState` from `keyviz/core`. Use the same
functions from `keyviz/controller`. Hosts own their application state or
delegate keyboard state to one controller. Each mount retains its own
viewport, DOM focus and input ownership.

## Rationale

Separating semantic state from drawing avoids feedback loops and competing sources of truth. A small optional controller supports simple consumers without making a framework or global store a dependency of the core.

## Alternatives considered

- **Let each renderer own mutable state.** Simple standalone views, but synchronization, focus and event semantics can drift.
- **Require a host store.** Simplifies the library but pushes subscription
  and synchronization work into every plain HTML page.
- **Mandate a third-party state library.** Rich ecosystem, but unnecessary coupling for the project's current scale.

## Consequences

### Positive

- Synchronize different renderers and enable external state management.
- Deterministic snapshots support tests and consistent asynchronous exports.

### Negative

- Need explicit lifecycle, event and selection identity rules.
- Snapshot creation/recompilation may incur costs; measure before optimizing.

## Validation

Run [F34](../11-testing.md#additional-contract-checks) for parity. At M3/M6 test subscriptions/disposal, focus preservation, variant selection changes, multi-instance isolation, interaction parity and stale export handling. Confirm caller-owned state can drive a renderer with no controller.

## References

- [Scene and state](../06-scene.md)
- [Public API](../08-api.md)
- [Testing](../11-testing.md)
