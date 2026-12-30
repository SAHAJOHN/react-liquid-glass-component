# Plan 08 testing contract

- Static: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
  `npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint`,
  `cd web && yarn build --webpack`.
- Browser: `cd web && node scripts/verify-3d-coverage.mjs` and the Playwright
  WebKit runner for the same verify function; existing CSS coverage, container
  backdrop and managed scene scripts stay green.
- Every new core feature has a positive, negative and regression probe with
  deterministic solid colors and fixed viewports. Save raw output under the
  session temp directory and close every agent-browser session.
- Bundle and workload values are report-only. No thresholds or gates.
- Firefox launch and real iPhone Safari checks are recorded honestly as
  unverified when unavailable.
