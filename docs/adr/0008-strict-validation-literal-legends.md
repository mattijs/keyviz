---
id: ADR-0008
status: proposed
date: 2026-12-15
tags: [security, validation, model, rendering]
---

# Validate untrusted layouts strictly and render legends literally

## Context

Imported JSON can be malformed, resource-exhausting, ambiguous, or contain strings that resemble markup. Geometry and keymap errors may quietly produce incorrect visualizations, while unsafe rendering could introduce injection.

## Decision

Apply runtime structural validation and separate semantic checks, finite numeric and resource limits, explicit diagnostics, and strict version handling. Treat legend strings as literal text and imported metadata as inert. Use safe text nodes/serialization and constrained colors; do not interpret imported HTML, SVG, CSS, scripts or keycodes as executable content.

## Rationale

Failing explicitly on fatal or ambiguous data is preferable to silently displaying an incorrect board. A clear untrusted-data boundary makes all rendering and export paths safer, including self-contained SVG.

## Alternatives considered

- **Accept arbitrary input and coerce/default failures.** Friendly for quick demos but can misrepresent geometry or binding data.
- **Allow arbitrary legend markup.** More visual flexibility, but increases attack surface and backend divergence.
- **Rely on TypeScript types only.** No runtime verification of external files.

## Consequences

### Positive

- Predictable errors and safer literal text rendering.
- Shared validation behavior across import and export paths.

### Negative

- Strict rules may reject unusual source inputs; supported subsets and diagnostics must be documented.
- Validation and limits add implementation/testing effort.

## Validation

S03 selects runtime schema strategy. M1/M7 exercise malformed shapes, addresses, prototype/markup payloads, oversized files, CSP-compatible behavior and escaped literal labels in all backends and exports.

## References

- [Model validation](../03-model.md)
- [Adapter diagnostics](../05-adapters.md)
- [Security tests](../11-testing.md)
- [Dependency evaluation](../research/10-packages.md)
