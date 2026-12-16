# Keyviz agent instructions

Before making a significant architecture, dependency, API, data model, security,
or implementation-direction decision, review the relevant
[ADRs](docs/adr/README.md). Record new significant decisions and their rationale
using the [ADR template](docs/adr/template.md), and update the ADR index and
affected design documentation. Respect accepted ADRs; do not silently override
them. If a change conflicts with one, propose a replacement ADR for maintainer review.
Keep proposals marked `proposed` until the maintainer approves them.

## Implementation workflow

- Start from the assigned [roadmap task](docs/12-roadmap.md#early-assignments).
  Read its linked contracts, decisions and expected examples. Stay within
  the assignment unless the maintainer requests a wider change.
- Establish expected behavior first. Include a failure case. Preserve
  [module boundaries](docs/02-architecture.md#dependency-directions).
- Explain any proposed change to fixture truth, tolerances, public behavior
  or runtime dependencies before relying on it. Never regenerate expected
  values from the implementation just to make tests pass.
- Update affected docs and the existing roadmap checklist. Report commands,
  outcomes, skipped checks and remaining decisions. Follow the
  [definition of done](docs/12-roadmap.md#workflow-and-definition-of-done).
