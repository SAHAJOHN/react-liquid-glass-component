# Phase 7: Public theme tokens

[Back to overview](overview.md)

## Goal

Expose a public `--liquid-glass-*` token layer so consumers can theme the controls and glass without touching studio props.

## Changes

- `src/styles/glass.css`: declare tokens with fallback values matching the demo today. Keep existing `--glass-*` runtime variables untouched, because `LiquidGlass` writes them inline (`src/LiquidGlass.tsx:408-427`) and would overwrite consumer values. Use a separate `--liquid-glass-*` namespace inherited from an ancestor.
- `src/__tests__/theme-tokens.test.ts` (new): CSS source checks that tokens exist, components consume them, and `--glass-*` inline variables remain separate.

## Data structures

Token table, names fixed here before phases 8 and 9 consume them:

- `--liquid-glass-accent` (demo `#5ac8fa`)
- `--liquid-glass-accent-contrast`
- `--liquid-glass-lens-tint` (demo white at alpha 0.35)
- `--liquid-glass-radius` (demo pill radius)
- `--liquid-glass-shadow`
- `--liquid-glass-focus-ring`
- `--liquid-glass-tab-height` and `--liquid-glass-segment-height` if the controls fix heights in CSS

Also declare `color-scheme: light dark` where `light-dark()` values are used, since `src/` declares no color scheme today.

## Verification

Static: `npx vitest run src/__tests__/theme-tokens.test.ts`, `npm run typecheck`, `npm run lint`.

Runtime: override tokens on the phase 8 or 9 lab page and capture a screenshot proving the accent, lens tint and radius follow the token values. Close agent-browser after use.

## Dependencies and owner

None. Suggested owner: @typescript. Runs in wave 1. Must land before phases 8 and 9 because they consume the tokens.
