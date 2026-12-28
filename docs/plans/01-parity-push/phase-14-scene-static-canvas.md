# Phase 14: Static canvas opt-in for the scene

[Back to overview](overview.md)

## Goal

Let canvases inside `LiquidGlassScene` opt out of live sampling so a static scene schedules no animation frames.

## Changes

- `src/scene/dom-scene.ts`: the media branch at lines 3276-3321 respects a documented `data-liquid-glass-static` attribute on canvases. A static canvas is painted once into a normal paint item with its current pixels and is excluded from `compiled.media`, so it does not count as live media.
- `src/scene/use-scene.ts`: verify re-arm conditions at lines 1156-1180 treat only live media. Attribute changes already arrive through the scene MutationObserver (`:1320-1352`); add an explicit test that toggling the attribute recompiles.
- `src/__tests__/scene-static-media.test.ts` (new).

## Data structures

- Attribute contract: `data-liquid-glass-static` on a `<canvas>` inside a scene canvas means paint once and do not keep sampling. Redrawing the canvas requires calling scene `repaint()` or toggling the attribute; this rule must reach `AGENT-GUIDE` in phase 17.
- `CompiledScene.media` no longer includes static canvases.

## Verification

Static: `npx vitest run src/__tests__/scene-static-media.test.ts`, `npm test`, `npm run typecheck`, `npm run lint`.

Test groups (five): static canvas emits a paint item; static canvas absent from `media`; live canvas still emits media; a scene with only a static canvas reports no live media; toggling the attribute marks the scene dirty.

Runtime: demo or lab page with a scene containing a canvas marked static. Confirm idle rAF count and mutations are zero over 10 seconds and the screenshot matches the unmarked render. Close agent-browser after use.

## Dependencies and owner

Depends on phase 0 for the baseline numbers. Suggested owner: @javascript. Runs in wave 2.
