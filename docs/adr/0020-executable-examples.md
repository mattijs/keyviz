---
id: ADR-0020
status: accepted
date: 2026-12-16
tags: [documentation, testing, integration]
---

# Test the same examples that Expo displays

## Context

The project needs interactive documentation for every user-facing capability.
A screenshot can stay convincing after the corresponding API or import path
has changed. Hand-written snippets can also diverge from a working demo.

## Decision

Keep one runnable source per example. Stage it against the private package's
supported exports, display that source on the page and exercise the page in
a real browser. Track routes and test IDs in the example inventory. Maintain
expected behavior independently in tests.

## Rationale

A consumer should be able to copy the demonstrated integration. Exercising
the built package also checks export boundaries, CSS paths and initialization
that a direct source import would bypass.

## Alternatives considered

- Separate snippets are easy to shorten but require duplicate maintenance.
- Playground-only demonstrations can exercise a feature without showing
  the minimal integration a developer needs.

## Consequences

### Positive

Each supported capability has an inspectable example and a repeatable
consumer check. One page can cover a group of related actions.

### Negative

Feature work includes maintenance of examples and their tests. Browser
coverage adds CI time. Keep individual pages and sample data small.

## Validation

At E1 check the served source against the displayed text. At E3 run the
layer walkthrough and the copied embed independently. At E7 verify coverage,
offline navigation and package exclusion. Revisit staging if source extraction
or browser runtime becomes a maintenance burden.

## References

- [Expo page contract](../17-expo.md#page-contract)
- [Browser checks](../11-testing.md#expo-browser-checks)
- [Definition of done](../12-roadmap.md#workflow-and-definition-of-done)
- [Private packaging](0019-private-package.md)
