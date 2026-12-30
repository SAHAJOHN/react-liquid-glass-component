# Phase 2: Group filter pass and filtered-group data shape

[Back to overview](overview.md)

## Goal

Prepare the offscreen color filter pass and the filtered-group data shape so
color-only and blur-plus-color groups can be rendered without changing compiler
behavior yet.

## Changes

- Add `src/scene/group-filter-pass.ts` with a bounded WebGL 1 fullscreen pass that
  unpremultiplies the group target, applies ordered color operations, clamps, and
  remultiplies. Match the operation order and bounds already proven for backdrop chains
  in `src/scene/backdrop-filter.ts` and `src/scene/backdrop-pass.ts`.
- Extend `src/scene/types.ts` so `SceneFilteredGroup` carries optional ordered
  `filterOps`, and allow `sigma: 0` when a color pass is present. Preserve all existing
  blur group fields and semantics.
- Extend `src/scene/filtered-group-plan.ts` to accept color-only groups, reject invalid
  or over-limit operations, calculate source bounds without blur halo when sigma is
  zero, and keep the existing blur halo and target budget behavior.
- Add tests for pass source/uniforms, unpremultiply and clamp behavior, invalid op
  rejection before allocation, zero-sigma planning, blur plus color planning and
  capacity retry. Add a throwaway Chromium semi-transparent edge probe outside the
  repository.

## Data structures

- `GroupFilterPass { render(input): boolean; dispose(): void }`.
- `SceneFilteredGroup` gains optional `filterOps: readonly BackdropOperation[]` and
  permits `sigma: 0` with non-empty operations.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: run the temporary Chromium pixel probe on solid and semi-transparent
group edges. WebKit behavior stays covered by the same shader semantics and is
confirmed after phase 3 integration. Save artifacts in the session temp directory.

## Dependencies and owner

Starts wave 1 after phase 0. `types.ts` and `filtered-group-plan.ts` are shared with
later integration phases, so no other wave 1 phase edits them. Suggested owner is
@javascript for shader and plan implementation and tests.
