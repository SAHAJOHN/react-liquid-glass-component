# Phase 6: Fast path integration coverage

[Back to overview](overview.md)

## Goal

Prove the fast pane and fast clip paths against the real scene controller boundaries and document where they fall back.

## Changes

- Add integration tests around `LiquidGlassScene` with mocked or real compiler and renderer boundaries:
  - inline style changes inside `data-liquid-glass-fast-pane` and `data-liquid-glass-fast-clip` do not trigger a scene compile;
  - aria/state changes outside the ignored style set still compile once;
  - `scene.refresh` patches the lens glass item and the tint clip rectangle in one scene update;
  - fast clip radius and rectangle update as the tint window moves and lifts;
  - missing owner, unsupported scene presentation or missing fast marker falls back to the normal dirty compile path.
- Test `patchFastClipScene` with multiple fast clip owners and nested opacity groups. Keep existing fast pane tests.
- Evaluate `presentation="glass-only"`, layered and scroll-certified scenes. If support is not safe, keep the fallback and assert it explicitly rather than leaving silent behavior. If a small safe extension is possible, land it with focused tests and a note in `docs/plans/02-release-hardening/decisions/phase-6-fastpath.md`.
- Do not change visual behavior of the controls.

## Data structures

- `FastPathCoverage` records which scene presentations support fast pane, fast clip and fallback.

## Verification

Static: targeted fast pane, fast clip and controls tests, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.

Runtime: drag the segmented control and bottom tab in the demo at 1920x1200 and 390x844 DPR 3. Confirm scene frame events, scene generations stay at 2 to 3 for the drag, tint window follows the lens, scene remains ready and console is clean. Close every agent-browser session.

## Dependencies and owner

Depends on phase 0. Suggested owner: @typescript with @javascript. Runs in wave 1. Phase 5 has a soft dependency on this ending first for shared scene files.
