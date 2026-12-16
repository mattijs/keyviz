---
id: ADR-0019
status: proposed
date: 2026-12-16
tags: [tooling, packaging, distribution]
---

# Enforce private local packaging

## Context

The maintainer requires Keyviz to remain a private package while its GitHub
repository stays public. The earlier roadmap left open an npm publication
step. The privacy requirement is fixed. This proposal covers enforcement.

## Decision

Set `"private": true` in every first-party package manifest from creation.
Assert the boolean in CI. Never publish Keyviz to a package registry.
Keep versioned builds, subpath exports, declarations and local tarball checks.
Stage browser modules and CSS locally for the catalog.

## Rationale

npm refuses publication with the private flag. A direct manifest assertion
detects accidental removal or a string value. A local tarball still exercises
the same file boundaries a consumer depends on. The flag does not restrict
access to source files in the public repository.

## Alternatives considered

- A restricted registry package still requires publication and credentials.
- A documentation-only warning gives no automated protection against a
  manifest change.

## Consequences

### Positive

Local builds and consumer checks need no registry account for Keyviz.
Internal milestones and tags never trigger publication.

### Negative

Consumers must obtain a local build or tarball. A registry install by name
could resolve a different package.

## Validation

Run the M0a assertion with true, false, missing and string-valued fields.
At M7 inspect the packed manifest and test a local consumer. Never attempt
a publish as a test.

## References

- [Package boundaries](../02-architecture.md#private-package)
- [Private package check](../11-testing.md#private-package-check)
- [npm private field](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#private)
- [ADR-0006](0006-framework-independent-package.md)
