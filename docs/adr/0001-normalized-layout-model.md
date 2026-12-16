---
id: ADR-0001
status: proposed
date: 2026-12-15
tags: [model, architecture, adapters]
---

# Own a versioned normalized layout model

## Context

Keyboard inputs vary in syntax, geometry capabilities, address semantics, and whether they include mappings at all. Keyviz must accept diverse formats while offering three independent rendering backends. No single supported input format represents every other format faithfully.

## Decision

Define and own a versioned, renderer-independent native layout document. Each input adapter converts source data to this model, preserving meaningful geometry, identities and provenance or emitting explicit diagnostics. Consumers may also supply native JSON directly.

## Rationale

A single canonical contract gives adapters and renderers separate lifecycles. It makes geometry validation, cross-format tests and downstream extension possible without exposing KLE or QMK implementation details to every consumer.

## Alternatives considered

- **Use KLE as the internal model.** Mature layout representation, but compact stateful syntax and label conventions do not cover all address or variant semantics.
- **Use QMK as the internal model.** Familiar explicit geometry and firmware mappings, but less suitable for arbitrary outlines and other ecosystems.
- **Let each renderer import directly.** Quick for a first renderer, but duplicates conversion and makes backend parity harder.

## Consequences

### Positive

- Add adapters without rewriting rendering backends.
- Version and validate physical layout independently of source format.

### Negative

- Maintain a native schema, migrations and conversion diagnostics.
- Some source semantics will require explicit extensions or documented fidelity limits.

## Validation

At M1/M4, verify native round-trip and equivalent geometry across WT60-D, Planck and Lily58 definitions where sources describe the same physical configuration. Compare canonical geometry before rendering; reject unsupported schema versions. Revisit if recurring source features cannot be expressed without incompatible changes.

## References

- [Canonical model](../03-model.md)
- [Format adapters](../05-adapters.md)
- [Architecture](../02-architecture.md)
- [Real keyboard fixtures](../../tests/fixtures/keyboards/README.md)
