# Phase 1: repo-owned Playwright probe runner

[Back to overview](overview.md)

## Goal

Make Chromium and WebKit probe execution repeatable from the repository with
one dev-only browser dependency and no external temp runner or env path.

## Changes

- Add `playwright` to root `devDependencies`. Keep runtime dependencies empty.
  Document `npx playwright install chromium webkit` in `docs/knowledge/setup.md`.
- Add a shared probe runner under `web/scripts/` that:
  - launches Chromium or WebKit through Playwright using fixed viewport and
    deterministic device scale factor options;
  - captures console errors and page errors;
  - loads an extracted verify function with the matching esbuild bundle;
  - supports existing 3D coverage, CSS coverage, container backdrop and managed
    scene scripts without changing their assertions;
  - returns structured JSON with engine, probe name, checks, errors and
    duration, and exits nonzero on failure.
- Add a `verify-browser-matrix.mjs` CLI wrapper with `--engine` and optional
  `--only` filters. Keep existing standalone Chromium scripts working for
  developers who use agent-browser.
- Update `verify-lazy-3d.mjs` to resolve Playwright from root dependencies and
  run both Chromium and WebKit through the same browser launch helper when
  requested. Remove the `PLAYWRIGHT_CORE_PATH` requirement.
- Keep all temporary bundles, pages and raw output under the session temp
  directory or the OS temp directory, never under the repo.

## Data structures

- `ProbeSpec { name; scriptFile; verifyName; globalName; bundleEntry; enabledEngines }`.
- `ProbeResult { engine; name; checks; messages?; errors: string[]; durationMs }`.
- `MatrixResult { generatedAt; engine; results: ProbeResult[]; totalChecks }`.

## Verification

- Run the matrix in Chromium and WebKit. Existing counts must stay at least:
  3D coverage 72, CSS coverage 131 Chromium and 129 WebKit, container backdrop
  32 both, lazy runtime 47 both.
- Managed scene remains 82 assertions in Chromium and keeps its documented
  WebKit limitation until Phase 2.
- Run `npm run typecheck`, `npm run lint`, `cd web && yarn lint` and confirm no
  new runtime dependency appears in `node_modules` output contract.
- Close every browser and context.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@comprehensive-script` and `@typescript`.
Shared probe scripts keep one integrator.
