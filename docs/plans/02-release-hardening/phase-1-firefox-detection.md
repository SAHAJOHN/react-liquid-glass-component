# Phase 1: Cross-browser detection and Firefox contract

[Back to overview](overview.md)

## Goal

Classify Chromium, WebKit and Firefox correctly for standalone glass so unmarked DOM and marked media take the right path on every target browser.

## Changes

- Verify the current standalone detection in `src/LiquidGlass.tsx` in Chromium, Playwright WebKit and Firefox. Test both `CSS.supports` and whether URL `backdrop-filter` actually renders, not only whether it parses.
- Extract a small pure engine helper such as `src/standalone-engine.ts` with a documented result shape. Keep WebKit detection for Safari, iOS browsers and Playwright WebKit. Treat Firefox as unable to render URL backdrop filters if the experiment proves it.
- Preserve the current policy on Chromium. For WebKit and any other engine without usable SVG URL backdrop filters:
  - marked `img`, `video` and `canvas` use media optics;
  - unmarked DOM uses CSS frost and rim fallback;
  - no full page DOM capture and no new runtime dependencies.
- Add unit tests for Chromium, WebKit and Firefox user agents or engine hooks. Include a case where `CSS.supports('backdrop-filter', 'url(#id)')` returns true but the engine must still use the fallback path.
- Update JSDoc and record browser evidence in `docs/plans/02-release-hardening/decisions/phase-1-firefox.md`. Full documentation updates land in phase 8.

## Data structures

- `StandaloneEngine = 'svg-filter' | 'webgl'` or an equivalent explicit detection result.
- Each engine row records Chromium, WebKit and Firefox behavior for SVG URL filters, media optics and CSS fallback.

## Verification

Static: targeted `LiquidGlass` and engine detection tests, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-dist.mjs`.

Runtime: use the lab controls, image, canvas and video cases in Chromium, Playwright WebKit and Firefox if available. Check class names (`liquid-glass--svg`, `liquid-glass--media`, `liquid-glass--fallback`, `liquid-glass--webgl`), WebGL canvas output and console errors. Save screenshots and observations in the session temp directory. Mark any browser not installed as unverified. Close every browser session.

## Dependencies and owner

None. Suggested owner: @typescript with @research for Firefox SVG backdrop-filter behavior. Runs in wave 1. Blocks phase 3.
