# Phase 1: Client boundary for Next.js consumers

[Back to overview](overview.md)

## Goal

Make the built package importable directly from Next.js App Router server components, matching the comparison library's `"use client"` build contract.

## Changes

- `tsup.config.ts`: emit the `"use client"` directive at the top of both the ESM and CJS outputs for `src/index.ts` and `src/scroll-edge.ts`. Today the config has no banner and the source directive in `src/ScrollEdge.tsx:1` is stripped from `dist`.
- `scripts/check-dist.mjs` (new): fails when any of `dist/index.js`, `dist/index.cjs`, `dist/scroll-edge.js`, `dist/scroll-edge.cjs` lacks `"use client"` in its directive prologue (allow it before or after `"use strict"`), or when the expected public exports are missing.

## Data structures

None. This is a build output contract.

## Verification

Static: `npm run build`, `node scripts/check-dist.mjs`, `npm test`, `npm run typecheck`, `npm run lint`.

Runtime: the demo still builds with `cd web && yarn build --webpack`. Serve the demo and confirm the page loads with no console errors through the browser control skill. Do not commit a temporary test route. Close agent-browser after use.

## Dependencies and owner

None. Suggested owner: @typescript. Runs in parallel with phases 0, 2, 3, 4, 7 and 11.
