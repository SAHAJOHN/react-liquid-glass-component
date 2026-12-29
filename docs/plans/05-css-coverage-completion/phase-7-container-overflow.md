# Phase 7: Container overflow bounds and region snapshots

[Back to overview](overview.md)

## Goal

Allow bounded painted overflow outside the marked container box and make large container snapshots stay within budget by compiling the needed region.

## Changes

- Add `src/container-bounds.ts` to compute the bounded union of container and descendant paint bounds, including proven shadows, outlines and transforms. Respect overflow hidden or clip, scroll offset, fixed or sticky positioning and the existing budget limits. Return a reason when bounds cannot be proven.
- Update `src/container-snapshot.ts` to compile and render with the expanded origin and scale, pass region information through the existing compiler sampling options, and map snapshot pixels back to the pane sample region. Keep the border-box clip as the fallback for unproven content and preserve invalidation, resize observation and static marker behavior.
- Add `src/__tests__/container-bounds.test.ts`, extend `src/__tests__/container-snapshot.test.ts`, and extend `web/scripts/verify-container-backdrop.mjs` with an overflowing badge and shadow case plus an over-budget negative case.

## Data structures

- `ContainerPaintBounds { rect; source: 'border-box' | 'paint-bounds'; clipped; status: 'ready' | 'unsupported' }`.
- `RegionSnapshotPlan { rect; rasterRatio; budgetStatus: 'ready' | 'unsupported'; reason? }`.

## Verification

Static checks: targeted container tests, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: run the container script in Chromium and WebKit, probe overflow pixels outside the container border box, confirm over-budget cases fall back to the CSS background or frost path without stale pixels, and check that static containers schedule no idle animation frames. Close every agent-browser session and save evidence in the session temp directory.

## Dependencies and owner

Starts wave 2 after phase 0. Its files are disjoint from phase 6. Suggested owners are @frontend-architect-nextjs for bounds and region mapping design and @javascript for container implementation and browser tests.
