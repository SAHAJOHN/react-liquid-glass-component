# Phase 3 container optics and static contract

Date: 2026-12-28

## Implementation

- `src/container-backdrop.ts` parses and paints supported container CSS backgrounds into the
  media optics sample canvas. It validates layers before painting so unsupported content falls
  back cleanly.
- `src/media-optics.ts` accepts `kind: 'element'`, creates the painter, observes container style
  and class attributes and disposes the painter with the renderer.
- `isStaticCanvas` uses `closest('[data-liquid-glass-static]')`. For standalone canvases the
  observer watches the canvas and its ancestor chain for marker changes, so toggling an ancestor
  marker resamples once or stops the loop.
- `LiquidGlass.tsx` now selects `media-optics` for a marked generic container on engines without
  SVG URL backdrop support.
- The lab page adds `?case=container` with gradient and solid variants and a toggle button.
- Existing image, video and canvas optics behavior is unchanged.

## Verification

- `container-backdrop.test.ts`: 7 parser and painter tests.
- `media-optics.test.tsx`: marked container renders through WebGL, unsupported radial gradient
  falls back without rendering.
- `media-optics-live.test.tsx`: ancestor static marker stops the canvas loop, removing the
  marker resumes sampling, adding it stops again.
- `LiquidGlass.test.tsx`: marked generic container selects media optics and renders.
- Full suite: 148 files, 1665 tests pass.
- Typecheck, lint, build and dist contract pass.
- WebKit runtime evidence recorded in phase 2. Chromium keeps SVG. Firefox runtime launch remained
  unavailable, so Firefox container rendering is unverified at runtime while detection and
  extraction code are unit tested.
