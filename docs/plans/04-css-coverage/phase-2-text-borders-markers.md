# Phase 2: Text effects, borders and markers

[Back to overview](overview.md)

## Goal

Expand practical text, border and list-marker coverage for single-style and bounded leaf content
without rasterizing active editing controls.

## Changes

- Extend `src/scene/text-effects.ts` and `src/scene/paint-content.ts` to accept combinations of
  supported text shadow, text stroke and gradient fill on a proven single-style leaf, plus
  multiple bounded shadows where the inset budget can be proven.
- Add practical solid text decoration support for underline, line-through and overline on proven
  leaves when the browser geometry matches the existing underline path. Keep unsupported
  decoration styles and rich nested text trees native.
- Add a bounded border-image plan for simple source images and slices, and static marker painting
  for supported list items. Keep complex border-image repeat or slice syntax and native list
  markers as fallback.
- Extend `inspectUnsupported` and compiler branches only for features that have positive and
  negative tests. No active input, textarea, password, number or select UI becomes rasterized.
- Add unit and pixel tests, update the coverage fixture and record decisions in
  `docs/plans/04-css-coverage/decisions/phase-2-text-borders.md`. Measure the bundle delta.

## Data structures

- `TextEffectStack { fill; shadow?: ShadowPaint[]; stroke?: StrokePaint; gradient?: GradientEffect; decorations?: DecorationPaint[] }`
- `BorderImagePlan { source; slice; width; outset; repeat; status: 'ready' | 'unsupported' }`
- `MarkerPaintPlan { kind: 'disc' | 'decimal'; text; rect; color }`

## Verification

Static checks: targeted text effects, paint content, border and marker tests, `npm test`,
`npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: render combined shadow/stroke/gradient text, border images, simple outline and
static list markers in Chromium and Playwright WebKit. Use pixel coverage and deterministic font
checks rather than exact glyph shapes. Run negative cases for overlapping effects that exceed
bounds or unsupported syntax and confirm native fallback. Save evidence outside the repository and
close every agent-browser session.

## Dependencies and owner

Phase 0 fixture. Suggested owners are @javascript for text and paint helpers and @typescript for
effect stack and plan types. Runs in wave 1 in a separate worktree from phase 1 when helper files
are disjoint. Compiler issue integration merges after phase 1 through one integrator.
