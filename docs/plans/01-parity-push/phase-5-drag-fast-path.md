# Phase 5: Scene drag fast path decision

[Back to overview](overview.md)

## Goal

Decide and prove how the packaged controls apply per-frame pill and lift values inside `LiquidGlassScene` without paying a full DOM compile per frame.

## Context

- Demo pill motion is React-state driven (`web/components/showcase/canvas-showcase.tsx:884-895,1114-1137`; `web/components/navbar.tsx:414-420,607-635`).
- Scene pane register and update both mark the scene dirty (`src/LiquidGlassScene.tsx:70-85`), and the scene MutationObserver marks dirty on DOM style writes (`src/scene/use-scene.ts:1320-1352`). `AGENT-GUIDE.md:71-89` records the earlier recompile storms.
- Phase 0 baseline holds the current drag numbers.

## Changes

- Prototype two or three candidate paths on a throwaway branch or local page, not merged into `src`:
  - A: keep React state driving pill and lift (status quo).
  - B: imperative DOM or CSS custom-property writes with scene-aware invalidation.
  - C: a scene fast path for pane option and rectangle updates that skips DOM recompilation, or a dedicated overlay for the moving lens.
- Record measurements and a decision in `docs/plans/01-parity-push/decisions.md`, with numbers per candidate at 390x844 DPR 3 and the chosen sample contract for phase 6.
- If option C wins, land the smallest scene-side helper plus tests in `src/scene/` in this phase. If it grows past three files, split it into a follow-up phase before phase 6 starts.

## Data structures

- `ScrubSample { phase: 'idle' | 'pressed' | 'scrubbing' | 'settling'; ratio: number; lift: number }`, delivered to a callback so the component chooses how to apply it.
- Chosen scene fast-path contract, documented in `decisions.md` and `AGENT-GUIDE` later.

## Verification

Static: for any landed scene helper, run its Vitest file, `npm run typecheck`, `npm run lint`.

Runtime: measure every candidate with the phase 0 interaction workload. Record compile count, mutations, long tasks and slow frames. A screenshot confirms the pill and lift look unchanged. Close agent-browser after use.

## Dependencies and owner

Depends on phase 0. Suggested owner: @frontend-architect-nextjs for the design decision, @javascript for prototype measurement. Blocks phase 6.
