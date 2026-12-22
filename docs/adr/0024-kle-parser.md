---
id: ADR-0024
status: proposed
date: 2026-12-22
tags: [adapters, dependencies, kle]
---

# Prefer the pinned KLE fork behind the M4 adapter

## Context

[ADR-0007](0007-targeted-parser-and-utility-reuse.md) calls for testing both parsers against
independent fixtures. Incorrect group origins displace entire split boards.

## Decision

Prefer [adamws/kle-serial2 at e70fbaa](https://github.com/adamws/kle-serial2/tree/e70fbaa1c633a7091d41269396db189daef38bd3)
for M4, subject to the clean consumer check below. Keep its types behind
the KLE adapter. Parse strict JSON and validate limits and shapes before
calling the parser. Keep M0 free of production parser dependencies.

## Rationale

The fork placed all four F06 keys correctly. The npm original missed every
origin. The fork also saved 8,193 gzip bytes in the isolated comparison.
A digest-checked build succeeded, while a script-free Git install lacked dist.

## Alternatives considered

- The npm original simplifies installation but would need a second cursor
  implementation to correct the observed placement errors.
- An owned parser adds state and compatibility obligations. Reopen this
  option only if no vetted parser can meet the installation and fixture gates.

## Consequences

### Positive

Preserves rotated geometry and isolates upstream behavior from native data.

### Negative

A source pin requires build tooling, license preservation and deliberate
upgrades. A separate check must settle font inheritance after alignment changes.

## Validation

At M4 reproduce the pin in a clean local consumer without implicit install
scripts, verify declarations and MIT attribution, repeat all fixtures and
check centering against the editor. If packaging fails, revisit the decision
before shipping the adapter. Keep JSON5 opt-in and separate.

## References

- [S01 comparison and replay](../research/s01-kle.md)
- [Adapter contract](../05-adapters.md)
