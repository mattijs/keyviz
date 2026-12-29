---
id: ADR-0030
status: accepted
date: 2026-12-29
tags: [state, api, controller]
---

# Keep interaction and highlights local to each view

## Context

M3c painted two focus rings although only one control received input.
The maintainer wants each presentation to behave like a distinct physical
board, even when both show one shared selection and configuration.

## Decision

Refine [ADR-0010](0010-immutable-core-optional-controller.md) and
[ADR-0022](0022-highlights.md). Share layout, choices, map, layer, appearance
and selection. Each attached view owns hover, native focus, held keys and
ordered highlights. Local changes neither increment the keyboard revision nor
publish a shared snapshot. Only the actual focused control gets a focus ring.
Hosts target highlights at a specific view; deliberate repetition is explicit.
Keep pure single-view scene compilation and immutable state available.

## Rationale

A navigation cue must identify the input destination. A press describes a
specific interaction. Different views may explain different bindings.

## Alternatives considered

- Distinct mirrored focus styling still implies automatic cross-view emphasis.
- Separate controllers require manual synchronization of configuration and selection.

## Consequences

### Positive

Two views can annotate and interact independently without losing shared selection.

### Negative

Hosts must target individual views. Shared changes must reconcile each view's
local state, including removed keys and palette validity, without partial updates.

## Validation

Verify independent paint and revision during focus, hover, concurrent holds
and highlight changes, shared selection after activation, rollback, variant
removal and cleanup. Recheck query membership on layer changes.

## References

- [Controller](../08-api.md#controller-contract)
- [M3c](https://github.com/mattijs/keyviz/pull/7)
