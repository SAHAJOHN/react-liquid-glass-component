# Phase 12: Direct-media optics for images

[Back to overview](overview.md)

## Goal

Standalone `LiquidGlass` over a marked image refracts it through our optics in Chrome and WebKit without html2canvas.

## Changes

- `src/media-optics.ts` (new): sample the resolved image into a bitmap or canvas cropped to the pane region and render through the existing refraction path (`src/use-webgl-backdrop.ts`, `src/webgl-refraction.ts`) with the pane's current optics props. Refresh on image load and resize, release GPU and canvas resources on unmount.
- `src/LiquidGlass.tsx`: mode selection (`useEffect` at lines 383-405, canvas render at 516) chooses media optics when phase 11 resolves an image; add a `liquid-glass--media` class and its CSS fallback rules.
- `src/styles/glass.css`: rules for the new mode class, including keeping the full-viewport webgl canvas hidden when media mode owns the pane.
- `src/__tests__/media-optics.test.tsx` (new).

## Data structures

- `MediaBackdrop { source: HTMLImageElement; revision: number; region: { x: number; y: number; width: number; height: number } }`
- `useMediaOptics(options)` internal hook contract, documented in the file.

## Verification

Static: `npx vitest run src/__tests__/media-optics.test.tsx`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.

Test groups (five), with WebGL mocked as existing renderer tests do: marked image selects media mode; no html2canvas or capture call runs; resize recomputes the region; unmount disposes renderer resources; context loss or creation failure falls back cleanly.

Runtime: lab page with a marked image behind a standalone `LiquidGlass` pane. Capture Chrome screenshots showing refraction. If Playwright WebKit is installed, run the same check there; otherwise mark WebKit unverified for this phase. Close agent-browser after use.

## Dependencies and owner

Depends on phases 1 and 11. Suggested owner: @javascript with @research for shader and texture references. Runs in wave 2.
