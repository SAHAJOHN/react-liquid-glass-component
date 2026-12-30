# Testing and verification contract

[Back to overview](overview.md)

## Static commands

- Targeted tests: `npx vitest run src/__tests__/<file>.test.ts` or `.tsx`.
- Full suite: `npm test`.
- Types: `npm run typecheck`.
- Lint: `npm run lint`.
- Build: `npm run build`.
- Dist contract: `node scripts/check-dist.mjs`.
- Demo lint: `cd web && yarn lint`.
- Demo build: `cd web && yarn build --webpack`.
- 3D coverage lever: `cd web && node scripts/verify-3d-coverage.mjs`.
- 2D regression lever: `cd web && node scripts/verify-css-coverage.mjs`.
- Container lever: `cd web && node scripts/verify-container-backdrop.mjs`.
- Existing browser scripts: run the applicable `web/scripts/verify-*.mjs` files.

## 3D pixel checks

Each new 3D feature needs three fixture types. A fixture must use solid sRGB
colors, deterministic geometry, no external network, fixed viewport and DPR,
and probes at interior, edge, clipped, backface and outside points.

- **Positive fixture:** a rotated, translated, scaled, skewed or perspective
  plane with known corner projection. Probe center, transformed corners,
  pre-transform outside pixels, semi-transparent edges and predicted covered
  area. Include `rotateX`, `rotateY`, `rotateZ`, `translate3d`, `scale3d`,
  `matrix3d`, `perspective()` and `perspective` ancestor cases.
- **Negative fixture:** singular or non-finite matrices, a plane crossing the
  camera near plane when clipping is rejected for that shape, an unsupported
  intersection ordering, over-budget projected AABB, glass or live media
  inside a flat projected group when not allowed, closed shadow or protected
  content, malformed transform syntax and ambiguous preserve-3d stacking. It
  must report a compiler issue and keep native or CSS fallback with no partial
  pixels.
- **Regression fixture:** Plan 06 2D leaf transforms, group transforms, group
  color filters, group blend modes, blur groups, backdrop chains, shadows,
  opacity groups, clip groups, static canvas and container snapshots stay
  within documented pixel tolerance.

Plane and homography checks verify that projecting each local corner and
sampling the inverse homography returns the original local point within
numeric tolerance. Near-plane clipping checks verify convex output winding,
area and corner recovery after clipping. Preserve-3d tests verify both pixel
output and plane ordering, backface hiding, clip intersection and shared
budget accounting. 3D glass pane checks verify refraction alignment, opaque
and transparent edges, hit-test and accessibility fallback.

## Browser verification

- Use the repository agent-browser workflow or control-ui skill. Close every
  agent-browser session after use.
- Required engines are Chromium headless and Playwright WebKit. Check Firefox
  when a launchable browser is available. If launch fails, mark it unverified
  and state the exact error.
- Viewports are mobile 390x844 DPR 3 and desktop 1920x1200.
- Save screenshots, raw probe output and measurements under the session temp
  directory, never in the repository. Never commit `web/public/__review__/`.
- Headless Chromium and WebKit measurements do not prove iPhone thermal
  behavior. The Phase 11 checklist records real-device results or marks them
  unverified.
- Browser checks record mode classes, visible canvas size, pixel probes,
  fallback classes, idle rAF counts and console errors.
- Preserve-3d probes compare against native browser reference pixels or a
  computed projected plane reference for the same transformed geometry. Record
  which reference was used.

## Bundle and performance commands

- Bundle comparison against the published `0.6.0` release:
  `node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`.
- Splitting-aware eager measurement for a `LiquidGlass`-only import follows
  the Plan 06 method: bundle with splitting, sum statically reachable ESM
  chunks, and record gzip level 9. The perf-gate consumer bundle inlines
  dynamic chunks, so record it separately from eager reachability.
- Browser workload:
  `node scripts/perf-gate.mjs browser --label <label> --url <url> --runs 3 --out <tmp>/browser.json`.
- Compare:
  `node scripts/perf-gate.mjs compare --bundle <tmp>/bundle.json --baseline <tmp>/baseline-browser.json --current <tmp>/current-browser.json`.
- Record build ids, engine, viewport and raw metrics. Unpaired baselines are
  marked unpaired, not passed.
- Thresholds were removed by user order on 2026-12-29. Bundle and workload
  results stay report-only. Do not add or restore a gate rule.

## Per-phase gate

- Static commands pass.
- New behavior has unit and compiler tests written before or with the
  implementation.
- Positive, negative and regression pixel cases exist for every new CSS 3D
  form.
- Projected plane paths prove no glass, protected control, live media,
  unsupported mask, shadow boundary or unproven stacking inside a flat 3D
  group unless the phase contract explicitly allows it.
- Every runtime-visible phase exercises the real lab or coverage fixture and
  saves evidence outside the repository.
- Bundle and workload deltas are recorded as report-only information.
- Every phase writes a decision note under
  `docs/plans/07-3d-transforms/decisions/`.
- No commit, push, publish or deploy happens without explicit user order.

## Release checks when the user orders a release

- Follow `AGENTS.md` release flow. Bump the package version only when ordered.
- Run `npm run build`, `npm test`, `npm run typecheck`, `npm run lint`,
  `node scripts/check-dist.mjs` and `npm pack --dry-run`.
- Confirm `AGENT-GUIDE.md` is in the tarball file list and `dependencies` is
  empty.
- Publish through the interactive npm passkey or web login flow only when
  ordered.
- Pin the demo to the published version, refresh `web/yarn.lock`, run the web
  build, and verify production routes only after the user orders the deploy.
