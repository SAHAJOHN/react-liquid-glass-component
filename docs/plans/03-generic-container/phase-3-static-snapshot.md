# Phase 3: Static DOM snapshot backend

[Back to overview](overview.md)

## Goal

Implement the route chosen in phase 1 for static DOM content inside a marked generic
container on WebKit and Firefox. Simple CSS background containers keep the CSS painter
fast path.

## Changes

- Add the chosen snapshot module, for example `src/container-snapshot.ts`, that compiles
  only the marked container subtree with the existing scene compiler and produces a
  bounded sample canvas for the pane region plus its optical apron.
- Connect the capture seam so a complex container uses the snapshot route, while a
  simple container with no meaningful DOM content still uses the CSS background painter.
  Keep the compiler issue list available to the fallback logic in phase 4.
- Clip and size the snapshot to the region required by media optics. Do not create a
  full-page or full-container bitmap when the glass covers a small area.
- Add tests for text, nested layout, images or SVG, borders, shadows, pseudo-elements,
  layered linear gradients, rounded corners and clipping. Confirm unsupported content
  reports an issue instead of producing a partial sample.
- Add `src/__tests__/container-snapshot.test.ts` and update the existing media optics test
  where the element source now accepts the snapshot route.

## Data structures

- `ContainerSnapshotOptions { element; region; pixelRatio; budget }` finalized from the
  phase 1 decision.
- `ContainerSnapshot { canvas: HTMLCanvasElement; revision: number; issues: readonly string[]; media: readonly (HTMLVideoElement | HTMLCanvasElement)[]; liveGeometry: boolean }`.
- `ContainerSnapshotCompiler { compile(region): ContainerSnapshot; dispose(): void }`.

## Verification

Static checks: run the targeted container snapshot and media optics tests, `npm test`,
`npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: use the phase 0 complex container fixture on Playwright WebKit. Confirm
the pane uses the media and WebGL classes and the sample changes when child text, image,
border or background changes. Confirm Chromium still uses the SVG path. Save screenshots
in the session temp directory. Try Firefox and mark it unverified when launch fails.
Close every agent-browser session.

## Dependencies and owner

Depends on phase 2. Suggested owners are @javascript for the snapshot adapter and
@typescript for the compiler boundary and tests. This runs in wave 3. Shared files are
`src/container-snapshot.ts`, `src/container-capture.ts`, `src/media-optics.ts` and the
new test file.
