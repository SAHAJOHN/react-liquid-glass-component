# Phase 5: Live invalidation and static marker

[Back to overview](overview.md)

## Goal

Keep container snapshots fresh for supported DOM and media changes while keeping static
containers event-driven and idle-free.

## Changes

- Extend the snapshot route with invalidation from subtree mutations, style and class
  changes, size changes, image load or error, font loading, document visibility,
  intersection, window scroll and resize. Coalesce invalidations into one rAF refresh
  and skip work while hidden or offscreen.
- Use compiler-reported media to drive live video and canvas updates. Follow the existing
  media optics rules for paused or ended video, hidden documents, offscreen panes and
  static opt-out. Reuse animation relevance rules when active child animations require
  refresh.
- Extend `data-liquid-glass-static` semantics to a marked generic container and its
  ancestor chain when it contains live media or animations. Static containers paint once
  per event and schedule no frame loop. Toggle changes resume or stop sampling.
- Add tests for mutation coalescing, child insertion and removal, text changes, style
  and class changes, image and font load, live video or canvas loops, static marker
  toggling, hidden and offscreen pause rules and full cleanup on unmount.
- Extend `src/__tests__/container-snapshot.test.ts` and
  `src/__tests__/media-optics-live.test.tsx`.

## Data structures

- `ContainerSnapshotWatch { mutations: MutationObserver; resizeTargets: readonly Element[]; media: readonly (HTMLVideoElement | HTMLCanvasElement)[]; animations: boolean }`.
- `ContainerSnapshotInvalidation { dirty: boolean; live: boolean; reason: string }`.

## Verification

Static checks: run targeted snapshot, container capture and live media tests, `npm test`,
`npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: use the phase 0 fixture in Playwright WebKit. Change child text, insert
and remove a child, change a style and class attribute, load or replace an image, play
and pause a child video or canvas, toggle the static marker, hide the document and move
the pane offscreen. Verify the optics sample follows each valid change, live loops stop
when they should, and the static container records zero rAF requests over at least 1.5
seconds after settling. Check no console errors. Save screenshots in the session temp
directory. Close every agent-browser session.

## Dependencies and owner

Depends on phase 4. Suggested owners are @javascript for observers, loops and invalidation
and @typescript for the watch and invalidation shapes. This runs in wave 5. Shared files
are `src/container-snapshot.ts`, `src/container-capture.ts`, `src/media-optics.ts` and the
targeted test files.
