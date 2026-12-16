---
id: ADR-0017
status: proposed
date: 2026-12-16
tags: [model, bindings, variants]
---

# Validate declared targets and resolve active actions separately

## Context

The example keymap targets (1,1) even when the single spacebar hides the
right half. A rotary body can have two independent addresses. A single
active-element uniqueness test would reject useful maps.

## Decision

Validate the target domain across declared alternatives, then resolve
selected elements per action. Retain dormant bindings. Reject undeclared
targets and ambiguous active mappings atomically. Keep explicit positional
aliases separate from diagnostic provenance.

## Rationale

Both shipped spacebar choices share one keymap. The Sonsei fixture also
demonstrates why a declared position may differ from a compact array index.
An explicit alias preserves that distinction for matrix-bearing QMK keys.

## Alternatives considered

Restrict keymaps to active switches and replace them on each choice change.
This duplicates layer data. Silently discard unmatched targets. That hides
typos and mismatched boards.

## Consequences

### Positive

Switches can appear and disappear without losing their mappings. A knob
can carry independent push and turn assignments.

### Negative

Changes to a physical selection need compatibility checks across layers.
An ambiguous transition may fail even if the old selection was valid.

## Validation

Run the paired example, synthetic duplicate bindings and Sonsei and MacroPad
cases. Revisit before importing saved maps with firmware-specific fallbacks.

## References

- [Resolution](../03-model.md#binding-resolution)
- [Expected results](../examples/expectations.json)
- [ADR-0002](0002-separate-geometry-bindings-theme-state.md)
