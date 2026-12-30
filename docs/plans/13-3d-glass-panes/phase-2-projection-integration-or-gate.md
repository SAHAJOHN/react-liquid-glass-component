# Phase 2: gate decision and projection integration or reject

[Back to overview](overview.md)

## Goal

Record a clear pass or reject decision from Phase 1. Only a pass proceeds to
production integration.

## Changes

- Write `decisions/phase-1-gate.md` with measured Chromium and WebKit evidence,
  proof rows, budget numbers and the explicit pass or reject decision.
- If rejected:
  - keep the current native fallback issue unchanged,
  - keep the lab fixture documented as visual fallback review,
  - add any small regression tests that protect the documented boundary,
  - skip Phase 3 source integration.
- If passed:
  - integrate pane projection in `LiquidGlassScene.tsx`, `use-scene.ts`,
    `renderer.ts`, scene types and the lazy 3D runtime boundary as needed.
  - Keep native DOM pane elements, overlay controls, event handling and
    accessibility semantics in place.
  - Add bounded offscreen target lifecycle, context loss recovery, resize and
    disposal handling.
  - Preserve the exact fallback issue for any unsupported pane paint, clip,
    mask, opacity combination or over-budget target.
- Add tests for pass and fallback cases, including unmount and dispose before
  async setup completes.

## Data structures

- `GlassPaneGateDecision { decision: 'pass' | 'reject'; evidence; fallbackIssue; supportedSubset? }`.
- Reuse `PaneProjectionPlan` and `SceneProjectedGlass` when passed.

## Verification

If passed, run targeted tests, full Vitest, typecheck, lint, build, dist
contract, web lint/build and Chromium/WebKit 3D coverage and managed scene
probes. If rejected, keep all existing checks green and record the decision.

## Dependencies and owner

Wave 2 after Phase 1. Owned by `@javascript` and `@typescript`. Gate decision
review by `@frontend-architect-nextjs` and `@codereview`.
