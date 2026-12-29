# Phase 0 baseline and container fixture

Date: 2026-12-29

## Baseline

The `0.5.0` release and the published tarball route every marked generic container through
`createContainerBackdropPainter` in `src/container-backdrop.ts`. That painter paints only the
container's own solid color, `linear-gradient(...)` layers and `url(...)` images. It does not
compile or paint descendants, borders, shadows, pseudo-elements, radial or conic gradients,
live video or child canvases. Unsupported backgrounds keep CSS frost and rim.

The existing release evidence is in
`docs/plans/02-release-hardening/decisions/phase-2-container.md` and the published
`react-liquid-glass-component@0.5.0` tarball. No separate pre-change pixel screenshot was kept
for this pass; the baseline statement comes from the released source and tests.

## Fixture and script added

- `web/app/lab/page.tsx` `?case=container` now has a deterministic card with gradient background,
  border, badge text, color-changing swatch with shadow, inline SVG icon, unrotated pseudo-element
  and an optional live child canvas.
- `web/scripts/verify-container-backdrop.mjs` bundles `createContainerCapture` and checks route
  selection, child pixels, mutation refresh, shared panes, simple CSS fast path, unsupported
  fallback, oversized budget fallback, live child canvas sampling and static marker freeze/resume.
- Initial run after the implementation passed 25 checks in headless Chromium via agent-browser.

## Baseline package state

- Library version: `0.5.0`, zero runtime dependencies, 17 files in the published tarball.
- Consumer core gzip baseline measured by the phase 8 bundle command: 147,476 bytes.
- Raw dist ESM gzip baseline: 149,724 bytes.
- Demo pin remains `0.5.0`; web build uses a locally synced `dist/` for validation only.
