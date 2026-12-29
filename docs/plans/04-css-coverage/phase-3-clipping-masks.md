# Phase 3: Clipping and masks

[Back to overview](overview.md)

## Goal

Support safe basic clip-path shapes, legacy CSS clip rectangles and simple bounded masks without
weakening the existing rounded clip stack.

## Changes

- Prototype and decide the mask representation before production merge. Evaluate adding a clip
  shape descriptor versus a bounded alpha bitmap to scene items. Record the decision in
  `docs/plans/04-css-coverage/decisions/phase-3-masks.md` and keep only the chosen path.
- Support `clip-path` basic shapes such as inset, circle, ellipse and proven simple polygons,
  legacy `clip: rect(...)` and simple linear or radial gradient mask layers with supported mask
  size, position, repeat and composite. Reject complex paths, URL references and conflicting mask
  layers with compiler issues.
- Extend `src/scene/types.ts`, renderer clip/mask handling and `src/scene/dom-scene.ts` issue
  checks in a bounded way. Keep `MAX_SCENE_CLIPS` enforcement and reject unsafe combinations.
- Add synthetic renderer tests and compiler integration tests, positive and negative coverage
  fixtures, and bundle measurement.

## Data structures

- `SceneClipShape { kind: 'rounded-rect' | 'inset' | 'circle' | 'ellipse' | 'polygon'; ... }`
- `SceneMaskPlan { status; bitmap?: HTMLCanvasElement; rect?: SceneRect; space; composite; }`
- Extend `SceneClip` and scene paint base with a bounded shape or mask reference while preserving
  existing rounded clip fields.

## Verification

Static checks: targeted clip/mask, renderer and compiler tests, `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: render basic clip-path, CSS clip and gradient mask cases in Chromium and
Playwright WebKit with pixel probes at inside and outside points. Verify unsupported mask syntax
reports compiler issues and keeps native fallback. Confirm existing rounded clip, backdrop filter
and scene shadow scripts still pass. Save evidence outside the repository and close every
agent-browser session.

## Dependencies and owner

Depends on phase 0. Suggested lead is @frontend-architect-nextjs for the mask representation
decision, with @javascript and @typescript implementing the chosen path. Starts wave 2 after the
worktree helper phases. Shared files are `types.ts`, `renderer.ts`, `dom-scene.ts` and the new
mask/clip module.
