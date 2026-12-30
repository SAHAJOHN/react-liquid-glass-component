# Phase 0: baseline contexts and prototype decision

[Back to overview](overview.md)

## Goal

Measure standalone WebGL context usage and choose the shared renderer boundary
before changing production code.

## Changes

- Inventory standalone WebGL context sources in `src/media-optics.ts`,
  `src/webgl-refraction.ts`, `src/container-backdrop.ts` and lazy
  `src/container-capture.ts` snapshot usage.
- Add a read-only measurement fixture or temporary script outside production
  source that mounts multiple marked image, video, canvas and generic container
  panes and records context count, canvas count, ready latency and failures in
  Chromium, WebKit and Firefox.
- Prototype one shared WebGL canvas feeding per-pane 2D presentation canvases
  in a temporary script or throwaway module and compare pixels against the
  current per-pane renderer.
- Record whether lazy container snapshot captures create extra WebGL contexts
  and whether they need a separate follow-up or fit inside this plan.
- Write `decisions/phase-0-contexts.md` with the chosen context design,
  rejected alternatives and exact scope for Phase 1.
- No production source edits in this phase.

## Data structures

- `StandaloneContextSample { paneCount; imagePanes; videoPanes; canvasPanes; containerPanes; webglContexts; canvases; readyMs; failures }`.
- `SharedOpticsDecision { chosen: 'single-document-context' | 'bounded-pool'; includeContainerSnapshot: boolean; reasons; rejectedReasons }`.

## Verification

Run the temporary measurement fixture in Chromium, WebKit and Firefox at fixed
viewport and DPR. Save raw output outside the repository and close every
browser session. Confirm existing probes and counts are unaffected.

## Dependencies and owner

Wave 0. Owned by `@research` and `@javascript`. Depends on Plan 10 browser
runner and matrix.
