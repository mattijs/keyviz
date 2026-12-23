---
id: ADR-0014
status: superseded
date: 2026-12-15
tags: [roadmap, adapters, keymaps]
---

# Prioritize physical geometry imports over full logical save formats

Superseded by [ADR-0024](0024-kle-parser.md) on 2026-12-23.

## Context

Source formats differ in whether they describe physical geometry, logical mappings, layer behavior or device-specific macros. Rendering a board does not require reconstructing all firmware semantics, but logical saves can be ambiguous without the correct physical definition.

## Decision

Deliver geometry-only imports (native, KLE, QMK and supported VIA/Vial definitions) first, with independent native keymap binding support in v1. Defer comprehensive logical save import and firmware-specific translation to later work, including Bazecor Sonsei backup mapping until identity and mapping behavior are verified.

## Rationale

Separating geometry rendering from logical import keeps early milestones focused and avoids guessing how firmware keycodes, macros or positional indices map to physical elements. Native keymaps still enable useful layer and label demonstrations.

## Alternatives considered

- **Support full logical and physical imports together.** Richer user workflows earlier but increases ambiguity, firmware-specific work and scope.
- **Defer keymaps entirely.** Simpler model, but misses layer visualization and cross-renderer binding needs.

## Consequences

### Positive

- Prove geometric fidelity and format normalization earlier.
- Keep future logical adapters independently extensible.

### Negative

- Users may need to create a native keymap rather than import a full save initially.
- Device-specific logical semantics require later validation and documented translation.

## Validation

At M1/M4/M5, demonstrate geometry-only layouts and native keymap/layer overlays in relevant fixtures. Reject mapping without explicit compatible geometry. Revisit logical adapter priorities after M7 based on demand and reproducible address-mapping tests.

## References

- [Format adapters](../05-adapters.md)
- [Model and bindings](../03-model.md)
- [Roadmap](../12-roadmap.md)
- [Related ADR-0009](0009-offline-explicit-layout-resolution.md)
