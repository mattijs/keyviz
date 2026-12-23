---
id: ADR-0027
status: proposed
date: 2026-12-23
tags: [adapters, authoring, model]
---

# Expand compact layouts into native documents

## Context

A small diagram needs little more than key positions, dimensions and
labels. Writing a native pose, shape and legend array for every key adds
work to introductory examples. Importing firmware definitions also requires
knowledge of a particular ecosystem.

## Decision

Offer an explicit, DOM-free `parseCompact` helper at M1. Expand one flat
list of independently positioned keys and encoder bodies into one native
v1 layout. Apply the same semantic checks and resource limits as native
input. Use the resulting document for keymaps, rendering and persistence.
Keep shorthand outside native parsing and automatic format detection.

## Rationale

Absolute positions make a key understandable in isolation. Explicit
selection prevents unrelated objects with a `keys` field from being
misidentified. A single canonical output preserves the renderer boundary.

## Alternatives considered

- Native-only authoring minimizes API surface but repeats structural details.
- Stateful row shorthand saves characters but makes placement depend on
  earlier keys and inherited properties.

## Consequences

### Positive

Plain JSON works for hand-written examples and scripts. No external
parser or second scene representation is needed.

### Negative

Source diagnostics need a mapping back to compact fields. The shorthand
cannot represent every layout and there is no reverse serializer.

## Validation

At M1f compare the documented expansion against an independent native
example in Node and Expo. Reject duplicate IDs, zero sizes, unknown fields
and invalid encoder dimensions at the original input paths. Reconsider
the subset if real examples require repeated workarounds.

## References

- [Canonical document](0001-normalized-layout-model.md)
- [Strict validation](0008-strict-validation-literal-legends.md)
- [Compact authoring contract](../05-adapters.md#compact-authoring)
