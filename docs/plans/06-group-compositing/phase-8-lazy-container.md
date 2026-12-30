# Phase 8: Lazy container snapshot loading

[Back to overview](overview.md)

## Goal

Reduce the consumer core entry by loading the container snapshot compiler and renderer
only when a browser actually needs a generic container snapshot, without changing the
public API or simple CSS fast path.

## Changes

- Refactor `src/media-optics.ts` so the static `createContainerCapture` import becomes a
  browser-only dynamic import triggered only for a marked generic container that reaches
  the snapshot path. Keep the simple CSS background painter synchronous and keep direct
  image, video and canvas optics initial as today.
- Update `src/LiquidGlass.tsx` only if the dynamic import needs a stable loading branch.
  Keep SSR render, cleanup, prop changes, visibility and intersection behavior safe, and
  cancel or dispose stale imports.
- Adjust `tsup.config.ts` only if async chunk output needs explicit splitting or file
  naming. Keep `'use client'`, zero runtime dependencies and existing package exports.
- Add tests for asynchronous ready, fallback, cancellation, disposal, repeated mounts
  and the synchronous CSS fast path. Measure consumer core gzip and raw dist against
  `0.6.0` with `perf-gate.mjs bundle`, record the result as report-only in
  `docs/plans/06-group-compositing/decisions/phase-8-lazy-container.md`, and re-run
  container browser checks in Chromium and Playwright WebKit.

## Data structures

- `LazyContainerCapture { status: 'idle' | 'loading' | 'ready' | 'unsupported'; capture?: ContainerCapture; dispose(): void }`.

## Verification

Static checks: targeted tests, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: run `web/scripts/verify-container-backdrop.mjs` in Chromium and its
Playwright WebKit equivalent. Confirm static containers schedule no idle animation
frames, live child behavior still updates and fallback order is unchanged. Save evidence
outside the repository and close every agent-browser session.

## Dependencies and owner

Starts wave 1 after phase 0. It edits `media-optics.ts`, `LiquidGlass.tsx` and
`tsup.config.ts`, so no other wave 1 phase edits those files. Suggested owners are
@frontend-architect-nextjs for chunking direction, @typescript for async lifecycle types
and @javascript for implementation and bundle measurement.
