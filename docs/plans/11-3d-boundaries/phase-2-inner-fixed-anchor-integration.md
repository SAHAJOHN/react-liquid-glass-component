# Phase 2: inner fixed containing-block integration

[Back to overview](overview.md)

## Goal

Render projected patches with fixed descendants anchored to a proven inner
containing block while keeping every unproven anchor on the native fallback.

## Changes

- In `src/scene/dom-scene.ts`, use the Phase 1 placement model for the
  projected patch capture proof.
- Accept an inner fixed anchor only when:
  - the anchor is an ancestor inside the 3D root,
  - the anchor's own containing-block style is in the supported 2D/axis-scale
    geometry model (decide exact subset in Phase 0),
  - the anchor chain reaches the 3D root within the node budget,
  - the neutral capture already places the anchor and descendant rectangles in
    root coordinates without an unsupported transform.
- Keep `fixedContaining` propagation but do not silently rewrite `space` for
  unproven inner anchors.
- Add focused compiler tests for positive and negative inner anchors and a
  deterministic pixel fixture in the browser probe or lab fixture.
- Preserve the existing issue string for negative cases and add no new partial
  item on failure.

## Data structures

- `InnerFixedAnchorCapture { anchor: Element; chain: readonly Element[]; geometry: Geometry; proven: boolean }`.
- Reuse `Geometry.fixedContaining` and existing `IsolatedRootOptions` unless a
  new narrow option is needed.

## Verification

Run targeted compiler tests, full Vitest, typecheck, lint, build, dist contract
and Chromium/WebKit 3D coverage plus the new inner-anchor fixture. Confirm
existing fixed descendant in 3D group and fixed leaf under perspective root
cases still match.

## Dependencies and owner

Wave 2 after Phase 1. Owned by `@javascript` and `@typescript`. Shared
`dom-scene.ts` stays serialized through one integrator.
