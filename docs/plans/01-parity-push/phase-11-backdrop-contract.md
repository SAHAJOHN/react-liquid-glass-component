# Phase 11: Backdrop marker contract

[Back to overview](overview.md)

## Goal

Define the public way standalone liquid glass finds the element it should refract, generalizing the existing fixed-viewport markers.

## Changes

- `src/backdrop-target.ts` (new): backdrop source types and resolver.
  - `resolveBackdropSource(glass: HTMLElement): BackdropSource | null` considers elements matching `[data-liquid-glass-backdrop]`, keeps compatibility with the existing `data-liquid-glass-backdrop="canvas"` and `"video"` values (`src/canvas-backdrop.ts`, `src/video-backdrop.ts`), and picks a marked element whose painted box contains the glass center and sits behind the glass. Otherwise returns null.
  - `classifyBackdrop(element: HTMLElement): BackdropSource | null` maps an element to an image, video, canvas or generic element source.
- `src/__tests__/backdrop-target.test.ts` (new).

## Data structures

- `BackdropSource = { kind: 'image'; element: HTMLImageElement } | { kind: 'video'; element: HTMLVideoElement } | { kind: 'canvas'; element: HTMLCanvasElement } | { kind: 'element'; element: HTMLElement }`
- Attribute contract documented in JSDoc: put `data-liquid-glass-backdrop` on an `img`, `video` or `canvas` element, or on a container whose plain background should be bendable by the upcoming media or element path.

## Verification

Static: `npx vitest run src/__tests__/backdrop-target.test.ts`, `npm run typecheck`, `npm run lint`.

Test groups (five): classify image, video and canvas elements; pick the marked element whose box contains the glass center; ignore marked elements that do not overlap; deterministic choice when several overlap; legacy `="canvas"` and `="video"` markers still resolve.

Runtime proof lands in phases 12 and 13.

## Dependencies and owner

None. Suggested owner: @typescript. Runs in parallel in wave 1. Blocks phases 12 and 13.
