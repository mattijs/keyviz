---
id: ADR-0002
status: accepted
date: 2026-12-15
tags: [model, state, architecture]
---

# Separate physical variants, bindings, theme and state

## Context

A physical keyboard can have alternative layouts, several logical layers, multiple themes and transient selection or hover state. Physical changes (ANSI versus ISO, for example) are not the same as logical layer changes.

## Decision

Keep the physical layout document, keymap document, theme and view state separate. Resolve a named layout and physical option choices first; then resolve bindings for the selected logical layer. Permit geometry-only rendering.

## Rationale

Physical geometry can be reused by different users, maps and renderers. Independent documents avoid coupling presentation and temporary interaction state to persistent hardware definitions.

## Alternatives considered

- **Embed bindings and visual state in every key.** Simple to implement for a single view; duplicates geometry across maps and makes shared state harder.
- **Represent variants as logical layers.** Fewer concepts, but changes the meaning of addressing, selection and bounds.

## Consequences

### Positive

- Reuse one geometry document for multiple logical keymaps and themes.
- Sync different views without rewriting layout inputs.

### Negative

- Consumers must explicitly associate compatible documents and state.
- Mapping and validation need scoped identities and rules for inactive options.

## Validation

At M1/M3/M5, test geometry-only viewing, multiple logical layers without geometry changes, physical variant switches that change bounds, and stable selection/identity behavior. Use WT60-D variants and Lily58 for realistic cases.

## References

- [Canonical model](../03-model.md)
- [Scene, themes and state](../06-scene.md)
- [Related ADR-0001](0001-normalized-layout-model.md)
