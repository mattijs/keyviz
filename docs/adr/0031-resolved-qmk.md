---
id: ADR-0031
status: proposed
date: 2027-01-01
tags: [adapters, identity, geometry]
---

# Import one resolved QMK board and preserve both address systems

## Context

A QMK board can describe several physical layouts. Source order, matrix
wiring and visual position need not agree. A saved selection or a keymap
must not silently move to another switch when a row is reordered.

## Decision

Accept a resolved board directly or in an explicit single-board `keyboards`
envelope. Preserve each named alternative in declaration order. Resolve a
requested name or direct alias; warn when defaulting among several layouts.
Require an explicit rotation origin for nonzero rotation. Do not infer
switch geometry from firmware metadata or a logical save.

Derive IDs from matrix coordinates where available, disambiguating repeated
addresses within a layout by source index. Retain that index as a position
alias scoped to the named layout. Without a matrix use a scoped position
address and position-based ID. Preserve native ambiguity checks for bindings.

## Rationale

Matrix identity can survive a source reorder. A separate position alias
retains the source's positional mapping without sorting keys by coordinates.
An API wrapper identifies the board, not the user's preferred physical variant.

## Alternatives considered

- Index-only IDs are simple but silently change meaning on reorder.
- Recursive search or choosing the first board could import an unrelated device.
- Guessing a missing pivot could make the board look plausible while moving hit regions.

## Consequences

### Positive

- Geometry and binding checks stay in the native model. Neither renderer needs QMK logic.

### Negative

- Callers must resolve inherited metadata and extract one board from bulk responses.
- Position-only and duplicate-address identities depend on source order.

## Validation

Compare the independent F01 and WT60-D expectations, Planck variants, rotated
picks, duplicates, aliases and malformed envelopes. Revisit if a pinned QMK
contract supplies unambiguous missing origins or additional wrapper semantics.

## References

- [QMK adapter contract](../05-adapters.md#qmk-board-definition)
- [Local resolution](0009-offline-explicit-layout-resolution.md)
- [M4 comparisons](../m4.md)
