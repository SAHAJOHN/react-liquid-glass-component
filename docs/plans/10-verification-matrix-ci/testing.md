# Plan 10 testing contract

## Static commands

- Targeted Vitest: `npx vitest run src/__tests__/<file>.test.ts`.
- Full suite: `npm test`.
- Types: `npm run typecheck`.
- Lint: `npm run lint`.
- Build: `npm run build`.
- Dist contract: `node scripts/check-dist.mjs`.
- Demo lint: `cd web && yarn lint`.
- Demo build: `cd web && yarn build --webpack`.

Root package changes must keep zero runtime dependencies. Verify the tarball
contract with `node scripts/check-dist.mjs`; do not run `npm publish`.

## Browser matrix

- Install browser binaries outside the repo before browser checks:
  `npx playwright install chromium webkit` and optionally `firefox`.
- Existing probes keep their Chromium commands:
  - `cd web && node scripts/verify-3d-coverage.mjs`
  - `cd web && node scripts/verify-css-coverage.mjs`
  - `cd web && node scripts/verify-container-backdrop.mjs`
  - `cd web && node scripts/verify-managed-scene.mjs`
  - `cd web && node scripts/verify-lazy-3d.mjs`
- New repo-owned matrix runner:
  - `cd web && node scripts/verify-browser-matrix.mjs --engine chromium`
  - `cd web && node scripts/verify-browser-matrix.mjs --engine webkit`
  - Optional targeted form: `--only 3d-coverage,lazy-3d`.
- `verify-lazy-3d.mjs` must resolve Playwright through the root package without
  requiring `PLAYWRIGHT_CORE_PATH`.
- Every probe must record console errors, page errors, raw checks and resource
  requests under the session temp directory. Close every context, page and
  agent-browser session.

## CI validation

- Root workflow job runs on Node 22 and executes `npm install`, typecheck,
  lint, test, build and `node scripts/check-dist.mjs`.
- Web job runs `yarn install --frozen-lockfile`, copies the freshly built root
  dist into the installed package location, runs `yarn lint` and
  `LIQUID_GLASS_DIST_DIR=.next-ci yarn build --webpack`.
- Browser workflow is workflow-dispatch and scheduled. It installs Playwright
  binaries and runs the matrix runner for Chromium and WebKit. It must not
  publish or deploy.
- Validate workflow files with a YAML parser or `actionlint` when available.
  Record unavailable tools honestly.

## Per-phase gate

- Phase 0 records exact baseline counts and missing proof surfaces.
- Phase 1 proves every probe runs through the shared Playwright runner in both
  engines. `verify-lazy-3d` check count remains at least 47 in each engine.
- Phase 2 proves a root cause or records the exact remaining platform error
  without weakening assertions.
- Phase 3 proves CI steps locally where practical. A CI workflow cannot be
  considered verified until it runs on GitHub; record local-only status clearly.
- Phase 4 proves every new lab view renders without console errors and old
  probe counts stay unchanged. Dead-code removal proves no imports remain with
  a repository-wide search.
- Phase 5 runs the complete matrix plus report-only bundle/workload records.
- No commit, push, publish, deploy or version bump occurs without explicit user
  order.
