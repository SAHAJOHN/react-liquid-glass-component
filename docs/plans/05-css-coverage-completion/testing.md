# Testing and verification contract

[Back to overview](overview.md)

## Static commands

- Targeted tests: `npx vitest run src/__tests__/<file>.test.ts` or the matching `.tsx` file.
- Full suite: `npm test`.
- Types: `npm run typecheck`.
- Lint: `npm run lint`.
- Build: `npm run build`.
- Dist contract: `node scripts/check-dist.mjs`.
- Demo lint: `cd web && yarn lint`.
- Demo build: `cd web && yarn build --webpack`.
- CSS coverage browser lever: `cd web && node scripts/verify-css-coverage.mjs`.
- Container browser lever: `cd web && node scripts/verify-container-backdrop.mjs`.
- Existing browser scripts: run the applicable `web/scripts/verify-*.mjs` files.

## Per-feature pixel and fallback checks

Every new supported feature needs three checks.

- **Positive fixture:** deterministic geometry, solid colors or bounded gradients, no external
  network, and a small pixel probe or bounded crop comparison in Chromium and Playwright WebKit.
  Text fixtures use a fixed local font or system font and assert color coverage rather than exact
  glyph antialiasing.
- **Negative fixture:** the same case with unsupported syntax, unproven isolation or over-budget
  bounds. It must report a compiler issue and keep native or CSS fallback without leaving partial
  pixels.
- **Regression fixture:** existing supported text, image, inline SVG, shadow, border, opacity,
  static canvas and container snapshot cases remain pixel-identical or within documented
  tolerance.

## Bundle and performance commands

- Bundle comparison against `0.5.0`:
  `node scripts/perf-gate.mjs bundle --baseline 0.5.0 --out <tmp>/bundle.json`.
- Browser workload:
  `node scripts/perf-gate.mjs browser --label <label> --url <url> --runs 3 --out <tmp>/browser.json`.
- Compare:
  `node scripts/perf-gate.mjs compare --bundle <tmp>/bundle.json --baseline <tmp>/baseline-browser.json --current <tmp>/current-browser.json`.
- Parity sample: `node scripts/measure-parity.mjs --url <url> --out <file>`.
- Record build ids, engine, viewport, browser flags and raw metrics for every claim. A baseline
  that was not freshly rebuilt and rerun is marked unpaired, not claimed as a pass.
- Thresholds were removed by user order on 2026-12-29. Bundle and performance results are
  informational. Do not add a gate rule or block a phase on a size threshold.

## Browser verification

- Use the repository agent-browser workflow or control-ui skill. Close every agent-browser session
  after use.
- Required engines are Chromium headless and Playwright WebKit. Check Firefox when a launchable
  browser is available. If Firefox launch fails, mark it unverified and state the exact error.
- Viewports are mobile 390x844 DPR 3 and desktop 1920x1200.
- Save screenshots and raw measurements under the session temp directory, never in the repository.
  Never commit `web/public/__review__/`.
- Headless Chromium and WebKit measurements do not prove iPhone thermal behavior.
- Browser checks record active mode classes, visible optics canvas size, sample hash or pixel
  probes, fallback classes, idle rAF counts and console errors.

## Per-phase gate

- Static commands pass.
- New behavior has unit and integration tests written before or with the implementation.
- Positive, negative and regression coverage cases exist for every new CSS feature.
- Every runtime-visible phase exercises the real lab or coverage fixture and saves evidence
  outside the repository.
- Bundle and performance deltas are recorded as report-only information.
- Every phase writes a decision note under
  `docs/plans/05-css-coverage-completion/decisions/`.
- No commit, push, publish or deploy happens without explicit user order.

## Release checks when the user orders a release

- Follow `AGENTS.md` release flow. Bump the package version only when ordered.
- Run `npm run build`, `npm test`, `npm run typecheck`, `npm run lint`,
  `node scripts/check-dist.mjs` and `npm pack --dry-run`.
- Confirm `AGENT-GUIDE.md` is in the tarball file list and `dependencies` is empty.
- Publish through the interactive npm flow and verify registry metadata and tarball contents.
- Pin the demo to the published version, refresh `web/yarn.lock`, run the web build, and verify
  production routes only after the user orders the deploy.
