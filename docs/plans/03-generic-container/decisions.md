# Generic container decisions summary

Date: 2026-12-29
Status: implementation complete locally; no commit, push, publish or deploy performed

## Phases

| Phase | Outcome | Record |
| --- | --- | --- |
| 0 Baseline | `0.5.0` container painter documented; lab fixture and script added | [phase-0-baseline.md](decisions/phase-0-baseline.md) |
| 1 Route decision | Scene compiler plus shared offscreen renderer chosen; duplicate 2D rasterizer, mirrored DOM, CSS-only and scene delegation rejected | [phase-1-route.md](decisions/phase-1-route.md) |
| 2 Capture seam | Capture interface and route selector added; simple CSS painter remains fast path | [phase-2-capture-seam.md](decisions/phase-2-capture-seam.md) |
| 3 Static snapshot | Container-local compile and render, shared renderer context options, snapshot copy path, unit tests | [phase-3-static-snapshot.md](decisions/phase-3-static-snapshot.md) |
| 4 Budgets and fallback | Pixel, side and node budgets; snapshot to CSS background to CSS frost order | [phase-4-budgets-fallback.md](decisions/phase-4-budgets-fallback.md) |
| 5 Live invalidation | Subtree mutations, resize, asset and font loading, video/canvas/media loops, animations, static marker freeze/resume | [phase-5-live-invalidation.md](decisions/phase-5-live-invalidation.md) |
| 6 Shared snapshots | WeakMap store shared across panes; one compile and render per revision; bundle guard measured | [phase-6-shared-performance.md](decisions/phase-6-shared-performance.md) |
| 7 Browser proof | Chromium script 25 checks, WebKit lab checks, Firefox unverified, regression scripts pass | [phase-7-browser-proof.md](decisions/phase-7-browser-proof.md) |
| 8 Performance parity | Bundle guard PASS against `0.5.0`, browser baseline unpaired, parity sample recorded | [phase-8-performance-parity.md](decisions/phase-8-performance-parity.md) |
| 9 Docs and release readiness | Guide, README, knowledge docs and decision summary updated; release remains gated on user order | [phase-9-docs-release.md](decisions/phase-9-docs-release.md) |

## Final behavior contract

- Chromium standalone glass keeps the SVG backdrop-filter path and refracts arbitrary DOM without
  a marker.
- WebKit and Firefox marked generic containers without visible descendants keep the CSS background
  painter fast path for solid color, linear gradients and URL images with supported size, position
  and repeat.
- Marked generic containers with element or direct text descendants compile a bounded snapshot
  through the scene compiler and render it into the media optics sample canvas.
- Unsupported compiler content, image or font errors, and containers over budget fall back to the
  CSS background painter when possible, then CSS frost and rim. Partial captures are never kept.
- Static markers on the marked container or an ancestor freeze live canvas, video and animation
  sampling; marker toggles resample once and stop or resume loops.
- Multiple panes over one container share one compiler and snapshot render through the snapshot
  store. The offscreen snapshot renderer is shared across containers.

## Measurements

- Consumer core gzip `0.5.0` 147,476 to current 149,170, +1.15% against +2% guard, PASS.
- Raw dist ESM gzip 149,724 to 151,491, +1.18%, informational.
- Browser performance build `mG5jWEhV-6Hz0w9cAqo6n`: `frameWorkP95` median 4.9 ms, `rafP95`
  median 16.7 ms, heap median 6.733 MB, fallbackFrames 0; baseline 0.5.0 browser pairing not
  rerun. Parity 600 idle rAF, segmented mutations 930 mobile and 906 desktop, one desktop slow
  frame.
- WebKit lab build `mG5jWEhV-6Hz0w9cAqo6n`: child color mutation and live content update the
  optics canvas; idle rAF 0 before and after live child; no console errors.
- Chromium container script: 25 checks passed.
- Responsive 33 route/viewport combinations pass; managed scene 82 assertions pass; viewport
  assets 95 checks pass.
- Root 152 test files / 1688 tests pass; typecheck, lint, build and dist contract pass.
- Web lint 0 warnings and webpack build pass.

## Open items

- Firefox runtime remains unverified because Playwright Firefox 162 headless launch failed on
  this host with `Could not find profile folder`.
- Browser performance baseline against `0.5.0` was not freshly rerun. Strict perf gate against
  `0.4.25` remains FAIL per the previous release record.
- Real iPhone thermal behavior is unverified.
- Broad component suite work stays deferred.
- No commit, push, publish, version bump or deploy was performed.
