# Phase 4: Destination snapshot blend pass

[Back to overview](overview.md)

## Goal

Provide a bounded fullscreen blend pass that composites a group texture over a
destination snapshot for every supported CSS `mix-blend-mode` value.

## Changes

- Add `src/scene/group-blend-pass.ts` with WebGL programs that sample the group texture
  and a destination snapshot texture, unpremultiply and apply all sixteen CSS blend
  modes with alpha-correct output, then apply clip, mask and opacity coverage.
- Support copying the destination rectangle from the parent framebuffer into a bound
  texture with the same bounds checks used by nested clip groups. Reject non-finite
  geometry, unsupported modes, empty textures or over-budget scratch targets before any
  draw or framebuffer copy.
- Keep normal mode on the existing source-over path when no blend pass is needed.
- Add tests for mode mapping, uniform and texture binding, destination copy, alpha
  math, clip coverage and invalid input rejection. Run a throwaway Chromium and
  Playwright WebKit capability probe for separable and non-separable modes before the
  integration phase.
- Record the prototype evidence and keep or reject decision in
  `docs/plans/06-group-compositing/decisions/phase-4-blend-pass.md`.

## Data structures

- `GroupBlendPassInput { groupTexture; destinationTexture; destinationRect; groupRect; mode; opacity; clips; mask; ... }`.
- `GroupBlendPass { render(input): boolean; dispose(): void }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: run temporary probes for multiply, screen, difference, hue and alpha
coverage over a split backdrop in Chromium and Playwright WebKit. Save raw output in
the session temp directory and close every agent-browser session.

## Dependencies and owner

Starts wave 1 after phase 0. This helper owns only the new pass file and its tests, so
it can run in parallel with other helper phases. Suggested owners are
@frontend-architect-nextjs for the shader math review and @javascript for
implementation and probes.
