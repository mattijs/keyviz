---
id: ADR-0022
status: proposed
date: 2026-12-22
tags: [scene, appearance, bindings]
---

# Resolve highlight groups separately from selection

## Context

Documentation can illustrate a chord while the visitor selects another key.
A binding can move on a layer change.

## Decision

Allow ordered groups of physical IDs or exact action queries. Resolve
membership during compilation and paint with named palette swatches.
Keep every matching label and use the last group for color.

## Rationale

Physical and logical targets have different lifetimes. Independent group
membership supports stable physical explanations and dynamic action guides.

## Alternatives considered

Reusing selection overwrites user intent. Direct fill overrides alone lose
group names and require host code to repeat matching after layer changes.

## Consequences

### Positive

The same highlights can appear in SVG, HTML, Canvas and requested exports.

### Negative

Overlap needs a deterministic priority and accessible descriptions.

## Validation

Check F30–F31. Revisit if combinations require labeled connections between
keys or a firmware interpreter.

## References

- [Membership](../06-scene.md#highlights-and-binding-queries)
- [Palette](../16-theming.md)
