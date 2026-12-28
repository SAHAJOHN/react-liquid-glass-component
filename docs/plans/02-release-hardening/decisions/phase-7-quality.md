# Phase 7 verification scripts and lint debt

Date: 2026-12-28

## Root causes and fixes

- `web/scripts/verify-managed-scene.mjs`: failed `Translation and opacity reuse cached text
  bitmaps`. Root cause: group opacity now composites the paints into one baked opacity sprite
  through `src/scene/opacity-group.ts`; the old assertion rejected every new sprite. The script
  now checks translation alone reuses cached text bitmaps, group opacity creates one opacity
  0.5 sprite, and a repeated compile reuses that composed bitmap. The existing opacity and
  legacy optics assertions stay. 82 assertions pass.
- `web/scripts/verify-viewport-assets.mjs`: failed reading `child.clip.rect` because the scene
  clip stack now emits `clips[]` entries with owners. The script now inspects `clips` with legacy
  `clip` fallback. 95 assertions pass.
- `web/scripts/verify-responsive-pages.mjs`: stale expectations from before the compact bottom
  tab bar and hidden top navbar below 700px, and from before the decorative background snake
  canvas. It now asserts compact bottom tab visibility and selected route, desktop navbar outer
  gap and active link behavior, allows only the managed scene canvas and decorative snake canvas,
  checks bottom tab click selection, keeps four native ScrollEdge modes and route cleanup, and
  only requires the navbar top clip gap when the navbar is visible. All 33 route/viewport
  combinations and interactions pass.
- Web lint warnings: removed unused `keyframes` import in `animated-background.tsx`, moved the
  spring `onValue` and `refOnly` callbacks into refs in `canvas-showcase.tsx` so the effect
  dependency list is honest, and added a reasoned `no-img-element` suppression for the lab SVG
  data URL fixture. Web lint now reports 0 warnings.
- Added `?case=container` to the lab page with gradient and solid toggles.

## Script results

`verify-glass-edges`, `verify-glass-interior`, `verify-glass-thickness`, `verify-ios-lens`,
`verify-managed-scene`, `verify-scene-shadow`, `verify-showcase-renderer`, `verify-viewport-assets`
and `verify-responsive-pages` pass. `verify-studio-renderer` requires a clean reference checkout
argument or `LIQUID_GLASS_REFERENCE`; without it the script exits before running assertions. This
is an environment prerequisite, not a failed assertion.
