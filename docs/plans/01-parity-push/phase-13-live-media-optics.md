# Phase 13: Live media optics for video and canvas

[Back to overview](overview.md)

## Goal

Marked video and canvas backdrops render live refraction on every supported browser and stop sampling when nothing moves.

## Changes

- `src/media-optics.ts`: extend the source abstraction to video and canvas. Drive video updates from `requestVideoFrameCallback` with a fallback, canvas updates from rAF only while the canvas is live, and stop when `document.hidden`, the video is paused or ended, or the pane is offscreen. Resume on play, visibility and intersection changes. Reuse or retire the fixed-viewport special cases in `src/video-backdrop.ts` and `src/canvas-backdrop.ts`; do not leave two competing paths.
- `src/LiquidGlass.tsx`: select live media mode from the phase 11 resolver.
- `src/__tests__/media-optics-live.test.tsx` (new).

## Data structures

- `LiveMediaSource { kind: 'video' | 'canvas'; element: HTMLVideoElement | HTMLCanvasElement; revision: number; isLive(): boolean }`
- Pause rules documented on the hook: paused or ended video, hidden document, offscreen pane.

## Verification

Static: `npx vitest run src/__tests__/media-optics-live.test.tsx`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.

Test groups (five): video frame callback drives renders only while playing; pause stops requests; hidden document stops and restores on visibility; canvas redraw is sampled; cleanup cancels callbacks and observers.

Runtime: lab page with a marked video and a marked animated canvas behind standalone glass. Exercise play, pause and tab hide. Measure that no rAF or capture timers run while paused. Capture Chrome screenshots; use WebKit if available or mark unverified. Close agent-browser after use.

## Dependencies and owner

Depends on phase 12. Suggested owner: @javascript. Runs in wave 3.
