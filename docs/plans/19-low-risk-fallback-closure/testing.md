# Plan 19 testing contract

## Static commands

- Targeted Vitest:
  - `npx vitest run src/__tests__/scene-list-markers.test.ts`
  - `npx vitest run src/__tests__/scene-pseudo.test.ts`
  - `npx vitest run src/__tests__/scene-compiler-mask-borders.test.ts`
  - `npx vitest run src/__tests__/scene-compiler-text-filters-transform.test.ts`
  - `npx vitest run src/__tests__/scene-3d-boundaries.test.ts`
  - new pure parser tests added with the pseudo content phase.
- Full suite: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`
  and `node scripts/check-dist.mjs`.
- Web checks: `cd web && yarn lint` and
  `cd web && LIQUID_GLASS_DIST_DIR=.next-check yarn build --webpack`, then remove
  `.next-check` and restore `web/tsconfig.json` if the build rewrites it.

## Browser probes

- Extend `web/scripts/verify-css-coverage.mjs` with deterministic fixtures:
  - `decimal-leading-zero`, `lower-greek`, `lower-latin` and `upper-latin`
    markers with explicit list values, fixed viewport, DPR and solid colors.
  - generated pseudo text with adjacent quoted strings and simple escapes.
  - generated pseudo text with supported solid, dotted, dashed and wavy
    decoration styles.
  - pseudo single URL background with supported size, position and repeat
    modes, plus a negative over-budget or unavailable image fallback.
- Extend `web/scripts/verify-3d-coverage.mjs` with:
  - painted preserve-3d container with a supported border-image source and child
    plane.
  - painted preserve-3d container with malformed or unavailable border-image
    source keeping native fallback.
- Run the matrix for Chromium, WebKit and Firefox:
  - `cd web && node scripts/verify-browser-matrix.mjs --engine chromium`
  - `cd web && node scripts/verify-browser-matrix.mjs --engine webkit`
  - `cd web && node scripts/verify-browser-matrix.mjs --engine firefox`
- Existing counts must not drop: 3D coverage 135, CSS coverage 157 Chromium /
  155 WebKit / 157 Firefox, container 32, managed scene 82, contained scroll 12,
  media optics sharing 5 Chromium / 14 WebKit and Firefox, lazy runtime 57
  Chromium / 58 WebKit and Firefox.
- Raw matrix JSON is written outside the repository and every browser context
  and page is closed.

## Report-only measurements

- Run `node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`
  and `node scripts/measure-lazy-split.mjs --out <tmp>/split.json` before and
  after source changes. Record values without thresholds or gates.

## Per-phase gate

- Phase 0 records each candidate fallback string, feasibility risk and
  rejection reason. No engine source edits in Phase 0.
- Phase 1 proves pure marker conversions and exact geometry for new marker
  styles, while existing marker pixels stay unchanged.
- Phase 2 proves parser acceptance and rejection, bounds, non-mutation and
  escaped text output.
- Phase 3 proves decoration pixels, bounds clipping fail-closed behavior and
  unchanged undecorated pseudo pixels.
- Phase 4 proves paintBox parity through pseudo background fixtures and exact
  fallback for unsupported sizing, repeat or missing image.
- Phase 5 proves supported preserve-3d box border-image pixels and complex
  source fallback.
- Phase 6 runs full root, web, browser, measurement and docs checks.
- No commit, push, publish, deploy or version bump occurs without explicit user
  order.
