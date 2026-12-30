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
- CSS coverage lever: `cd web && node scripts/verify-css-coverage.mjs`.
- Container lever: `cd web && node scripts/verify-container-backdrop.mjs`.
- Existing browser scripts: run the applicable `web/scripts/verify-*.mjs` files.

## Group compositing pixel checks

Each new group feature needs three fixture types.

- **Positive fixture:** isolated backdrop, deterministic child colors and geometry, and
  a small pixel probe at inside, edge and outside points. Check all supported modes and
  operation order where an order swap changes the pixel.
- **Negative fixture:** unsupported mode, missing isolation, backdrop root or glass pane
  inside the group, unproven stacking or shadow boundary, 3D transform, over-budget
  bounds or malformed syntax. It must report a compiler issue and keep native or CSS
  fallback with no partial group paint.
- **Regression fixture:** existing blur groups, backdrop chains, shadows, opacity
  groups, clip groups, static canvas and container snapshots stay within documented
  pixel tolerance.

Group filter and blend pixels use solid sRGB colors, no external network, and fixed
viewport and DPR. Probe enough points to catch order mistakes, alpha errors and wrong
destination sampling. Unpremultiplied color checks include a semi-transparent edge case.

## Browser verification

- Use the repository agent-browser workflow or control-ui skill. Close every
  agent-browser session after use.
- Required engines are Chromium headless and Playwright WebKit. Check Firefox when a
  launchable browser is available. If launch fails, mark it unverified and state the
  exact error.
- Viewports are mobile 390x844 DPR 3 and desktop 1920x1200.
- Save screenshots, raw probe output and measurements under the session temp directory,
  never in the repository. Never commit `web/public/__review__/`.
- Headless Chromium and WebKit measurements do not prove iPhone thermal behavior. The
  phase 10 checklist records real-device results or marks them unverified.
- Browser checks record mode classes, visible canvas size, pixel probes, fallback
  classes, idle rAF counts and console errors.

## Bundle and performance commands

- Bundle comparison against the published `0.6.0` release:
  `node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`.
- Browser workload:
  `node scripts/perf-gate.mjs browser --label <label> --url <url> --runs 3 --out <tmp>/browser.json`.
- Compare:
  `node scripts/perf-gate.mjs compare --bundle <tmp>/bundle.json --baseline <tmp>/baseline-browser.json --current <tmp>/current-browser.json`.
- Record build ids, engine, viewport and raw metrics. Unpaired baselines are marked
  unpaired, not passed.
- Thresholds were removed by user order on 2026-12-29. Bundle and workload results stay
  report-only. Do not add or restore a gate rule.

## Per-phase gate

- Static commands pass.
- New behavior has unit and compiler tests written before or with the implementation.
- Positive, negative and regression pixel cases exist for every new CSS form.
- Group paths prove no glass pane, protected control, media, unsupported mask or
  unproven stacking inside the group unless the fallback contract explicitly allows it.
- Every runtime-visible phase exercises the real lab or coverage fixture and saves
  evidence outside the repository.
- Bundle and workload deltas are recorded as report-only information.
- Every phase writes a decision note under `docs/plans/06-group-compositing/decisions/`.
- No commit, push, publish or deploy happens without explicit user order.

## Release checks when the user orders a release

- Follow `AGENTS.md` release flow. Bump the package version only when ordered.
- Run `npm run build`, `npm test`, `npm run typecheck`, `npm run lint`,
  `node scripts/check-dist.mjs` and `npm pack --dry-run`.
- Confirm `AGENT-GUIDE.md` is in the tarball file list and `dependencies` is empty.
- Publish through the interactive npm passkey or web login flow only when ordered.
- Pin the demo to the published version, refresh `web/yarn.lock`, run the web build, and
  verify production routes only after the user orders the deploy.
