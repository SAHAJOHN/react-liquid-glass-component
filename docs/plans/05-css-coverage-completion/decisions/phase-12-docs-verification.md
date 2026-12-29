# Phase 12 documentation and browser matrix

Date: 2026-12-29
Status: completed locally. Firefox remains unverified.

## Documentation

Updated `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/api.md`, `architecture.md`,
`canvas-showcase.md`, `performance.md`, `setup.md`, `docs/plans/05-css-coverage-completion/overview.md`
and created `docs/plans/05-css-coverage-completion/decisions.md`. Stale single-gradient, single-shadow
and border-box-only claims were removed. Documentation keeps unsupported boundaries explicit and
records bundle and performance numbers as report-only.

## Verification

- Root: `npm test` passes 170 files and 2123 tests. `npm run typecheck`, `npm run lint`,
  `npm run build` and `node scripts/check-dist.mjs` pass.
- Web: `cd web && yarn lint` passes with 0 warnings and `yarn build --webpack` succeeds.
- CSS coverage: 92 checks in Chromium with no console errors; 90 checks in Playwright WebKit with
  no console errors. WebKit takes the image and leaf filter fallback branches because Canvas 2D
  `filter` is accepted without changing pixels.
- Container verification: 32 checks in Chromium and Playwright WebKit. WebKit lab checks for
  `?case=css-coverage` and `?case=container` keep media WebGL output with no console errors, and
  the WebKit container flow reports idle rAF 0 before and after live content.
- Responsive layout: 33 route/viewport combinations pass in Chromium. Managed scene: 82 assertions
  pass. Viewport assets: 95 checks pass.
- Package: `npm pack --dry-run --json` includes `AGENT-GUIDE.md`, 17 files and zero runtime
  dependencies.
- Bundle: consumer core gzip 147,476 to 187,037 bytes (+26.83%) and raw dist ESM gzip 149,724 to
  189,467 bytes (+26.54%), reported only.
- Firefox remains unverified because cached Firefox 162 fails headless launch with
  `Could not find profile folder`.
- No commit, push, publish, version bump or deploy was performed. `web/public/__review__/` was not
  touched or committed.
