# Phase 4: Budgets and fallback order

[Back to overview](overview.md)

## Goal

Bound snapshot work and make unsupported or oversized containers fall back safely
without stale pixels or broken glass classes.

## Changes

- Add measured budgets for container bounds, pixel count and node count to the snapshot
  route. Choose limits from phase 1 measurements and record the chosen values and the
  fallback case in the phase decision note.
- Implement the fallback order in the capture seam: compiled snapshot when safe, CSS
  background painter when the container's own background is supported, then CSS frost
  and rim when neither route can paint.
- Clear previous sample pixels, reset revision state and remove the WebGL class when a
  route becomes unsupported. A later valid mutation or resize may recover.
- Keep simple CSS backgrounds on the painter without invoking the compiler. Add a test
  spy that proves the compiler is not called for the simple route.
- Add tests for oversized container, too many nodes, unsupported CSS, image CORS or load
  error, compiler issue reporting and fallback recovery. Update
  `src/__tests__/container-capture.test.ts` and `src/__tests__/container-snapshot.test.ts`.

## Data structures

- `ContainerCaptureBudget { maxWidth; maxHeight; maxPixels; maxNodes }`.
- `ContainerFallbackReason = 'oversized' | 'node-budget' | 'compiler-issue' | 'media-error' | 'unsupported'`.
- `ContainerCaptureSelection { route; reason?: ContainerFallbackReason }`.

## Verification

Static checks: run targeted capture, snapshot and media optics tests, `npm test`,
`npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: exercise the phase 0 fixture in Playwright WebKit. Toggle a supported
complex container to an unsupported state, an oversized fixture and an image error.
Confirm the route changes, the visible class state matches the fallback, stale optical
canvas output is cleared and no console errors appear. Confirm Chromium keeps SVG.
Close every agent-browser session.

## Dependencies and owner

Depends on phase 3. Suggested owners are @javascript for budgets and fallback logic and
@typescript for reason and selection types. This runs in wave 4. Shared files are
`src/container-capture.ts`, `src/container-snapshot.ts`, `src/media-optics.ts` and
targeted tests.
