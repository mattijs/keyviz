# Replaying the M0 experiments

These are isolated research programs. Run from a clean checkout with the
[development prerequisites](../../19-development.md) including Chromium.
Use Bash, curl, tar and Node on Linux or macOS. Run the scripts from the
repository root so they can read committed fixtures. Only the preparation
step needs upstream archives and the registry.

```sh
npm ci
work=$(bash docs/research/trials/prepare.sh)
node "$work/s01.mjs"
node "$work/browser.mjs"
node "$work/s02.mjs"
node "$work/extract.mjs"
node "$work/s03.mjs"
node "$work/csp.mjs"
```

Preparation prints the path of a fresh temporary directory. It copies the
trial programs there, creates a private scratch manifest from the root of
`trials-lock.json`, runs `npm ci --ignore-scripts`, verifies three pinned
source archives and compiles the parser fork using the trial TypeScript
compiler. Rerun preparation after editing the programs. Remove that temporary
directory when finished. No experiment writes library code or updates the
Keyviz dependency graph. These commands are separate from routine offline
fixture checks and CI.

## What to compare

- S01 compares both parsers against the same [synthetic cases](../../../tests/fixtures/synthetic/README.md).
  The expected results were committed before the comparison.
- S02 tests which parts of the upstream geometry and renderers can work
  independently of their editors.
- S03 compares strict validation, error paths and the cost of keeping a
  schema and types synchronized. The input is a small slice of the model.

Browser bundles use esbuild with minification, ES modules, ES2022 and no
source maps. Gzip uses Node zlib at level 9. Numbers describe isolated trial
entries. The full private package gets its own measurement in M7. The
browser harness blocks outbound requests. `KEYVIZ_CHROMIUM_PATH` selects
a locally provisioned Chromium when needed.

The lock records npm integrity values. Source code from GitHub stays in
the temporary directory. If an archive digest changes, inspect the pinned
commit and archive contents before updating the recorded digest. To repeat
the dependency advisory check, run `npm audit --prefix "$work"` with network
access. This check is time-sensitive and covers the trial's npm dependencies
only, excluding application development dependencies in the source archives.
