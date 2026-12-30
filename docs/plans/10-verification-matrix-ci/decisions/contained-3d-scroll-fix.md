# Contained 3D scene scroll follow-up

Date: 2026-12-30

## Symptom

On `?case=lazy-runtime` the 2D scene followed page scroll, but the two 3D scenes
did not follow as smoothly. The same symptom was recorded before for fixed
viewport scene canvases in `docs/plans/02-release-hardening/decisions/contained-scene-canvas.md`.

## Reproduction

Chromium at 1280x900 and 390x844 showed three scene hosts each computed at
`min-height: 100vh`, making the page 1558px and 3388px tall. The 2D host canvas
was `position: absolute` sized to the host, while both 3D hosts kept the fixed
viewport canvas with an `inset(...)` clip path. During scroll the fixed canvas
needed a main-thread rAF to update clip and WebGL pixels, so it lagged behind
the compositor-scrolled host.

## Root causes

1. The new lab scene classes did not override the base scene stylesheet
   `min-height: 100vh`, so each fixture scene was viewport tall. The existing
   `lab__three-d-glass-scene` card had the same inherited min-height.
2. The projected 3D compiler path set `liveGeometry = true` even though the
   projected items keep document-space coordinates and scroll-stable geometry.
   The contained scene canvas condition rejects `liveGeometry`, which forced 3D
   scenes onto the fixed viewport clip canvas path.
3. A contained canvas was positioned at the host padding edge but sized to the
   host border box. On bordered hosts WebKit counted the extra border pixels as
   internal host scroll overflow, so the next recompile rejected the contained
   canvas and switched back to the fixed viewport canvas.
4. Chromium kept the stale fixed containing block on the first fixed-to-absolute
   transition until a later layout pass, putting the first contained canvas at
   the border box edge until another mutation forced layout.

## Fix

- Added `min-height: 0` to `lab__lazy-scene` and `lab__three-d-glass-scene`, and
  made the 3D glass scene content wrapper fill the host height.
- Removed the unnecessary `liveGeometry = true` assignment from the projected 3D
  success path in `src/scene/dom-scene.ts`. Projected items remain in document
  space, so existing contained scene canvas logic can use a host-local absolute
  canvas that scrolls with the host. Genuinely live geometry still sets
  `liveGeometry` on its own paths and keeps the fixed canvas fallback tested by
  `scene-contained-canvas.test.tsx`.
- Added `containedFrameBounds` in `src/scene/use-scene.ts` so the contained
  canvas and local renderer frame use the host padding box inside borders. The
  canvas no longer overflows the host scroll area in WebKit. Added a unit test
  covering the 1px border case.
- `setContainedCanvas` now writes position/inset constraints, forces the layout
  read with `offsetWidth`, then applies the padding-box width and height. This
  settles the Chromium fixed-to-absolute transition on the first compile.
- Added one 3D coverage check,
  `Managed leaf rotateY keeps scroll-stable document geometry`, which verifies
  `liveGeometry === false` and document-space items. 3D coverage is now 73
  checks per engine.
- Added `web/scripts/verify-contained-scroll.mjs` as a permanent six-probe
  matrix regression check. It renders a 2D scene and two shared 3D scenes in
  bordered 160px hosts, then verifies absolute canvases, content-box alignment,
  no internal host overflow, zero `liquid-glass:scene-frame` events during page
  scroll and persistence after a non-scroll content mutation. It passes 12
  checks in Chromium, WebKit and Firefox.

## Verification

- Root suite: 193 files, 2766 tests passed. Typecheck, lint, build and dist
  contract passed. Web lint and webpack build passed.
- Chromium, WebKit and Firefox full matrices pass the contained scroll probe
  with 12 checks each and 3D coverage with 73 checks each. Chromium and WebKit
  full matrices pass; Firefox retains only the known CSS coverage list marker
  pixel failure.
- Browser check at 1280x800 and 390x844: all three scene hosts are 160px tall,
  all three canvases are `position: absolute` with empty clip path before and
  after a non-scroll content mutation, canvas rect tracks the host content box
  inside the 1px border at every scroll step, zero `liquid-glass:scene-frame`
  events fire during 200px of page scroll, and the 3D box pixels stay
  `rgb(37, 99, 235)` on both shared 3D scenes.
- Preview rebuilt and tunnel endpoint returned 200 for the lazy lab view.
