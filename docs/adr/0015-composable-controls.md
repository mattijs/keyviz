---
id: ADR-0015
status: accepted
date: 2026-12-16
tags: [controls, api, accessibility]
---

# Compose optional controls over a public controller

## Context

The catalog needs a built-in layer selector on one board, an editorial
page's own controls on another, and multiple synchronized views. Consumers
can also bring their own framework or use plain HTML.

## Decision

Offer an opt-in viewer, separately mounted controls and host-only integration.
The supplied controls consume controller snapshots and commands. Host
controls can use those commands or drive the pure reducer directly. Keep DOM attachment,
controls and their CSS outside core. A view owns its own browser resources.

## Rationale

The current API sketch has commands for changing a layer but does not say
how a host discovers layers or receives replacements. One observable state
contract should remove the need for DOM inspection and event forwarding.

## Alternatives considered

Embed a toolbar in every renderer. That repeats logic and couples exports
to interface design. Provide only headless methods. That makes every host
build its own accessible controls.

## Consequences

### Positive

A single application can mix standard selectors with custom controls and
share one keyboard between several views.

### Negative

The public snapshot and disposal contract require multi-instance tests.
The optional viewer has additional packaging and lifecycle responsibilities.

## Validation

Run C01–C03, C05–C07 and the staged consumer check. Revisit if consumers
cannot build an equivalent control through public APIs alone.

## References

- [Controls](../15-controls.md)
- [Controller](../08-api.md#controller-contract)
- [ADR-0010](0010-immutable-core-optional-controller.md)
