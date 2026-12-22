---
id: ADR-0026
status: proposed
date: 2026-12-22
tags: [model, validation, tooling]
---

# Generate native types and standalone validators from JSON Schema

## Context

The [native model](../03-model.md) needs stable diagnostics, portable
schemas, strict TypeScript and validation in browsers that block runtime
code generation. Two manually maintained contracts can diverge.

## Decision

Use versioned draft-07 JSON Schema as the single structural authority.
Generate TypeScript declarations and compile validators at build time
using Ajv 8.20.0 in strict mode. Bundle the generated validation functions
and required helpers into ESM. Keep resource checks, deterministic error
mapping and semantic checks in Keyviz. Reject unknown native fields, with
no coercion or automatic default insertion.

## Rationale

[S03](../research/s03-validation.md) found equal results on eight cases.
The generated Ajv entry used 2,750 gzip bytes and worked under the tested
browser policy. It keeps schemas available to editors and other consumers.

## Alternatives considered

- Zod 4.6.7 generated a usable schema and offers inferred types. Its full
  v4 entry in this trial added 27,405 gzip bytes for the same slice.
- The manual validator was smallest at 725 bytes but would need an
  additional system to keep validation and the published file format aligned.

## Consequences

### Positive

A single reviewable format drives consumers and runtime shape checks.
No in-browser schema compiler is needed.

### Negative

The build must generate and test artifacts. Ajv's first error can depend
on field insertion order. Its standalone helpers may need bundling.

## Validation

At M1a verify type generation on all four shape variants and both documents.
Prove accepted and rejected TypeScript examples, repeat generation without
drift, import in bare Node and test the browser bundle under CSP. At M1b
check multi-error order, JSON Pointer escaping, limits and semantic errors.
Revisit if the full schema loses type precision or breaches the size budget.

## References

- [Strict validation](0008-strict-validation-literal-legends.md)
- [S03 cases and measurements](../research/s03-validation.md)
