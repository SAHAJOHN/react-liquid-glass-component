# Phase 7: Structural DOM coverage

[Back to overview](overview.md)

## Goal

Close non-paint DOM gaps that commonly block scene and container coverage: open Shadow DOM,
pseudo-element content, bounded overflow paint bounds and proven stacking escapes.

## Changes

- Extend compiler traversal in `src/scene/dom-scene.ts` to enter open shadow roots with scoped
  style reads while rejecting closed roots. Keep shadow content bounded by the node and pixel
  budgets.
- Expand marked container snapshot bounds beyond the container border box when a bounded paint
  probe proves overflowing descendants or shadows. Keep the default border-box clip for
  unproven content and preserve budget limits.
- Extend `src/scene/paint-pseudo.ts` for simple generated text and background content within
  bounded pseudo boxes. Reject arbitrary content strings that cannot be proven to match layout.
- Add additional proven stacking-order cases for negative and escaping descendants, and reject
  ambiguous overlap. Keep the existing issue text stable where tests depend on it.
- Add unit, compiler and browser tests, including negative cases for over-budget overflow and
  ambiguous stacking. Record decisions and bundle impact in
  `docs/plans/04-css-coverage/decisions/phase-7-structural.md`.

## Data structures

- `ShadowTraversalPlan { root: ShadowRoot; host: Element; styleScope: 'shadow' }`
- `CaptureBoundsPlan { rect: SceneRect; source: 'border-box' | 'paint-bounds'; reason?: string }`
- `PseudoContentPlan { status; text?: string; background?: SceneRect }`
- Extend stacking plans only with proven bounded cases.

## Verification

Static checks: targeted shadow, pseudo, overflow, stacking and budget tests, `npm test`,
`npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: render an open Shadow DOM component, pseudo-element card decoration, overflowing
badge and bounded shadow in Chromium and Playwright WebKit. Verify closed Shadow DOM, active
editors, ambiguous stacking and over-budget overflow keep fallback. Run responsive and container
scripts, save evidence outside the repository and close every agent-browser session.

## Dependencies and owner

Depends on phase 6. Suggested owners are @javascript for compiler traversal and structural paint
plans and @typescript for plan shapes and tests. Starts wave 6. Shared files are `dom-scene.ts`,
`paint-pseudo.ts`, `stacking-hoist.ts` and the coverage fixture.
