# Phase 0: proof contract and baseline fixture

[Back to overview](overview.md)

## Goal

Define the exact conditions a projected 3D glass pane must satisfy and build a
deterministic fixture that shows the current native fallback before any
renderer work.

## Changes

- Review the rejected Plan 07 Phase 10 gate and current compiler glass path in
  `src/scene/dom-scene.ts`, `src/scene/use-scene.ts`, `src/scene/renderer.ts`
  and glass shader modules.
- Define the proof contract:
  - refraction source alignment and magnification at interior, edge and corner
    samples,
  - transparent and opaque pane edges with clip and mask coverage,
  - opacity, brightness and backface visibility,
  - nested preserve-3d and containing-block placement,
  - hidden and native overlay controls, pointer hit testing, focus order,
    keyboard activation and accessibility attributes,
  - target memory and per-frame budget.
- Add a lab fixture and deterministic browser fixture that asserts the current
  fallback issue and records screenshot and pixel samples outside the repo.
- Write `decisions/phase-0-proof-contract.md` with pass, reject and fallback
  criteria. No renderer edits in this phase.

## Data structures

- `GlassPaneProjectionProof { alignment; edges; opacity; clips; masks; backface; overlay; focus; a11y; budget; result }`.
- `GlassPaneFixture { name; paneOptions; sceneContent; expectedCurrentIssue; samples }`.

## Verification

Run the lab fixture in Chromium and WebKit, confirm current native fallback and
zero console errors. Confirm existing managed scene and 3D coverage counts are
unchanged.

## Dependencies and owner

Wave 0 after Plans 10 and 12. Owned by `@research` and `@frontend-nextjs`.
