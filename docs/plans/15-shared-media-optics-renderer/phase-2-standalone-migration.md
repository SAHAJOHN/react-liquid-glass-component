# Phase 2: standalone pane migration and lab fixture

[Back to overview](overview.md)

## Goal

Move standalone `useMediaOptics` rendering onto the shared coordinator while
preserving each pane's DOM, classes, fallback and pixels.

## Changes

- Update `src/media-optics.ts`, `src/webgl-refraction.ts` and
  `src/LiquidGlass.tsx` so each standalone media-optics pane acquires a shared
  renderer registration instead of creating its own WebGL context.
- Keep each pane's output canvas as a per-pane 2D presentation surface drawn
  from the shared WebGL renderer output at the registered region and DPR.
  Preserve canvas sizing, `aria-hidden`, CSS classes and glass layout.
- Keep the synchronous CSS background painter, CSS frost and rim fallback and
  lazy container capture behavior intact. If the shared renderer is pending or
  fails, the pane keeps its existing fallback pixels.
- Preserve Chromium SVG-filter path behavior; no shared renderer is acquired on
  panes using the SVG path.
- Add a lab fixture with multiple standalone marked panes and containers,
  including live video/canvas and static cases, to visualize one shared
  document renderer.
- Add integration tests for one pane, many panes, SSR first render, unmount and
  fallback while pending.

## Data structures

- Reuse `BackdropSource`, `MediaOpticsOptions` and `ContainerBackdropPainter`.
- `SharedPaneOutput { canvas; context2d; region; pixelRatio; revision }`.

## Verification

Run targeted media optics and LiquidGlass tests, full root checks and the new
lab fixture in Chromium, WebKit and Firefox with zero console errors. Confirm
pixels at fixed regions match the pre-change fixture and existing probe counts
are unchanged.

## Dependencies and owner

Wave 2 after Phase 1. Owned by `@frontend-nextjs` and `@javascript`.
