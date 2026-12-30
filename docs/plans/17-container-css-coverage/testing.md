# Plan 17 testing contract

## Static commands

- Targeted Vitest: `npx vitest run src/__tests__/scene-list-markers.test.ts`
  (or renamed marker tests), `src/__tests__/scene-text-effects.test.ts`,
  `src/__tests__/scene-border-image.test.ts` and new pure plan tests.
- Full suite: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`,
  `node scripts/check-dist.mjs`, `cd web && yarn lint`,
  `cd web && yarn build --webpack`.

## Browser probes

- Existing container and CSS coverage probes must keep at least their existing
  counts:
  - `cd web && node scripts/verify-container-backdrop.mjs`
  - `cd web && node scripts/verify-css-coverage.mjs`
- Add a deterministic container CSS coverage probe, either extending the
  existing scripts with reviewed additive checks or a new
  `web/scripts/verify-container-css-coverage.mjs` registered in the matrix.
  Fixtures must cover:
  - positive pixels for every selected marker, decoration and border-image
    repeat case at fixed viewport and solid colors,
  - border/rounding and clipping boundaries,
  - negative fallback cases for custom counters, external marker images,
    unsupported decoration styles, invalid text bounds, invalid border-image
    sources and over-budget sizes,
  - container snapshot route selection and unchanged CSS fast path.
- Run Chromium, Playwright WebKit and Firefox through
  `node scripts/verify-browser-matrix.mjs --engine <engine>`. Existing minimum
  counts remain 3D 73, CSS 131 Chromium / 129 WebKit, container 32, managed
  scene 82, contained scroll 12 and lazy runtime 47. Firefox CSS coverage must
  remain explicit about its known marker gap until Plan 14 lands.
- Save raw output outside the repository and close every browser session.

## Report-only measurements

- Before and after source changes run
  `node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`
  and `node scripts/measure-lazy-split.mjs --out <tmp>/split.json`. Record
  values without thresholds or gates.

## Per-phase gate

- Phase 0 records exact fallback strings, candidate feasibility and the selected
  subset with rejected candidates.
- Phase 1 proves pure plan outputs, invalid inputs, budgets, non-mutation and
  deterministic order.
- Phase 2 proves each positive case has a matching negative fallback test and
  existing pixels are unchanged.
- Phase 3 proves probe fixtures, budgets and new lab view in Chromium and
  WebKit, plus Firefox matrix status.
- Phase 4 runs full root, web, static and browser checks and updates docs.
- No commit, push, publish, deploy or version bump occurs without explicit user
  order.
