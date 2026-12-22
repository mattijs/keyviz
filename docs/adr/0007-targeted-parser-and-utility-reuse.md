---
id: ADR-0007
status: accepted
date: 2026-12-15
tags: [adapters, dependencies, geometry]
---

# Reuse proven parsers and isolated permissive utilities

## Context

Existing keyboard projects already solve tricky KLE parsing, layout collapse, geometry and drawing problems. Keyviz needs their useful behavior but has a different canonical contract and avoids full editor dependencies.

## Decision

Evaluate the original KLE parser and compatible fork against the same fixtures (S01). Prefer a proven parser behind a thin adapter, and reuse small compatible utilities only where experiments demonstrate correctness and reduced maintenance. Own the canonical model, geometry and scene contracts. No package selection is final until the relevant spike.

## Rationale

KLE's inherited properties, rotation clusters, legend alignment and secondary geometry are easy to misinterpret. Targeted reuse lowers avoidable risk without adopting an existing application's internal model, framework or incompatible licensing.

## Alternatives considered

- **Write all parsers and utilities from scratch.** Maximum control; increases effort and bug risk in already-solved edge cases.
- **Fork or embed a complete keyboard editor.** Many existing features, but introduces app assumptions and dependency/license coupling.

## Consequences

### Positive

- Avoid reimplementing complex parsing when suitable code exists.
- Keep adapters replaceable and verify third-party behavior at the boundary.

### Negative

- Requires dependency, provenance and compatibility review.
- Some utilities may be unsuitable, forcing a small owned implementation.

## Validation

Run S01/S02/S04; record candidate revisions, fixture correctness, bundle size and license/notice results. Add follow-up ADRs for significant exact choices based on results, not just source impressions.

## References

- [Existing projects research](../research/09-projects.md)
- [Package spikes](../research/10-packages.md)
- [License policy ADR-0012](0012-license-and-provenance-policy.md)
