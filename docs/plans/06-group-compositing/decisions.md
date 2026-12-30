# Plan 06 decision summary

Date: 2026-12-29
Status: implemented and verified locally; release awaits explicit user order

## Coverage matrix

| Feature | Supported | Fallback boundaries |
| --- | --- | --- |
| Group color filter chains | Color-only chains and one leading blur plus up to eight ordered color ops on bounded isolated element subtrees, through the offscreen group filter pass | Blur after color, drop-shadow, unknown or out-of-range ops, group masks, shadow boundaries, glass panes, live media, protected controls, backdrop roots, over-budget bounds |
| `mix-blend-mode` | All sixteen CSS modes on proven isolated leaves or bounded groups through the destination-snapshot WebGL blend pass, including combined filter plus blend | Unisolated backdrop, nested blend descendants, unsupported mode keyword, glass/media/protected/mask/backdrop root inside group, blend combined with a group transform |
| Group 2D transforms | Bounded subtrees with element children and a finite 2D matrix, translate, rotate, scale, skew and transform-origin through the matrix-aware inverse-sampling pass; ancestor rounded clips and opacity; combined with sigma-0 color filter chains | 3D perspective, preserve-3d, singular or non-finite matrix, scaled or transformed ancestors, rich inline text, blur or blend combined with transform, masks, glass, media, protected controls, shadow boundaries, over-budget bounds |
| Lazy loading | ESM container capture and scene compiler/renderer load through browser-only dynamic imports; CSS background fast path stays synchronous | CJS entries remain single-file. First scene/container snapshot paints after chunk resolution; container capture shows the CSS painter first |

## Verification record

- Root suite: 182 test files, 2,363 tests passing.
- `npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-dist.mjs` pass.
- `cd web && yarn lint` and `yarn build --webpack` pass (one retry required when the Google font fetch failed transiently).
- Chromium CSS coverage `verify-css-coverage.mjs`: 130 checks passing, including positive group
  filter, blur plus color, isolated blend multiply, blended card screen, rotated, scaled and
  ancestor-clipped group transform probes, plus negative fallback probes.
- Playwright WebKit through the same verify function: 128 checks passing, zero console errors.
  The two check difference is the existing WebKit Canvas image/leaf filter fallback branches.
- Container backdrop checks: 32 in Chromium and 32 in Playwright WebKit, zero console errors.
- Managed scene assertions: 82 in Chromium. Viewport assets checks: 95 in Chromium.
- Firefox remains unverified: Playwright launch fails with
  `Failed to launch the browser process ... Could not find profile folder`.
- Real iPhone Safari sharpness, glass quality, scroll, interaction and timed thermal behavior
  remain unverified without physical hardware. Headless Chromium and WebKit results do not prove
  real-device thermal behavior.

## Report-only measurements

- `perf-gate bundle --baseline 0.6.0`: raw dist ESM gzip 189,467 to 208,234 bytes;
  consumer three-export esbuild bundle (which inlines dynamic chunks) 187,026 to 202,045 bytes.
- Splitting-aware eager reachability for a `LiquidGlass`-only ESM import: 177,085 bytes in 0.6.0
  to 49,493 bytes in this build, -72.05%. This is the lazy-loading win; perf-gate's single-file
  consumer metric cannot credit dynamic imports.
- No threshold or pass/fail gate was added. All bundle and performance numbers are informational.

## Decision trail

- [Phase 0](decisions/phase-0-baseline.md)
- [Phase 1](decisions/phase-1-plan-core.md)
- [Phase 2](decisions/phase-2-group-filter-pass.md)
- [Phase 3](decisions/phase-3-group-filter-integration.md)
- [Phase 4](decisions/phase-4-blend-pass.md)
- [Phase 5](decisions/phase-5-blend-integration.md)
- [Phase 6](decisions/phase-6-group-transform.md)
- [Phase 7](decisions/phase-7-group-transform-integration.md)
- [Phase 8](decisions/phase-8-lazy-container.md)
- [Phase 9](decisions/phase-9-lazy-scene.md)

## Remaining fallback boundaries

- 3D perspective, preserve-3d and projective transforms.
- Closed Shadow DOM, URL or complex masks, border-image `round` and `space`, custom markers and
  counters, rich inline text, unsupported text decorations.
- Group masks, glass panes, live media, protected controls, shadow boundaries, ambiguous or
  escaping stacking inside compositing groups, scaled or transformed ancestors for group
  transforms, blur or blend combined with group transforms.
- Active editing controls, caret, selection, IME, password values, iframes, object and embed.
- Live media `object-fit: none`/`scale-down` and length `object-position` gaps.

## Release status

No commit, push, publish, deploy or version bump was performed. The package remains `0.6.0`.
`web/public/__review__/` remains untracked and excluded.
