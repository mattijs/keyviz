---
id: ADR-0023
status: proposed
date: 2026-12-22
tags: [rendering, exports, portability]
---

# Separate raster drawing, targets and encoding

## Context

The catalog needs PNG thumbnails. A future script may need to generate
them without a running browser.

## Decision

Paint into a small structural context. A platform adapter creates a surface,
handles fonts and encodes bytes. Keep SVG string generation independent of
the DOM. Prove a second raster target before finalizing M6.

## Rationale

Image format and execution environment can vary independently. Separating
them allows the same scene and drawing logic to serve multiple consumers.

## Alternatives considered

Browser screenshots require a page. A mandatory native dependency adds
installation and portability risk. A separate painter per platform duplicates
shape and label behavior.

## Consequences

### Positive

Browser consumers retain a small dependency boundary. Node can generate
SVG without a graphics package.

### Negative

The portable subset needs conformance checks, especially for text metrics.
The Node PNG trial may expose unsupported drawing operations.

## Validation

Run F33 and S07. Review target differences before promising production
Node PNG support or expanding the painter interface.

## References

- [Portable drawing](../07-renderers.md#portable-raster-drawing)
- [Headless trial](../research/10-packages.md#s07--headless-raster-feasibility)
