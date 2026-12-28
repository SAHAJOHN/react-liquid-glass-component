# Phase 3: Standalone container optics v1 and static contract

[Back to overview](overview.md)

## Goal

Implement the container backdrop scope chosen in phase 2 and make the static canvas container contract consistent for standalone marked canvases as well as scene canvases.

## Changes

- Implement the chosen standalone container path from `docs/plans/02-release-hardening/decisions/phase-2-container.md` in `src/backdrop-target.ts`, `src/media-optics.ts`, `src/LiquidGlass.tsx` and related CSS or tests. Keep existing `img`, `video` and `canvas` behavior unchanged.
- If the decision is scene delegation only, add no new capture code. Add explicit mode and fallback tests and document the contract for phase 8.
- Extend standalone `data-liquid-glass-static` support for a marked canvas to inherit from an ancestor container inside the same document, matching the scene contract added in phase 0. Observe attribute changes on the canvas or its marked ancestor so toggling the marker resamples or stops the loop. Keep hidden-document and offscreen pause rules.
- Add a lab case in `web/app/lab/page.tsx` for the chosen container behavior if it is a visual feature. Do not conflict with other phases by editing this file outside wave 2.
- Add JSDoc for the public attribute contract and record implementation evidence in `docs/plans/02-release-hardening/decisions/phase-3-container.md`.

## Data structures

- Extend `BackdropSource` handling for the chosen container mode without changing existing image, video and canvas variants.
- `StaticCanvasOptIn` resolves from `canvas.closest('[data-liquid-glass-static]')` within the document.
- Container optics state records source element, revision, region and pause reason.

## Verification

Static: new container optics tests, updated `media-optics` and `scene-static-media` tests, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-dist.mjs`.

Test groups: chosen container mode renders through WebGL; unsupported container content falls back cleanly; resize and visibility refresh; unmount disposes renderer and observers; ancestor static marker toggles sampling for standalone canvas.

Runtime: exercise the lab container case in Chromium, WebKit and Firefox where available. Capture screenshots before and after visibility, resize and marker toggles. Confirm no capture timers remain when static and no console errors. Close every browser session. Full docs land in phase 8.

## Dependencies and owner

Depends on phases 1 and 2. Suggested owner: @javascript with @typescript for public types. Runs in wave 2.
