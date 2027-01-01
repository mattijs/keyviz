# 19 — Local development

## Prerequisites

- Use Node.js 24 or 26 with npm 11 or newer. Keyviz sets minimum versions
  of Node.js 24.0.0 and npm 11.0.0. Dependencies also enforce their own
  ranges. The locked Vitest version excludes Node 25.
- [Fast Node Manager (fnm)](https://fnm.vercel.app/) is the default version
  manager. Follow its [shell setup](https://github.com/Schniz/fnm#shell-setup)
  if you need to install or switch Node versions.
- Python 3 for offline keyboard corpus verification and catalog generation.
  Both use the standard library.
- Playwright 1.66.1 pins Chrome for Testing 161.0.8219.4 for the M0a smoke. The development
  baseline targets modern browsers with ES2022 modules. Firefox, WebKit and
  manual Safari coverage are tracked in the
  [browser test plan](11-testing.md#browser-and-export-tests).

## Clean checkout

Check your existing versions from the repository root. If you already have
a compatible pair, keep it and install directly.

```sh
node --version
npm --version
npm ci
```

To select Node 26 explicitly with fnm, run `fnm use --install-if-missing 26`
inside the checkout before installing. If your shell automatically switches
versions on directory changes, check `fnm current` after entering the repo.

### Reproduce CI

For an exact reproduction, GitHub Actions reads Node from `.node-version`
and npm from `packageManager`. To use that pair locally, run the following
in the repo. The npm install changes npm for the selected fnm installation
and is only needed if the bundled version differs.

```sh
fnm use --install-if-missing
if [ "npm@$(npm --version)" != "$(node -p 'require("./package.json").packageManager')" ]; then
  npm install --global "$(node -p 'require("./package.json").packageManager')"
fi
npm ci
```

The project's `.npmrc` keeps `engine-strict` enabled. If installation fails
with `EBADENGINE`, check the package named in the error and its required
range. Update reference pins independently of the minimum versions. When
a minimum changes, sync the root entry in `package-lock.json` and retest
both the minimum and the CI environment.

### Browser setup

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
npm run test:fixtures
npm run test:browser
```

`npm run lint` runs Oxlint with warnings treated as failures, followed by
`npm run format:check` for Oxfmt. Use `npm run format` to apply formatting.
Keep the keyboard fixtures, lockfile, generated output, Expo, catalog and
design documents outside the formatter's scope. This guide is included.

The Vitest suite exercises the same manifest
guard run by CI. It uses temporary manifests to verify that boolean `true`
passes and that boolean `false`, an absent field and string `"true"` fail.
`npm run test:fixtures` verifies the corpus and runs the catalog build tests.

Run `npm run dev` from the repository root and open the local URL printed by
Vite. On the playground at `/`, activate **Check package privacy** to see
**Keyviz is a private package.** Playwright builds the playground, serves it
over local HTTP and checks that interaction and its starting state in Chromium.

`npm run stage:expo` prepares the [Expo topic index](../expo/README.md#local-preview).
The browser suite stages Expo and the catalog, then starts local servers
for the playground (4173), Expo (4174) and the catalog (4175). The manual
Expo preview uses port 8001.
The packed browser smoke starts its own loopback server to exercise the
unbundled renderer, viewer and controls from a temporary offline tarball
install. Run `npx playwright test tests/browser/renderer-package.spec.ts`
after staging both Expo and the catalog to repeat the packed HTML,
JavaScript, CSS and declaration checks. Follow the [M3c walkthrough](m3c.md#review-in-expo) for manual checks.

Run `npm run stage:site` and serve the [catalog preview](../site/README.md#local-preview)
on port 8000. To restage with the existing package build, run
`python3 site/build.py`. The [C1 walkthrough](c1.md) covers browser checks.

## Package and tooling boundaries

The package is MIT-licensed and has no runtime dependencies. `0.0.0` marks the
development scaffold. The [roadmap](12-roadmap.md#m7--consumer-experience-and-internal-01-milestone)
reserves internal `0.1` for the M7 acceptance gate. The accepted
[privacy decision](adr/0019-private-package.md) keeps builds and tarballs local.

TypeScript emits unbundled ESM and declarations from `src/` into `dist/`.
`tsconfig.build.json` checks the pure modules, including `keyviz/controller`,
without DOM, Node or fixture types. `tsconfig.renderers.json` adds DOM types
for `keyviz/renderers/svg`, `keyviz/renderers/html`, `keyviz/viewer` and
`keyviz/controls`. Node can import these entries without mounting. The build
copies `keyviz/renderers/html.css` and the opt-in `keyviz/controls.css`; add
links to them in an unbundled page or import them in a bundler. The other public
entries are `keyviz/core`, `keyviz/geometry`, `keyviz/adapters` and
`keyviz/adapters/compact`. There is no root import.
The native JSON schemas ship alongside the compiled library. Ajv and
json-schema-to-typescript run locally during generation. The generated
validators run without loading either development tool at runtime.
Vite runs and builds the standalone playground under `examples/playground/`.
The playground build, fixtures, Expo and the catalog sit outside the package
file allowlist.

TypeScript, Vite, Vitest, Playwright, Oxlint and Oxfmt are development-only
tools. Vitest runs in Node, and Playwright launches an actual browser. The
lockfile pins all transitive tooling versions. Format support and public library
entry points are tracked in the [roadmap](12-roadmap.md).
