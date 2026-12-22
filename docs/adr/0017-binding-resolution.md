---
id: ADR-0017
status: proposed
date: 2026-12-16
tags: [model, bindings, variants]
---

# Preserve key bindings across physical layout changes

## Context

The [sample keyboard](../examples/layout.json) has a choice of one large
spacebar or two small ones. The same [keymap](../examples/keymap.json)
should work for both.

| Address | Single spacebar | Split spacebar |
| --- | --- | --- |
| (1,0) | Space | Space on the left |
| (1,1) | No switch | Backspace on the right |

## Decision

Keep the Backspace binding while the right switch is absent. Resolve it
again when the split layout becomes active. Reject addresses the layout
never declares and reject ambiguous active assignments before changing state.

## Rationale

Switching physical options should never discard the user's map. Checking
all declared alternatives lets us distinguish a hidden key from a typo.

## Alternatives considered

Rejecting every absent switch would require different maps per variant.
Ignoring all missing addresses would hide incompatible maps.

## Consequences

### Positive

A round trip through either choice preserves both assignments.

### Negative

The resolver must check compatibility again when a choice changes.
The [model](../03-model.md#binding-resolution) defines the details for
multiple layers, positional aliases and independent encoder actions.

## Validation

Switch single → split → single. Backspace appears only in the middle.
Reject (1,99) even in the single layout. Revisit for firmware formats
that cannot identify every possible switch in advance.

## References

- [Expected results](../examples/expectations.json)
- [ADR-0002](0002-separate-geometry-bindings-theme-state.md)
