# Keyviz agent instructions

Before making a significant architecture, dependency, API, data model, security,
or implementation-direction decision, review the relevant
[ADRs](docs/adr/README.md). Record new significant decisions and their rationale
using the [ADR template](docs/adr/template.md), and update the ADR index and
affected design documentation. Respect accepted ADRs; do not silently override
them. If a change conflicts with one, propose a replacement ADR for maintainer review.
Keep proposals marked `proposed` until the maintainer approves them.

## Package policy

Keyviz is a private package in a public repository. Set `"private": true`
in every Keyviz package manifest from M0a onward. Never publish Keyviz to
npm or any other registry. Keep builds, `npm pack` and consumer tests local.
Do not add publishing credentials, scripts or workflows.
See the [privacy check](docs/11-testing.md#private-package-check).

## Checkpoint workflow

- Read [PLAN.md](PLAN.md) and the open checkpoint PR before resuming.
  Use one branch and one draft PR per checkpoint. Never implement on main.
- The coordinator assigns one roadmap task at a time to GPT-6.2 Sol at
  high reasoning effort. Sol reports implementation and test evidence.
  The coordinator independently inspects changes and reruns the checks.
  Return findings to Sol, fix them and repeat the affected checks.
- Update the active handoff and technical checklist with each assignment.
  Follow the [maintainer review checklist](docs/18-review-checkpoints.md).
  Mark the PR ready after technical review. Stop for explicit maintainer
  approval before merge and before starting the next checkpoint.
  Never mark a review approved on the strength of automated tests alone.

## Implementation workflow

- Start from the assigned [roadmap task](docs/12-roadmap.md#early-assignments).
  Read its linked contracts, decisions and expected examples. Stay within
  the assignment unless the maintainer requests a wider change.
- Establish expected behavior first. Include a failure case. Preserve
  [module boundaries](docs/02-architecture.md#dependency-directions).
- Explain any proposed change to fixture truth, tolerances, public behavior
  or runtime dependencies before relying on it. Never regenerate expected
  values from the implementation just to make tests pass.
- For each new or changed user-facing capability, add or extend a working
  [Expo example](docs/17-expo.md#page-contract) using built public exports.
  Show the runnable source, update the index and run the
  [browser check](docs/11-testing.md#expo-browser-checks). Report the route,
  action, expected result and outcome before marking the capability done.
- Update affected docs and the existing roadmap checklist. Report commands,
  outcomes, skipped checks and remaining decisions. Follow the
  [definition of done](docs/12-roadmap.md#workflow-and-definition-of-done).
