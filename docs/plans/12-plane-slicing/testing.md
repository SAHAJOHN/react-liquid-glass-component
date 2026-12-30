# Plan 12 testing contract

## Static commands

- Targeted Vitest: `npx vitest run src/__tests__/plane-slicing.test.ts`,
  `src/__tests__/projected-plane-plan.test.ts`,
  `src/__tests__/projected-plane-pass.test.ts`,
  `src/__tests__/scene-3d-plan.test.ts`,
  `src/__tests__/scene-3d-pass.test.ts`,
  `src/__tests__/containing-block-3d.test.ts`.
- Full suite: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`,
  `node scripts/check-dist.mjs`, `cd web && yarn lint`,
  `cd web && yarn build --webpack`.

## Browser and pixel probes

- Existing 3D coverage plus repo-owned WebKit matrix from Plan 10.
- New deterministic fixtures in `web/scripts/verify-3d-coverage.mjs` or a
  dedicated `web/scripts/verify-plane-slicing.mjs`:
  - two crossing planes at fixed perspective and solid colors, checking front
    quadrant colors on both sides of the intersection line,
  - three-plane fan with a non-cyclic order,
  - nested preserve-3d with one crossing child,
  - coplanar overlap preserved in DOM order,
  - intersecting pair with mask or clip and opacity,
  - near-plane crossing with and without `clipRect`,
  - over-fragment and over-pixel budget fallback with the explicit issue,
  - backface-hidden plane slice.
- Fixed viewport, fixed DPR, deterministic geometry and saved raw output under
  the session temp directory. Close every browser session.

## Report-only measurements

- Run `node scripts/perf-gate.mjs bundle --baseline 0.6.0` and
  `node scripts/measure-lazy-split.mjs` before and after the wave. Record the
  existing raw, consumer, 2D reachable and 3D chunk gzip values, plus any new
  3D runtime bytes. Report only; add no thresholds.
- Record compile/render target counts and frame timings for the crossing-plane
  fixture using existing optional diagnostics. Do not leak DOM data.

## Per-phase gate

- Pure math has positive, negative, tolerance, invalid, non-mutating and
  deterministic-order tests.
- Every compiler-facing positive case has a matching negative fallback test.
- Shader or renderer changes have tests proving identical output for
  rectangular single-quad planes.
- Existing check counts do not drop: 3D 72 each engine, CSS 131/129, container
  32 each, managed scene 82 Chromium, lazy runtime 47 each.
- Run full static checks for each wave. Do not commit, push, publish, deploy or
  bump version without explicit user order.
