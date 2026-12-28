# Phase 15: Retire html2canvas from the default path

[Back to overview](overview.md)

## Goal

Remove full-viewport html2canvas capture from the default standalone path and drop the runtime dependency, matching the comparison library's documented browser contract.

## Changes

- `src/LiquidGlass.tsx`: update mode selection at lines 383-405. Chromium keeps the SVG backdrop-filter path. WebKit unmarked DOM falls back to CSS frost plus rim (the same capability the comparison library documents) instead of capture. WebKit marked media uses phases 12 and 13.
- `src/use-webgl-backdrop.ts`, `src/backdrop-capture.ts`, `src/dom-capture.ts`: remove the full-page DOM capture pipeline and its 500 to 850 ms timers (`src/backdrop-capture.ts:143-186`); delete `src/dom-capture.ts` if nothing else calls it.
- `package.json` and `tsup.config.ts`: remove `html2canvas` from dependencies and externals. The package should have runtime dependencies `[]`.
- Tests: delete or rewrite capture-only tests such as the html2canvas parts of `backdrop-capture` coverage; add mode-selection tests.

## Data structures

- `StandaloneBackdropMode = 'svg-filter' | 'media-optics' | 'css-fallback'`, selected in `LiquidGlass`.

## Verification

Static: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-dist.mjs`, `npm pack --dry-run` shows the file list and size change.

Test groups (five): Chromium uses svg-filter; WebKit unmarked DOM uses css-fallback; WebKit marked image uses media optics; no html2canvas import remains in `src` or `dist`; `package.json` has no runtime dependencies.

Runtime: lab page with standalone glass over a plain page and over a marked image. Chrome refracts the plain page; WebKit (or iPhone report) shows frost and rim without bend and refracts the marked image if phases 12 and 13 landed. Capture screenshots and confirm no capture timers run. Close agent-browser after use.

## Dependencies and owner

Depends on phases 12 and 13. Suggested owner: @javascript with @codereview for the dependency and deletion audit. Runs in wave 4.
