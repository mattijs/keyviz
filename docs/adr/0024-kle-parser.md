---
id: ADR-0024
status: proposed
date: 2026-12-22
tags: [adapters, dependencies, kle]
---

# Defer standalone KLE import and isolate embedded rows in VIA and Vial

## Context

[ADR-0014](0014-geometry-import-first.md) included standalone Keyboard
Layout Editor (KLE) files in the first geometry imports. None of the
[current boards](../../tests/fixtures/keyboards/README.md) requires one.
The WT60-D KLE examples are derived references. VIA and Vial do need the
row syntax inside `layouts.keymap` for matrix addresses and physical choices.

## Decision

Proposed replacement for ADR-0014. Retain its geometry-first sequence,
independent native keymaps and deferral of firmware saves, including
Bazecor backups, until M8+ with explicit identity and mapping checks.
Use native documents and compact authoring in M1, resolved QMK board
geometry in M4, then supported VIA and Vial definitions in M5.

Limit KLE decoding in 0.1 to an internal helper for those definitions.
Defer parser selection to M5. Standalone import is optional at M8+ only
if a real workflow needs it. Omit a public KLE export, detection, raw
editor syntax and file picker option from 0.1.

## Rationale

[S01](../research/s01-kle.md) found four misplaced F06 keys in the original
parser. The [fork](https://github.com/adamws/kle-serial2/tree/e70fbaa1c633a7091d41269396db189daef38bd3)
placed all four correctly and saved 8,193 gzip bytes in the trial, but a
script-free Git install lacked compiled output. Neither parser rejected
infinite width. These results inform an evaluation, without committing
Keyviz to a dependency or a general-purpose importer.

## Alternatives considered

- A public M4 adapter would support editor exports earlier but adds font
  inheritance, metadata and distribution work without a catalog consumer.
- Dropping all row decoding would also defer the Prophet's VIA variants
  and Vial layout choices.

## Consequences

### Positive

QMK and native consumers remain independent of KLE. The existing rotation,
ISO, stepped key and twelve-slot legend fixtures retain their value.

### Negative

Standalone KLE users must supply another supported input. M5 still has to
handle stateful rows, metadata slots and packed choices.

## Validation

At M4 reject standalone rows and compare QMK ISO with an independently
authored native shape. At M5 replay S01 geometry and slot cases, verify
strict input limits, frozen inputs, dialect diagnostics and choice coverage.
Before adopting any parser, verify its license, declarations, isolated bundle
and reproducible clean consumer install without implicit build scripts.
Record the selection separately. Revisit editor font inheritance only if
standalone import is requested.

## References

- [Parser reuse policy](0007-targeted-parser-and-utility-reuse.md)
- [Adapter contract](../05-adapters.md)
- [Catalog sources](../examples/catalog/README.md)
