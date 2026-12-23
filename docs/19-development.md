# 19 — Local development

## Prerequisites

- Install [Fast Node Manager (fnm)](https://fnm.vercel.app/) and
  [initialize it for your shell](https://github.com/Schniz/fnm#shell-setup).
  Keyviz uses Node.js 24.24.0 LTS and npm 11.21.3.
- Python 3 for the offline keyboard corpus verifier. It uses the standard
  library and the existing files under `tests/fixtures/keyboards/`.
- Playwright 1.66.1 pins Chrome for Testing 161.0.8219.4 for the M0a smoke. The development
  baseline targets modern browsers with ES2022 modules. Firefox, WebKit and
  manual Safari coverage are tracked in the
  [browser test plan](11-testing.md#browser-and-export-tests).

## Clean checkout

From the repository root, let fnm install or activate the Node version in
`.node-version`. GitHub Actions reads the same file with `actions/setup-node`.

```sh
fnm use --install-if-missing
fnm current
node --version
npm --version
```

The Node distribution includes npm. Compare `npm --version` with the version in
`package.json`'s `packageManager` field. If they differ, run the following command
in the fnm environment to update npm for that Node installation.

```sh
npm install --global "$(node -p 'require("./package.json").packageManager')"
```

Install dependencies from the lockfile. The project's `.npmrc` enables
`engine-strict`, so `npm ci` rejects a mismatch with `engines.node` or
`engines.npm`. When upgrading, change the relevant engine and its matching
pin together and refresh `package-lock.json`. Unit tests check both pairs.

```sh
npm ci
```

Install the browser once. On a fresh Linux machine that also needs system
libraries, use `npx playwright install --with-deps chromium` instead.

```sh
npx playwright install chromium
```

If Chromium is already provisioned separately on your machine, set
`KEYVIZ_CHROMIUM_PATH` to its executable when running the smoke test.

## Verification

```sh
npm run check:privacy
npm run typecheck
npm run lint
npm test
npm run build
python3 tests/fixtures/keyboards/tools/verify_fixtures.py
npm run test:browser
```

`npm run lint` runs Oxlint with warnings treated as failures, followed by
`npm run format:check` for Oxfmt. Use `npm run format` to apply formatting.
Keep the keyboard fixtures, lockfile, generated output, Expo, catalog and
design documents outside the formatter's scope. This guide is included.

The Vitest suite exercises the same manifest
guard run by CI. It uses temporary manifests to verify that boolean `true`
passes and that boolean `false`, an absent field and string `"true"` fail.
Run the corpus verifier by itself with Python or through `npm run test:fixtures`.

Run `npm run dev` from the repository root and open the local URL printed by
Vite. On the playground at `/`, activate **Check package privacy** to see
**Keyviz is a private package.** Playwright builds the playground, serves it
over local HTTP and checks that interaction and its starting state in Chromium.

`npm run stage:expo` prepares the [Expo topic index](../expo/README.md#local-preview).
The browser suite stages Expo and starts separate local servers for the
playground (4173) and Expo (4174). The manual Expo preview uses port 8001.

## Package and tooling boundaries

The package is MIT-licensed and has no runtime dependencies. `0.0.0` marks the
development scaffold. The [roadmap](12-roadmap.md#m7--consumer-experience-and-internal-01-milestone)
reserves internal `0.1` for the M7 acceptance gate. The accepted
[privacy decision](adr/0019-private-package.md) keeps builds and tarballs local.

TypeScript emits unbundled ESM and declarations from `src/` into `dist/`. The
package build has no DOM, Node or fixture types. The build scaffolds the root
module with an empty export map until library entry points are implemented.
Vite runs and builds the standalone playground under `examples/playground/`.
The playground build, fixtures, Expo and the catalog sit outside the package
file allowlist.

TypeScript, Vite, Vitest, Playwright, Oxlint and Oxfmt are development-only
tools. Vitest runs in Node, and Playwright launches an actual browser. The
lockfile pins all transitive tooling versions. Format support and public library
entry points are tracked in the [roadmap](12-roadmap.md).
