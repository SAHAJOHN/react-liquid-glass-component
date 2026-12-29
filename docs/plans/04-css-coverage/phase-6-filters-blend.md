# Phase 6: Filters, backdrop filters and blend modes

<｜DSML｜ calls>
<｜DSML｜ invoke name="write">
<｜DSML｜ parameter name="content" string="true"># Phase 6: Filters, backdrop filters and blend modes

[Back to overview](overview.md)

## Goal

Expand bounded CSS filter, backdrop-filter and blend-mode coverage using exact Canvas or WebGL
operations while keeping unsupported chains native.

## Changes

- Prototype bounded filter execution on images and filtered groups. Decide whether to use Canvas
  2D filter support when `CSS.supports` and `CanvasRenderingContext2D.filter` prove it, or a
  bounded WebGL color-matrix pass. Record the decision in
  `docs/plans/04-css-coverage/decisions/phase-6-filters.md` and reject unsupported chains.
- Extend `src/scene/image-filter.ts`, `src/scene/filtered-group-plan.ts`,
  `src/scene/backdrop-filter.ts` and the renderer for proven brightness, contrast, saturate,
  grayscale, sepia, invert and hue-rotate combinations with finite bounded parameters. Keep
  unknown functions, filters on active editors and unsafe backdrop roots native.
- Add `mix-blend-mode` and `background-blend-mode` plans only for modes with exact Canvas or
  shader compositing and proven stacking isolation. Unsupported modes report compiler issues.
- Add parser, pixel and fallback tests, coverage fixture cases, and record bundle and workload
  measurements.

## Data structures

- `FilterFunction { kind; amount }`
- `FilterChainPlan { status; functions; colorMatrix?: readonly number[]; supportsCanvasFilter: boolean }`
- `BlendModePlan { status; mode; isolation: 'element' | 'group' }`

## Verification

Static checks: targeted filter, backdrop, blend and renderer tests, `npm test`,
`npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: render grayscale, sepia, brightness, contrast, saturated and hue-rotated images
and groups in Chromium and Playwright WebKit, probing color pixels. Test a bounded backdrop blur
chain and safe blend modes, then verify unsupported chains and nested blend isolation fall back.
Run existing backdrop-filter, filtered-group and image-filter scripts. Save evidence outside the
repository and close every agent-browser session.

## Dependencies and owner

Depends on phase 5 geometry and layering. Suggested lead is @frontend-architect-nextjs for the
filter execution decision with @javascript and @typescript for plans, renderer and tests. Starts
wave 5. Shared files are `types.ts`, `renderer.ts`, `dom-scene.ts`, filter modules and the
coverage fixture.
