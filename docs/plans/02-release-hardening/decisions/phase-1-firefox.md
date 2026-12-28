# Phase 1 Firefox detection and browser contract

Date: 2026-12-28

## Implementation

`src/standalone-engine.ts` now classifies standalone engines from user agent, CSSOM URL
backdrop parse result and WebKit hooks. `LiquidGlass` calls `detectStandaloneEngine` instead of
its inline WebKit check.

| Engine | Detection result | Unmarked DOM | Marked backdrop |
| --- | --- | --- | --- |
| Chromium | `svg-filter` when URL backdrop parses | SVG `backdrop-filter` refraction | SVG path, marker ignored |
| WebKit, Safari, iOS browsers | `media-optics` from UA or WebKit hooks | CSS frost and rim fallback | WebGL media or container CSS optics |
| Firefox desktop and Android | `media-optics` from `Firefox/` or `FxiOS/` UA even when CSSOM accepts the URL syntax | CSS frost and rim fallback | WebGL media or container CSS optics |

Unit coverage in `src/__tests__/standalone-engine.test.ts` covers Chromium accept and reject,
Firefox with CSSOM reporting true, Android Firefox, Safari, iOS Chrome, iOS Firefox, touch callout
and WebKit point hooks. `LiquidGlass.test.tsx` adds a Firefox UA render check that selects the
fallback class.

## Runtime evidence

- Chromium headless, 390x844 DPR 2: all lab cases except the managed scene use
  `liquid-glass--svg`; the scene reaches `data-liquid-glass-scene-ready="true"`. No console errors.
- Playwright WebKit, 390x844 DPR 2: controls use fallback without media, marked image, container,
  canvas and video use `liquid-glass--fallback liquid-glass--media liquid-glass--webgl`, scene is
  ready. No console errors. Screenshots saved under the session temp directory only.
- Firefox: Playwright Firefox 162 was downloaded and the pure engine tests pass, but headless
  launch failed on this macOS host with `Could not find profile folder` for both temporary and
  explicit profile directories. Firefox runtime behavior is therefore unverified in this pass.
  The detection fallback is still covered by unit tests and matches the CSS fallback path.
