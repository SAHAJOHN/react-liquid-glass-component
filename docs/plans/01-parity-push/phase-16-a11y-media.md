# Phase 16: Accessibility media queries

[Back to overview](overview.md)

## Goal

Make glass and packaged controls respect reduced transparency, increased contrast, forced colors and reduced motion everywhere.

## Changes

- `src/styles/glass.css`: add the media queries below, using the phase 7 tokens.
  - `@media (prefers-reduced-transparency: reduce)` makes glass surfaces opaque and disables backdrop blur.
  - `@media (prefers-contrast: more)` strengthens borders, outlines and text contrast and removes faint shadows.
  - `@media (forced-colors: active)` uses system colors for surfaces, borders, active indicators and focus outlines, following the common `ButtonText` and `Highlight` system-color pattern.
  - `@media (prefers-reduced-motion: reduce)` covers the packaged controls and the missing ScrollEdge overlay transition guard (`src/styles/scroll-edge.css:39`).
- `src/scene/use-scene.ts`: add change listeners for the new matchMedia features that call `markDirty`, so a ready scene recompiles when a preference changes. Today only `prefers-color-scheme` is watched (`:1423-1425`).
- `src/__tests__/a11y-media.test.ts` (new).

## Data structures

No new public API. The support matrix is documented in phase 17:

- reduced motion: springs snap, transitions off, ScrollEdge transition off
- reduced transparency: opaque surfaces, no backdrop blur
- increased contrast: stronger borders and focus ring
- forced colors: system color surfaces and indicators, focus visible

## Verification

Static: `npx vitest run src/__tests__/a11y-media.test.ts`, `npm test`, `npm run typecheck`, `npm run lint`.

Test groups (five): reduced-transparency rule exists and disables backdrop filtering; contrast rule exists; forced-colors rule exists and uses system colors; reduced-motion covers controls and ScrollEdge; scene marks dirty when each preference changes.

Runtime: emulate each media feature through CDP on the lab page or demo, capture screenshots before and after each emulation, confirm contrast and focus remain visible. Close agent-browser after use.

## Dependencies and owner

Depends on phases 7, 9 and 14. Suggested owner: @frontend-nextjs. Runs in wave 6.
