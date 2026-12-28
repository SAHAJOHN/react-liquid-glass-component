# Parity push decisions

[Back to overview](overview.md)

## Phase 5: Scene drag fast path

Date: 2026-12-28

### Candidates

- **A. React state drives pill and lift (status quo).** Every pointer move updates
  React state, the pill element writes inline styles, the scene `MutationObserver`
  marks the scene dirty, and every frame compiles the DOM and uploads a new scene.
- **B. Imperative DOM or CSS custom-property writes without a scene contract.**
  This removes React renders, but the scene observer still sees style mutations on
  the moving element and marks the scene dirty. It has the same per-frame full
  compile cost as A, so it was discarded before merge.
- **C. Scene fast path (chosen).** A glass pane marked `data-liquid-glass-fast-pane`
  keeps an owner link on its compiled glass item. The scene controller updates that
  item's rectangle and optics in place through `src/scene/fast-pane.ts`, calls
  `renderer.setScene`, and schedules one render without compiling DOM. Inline style
  mutations inside the fast pane subtree are ignored by the scene observer. Any
  condition the helper cannot patch safely (glass-only scenes, scroll-certified
  scenes, missing owner, region-coded scenes, non-translation transforms, map-based
  SVG optics) returns `null` and falls back to the normal dirty compile.

### Measurements

Viewport: 1920 by 1200 in headless Chrome on the demo scene. The drag workload uses
the phase 0 pointer path across the segmented control (down at 15 percent, eight
moves, up at 85 percent, 900 ms tail). Scene generations count unique values from
`liquid-glass:scene-frame` events emitted by the scene renderer.

| Candidate | Frames submitted | Unique scene generations | DOM mutations | Long tasks | Slow frames (> 32 ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| A (HEAD demo at 50e20d1, 0.4.25) | 90 | 90 | 1709 | 0 | 0 |
| C (packaged controls, fast pane) | 90 | 2 to 3 | 918 | 0 | 0 |

The two or three generations under C are the initial compile plus the focus change on
press and the selection commit on release. No frame during the drag triggered a
DOM compile. Mobile 390x844 DPR 3 drag mutations measure 1567 before and 895 after
for the bottom tab bar, and 1709 before and 909 after for the segmented control.
Full samples are in `baseline.json` and the final `measure-parity` run recorded in
phase 17.

### Chosen sample contract

`ScrubSample { phase: 'idle' | 'pressed' | 'scrubbing' | 'settling'; ratio: number; lift: number }`
is delivered to `useSegments`'s optional `onSample` callback whenever spring values
or phase change. Components currently drive React state from the shared spring hook
so the fast pane update path receives the new rectangle and optics; the callback
remains available for imperative consumers in phase 6 and later work.

### Moving accent label window

The first fast-path iteration kept the accent label on the committed selection
during a scrub. That dropped the original moving tint window and made the pill
look less refractive while dragging, so it was replaced with a fast clip path.

- Each control renders one clipped accent row, with a pill-shaped window that
  slides with the lens and an inner label row whose global positions stay fixed.
- Changing the window position or lift updates only the window element style
  inside a `data-liquid-glass-fast-clip` subtree. The scene observer ignores
  those style mutations. `patchFastClipScene` in `src/scene/fast-pane.ts`
  rewrites the owning clip rectangles and radii in the compiled scene without a
  DOM compile, in the same `scene.refresh` call that updates the lens pane.
- Standalone controls keep the accent row above the lens through z-index, and
  managed scenes paint the lens last so it refracts the accent labels like the
  original demo.
- Measured after this change: 90 drag frame submissions produced 3 scene
  generations, and the tint window left offset followed the lens continuously
  from the first to the last slot. Mid-drag crops match the original accent and
  refraction behavior.

## Verification record

- Baseline artifact: `docs/plans/01-parity-push/baseline.json`, generated from a
  clean worktree at `50e20d1` with the published 0.4.25 package.
- Before and after screenshots at 390x844 DPR 3 and 1920x1200 are stored in the
  session temp directory (`.../opencode/study/before-*.png` and `after-*.png`), not
  in the repository.
- WebKit verification used Playwright WebKit 27.2: marked image selects media mode
  (`.liquid-glass--media.liquid-glass--webgl`, 176x104 output), unmarked controls
  use `.liquid-glass--fallback`, marked canvas output changes between samples,
  marked video plays with WebGL optics and measured 0 rAF callbacks over 1.2 s after
  pause, and the showcase scene reports ready with no console errors.
- Static scene canvas runtime check: 0 rAF requests and 0 scene mutations over 10
  seconds at 1920x1200.
- Accessibility runtime checks used Playwright Chromium with CDP media emulation on the lab
  controls. Reduced transparency set `backdropFilter: none` and an opaque surface. Increased
  contrast set a 1px currentColor border, removed shadows, and kept a 2px solid focus outline
  with `:focus-visible`. Forced colors disabled the backdrop, mapped the surface to Canvas and
  the active option to Highlight/HighlightText, and kept a 2px Highlight focus outline. Reduced
  motion set the tab and option transition durations to 0s and a Max click snapped the lens
  transform to 116px within 60 ms. Screenshots were saved in the session temp directory
  (`a11y-*.png`). Console errors were empty.
- Playwright Chromium real-mouse drag across the standalone segmented control selected Max
  with one callback sequence and no console errors. TabBar drag, selection, minimized collapse
  (62px, one tab, no labels or lens) and scene readiness verified on the demo at 390x844 DPR 3.
- `perf-gate compare` and `measure-parity compare` results are recorded in
  `docs/knowledge/performance.md`. The strict perf gate verdict is FAIL for the stated
  improvement/heap/bundle rules; scroll primary and RAF metrics show no regression.

## Phase 17 parity checklist

- [x] Packaged `TabBar` covers items (`value`, `label`, optional `icon` and `href`), controlled
      and uncontrolled value, `onValueChange`, and a `link` component, and adds keyboard,
      roving tabindex, RTL, focus and minimized behavior.
- [x] Packaged `SegmentedControl` matches the demo pill behavior with radiogroup semantics and
      reduced motion.
- [x] Built entries carry the `"use client"` directive and the package has zero runtime
      dependencies (`scripts/check-dist.mjs` and `package-contract.test.ts`).
- [x] Standalone glass refracts marked image, video and canvas media on Chromium and WebKit.
      Chromium keeps the unmarked SVG backdrop path. WebKit unmarked DOM uses CSS frost and rim.
      No html2canvas import or full-page capture path remains.
- [x] Scene canvases can opt out with `data-liquid-glass-static`; a static scene schedules no
      frames at idle.
- [x] Fast pane path removes per-frame DOM recompiles during control drags (90 frames, 3 scene
      generations against 90 generations before).
- [x] `--liquid-glass-*` tokens, reduced motion, reduced transparency, increased contrast and
      forced-colors rules exist and were exercised.
- [x] Demo uses the packaged controls with before and after screenshots at 390x844 DPR 3 and
      1920x1200, and measured deltas against `baseline.json`.
- [x] `AGENT-GUIDE.md` and the knowledge docs describe the new APIs, contracts, browser
      behavior, accessibility behavior and performance rules; `AGENT-GUIDE.md` remains in the
      npm tarball file list.

## Release state

No commit, push, publish or deploy was performed. `web/package.json` is linked to `file:..`
because the demo imports the new `SegmentedControl` and `TabBar` exports that are not in the
published 0.4.25 package. Publish the library and restore the published pin before deploying.
