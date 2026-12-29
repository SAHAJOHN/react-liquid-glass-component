# Phase 11: Open Shadow DOM and proven stacking order

[Back to overview](overview.md)

## Goal

Traverse open Shadow DOM within budget and paint negative or escaping stacking contexts in proven paint order.

## Changes

- Add `src/scene/shadow-tree.ts` for composed-tree traversal across open shadow roots and slots, with shadow style reads, node budget accounting and host geometry. Keep closed shadow roots outside DOM access and reject custom-element or slot geometry that cannot be proven.
- Add `src/scene/stacking-order.ts` to build an ordered paint plan for negative and escaping z-index descendants inside a proven stacking context, including clipping and stacking context boundaries.
- Update `src/scene/dom-scene.ts` to use the shadow traversal and stacking plan. Keep the existing escaping order and ambiguity guards when the plan cannot be proven.
- Add Shadow DOM and stacking tests, extend the lab coverage fixture and coverage script, and add negative cases for ambiguous overlap, closed-root limitations where observable and over-budget shadow trees.

## Data structures

- `ShadowTraversalPlan { root: ShadowRoot; host: Element; styleScope: 'shadow' | 'document'; status: 'ready' | 'unsupported' }`.
- `StackingOrderPlan { items: OrderedPaint[]; proven: boolean; reason?: string }`.

## Verification

Static checks: targeted shadow, stacking, clipping and compiler tests, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: render an open Shadow DOM component and overlapping negative and positive z-index cases in Chromium and Playwright WebKit. Probe shadow text and stacking colors, then confirm ambiguous overlap falls back without partial capture. Close every agent-browser session and save evidence in the session temp directory.

## Dependencies and owner

Starts wave 5 after phase 8. It edits shared compiler traversal. Suggested owners are @frontend-architect-nextjs for traversal and paint-order design, @javascript for implementation and @typescript for plan types and tests.
