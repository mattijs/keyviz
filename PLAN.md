# Keyviz implementation plan

**Current checkpoint** · M0a — private package and development setup

**Status** · In progress

**Branch** · `m0a/private-package-and-workflow`

**Next decision** · Review the setup before starting M0b or E0.

The [roadmap](docs/12-roadmap.md) defines scope, dependencies and technical
completion. This file records assignments, review status and handoffs.
Use the [maintainer checklist](docs/18-review-checkpoints.md) for hands-on
verification. Keep each result with the commit that was actually tested.

## Checkpoints

Work through each row in the listed order, one assignment at a time.
Group related changes in one checkpoint PR. The IDs link work to the
[early assignments](docs/12-roadmap.md#early-assignments) or the later
milestone checklists. E means Expo and C means catalog.

| Checkpoint | Assignments in this PR | What the maintainer decides | Status |
| --- | --- | --- | --- |
| M0a | P0.1–2 | Is the private package reproducible from a clean checkout? | In progress |
| M0 | M0b, M0c, M0d, M0e, E0 | Are fixtures, parser comparison, geometry reuse and schema choices justified? | Pending |
| M1 | M1a–M1e, E1, finish C0 | Can we author and validate layouts, maps, layers and variants? | Pending |
| M2 | M2a–M2d, M2p, M2e–M2g, E2 | Do geometry, viewport math, highlights and pure state match independent examples? | Pending |
| M3a | P3.1–2 | Do unstyled SVG and HTML agree on geometry and picking? | Pending |
| M3c | M3b, M3c | Can built-in and external controls share state, appearance and focus correctly? | Pending |
| M3v | P3.7 | Can we zoom, crop, isolate and highlight independently across views? | Pending |
| M3d | M3s, M3d, finish E3 | Do host and managed results agree, and are visual baselines ready? | Pending |
| C1 | First catalog pages, finish M3 | Does the Sonsei read-only preview feel familiar? Review Zoom65 and Prophet too. | Pending |
| M4 | P4.1–4, E4, C2 | Are KLE/QMK imports and source-specific differences accurate? | Pending |
| M5 | P5.1–5, E5, C3 | Are VIA/Vial choices, blockers and encoders correct? | Pending |
| M6 | P6.0–5, E6, C4 | Do real PNG and SVG files pass checks outside the viewer? Review the Node trial. | Pending |
| M7 | P7.1–4, E7, C5 | Can a clean consumer use the private package and reproduce the docs? | Pending |

After M0a, prepare E0 before adding user-facing features. C0 may start
during M0 and carry over to M1. Add each Expo example with its feature,
including throughout M3. M8+ stays in the [optional backlog](docs/12-roadmap.md#bazecor-inspired-keyboard-editor)
until separately assigned. No checkpoint includes registry publication.

## How to resume

1. Check the latest branch, PR, commits and review comments against this
   file. An open checkpoint branch can be ahead of main. If a PR was
   merged after the last update, record its approval and merge in the next
   checkpoint. Never infer approval from a passing test.
2. Open one feature branch from current main per checkpoint. Open a draft
   PR with the first commit. Read [AGENTS.md](AGENTS.md), the relevant
   [accepted decisions](docs/adr/README.md) and task evidence before work.
3. The coordinator briefs Sol (GPT-6.2 Sol, high reasoning) on one bounded
   assignment. Sol implements, tests and reports failures and skipped checks.
   The coordinator reviews the diff independently, reruns affected checks
   and sends findings back for correction. Record evidence before taking
   another assignment. During an active session report meaningful progress.
4. After technical review, mark the PR ready and pause for the maintainer.
   Only the maintainer approves a checkpoint. Explicit approval is required
   before merging or advancing. Record review findings, fixes and retests.
   A scope change that conflicts with an accepted ADR needs a replacement ADR.

Use **Pending → In progress → Ready for technical review → Awaiting
maintainer review → Approved**. Use **Changes requested** for failed review
and return to In progress for fixes. Log a blocker and the next viable step
when a check cannot run. A checked roadmap task records technical completion
only. A maintainer can still request changes.

## M0a handoff

- **Scope** · P0.1–2, R10/R12. Follow ADRs 0006, 0012 and 0019.
- **Base** · [65beb73](https://github.com/mattijs/keyviz/commit/65beb7330f76f76b509ddd26a91f4c0198b8590901ad83bee591219b1ab6633e)
- **Assignment** · Sol implements the private development scaffold. Keep runtime dependencies, models, parsers, renderers, Expo and the catalog out of this change.
- **Evidence** · Pending independent clean-checkout review.
- **Maintainer** · Pending. Use the [M0a review](docs/18-review-checkpoints.md#m0a-setup-review).

## Handoff template

Copy this block for each checkpoint. Add one evidence row per assignment
and link to longer logs in the PR. Keep private maps and secrets out of logs.

| Assignment and requirements | Commit or PR | Commands and results | Example, action and expected result | Findings and retest |
| --- | --- | --- | --- | --- |
| Task ID | Link | Include a failure case | Route or reason inapplicable | Open issues or resolved |

- **Independent review** · Reviewer, tested revision, skipped checks and reasons.
- **Maintainer review** · Checklist, decision, evidence and any agreed limitations.
- **Resume** · Next assignment or specific blocking issue.
