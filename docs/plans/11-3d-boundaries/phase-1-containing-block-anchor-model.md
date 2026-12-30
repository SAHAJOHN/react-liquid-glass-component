# Phase 1: containing-block placement proof model

[Back to overview](overview.md)

## Goal

Extend the pure 3D placement proof so callers can distinguish root placement,
inner fixed anchors and unanchored fixed placement without changing existing
proof results or reason strings.

## Changes

- Keep `proveContainingBlock3D` and its `ContainingBlock3DProof` return shape
  unchanged as a compatibility wrapper.
- Add an additive pure proof helper in `src/scene/containing-block-3d.ts` (or
  a sibling module inside the 3D runtime) that returns a discriminated placement
  model:
  - fixed placement target: root, inner anchor element, or unanchored,
  - the nearest anchor element and chain when inner,
  - absolute placement target and chain,
  - perspective root flag and reason.
- Reuse the existing style readers, cycle limits, 512-node descendant budget
  and fail-closed rules. Never throw on invalid DOM-like input.
- Add tests in `containing-block-3d.test.ts` for:
  - existing root and inner containing-block cases,
  - inner anchor chains with multiple transforms,
  - unreadable styles and cycles,
  - node budget,
  - unchanged legacy return values.
- Keep the 3D proof inside the lazy `scene-3d-runtime` chunk. No 2D compiler
  import of the new helper.

## Data structures

- `ContainingBlockPlacement { fixed: PlacementTarget; absolute: PlacementTarget; perspectiveRoot: boolean; reason?: string }`.
- `PlacementTarget { kind: 'root'; anchor: Element } | { kind: 'inner'; anchor: Element; chain: readonly Element[] } | { kind: 'unanchored' } | { kind: 'invalid'; reason: string }`.

## Verification

Run targeted `containing-block-3d` tests, `npm run typecheck`, `npm run lint`,
`npm run build`, `node scripts/check-dist.mjs` and the 3D coverage probe in
Chromium and WebKit. Confirm the lazy 3D chunk still owns the proof and the 2D
reachable chunk set does not gain 3D modules.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@typescript` and `@javascript`. Shared
`containing-block-3d.ts` has one integrator.
