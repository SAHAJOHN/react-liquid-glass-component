# Phase 2: Capture seam and route selector

[Back to overview](overview.md)

## Goal

Introduce the production capture seam and route selector while keeping the existing CSS
background painter as the only active backend. Behavior stays unchanged.

## Changes

- Add an internal capture abstraction beside `src/container-backdrop.ts`, or extract it
  into `src/container-capture.ts` if the chosen route needs a separate module. Keep the
  existing painter and its exported parser tests intact.
- Update `src/media-optics.ts` to consume the capture abstraction instead of calling
  `createContainerBackdropPainter` directly. The element source still paints only its
  CSS background in this phase.
- Add route selection tests for simple CSS background containers, complex containers,
  unsupported containers and disposal. Ensure the selector does not call the scene
  compiler yet.
- Add `src/__tests__/container-capture.test.ts` for the seam and lifecycle.

## Data structures

- `ContainerCaptureRoute = 'css-background' | 'snapshot' | 'unsupported'`.
- `ContainerCaptureResult { status: 'ready' | 'loading' | 'unsupported'; revision: number; issues: readonly string[] }`.
- `ContainerCapture { draw(context, region): ContainerCaptureResult; dispose(): void }`.

## Verification

Static checks: `npx vitest run src/__tests__/container-capture.test.ts` and the existing
`src/__tests__/container-backdrop.test.ts`, `npm test`, `npm run typecheck`,
`npm run lint` and `npm run build`.

Runtime checks: run the phase 0 container script on WebKit and Chromium to confirm the
existing simple container behavior, sample output and idle rAF count are unchanged. Try
Firefox and mark it unverified when launch fails. Close every agent-browser session.

## Dependencies and owner

Depends on phase 1. Suggested owners are @typescript for the seam types and @javascript
for the media optics integration and tests. This runs in wave 2 after the route decision.
Shared files are `src/container-backdrop.ts`, `src/container-capture.ts`,
`src/media-optics.ts` and the new test file.
