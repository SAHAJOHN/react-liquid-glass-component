# Phase 1: Capture route prototypes and decision

[Back to overview](overview.md)

## Goal

Choose the production capture route with evidence from throwaway prototypes against the
phase 0 fixture. No production capture code is merged in this phase.

## Changes

- Prototype A in a throwaway worktree: compile the marked container subtree with
  `createSceneCompiler` and render a bounded sample through the existing scene renderer
  path or an offscreen canvas adapter, then feed the sample into the current media
  optics renderer.
- Prototype B in a throwaway worktree: compile the same subtree with
  `createSceneCompiler` and rasterize supported scene items with a bounded 2D compositor
  into the media optics sample canvas.
- Prototype C in a throwaway worktree: mirror the marked container DOM under a clipped
  filtered layer to compare browser behavior, accessibility and scroll synchronization.
  This is a comparator, not a default candidate.
- Measure compile time, sample raster time, WebGL context count, memory, bundle impact
  estimate, mutation refresh behavior and fallback behavior on WebKit and Chromium, with
  Firefox when available. Test at least text, nested boxes, image or SVG, border, shadow,
  pseudo-element, layered gradient and an animated child canvas or video.
- Remove all prototype code before the phase ends. Write the selected route, rejected
  routes, measured risks and required budgets to
  `docs/plans/03-generic-container/decisions/phase-1-route.md`.

## Data structures

- Candidate `ContainerCaptureBackend` sketch with `draw(region)` and `dispose()`.
- Candidate `ContainerSnapshotResult { canvas; revision; issues; liveMedia; liveGeometry }`
  finalized only after the chosen route is recorded.
- Measurement record per prototype and engine.

## Verification

Static checks: run targeted tests only if a prototype helper has tests. Run
`npm run typecheck` if any helper is kept in a worktree. Confirm no production source
diff remains after the decision.

Runtime checks: exercise the phase 0 lab fixture in each prototype on Playwright WebKit
and Chromium at mobile and desktop viewports. Record sample changes, console errors,
context limits and fallback behavior. Try Firefox and mark it unverified when launch
fails. Save screenshots and measurements under the session temp directory. Close every
agent-browser session.

## Dependencies and owner

Depends on phase 0. Suggested lead is @frontend-architect-nextjs for the route decision.
@javascript owns prototype A and B implementation. @research checks WebGL context limits,
SVG filter and foreignObject behavior and browser constraints. This runs in wave 1 in
separate worktrees with at most four active worktrees.
