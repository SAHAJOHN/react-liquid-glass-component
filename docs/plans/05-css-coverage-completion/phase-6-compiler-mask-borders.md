# Phase 6: Compiler integration for masks, clipping and borders

[Back to overview](overview.md)

## Goal

Wire the phase 1 and phase 2 helpers into the scene compiler and remove fallback issues only for proven plans.

## Changes

- Update `src/scene/dom-scene.ts` to consume `MaskLayerPlan`, `ClipPathPlan`, `BorderImagePlan` and `MarkerPaintPlan` for supported elements. Resolve border image sources through the existing asset cache. Remove the matching compiler issues only when the plan is ready and all geometry, transform and clip proofs hold.
- Update `src/scene/subtree-mask.ts` and `src/scene/backdrop-mask.ts` to delegate to the shared mask layer painter while preserving the existing two-layer orthogonal linear intersect contract and property safeguards.
- Preserve fallback for URL masks, unsupported mask modes or composites, complex path syntax, unsupported border repeat syntax and unsupported marker styles. Never keep a partial paint after a plan fails.
- Flip the phase 0 coverage cases for masks, clipping, borders and markers to supported expectations and add negative cases. Update `src/__tests__/scene-clip-shapes.test.ts` and add compiler integration tests.

## Data structures

- Reuse `MaskLayerPlan`, `ClipPathPlan`, `BorderImagePlan` and `MarkerPaintPlan` from phases 1 and 2.
- `CoverageIssueDecision { supported: boolean; issues: readonly string[] }` local to compiler integration tests if needed.

## Verification

Static checks: targeted compiler and helper tests, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: run `cd web && node scripts/verify-css-coverage.mjs` in Chromium and Playwright WebKit for the new positive and negative cases. Probe inside and outside pixels for a layered mask and a path clip, and check fallback classes for unsupported syntax. Close every agent-browser session and save evidence in the session temp directory.

## Dependencies and owner

Starts wave 2 after phases 0, 1 and 2. It edits shared compiler files, so it runs alongside phase 7 only because phase 7 owns container files. Suggested owners are @typescript for plan unions and compiler typing and @javascript for integration and browser tests.
