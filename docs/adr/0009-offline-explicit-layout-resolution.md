---
id: ADR-0009
status: proposed
date: 2026-12-15
tags: [adapters, privacy, architecture]
---

# Keep imports local and require explicit geometry resolution

## Context

Some keyboard exports contain only logical assignments or identify a board indirectly. Online definition catalogs and assets could resolve missing metadata, but introduce network dependencies and potentially ambiguous matches.

## Decision

Default to local, self-contained imports with no automatic remote lookup, telemetry or asset fetch. When a keymap save lacks geometry, require an explicitly compatible layout supplied by a caller or user. Do not infer physical layout from key count. Any later network-backed resolver must be explicit and opt-in.

## Rationale

Offline operation, privacy and repeatable tests are core goals. Explicit geometry matching ensures that address and variant relationships do not rely on nondeterministic remote data or guessing.

## Alternatives considered

- **Fetch matching board definitions automatically.** Convenient but creates network/privacy, provenance and version-drift concerns.
- **Infer geometry from dimensions or key count.** Fast but insufficient to distinguish real layouts, variants and address spaces.

## Consequences

### Positive

- Predictable offline behavior and reproducible fixture results.
- No accidental disclosure of a user's keyboard configuration to a remote service.

### Negative

- Users may need to supply a separate definition for logical saves.
- An optional catalog/resolver would need its own compatibility and update policy.

## Validation

Exercise keymap saves missing geometry, incompatible layouts and ambiguous matches; assert diagnostics rather than guessed placement. Run imports/rendering with network disabled and test that explicit local assets work. Consider opt-in catalog only when concrete demand arises.

## References

- [Format adapters](../05-adapters.md)
- [API and integration](../08-api.md)
- [Security tests](../11-testing.md)
- [Related ADR-0014](0014-geometry-import-first.md)
