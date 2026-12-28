# Contained scene canvas scroll fix

Date: 2026-12-28

## Problem

`Scene 3D` in `?case=compare` is a small `LiquidGlassScene` embedded in a scrolling lab page.
The fixed viewport scene canvas moved independently of the native scroll while the standalone
2D pane moved with the compositor. The scene canvas needed a main-thread rAF to update its
clip-path and WebGL content, so it lagged behind the host during page scroll.

## Fix

`use-scene.ts` now detects contained `presentation="scene"` hosts that fit inside the viewport,
have no internal scroll overflow, no `liveGeometry` and only document-space paints. Those scenes
render with a host-local frame (`scrollX` and `scrollY` equal to the host document origin,
`width` and `height` equal to host bounds) into an absolutely positioned canvas sized to the
host. The browser compositor scrolls the host and canvas together. Page scroll on a contained
scene does not schedule scene re-renders. Host-local mode falls back to the existing fixed
viewport canvas when any condition is not met, including viewport-space paints, internally
scrolling hosts and live geometry.

## Verification

- Unit test file `src/__tests__/scene-contained-canvas.test.tsx` covers local frame coordinates,
  absolute canvas sizing, zero renders on page scroll, fallback for large hosts, viewport-space
  paints, internal scroll overflow and live geometry, and restoration of fixed canvas styles.
- Full root test suite: 149 files, 1669 tests pass.
- Browser check in Chromium and Playwright WebKit at 390x500 DPR 2: compare scene canvas rect
  matches host rect at each scroll step, canvas is absolute with no clip-path, and zero
  `liquid-glass:scene-frame` events fire during 400px of page scroll. Larger demo scene keeps
  `position: fixed` and still renders ready.

## Follow-up: standalone 2D rim

`src/webgl-refraction.ts` now renders a visible rounded SDF rim with dark outline, inner shadow,
top-left specular edge, cool lower-right fill, soft sheen and stronger bevel refraction. The
standalone 2D pane in `?case=compare` now shows a clear glass boundary over flat areas. Verified
in Playwright WebKit at 1280x900: pane uses `--media --webgl`, screenshot shows the rim and
edge refraction, and console has no errors. Full suite: 149 files, 1669 tests pass.

## Follow-up: animated comparison background

`?case=compare` now draws the same animated stripe and circle canvas behind both panes, with a
Pause motion button and reduced-motion static fallback. The scene side captures the live canvas
through the compiler and the standalone side samples its marked canvas through media optics.
Verified in Chromium and WebKit: both source canvases update between samples, WebKit standalone
WebGL optics output changes, scene stays ready, and console has no errors.

## Follow-up: homepage 2D and 3D toggle

The showcase homepage now has a Mode segmented control. `3D` renders the managed scene; `2D`
renders standalone panes over a marked animated canvas backdrop with matching pill/hero radii,
white switch knob tint and warm Copy control tint. Verified in Chromium and WebKit at desktop
and mobile: toggle switches both ways, scene returns ready after 3D, 2D panes reach media or SVG
paths, WebKit standalone WebGL output changes across frames, no console errors, no horizontal
overflow, and the responsive script still passes all 33 route/viewport combinations.

## Follow-up: one shared homepage background

Both homepage modes now render the same `ShowcaseBackdrop` animated canvas. The 3D scene captures
it as live media; the 2D mode marks the same canvas as the standalone backdrop. The separate 2D
artwork was removed so only the glass optics differ between modes. Verified in WebKit: 3D scene
ready with the shared backdrop fixed behind it, 2D panes use media WebGL over the same backdrop,
background canvas animates in both modes, and no console errors.

## Follow-up: curved text in the shared backdrop

The shared `ShowcaseBackdrop` canvas now paints three curved `GLASS • LIQUID GLASS` rows with
per-glyph rotation along a sine path, so both 3D and 2D homepage modes show the same curved
text and 2D media optics refracts it live. Per-glyph rotated DOM text stays an unsupported scene
fallback; canvas curved text remains the supported path. Verified WebKit 2D screenshot with no
console errors; full root suite 149 files / 1669 tests pass.
