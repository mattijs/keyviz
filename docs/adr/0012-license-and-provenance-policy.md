---
id: ADR-0012
status: proposed
date: 2026-12-15
tags: [licensing, dependencies, fixtures]
---

# Audit code, layout data and visual assets separately

## Context

Keyviz is MIT-licensed. Existing keyboard projects contain source code, board definitions, fonts and visual assets that can have different terms. The testing corpus already contains independently licensed fixtures.

## Decision

Keep the default runtime independent of incompatible or copyleft application code. Verify the exact source revision or package and relevant license before reuse; preserve required attribution and notices. Track data and visual asset provenance independently, including fixture-specific licenses. Require explicit review before changing distribution assumptions.

## Rationale

Repository-level licensing does not settle rights for every dependency, data file or asset. Separate auditing supports sustainable reuse while maintaining the existing MIT distribution strategy. This is a project policy, not a legal determination about any particular combination.

## Alternatives considered

- **Assume public GitHub code/data is freely reusable.** Saves review time but ignores possible license and asset restrictions.
- **Avoid all external material.** Reduces license complexity but discards useful permissive parsers and representative test fixtures.

## Consequences

### Positive

- Maintain clear provenance and attribution for runtime and testing materials.
- Reuse suitable packages and data without treating all upstream terms as identical.

### Negative

- Review and notice maintenance take time, and some candidates must be excluded.
- Fixture distribution may have obligations distinct from the runtime.

## Validation

Before adoption/release, check exact package/license and transitive dependencies, copied code notices, and fixture source manifests; verify fixtures are excluded from runtime package output. Escalate unresolved compatibility questions rather than assuming permission.

## References

- [Repository license](../../LICENSE)
- [Dependency research and adoption checklist](../research/10-packages.md)
- [Fixture corpus and provenance](../../tests/fixtures/keyboards/README.md)
- [Source manifest](../../tests/fixtures/keyboards/sources.json)
