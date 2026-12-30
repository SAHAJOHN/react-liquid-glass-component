# Performance measurements

Performance, bundle size and parity measurements are reported for engineering visibility. They
do not block releases with thresholds or PASS/FAIL gates.
`scripts/perf-gate.mjs` records bundle and browser metrics, and `compare` prints a report-only
summary with `VERDICT REPORT-ONLY`.
Earlier sections of this document preserve historical gate rules and measurements for context;
those thresholds were removed on 2026-12-29.

## Baseline and comparison

The comparison baseline is the latest published npm version before the measurement pass.
For this work it is `0.5.0`. Pass `--baseline <version>` to the bundle command when comparing a
different release.
The current build is the local `dist/` build plus the demo site in `web/` serving that build.

## Metrics recorded

Each browser run records the metrics below. Browser metrics are the median of identical runs on
the same machine and browser; a run with no diagnostics report is invalid and rerun.

| Metric | Source |
| --- | --- |
| `frameWorkP95` | Built-in diagnostics (`?glassPerf=1`, `liquid-glass:performance` event) during the scroll workload |
| `rafP95` | `requestAnimationFrame` deltas sampled in the page during the same workload |
| Heap used after the workload | Median of five `performance.memory.usedJSHeapSize` samples after the workload |
| `fallbackFrames` | Built-in diagnostics fallback counter |
| Consumer core gzip | `scripts/perf-gate.mjs bundle`, tree-shaken esbuild bundle of `LiquidGlass`, `LiquidGlassScene` and `ScrollEdge`, gzip level 9 |
| Raw dist ESM gzip | All `dist/*.js` files, informational |

Bundle and performance deltas are reported with build ids, engine, viewport and workload details.
Run-to-run noise and headless limitations remain explicit; no automated threshold decides whether
a feature or release is accepted.

## Workload

Browser runs use the production demo page at a 1920x1200 viewport in headless Chrome.
The large viewport matters.
At small sizes the software GL rasterizer finishes inside the display budget and frame times saturate.
At 1920x1200 the frame cost is measurable end to end.

Each run loads `/?glassPerf=1`, waits for settle, then executes one fixed script.

1. Three heap samples are recorded before the workload.
2. A 4000px spacer makes the page scrollable.
3. Pointer move events sweep across the hero so interactive glare updates.
4. The window scrolls down in twenty 150px steps, holds, then scrolls back up.
5. The script waits past the 400ms diagnostics settle window so reports are emitted.
6. Five heap samples are recorded after the workload and reduced by median.
7. The script returns rAF percentiles, longtask totals, heap median and spread, and the
   diagnostics aggregates.

The same page, workload, and machine serve both versions.
Only the library build differs.
The baseline run serves npm `0.4.25` through the same demo code.
The current run serves the local `file:..` build.

## Environment record

Every measurement records the date, the Next build id served, the URL, and the viewport.
Results without a build id cannot be compared later.
Headless Chrome renders WebGL through SwiftShader.
Absolute milliseconds from this harness do not predict a phone.
Relative deltas between versions on the same harness are informational records.
Real device checks stay a separate manual step before release.

## Rerun commands

```sh
npm run build
node scripts/perf-gate.mjs bundle --baseline 0.4.25 --out perf-bundle.json
node scripts/perf-gate.mjs browser --label current --build-id "$(cat web/.next/BUILD_ID)" --runs 3 --out perf-current.json
```

For the baseline run, swap the demo dependency to the published version, rebuild, restart the server, and measure again.

```sh
cp web/package.json /tmp/web-package.json.bak
# set "react-liquid-glass-component" in web/package.json to the baseline version, for example "0.4.25"
cd web && yarn install && rm -rf .next && yarn build --webpack
PORT=3000 yarn start -p 3000
cd ..
node scripts/perf-gate.mjs browser --label baseline --build-id "$(cat web/.next/BUILD_ID)" --runs 3 --out perf-baseline.json
```

Restore the local dependency and rebuild before judging.

```sh
cp /tmp/web-package.json.bak web/package.json
cd web && yarn install --force && rm -rf .next && yarn build --webpack
PORT=3000 yarn start -p 3000
cd ..
node scripts/perf-gate.mjs compare --bundle perf-bundle.json --baseline perf-baseline.json --current perf-current.json
```

`compare` prints a report-only summary. It does not block a release on bundle or performance thresholds.

## Plan 06 report-only measurement (2026-12-29)

Bundle comparison against published `0.6.0` after lazy container and scene runtime loading plus
the group compositing passes:

```text
baseline 0.6.0 ESM gzip total 189467
current          ESM gzip total 208234
consumer LiquidGlass+LiquidGlassScene+ScrollEdge gzip baseline=187026 current=202045
statically reachable LiquidGlass-only eager gzip baseline=177085 current=49493 (-72.05%)
```

The perf-gate consumer bundle inlines dynamic chunks and does not credit laziness; the eager
reachability figure sums only statically imported ESM files. Raw dist includes the new WebGL
group passes and lazy chunks. All numbers are report-only with no threshold.

Browser verification: CSS coverage passed 130 checks in Chromium and 128 in Playwright WebKit
(no console errors); container checks passed 32 in both engines; managed scene passed 82
assertions and viewport assets 95 checks in Chromium. Firefox remains unverified because cached
Firefox 162 fails launch with `Could not find profile folder`. Real iPhone thermal behavior is
unverified without hardware.

## Latest measurement

Measured on 2026-12-23 with the commands above.
Current build id `Xz4us4n3m5blVp7At_H5e` served the local library build.
Baseline build id `-VMKiQrdXNpEEXuyc8tYM` served npm `0.4.18` through the same demo code.
Each browser metric below is the median of three runs.
Thresholds were fixed in this document before the runs and were not changed afterward.

| Metric | Baseline | Current | Delta | Rule | Result |
| --- | --- | --- | --- | --- | --- |
| frameWorkP95 median (ms) | 8.1 | 7.8 | -3.70% | At least 5% lower | FAIL |
| rafP95 median (ms) | 16.7 | 16.8 | +0.60% | No more than 5% higher | PASS |
| Heap used median (MB) | 9.47 | 7.99 | -15.64% | No more than 10% higher | PASS |
| fallbackFrames median | 0 | 0 | 0 | Not higher | PASS |
| ESM gzip total (bytes) | 136759 | 137723 | +0.70% | No more than 2% higher | PASS |

Per-run frameWorkP95 values were 7.8, 8.0, 7.6 for current and 7.4, 8.2, 8.1 for baseline.
A repeat baseline session measured a frameWorkP95 median of 7.7ms.
Run-to-run median noise is roughly 5% on this harness.
Heap readings also swung between sessions.
The guards pass under either baseline session.

Verdict is FAIL.
The current version is at parity with the baseline on frame work, with a measured improvement of 3.70% in the recorded pairing and 1.30% worse in the repeat pairing.
Neither pairing reaches the required 5% improvement.
This gate blocks claiming a performance improvement for this version until frame work drops by the required margin on this workload.
The next lever is profiling `frameWorkMs` hot paths in the scroll frame, not loosening the threshold.

## Optimization pass on 2026-12-23

The trace split says where the time goes.
With sub-timings collected, `compileMs` p95 is about 4.9ms and `setSceneMs` p95 is about 3.2ms.
`renderSubmitMs` p95 is 0.2ms on both versions.
Frame work on this page is compiler and setScene JS, not shader submission.
The glass-only and attached paths never run on the gate page.
The demagnification apron is inert there because every pane sits at magnification 1.

Behavior-preserving changes landed in this pass.

1. Studio shaders (WebGL and WebGPU) now compute the rim band, peak, and edge factor only for pixels inside the band.
   Interior pixels previously paid a division and a square root on every fragment.
   The computed values are identical inside the band.
2. The shader reuses the already computed normal length instead of measuring it twice per edge pixel.
3. The form-value rebuild checks element type before calling `closest()`.
   Most targets are not inputs, so most elements skip the ancestor walk.
4. The ancestor transform audit short-circuits property checks inline instead of building an array per ancestor.

Verification for this pass.
Typecheck and lint pass.
All 1579 tests pass.
A pressed-switch screenshot matches the tuned knob appearance from before the pass.

New measurements on the same workload.
Baseline frameWorkP95 medians across sessions were 7.7ms, 8.1ms, and 7.2ms.
Pre-optimization current trace median was 7.9ms.
Post-optimization sessions measured 7.5ms and 7.6ms medians.
Bundle gzip grew 0.75% against baseline, inside the 2% guard.
The gate verdict is still FAIL.
The primary pairing against the latest baseline trace is +4.17%, and every pairing stays inside run-to-run noise of roughly 10%.
The shader guard cuts GPU-side fragment work.
This harness caps rAF at 60fps and measures synchronous JS, so that saving is largely invisible to the primary metric.

Next levers, in order.

1. Make the harness see GPU time, for example with an offscreen timer query or a higher-fps stress scene.
2. Cut compile cost with incremental reuse when the scene subtree is unchanged between frames.
3. Diff setScene inputs so unchanged scenes skip re-collection.
4. Cache animation enumeration between frames when the animation list is unchanged.
5. Apply per-axis demagnification travel for large panes below magnification 1.
   That win is inert on the gate page and needs its own workload with the knob pressed.

## Optimization pass 2 on 2026-12-23

A CPU profile from `agent-browser profiler` during the gate workload puts most main-thread time in native DOM calls from JS.
Style and layout updates are the next bucket.
JS function self time is small next to those native calls.

Behavior-preserving changes in this pass.

1. The status report only writes the layered-visible attribute when its value changes.
2. The status dedupe key avoids `JSON.stringify` for ready and pending states.
3. The end-of-frame live-media scan reuses the value computed earlier in the frame when the compiled scene did not change.
4. The renderer allocates the layer slot map only when atlas batching is active.
5. A direct studio item pass was reverted because types require the spread form under `exactOptionalPropertyTypes`.

Verification for this pass.
Typecheck and lint pass.
All 1579 tests pass.
A pressed-switch screenshot matches the tuned knob appearance.

New measurements on the same workload.
Post-pass-2 frameWorkP95 median is 7.7ms.
Post-pass-2 frameWorkP50 median is 3.5ms, against 4.1ms after pass 1 and 3.3ms for the baseline trace.
Bundle gzip grew 0.79% against baseline, inside the 2% guard.
The gate verdict is still FAIL.
The primary pairing against the latest baseline trace is +6.94%.
All pairings remain inside session noise.
The remaining frame cost is compiler DOM walks and native style reads per remeasure frame.
Beating the gate now needs incremental compile reuse, which is an architectural change with its own visual verification round.

## Optimization pass 3 on 2026-12-23

Scope for this pass is overall frame cost, not any single control.
Changes reuse per-scene scratch collections in `setScene` instead of allocating five maps and sets per call.
Collection walks use plain loops instead of callbacks.
Frame setup skips the native-foreground filter pass when no native foreground root exists.
Frame setup also skips the viewport animation filter and the document animation filter when no canvas container is present.
The direction lookup stays uncached because the existing observers do not cover every `dir` change path.

Verification for this pass.
Typecheck and lint pass.
All 1579 tests pass.
A desktop screenshot matches the previous page appearance.

New measurements use five runs per session for a tighter median.
Post-pass-3 frameWorkP95 median is 7.4ms, against 7.7ms after pass 2 and 7.2ms for the baseline trace.
Post-pass-3 setSceneP95 median is 2.7ms, against 3.0ms after pass 2 and 2.8ms for the baseline trace.
Compile p95 is unchanged at 4.6ms.
Bundle gzip grew 0.83% against baseline, inside the 2% guard.
The gate verdict is still FAIL.
The primary pairing against the latest baseline trace is +2.78%.
Every pairing remains inside session noise.
Compiler DOM walks now dominate the remaining frame cost.
Incremental compile reuse remains the next architectural lever.

## Optimization pass 4 on 2026-12-23

Scope stays overall frame cost.
Changes collect layered items during the existing `setScene` walk instead of filtering afterwards.
Text measurement reuses one `Range` object per text node across compiles.
An upload fast path that skipped the connected-canvas check was reverted after two tests caught the stale-texture case.

Verification for this pass.
Typecheck and lint pass.
All 1579 tests pass.
A desktop screenshot matches the previous page appearance.

Fresh same-day measurements on the same workload.
Current sessions measured frameWorkP95 medians of 8.0ms and 7.7ms.
The baseline session between them measured 7.2ms.
Compile p95 was 4.8ms for current against 4.4ms for baseline.
SetScene p95 was 3.1ms and 3.2ms for current against 2.8ms for baseline.
The compiler source is unchanged against the baseline commit.
Registration diffs add no work on this page.
No code-level cause for the gap was identified in this pass.
Session drift and bundler output differences remain open hypotheses.
An interleaved A/B run that alternates builds several times is the next measurement step.
Incremental compile reuse remains the next architectural lever.

## Optimization passes 5 and 6 on 2026-12-23

Pass 5 tried a `setScene` fast path that skips retained sweeps and uploads when the bitmap set is unchanged.
Tests caught three stale cases before the fix was complete.
Bitmaps that resize, canvases that become connected, and bitmaps whose usage changes to mask all need the full path.
A fingerprint version passed all tests.
Pass 6 then removed the fast path entirely.
A/B sessions showed no reliable gain from it on this workload.
Filter results are now shared singletons in the compiler.
Computed 2D transform strings are parsed directly instead of constructing a `DOMMatrixReadOnly` per element.
Range reuse and a mutation-generation cache for protected roots were also tried and reverted after compile timings did not improve.

The local demo dependency now uses a symlink (`link:..`) instead of a copied directory.
Repeated `file:..` installs nested recursive copies until the disk filled.
The symlink removes that failure mode for local development.
It must still be replaced with the published npm version before any deploy.

Verification for these passes.
Typecheck and lint pass.
All 1579 tests pass.
Desktop screenshots match the previous page appearance.

Fresh same-day pairing after disk cleanup, five runs each.
Current frameWorkP95 median is 7.6ms.
Baseline frameWorkP95 median is 7.6ms.
Current compile p95 is 4.6ms against 4.8ms for baseline.
Current setScene p95 is 2.7ms against 2.9ms for baseline.
Current frameWorkP50 and baseline frameWorkP50 are both 3.4ms.
The current version now meets the better-or-equal target in this pairing.
The original gate rule still fails because it requires at least 5% improvement on the primary metric.
Older baseline sessions measured faster medians, down to 7.2ms.
Session variance remains larger than the remaining deltas.
Incremental compile reuse remains the next architectural lever for a clear margin.

## Optimization pass 7 on 2026-12-23

Idle pages with perpetual CSS animations recompiled and rendered every frame.
The scene now throttles animation-only recompiles to about 29fps when the page is not scrolled.
Scroll, dirty, resize, and fallback recovery frames still compile immediately.
The throttle reads the frame start time and the last compile time.
Fallback scenes are exempt so recovery is never delayed.

Verification for this pass.
Typecheck and lint pass.
All 1579 tests pass.
A drag test shows the switch knob following the pointer and committing on release.

Idle CPU profile over the same 8 second window.
Scripted animation time fell from 899ms to 384ms.
Scene frame time fell from 841ms to 321ms.
GPU task time fell from 160ms to 72ms.
Scroll workload frameWorkP95 median is 7.5ms against 7.6ms for the fresh baseline.
Scroll frames stay unthrottled, so interaction cost is unchanged.

## Optimization pass 8 on 2026-12-23

Drag feel on the demo switch comes from render scheduling, not from the spring constants.
Pointer moves used to set parent state and restart the spring loop on every event.
The spring hook now keeps one persistent loop per instance and only syncs targets.
Switch drag state lives in its own component, so pointer moves no longer re-render the whole showcase.
Pointer moves are coalesced to one update per animation frame.
The idle compile throttle is now exempt while a pointer is active.
The knob glass surface therefore tracks the finger at full frame rate during drag.
Pressing anywhere in the switch row including the label now starts the same lift and drag.
The switch button keeps its click handling for keyboard users.

Verification for this pass.
Typecheck and lint pass for the library and the web app.
All 1579 tests pass.
A label press shows the lifted knob and toggles on release.
A knob drag follows the pointer and commits on release.
Scroll workload frameWorkP95 median is 7.8ms in this session against 7.6ms for the fresh baseline.
Sub-timings are at parity within session noise.

## iOS optics pass on 2026-12-25

The iOS lens profile now uses an analytic distance field and normal in one
evaluation instead of five SDF samples, samples the blurred target once when
sharp mixing is not needed, skips dispersion channel splitting when either input
is zero, limits rim work to `max(2.2 × bezel, 6px)`, and skips the studio LCH
glare conversions. The studio branch also computes its finite-difference normal
only inside the refracting band.

All GLSL and WGSL shader templates are compacted at build time by the tsup
plugin in `tsup.config.ts`. Bundle gate against npm `0.4.18`:

| Metric | Baseline | Current | Delta | Rule | Result |
| --- | --- | --- | --- | --- | --- |
| ESM gzip total (bytes) | 136759 | 139217 | +1.80% | No more than 2% higher | PASS |

Current build id `kM1j1u6FgJR12SR18T1Ea` was measured on the scroll workload
with three runs (`--url http://127.0.0.1:3100/?glassPerf=1`):

- frameWorkP95 median 7.5 ms (P50 3.6 ms), compileP95 4.6 ms, setSceneP95 2.7 ms.
- rafP95 median 16.7 ms, fallbackFrames 0, heap used median 9.33 MB.

The current build also enables the iOS Regular baseline frost in the demo and
showcase. The 0.4.18 baseline browser pairing was not rerun in this pass, so the
primary 5% frame-work gate verdict is still pending that comparison. Library
typecheck, lint, all 1583 tests, the webpack demo build, and
`web/scripts/verify-ios-lens.mjs` (9 checks) pass. The existing
`verify-glass-edges`, `verify-glass-interior`, `verify-glass-thickness`,
`verify-scene-shadow`, and `verify-showcase-renderer` scripts pass.
`verify-managed-scene` fails its unchanged text-cache assertion at HEAD before
this pass as well.

## Parity push pass on 2026-12-28

This pass adds packaged `SegmentedControl` and `TabBar`, standalone media optics,
static scene canvas opt-in, public CSS tokens and accessibility media queries, and
removes the html2canvas runtime dependency. The scroll workload was not the target
of new optimization work; the gate results below record parity honestly.

### Runtime and interaction samples

`scripts/measure-parity.mjs` compared a clean `50e20d1` demo with published 0.4.25
against the current build. Both were served locally and measured with the same
workload at 390x844 DPR 3 and 1920x1200.

| Metric | Baseline | Current | Change |
| --- | ---: | ---: | ---: |
| Idle rAF requests, desktop (5 s) | 897 | 897 | 0 |
| Idle scene mutations, both viewports | 0 | 0 | 0 |
| Bottom tab drag mutations, mobile | 1567 | 895 | -42.9% |
| Segmented drag mutations, mobile | 1709 | 909 | -46.8% |
| Segmented drag mutations, desktop | 1710 | 918 | -46.3% |
| Drag long tasks / slow frames (>32 ms) | 0 / 0 | 0 / 0 | parity |
| ESM gzip total (bytes) | 139217 | 145978 | +4.86% |
| CSS gzip (bytes) | 1870 | 3030 | +62.03% |
| Tarball bytes / files | 294824 / 17 | 312681 / 17 | +6.06% |
| Runtime dependencies | `html2canvas` | none | removed |

Heap used is a single post-run sample and varied between 6.2 and 8.8 MB across
identical runs, so small heap differences are noise rather than a trend. Idle rAF
requests stay around 900 per 5 seconds because the demo's live background canvas
keeps the scene loop alive by design.

Fast path evidence from the demo drag at 1920x1200: 90 scene frame submissions
produced 2 to 3 unique scene generations (initial compile, focus on press, selection
commit). The baseline produced 90 unique generations for the same 90 frames.

Static scene canvas lab check: 0 rAF requests and 0 scene mutations over 10
seconds after settling with `data-liquid-glass-static`.

### Perf gate comparison

Three-run browser comparison used the same scroll workload on the baseline demo
(3101) and current demo (3100):

| Metric | Baseline 0.4.25 demo | Current | Delta | Rule | Result |
| --- | ---: | ---: | ---: | --- | --- |
| `frameWorkP95` median (ms) | 5.3 | 5.2 | -1.89% | At least -5% | FAIL |
| `rafP95` median (ms) | 16.8 | 16.7 | -0.60% | Max +5% | PASS |
| `heapUsedMB` median | 6.53 | 7.54 | +15.57% | Max +10% | FAIL |
| `fallbackFrames` median | 0 | 0 | 0 | Not higher | PASS |
| Bundle gzip vs 0.4.18 (bytes) | 136759 | 145978 | +6.74% | Max +2% | FAIL |

The strict gate verdict is FAIL: the pass did not claim a 5% scroll frame-work
improvement, the heap guard failed in this sample set while parity runs varied
widely, and the bundle grew for the new controls, CSS tokens and accessibility
rules. No scroll regression was measured in the primary or RAF metrics. Release
steps stay pending user order.

## Release hardening pass on 2026-12-28

This pass keeps the gate method honest before the next release. The gate baseline moves to the
latest published version before the branch, `0.4.25`. Heap now uses the median of three start
samples and five end samples with the samples and spread stored in each run. The bundle gate now
compares a tree-shaken consumer import of `LiquidGlass`, `LiquidGlassScene` and `ScrollEdge`
against the same import from the baseline tarball. Raw `dist/*.js` gzip totals are still printed
and stored, but they are informational.

Browser build id: `WC8qumRcLSUTNWGXpMW6j`, measured 2026-12-28 on the local demo at
`http://127.0.0.1:3100/?glassPerf=1`, three runs at 1920x1200 in headless Chrome.

| Metric | Baseline 0.4.25 | Current | Delta | Rule | Result |
| --- | ---: | ---: | ---: | --- | --- |
| `frameWorkP95` median (ms) | not rerun this session | 5.3 | n/a | At least -5% | FAIL |
| `rafP95` median (ms) | not rerun this session | 16.7 | n/a | Max +5% | not paired |
| Heap used median (MB) | not rerun this session | 7.54 | n/a | Max +10% | not paired |
| `fallbackFrames` median | not rerun this session | 0 | 0 | Not higher | PASS locally |
| Consumer core gzip (bytes) | 136998 | 146790 | +7.15% | Max +2% | FAIL |
| Raw dist ESM gzip (bytes) | 139217 | 148848 | +6.92% | informational | not gated |

Per-run `frameWorkP95` values were 5.2, 5.3 and 5.3 ms. `rafP95` values were 16.7, 16.8 and
16.7 ms. Heap medians were 7.543, 7.540 and 7.396 MB, with end-sample spreads of 1.136, 2.552
and 2.608 MB. The baseline browser pairing from the parity pass remains recorded above
(5.3 ms baseline against 5.2 ms parity current); the baseline demo was not rebuilt and rerun
for this hardening pass.

The verdict remains FAIL. No production scroll code changed in this pass because the
profiling evidence did not identify a defensible smaller optimization. The consumer bundle
grew with Firefox detection, generic container CSS sampling and static marker inheritance;
raw dist grew by the same order. Release steps stay pending explicit user order.

Verification for this pass: root typecheck, lint, 1665 tests, build and dist contract pass;
web lint (0 warnings) and webpack build pass; all demo verification scripts pass except
`verify-studio-renderer.mjs`, which requires an external reference checkout path and therefore
was not runnable in this environment.

## Generic container snapshot pass on 2026-12-29

This pass adds bounded scene-compiler snapshots for marked generic containers on WebKit and
Firefox, shared snapshot storage across panes, live child invalidation and static marker freeze
and resume. The strict scroll gate thresholds and baseline policy are unchanged.

Bundle command:
`node scripts/perf-gate.mjs bundle --baseline 0.5.0 --out <tmp>/rlh-container-bundle.json`.

| Metric | Baseline 0.5.0 | Current | Delta | Rule | Result |
| --- | ---: | ---: | ---: | --- | --- |
| Consumer core gzip (bytes) | 147476 | 149170 | +1.15% | Max +2% | PASS |
| Raw dist ESM gzip (bytes) | 149724 | 151491 | +1.18% | Informational | reported |

Browser performance build id `mG5jWEhV-6Hz0w9cAqo6n` was measured with three runs on the local
demo at `http://127.0.0.1:3100/?glassPerf=1`, 1920x1200 headless Chrome.

| Metric | Current median | Runs |
| --- | ---: | --- |
| `frameWorkP95` (ms) | 4.9 | 5.1, 4.8, 4.9 |
| `rafP95` (ms) | 16.7 | 16.7, 16.7, 16.7 |
| `heapUsedMB` | 6.733 | 6.788, 6.733, 6.732 |
| `fallbackFrames` | 0 | 0, 0, 0 |

The `0.5.0` baseline demo was not rebuilt and rerun in this pass, so browser pairing remains
unverified and the strict `0.4.25` gate verdict stays FAIL in the previous section. The bundle
guard against `0.5.0` passes at +1.15%.

Parity sample on the same build: mobile 390x844 DPR 3 idle rAF 600 over 5 seconds, mutations 0,
heap 5.801 MB, bottom tab mutations 913, segmented mutations 930; desktop 1920x1200 DPR 1 idle
rAF 600, mutations 0, heap 9.889 MB, segmented mutations 906; zero long tasks, slow frames 0
mobile and 1 desktop.

Container-specific verification: Chromium `web/scripts/verify-container-backdrop.mjs` passed 25
checks. WebKit lab checks at 390x844 DPR 3 measured child color mutation and live child animation
updating the optics canvas, 0 idle rAF before interactions and after stopping the live child, and
no console errors. Firefox runtime remains unverified because Playwright Firefox 162 failed
headless launch with `Could not find profile folder`. Headless measurements do not prove real
iPhone thermal behavior.

## CSS coverage pass on 2026-12-29

The user removed bundle-size and performance thresholds on 2026-12-29. Measurements remain
informational and no longer block feature work. The pass therefore restored and completed the
deferred coverage additions. Fallback boundaries recorded in this section were remaining at that
pass. The completion pass section below supersedes them.

Added coverage: conic and repeating gradients, gradient layer size/position/repeat, all Canvas
background blend modes, basic `clip-path` inset, circle, ellipse and polygon shapes, legacy
rectangular `clip`, single-layer linear/radial/conic gradient masks, multiple bounded text shadows
with combined stroke and gradient fill, gradient-clipped text, and isolated image color filter
chains with a Canvas capability probe.

Bundle command:
`node scripts/perf-gate.mjs bundle --baseline 0.5.0 --out <tmp>/rlh-final-bundle.json`.

| Metric | Baseline 0.5.0 | Current | Delta | Policy |
| --- | ---: | ---: | ---: | --- |
| Consumer core gzip (bytes) | 147476 | 154123 | +4.51% | reported only |
| Raw dist ESM gzip (bytes) | 149724 | 156486 | +4.52% | reported only |

Browser and regression verification: `verify-css-coverage.mjs` passed 42 checks in Chromium and
41 in Playwright WebKit (WebKit takes the documented image-filter fallback path because Canvas
`filter` is accepted but ignored); `verify-container-backdrop.mjs` passed 25 checks; responsive
33 route/viewport combinations passed; managed scene 82 assertions and viewport assets 95 checks
passed. Root suite: 154 files, 1703 tests. WebKit lab `?case=css-coverage` and
`?case=container` keep media WebGL output with no console errors. Firefox remains unverified
because cached Firefox 162 fails headless launch with `Could not find profile folder`.

Remaining fallback boundaries: general 2D transforms, filters on non-image elements and complex
backdrop chains, mix-blend-mode, complex masks, border images, list markers, open Shadow DOM,
overflow outside the marked container box and native editing controls.
Headless measurements do not prove real iPhone thermal behavior.

## CSS coverage completion pass on 2026-12-29

This pass adds the local coverage from plans 03, 04 and 05. New bounded paths cover multi-layer
gradient masks, advanced clip paths, simple border-image slices, dashed, dotted and double
borders, unequal rounded border widths, static list markers including
decimal-leading-zero, Greek and lower/upper latin aliases, text decorations with text
effects, pseudo-element generated text with bounded strings, escapes and supported
decorations and single URL backgrounds with supported size, position and repeat modes,
leaf element color filters
behind a Canvas pixel probe, four-value background positions, `space` and `round` repeats,
`calc()` gradient stops, static canvas and video `object-fit` and `object-position` subsets,
static leaf transforms through bounded sprites, bounded container overflow paint bounds with
region-aware sampling, extended backdrop-filter chains in the WebGL shader, a proven open Shadow
DOM subset and proven direct stacking order.

Bundle command run for this record:
`node scripts/perf-gate.mjs bundle --baseline 0.5.0 --out <tmp>/rlh-plan05-bundle.json`.

| Metric | Baseline 0.5.0 | Current | Delta | Policy |
| --- | ---: | ---: | ---: | --- |
| Consumer core gzip (bytes) | 147476 | 187037 | +26.83% | reported only |
| Raw dist ESM gzip (bytes) | 149724 | 189467 | +26.54% | reported only |

Root verification: 170 test files and 2123 tests pass. Typecheck, lint, build and the dist
contract pass. Web lint and the webpack build pass. The CSS coverage script passes 92 checks in
Chromium and 90 in Playwright WebKit with no console errors. WebKit takes the documented image and
leaf filter fallback branches because its Canvas 2D `filter` property is accepted without changing
pixels. The container script passes 32 checks in Chromium and Playwright WebKit; WebKit lab checks
for `?case=css-coverage` and `?case=container` keep media WebGL output with no console errors.
Responsive layout passes 33 route/viewport combinations, managed scene passes 82 assertions and
viewport assets passes 95 checks in Chromium. Firefox remains unverified because cached Firefox
162 fails headless launch with `Could not find profile folder`. No threshold or gate decides
acceptance. Headless measurements do not prove real iPhone thermal behavior.

## CSS 3D transforms pass on 2026-12-29

Report-only measurements against published 0.6.0 and the Plan 06 workspace:
raw dist ESM gzip 189,467 -> 220,559 bytes (+16.41%); perf-gate consumer metric
187,026 -> 214,400 bytes (+14.64%); splitting-aware `LiquidGlass`-only eager gzip
49,493 -> 49,495 bytes (+2 bytes). No threshold or gate was added.

3D helpers are imported inside the existing lazy scene/container runtime chunks.
Standalone `LiquidGlass` eager reachability is unchanged; a pure 2D managed
scene currently shares its lazy chunk with the 3D modules, recorded as an
explicit gap. Headless Chromium/WebKit checks pass 50 3D checks each; real
iPhone thermal behavior is unverified.

## Core engine hardening pass on 2026-12-29

Plan 08 added true 3D plane intersection rejection, bounded near-plane polygon
clipping, nested preserve-3d transform composition, containing-block proofs for
fixed/absolute placement under perspective roots and projected groups, and
projected plane/capture reuse counters in optional `?glassPerf=1` diagnostics.
Plan 11 extended the proof with an additive placement model for proven inner
perspective-only fixed anchors, painted preserve-3d box planes and fixed 3D roots
on proven viewport hosts; all measurements remain report-only without thresholds.
Plan 12 added pure plane slicing and projected polygon fragment planning. After
Plan 12, report-only bundle numbers against 0.6.0 are raw ESM gzip 189,467 ->
236,269 bytes (+24.7%), consumer gzip 187,026 -> 229,633 bytes (+22.78%),
managed scene 2D reachable 158,389 bytes, container 2D reachable 166,955 bytes
with zero 3D modules, and the 3D runtime module 21,846 bytes.
Test suite grew to 191 files and 2,584 tests; 3D browser coverage grew to 72
checks in Chromium and Playwright WebKit with zero console errors. CSS coverage
passes 131 Chromium / 129 WebKit checks, container backdrop 32 checks in both
engines, and managed scene 82 assertions in Chromium; the WebKit managed scene
probe stops at the unchanged legacy blur assertion (`Legacy blur changes
rendered pixels: 0`).

Report-only bundle measurements against published 0.6.0: raw dist ESM gzip
189,467 -> 225,966 bytes (+19.26%); perf-gate consumer metric
187,026 -> 219,810 bytes (+17.53%); splitting-aware `LiquidGlass`-only eager
gzip 49,495 -> 49,653 bytes (+158 bytes, +0.32%). No 3D module enters eager
reachability; the eager delta is the diagnostics cache counters. No threshold
or gate was added.

Report-only cache measurements: a Node microbenchmark over 4,000 iterations
(median of 5 runs) ran direct `planProjectedPlane` in 18.25 ms (4.56 µs/call)
versus 2.22 ms (0.55 µs/call) through a warm `createProjectedPlaneCache`
(8.22x). A Chromium managed compile of one projected group with a child
completed 60 timed compiles with median 0.3 ms, p95 0.7 ms, max 0.8 ms, and
cumulative counters of 120 projected plan hits, 2 misses, 60 capture reuses and
1 capture miss. The full `perf-gate browser` scroll workload was not rerun
because the demo stays pinned to published 0.6.0 and no paired baseline build
was produced; compile-reuse wall-clock and browser coverage probes above are
the report-only workload record for this pass.

Firefox launch remains unverified (`Could not find profile folder` with the
cached headless build). Real iPhone Safari sharpness, glass quality, scroll,
interaction and thermal behavior remain unverified without hardware. No commit,
push, publish, deploy or version bump was performed.

## Lazy 3D runtime pass on 2026-12-30

Plan 09 split the 3D runtime into its own lazy ESM chunk. A 2D-only managed
scene or container snapshot no longer reaches `matrix4`, `transform3d`,
projected-plane planning/caching/passes, plane intersection or the 3D
containing-block proof. A pure lexical detector recognizes 3D candidates. A
missing runtime produces `3D runtime is loading` and one shared chunk request.
When the chunk resolves, the scene or snapshot recompiles without partial
projected pixels. Forced load failure reports `3D runtime failed to load;
native HTML rendering remains active` and remains retryable. Optional
`?glassPerf=1` reports include bounded `runtime3d` counts (`requests`, `ready`,
`failed`).

Root verification: 192 test files and 2,761 tests pass. Typecheck, lint, build
and `node scripts/check-dist.mjs` pass. Web lint passes with the existing `<img>`
warning in `web/app/lab/page.tsx`; the webpack build passes. The lazy runtime
probe passes 47 checks in Chromium and 47 checks in Playwright WebKit with zero
console errors. Scene and container 2D fixtures request zero 3D chunks. 3D scene
and container fixtures request one 3D chunk; two concurrent scenes or two
concurrent containers share one request. Forced failure reports the explicit
reason, emits no projected item and succeeds on retry. 3D coverage passes 72
checks in both engines, CSS coverage 131 Chromium and 129 WebKit, container
backdrop 32 checks in both engines, and managed scene 82 assertions in Chromium.
The WebKit managed scene probe still stops at `Legacy blur changes rendered
pixels: 0`. Firefox launch still fails with `Could not find profile folder`.
Real iPhone Safari sharpness, glass quality, scroll, interaction and thermal
behavior remain unverified without hardware.

Report-only bundle measurements against published 0.6.0: raw dist ESM gzip
189,467 -> 229,637 bytes (+21.2%); perf-gate consumer metric 187,026 -> 223,229
bytes (+19.36%). Splitting-aware reachable gzip before to after Plan 09:
`scene-2d-eager` 165,429 -> 156,392 bytes (-9,037 bytes, -5.46%) with 7 -> 0
3D modules; `container-2d-eager` 172,635 -> 164,955 bytes (-7,680 bytes,
-4.45%) with 7 -> 0 3D modules. The dist 3D runtime chunk is 12,692 gzip bytes.
Source-entry `liquid-glass-eager` stays at 16,109 bytes. Paired dist-based
`LiquidGlass`-only eager gzip is 49,812 -> 50,408 bytes (+596 bytes, +1.2%)
from the shared 3D runtime loader entry inside the already eager loader module;
no 3D module enters eager reachability. No threshold or gate was added.

Report-only browser workload from the lazy probe (local server, 1280x900):
Chromium scene 2D ready in 191.2 ms and scene 3D in 172.8 ms; WebKit scene 2D
ready in 210 ms and scene 3D in 178 ms. Frame intervals stayed at 16.7 ms p50
and 16.8 ms p95 in Chromium and 10 ms p50 and 11 ms p95 in WebKit for both
modes. Container snapshots reached ready in 9.8 ms (2D) and 24.9 ms (3D) in
Chromium, and 12 ms (2D) and 28 ms (3D) in WebKit. These local numbers include
chunk fetch time and are report-only.

## Verification matrix pass on 2026-12-30

Plan 10 added the repo-owned Playwright browser matrix, cross-engine fixes,
CI workflows, lab fixtures and safe cleanup. The new `playwright` dependency is
development-only; runtime dependencies remain empty.

Root verification: 193 test files and 2,766 tests pass. Typecheck, lint, build
and `node scripts/check-dist.mjs` pass. Web lint passes with the existing `<img>`
warning and the webpack build passes with the synced local dist. Both CI
workflows were validated locally with a YAML parser and local command runs;
`actionlint` was unavailable and no GitHub-hosted run has occurred yet.

| Browser matrix probe | Chromium | Playwright WebKit | Firefox 162.0 |
| --- | ---: | ---: | ---: |
| 3D coverage | 135 pass | 135 pass | 135 pass |
| CSS coverage | 157 pass | 155 pass | 157 pass |
| Container backdrop | 32 pass | 32 pass | 32 pass |
| Managed scene | 82 pass | 82 pass | 82 pass |
| Contained scene scroll | 12 pass | 12 pass | 12 pass |
| Lazy 3D runtime | 57 pass | 58 pass | 58 pass |

Chromium and WebKit pass the complete matrix with zero console or page errors.
The WebKit managed scene now passes 82 assertions after `createDisplacementMapSvg`
replaced CSS `filter: blur(...)` inside the SVG image with an SVG
`<feGaussianBlur>` filter primitive that both engines rasterize. Chromium map
pixels differ by at most 2 of 255 per channel from the prior CSS filter, and all
Chromium assertions stay green. Firefox launches through the runner's temporary
`CFFIXED_USER_HOME` workaround on macOS 27 and now passes CSS coverage after
the marker geometry model normalizes engine marker box width and line metrics.

Plan 16 added a lazy standalone media optics runtime chunk. Report-only
`splitting-aware liquid-glass-eager` gzip dropped from 16,190 to 10,721 bytes
while the standalone optics runtime chunk is 5,822 bytes; raw dist ESM gzip is
237,304 bytes and consumer gzip 230,008 bytes. Chromium SVG panes request no
standalone runtime chunk; WebKit and Firefox marked panes share one chunk
request and one WebGL context.

Standalone Chromium probes through agent-browser pass: managed scene 82
assertions, glass edges, glass interior, glass thickness 135 assertions, iOS
lens 9 checks, viewport assets 95 checks, showcase renderer 97 assertions,
responsive layout 33 route and viewport combinations plus interactions, and
scene shadow 10 comparisons. The studio reference probe was skipped because
`LIQUID_GLASS_REFERENCE` is unset.

Lab views `?case=3d-coverage` and `?case=lazy-runtime` pass in Chromium and
WebKit with zero console errors. The lazy runtime view observes the 2D scene
ready and both shared 3D scenes pending then ready with loaded script resource
entries.

Report-only bundle measurements against published 0.6.0:

| Metric | 0.6.0 | Plan 10 | Delta |
| --- | ---: | ---: | ---: |
| Raw dist ESM gzip | 189467 | 229864 | +21.32% |
| Consumer metric gzip | 187026 | 223492 | +19.5% |

Splitting-aware source changes from Plan 09 to Plan 10:

| Measurement | Plan 09 | Plan 10 | Delta | 3D modules |
| --- | ---: | ---: | ---: | ---: |
| `liquid-glass-eager` reachable gzip | 16109 | 16190 | +81 | 0 |
| `scene-2d-eager` reachable gzip | 156392 | 156466 | +74 | 0 |
| `container-2d-eager` reachable gzip | 164955 | 165029 | +74 | 0 |
| `scene-3d-module` reachable gzip | 20168 | 20168 | 0 | 7 |

The dist 3D runtime chunk moved from 12,692 to 12,767 gzip bytes. All bundle
values remain report-only with no threshold or gate.

Report-only lazy probe workload on local headless browsers at 1280x900:

| Scenario | Chromium ready ms | WebKit ready ms | Firefox ready ms |
| --- | ---: | ---: | ---: |
| `scene-2d` | 1101.9 | 203 | 187 |
| `scene-3d` | 1150.2 | 172 | 178 |
| `scene-shared` | 1631.9 | 188 | 209 |
| `container-2d` | 268.5 | 12 | 12 |
| `container-3d` | 338.9 | 28 | 26 |
| `container-shared` | 339.4 | 33 | 31 |

Chromium frame intervals stayed at 16.7 ms p50 and p95; WebKit and Firefox
stayed at 10 ms p50 and 10 to 12 ms p95. Playwright Chromium headless shell
timings are not directly comparable to the earlier agent-browser Chromium
record, and none of these headless values prove real device thermal behavior.

Unverified boundaries remain: the studio
reference probe without an external checkout, CI green status until a
GitHub-hosted run, and all real iPhone checklist items in
`docs/knowledge/device-checklist.md`.

## Contained 3D scroll follow-up on 2026-12-30

A user-reported scroll follow-up on `?case=lazy-runtime` traced to two causes.
The lab scene classes inherited the base `min-height: 100vh`, making each
fixture viewport tall, and projected 3D scenes were marked `liveGeometry` even
though their items stay in document space. The lab now sets `min-height: 0` and
projected 3D items keep scroll-stable document geometry, so contained 3D scenes
use the existing host-local absolute canvas that scrolls with the compositor.
At 1280x800 and 390x844 all three canvases are absolute and track the host
content box inside the 1px border at every scroll step, zero scene-frame events
fire during scroll, and 3D pixels stay intact. The fix also sizes contained
canvases to the host padding box inside borders so WebKit does not count scene
canvas overflow as internal host scroll. Chromium also needs a layout read
between switching the canvas from fixed to absolute and sizing it. The React
contained scroll probe now verifies three 2D and shared 3D scenes in Chromium,
WebKit and Firefox with 12 checks each, and the 3D coverage probe reports 73
checks per engine with scroll-stable document geometry.

## Plan 19 low-risk fallback closure on 2026-12-30

Root verification: 194 test files and 2,900 tests pass. Typecheck, lint, build
and `node scripts/check-dist.mjs` pass. Web lint passes with the existing `<img>`
warning and the webpack build passes with temporary build output removed and
`web/tsconfig.json` restored.

Browser matrix results stay report-only and use fixed viewport, fixed DPR and
solid colors. Baseline before Phase 19 source edits was 3D coverage 135 and CSS
coverage 157 Chromium / 155 WebKit / 157 Firefox with zero errors.

| Browser matrix probe | Chromium | WebKit | Firefox |
| --- | ---: | ---: | ---: |
| 3D coverage | 141 | 141 | 141 |
| CSS coverage | 202 | 200 | 202 |
| Container backdrop | 32 | 32 | 32 |
| Managed scene | 82 | 82 | 82 |
| Contained scroll | 12 | 12 | 12 |
| Media optics sharing | 5 | 14 | 14 |
| Lazy 3D runtime | 57 | 58 | 58 |

Report-only bundle measurements against 0.6.0: raw dist ESM gzip
189,467 -> 238,813 bytes (+26.04%); perf-gate consumer metric 187,026 ->
231,609 bytes (+23.84%). Splitting-aware reachable gzip moved from Plan 17
values: `liquid-glass-eager` 10,720 -> 10,721; `scene-2d-eager` 159,627 ->
160,482 (+855); `container-2d-eager` 168,190 -> 169,044 (+854). The standalone
optics runtime stays 5,822 bytes and the 3D module stays 21,846 bytes. All
numbers are report-only with no threshold or gate.

Headless browser runs cannot prove real iPhone Safari sharpness, glass
quality, scroll, interaction or thermal behavior. On 2026-12-30 a physical
iPhone running iOS 27.2.1 Chrome iOS 159.0.8154.57 completed
`/device-checklist`: homepage managed scene ready in 177 ms with 11 panes, demo
scene ready with 5 panes, and the 20-second scroll workload reported 1200
frames, avg 60 fps, p50 17 ms, p95 18 ms, max 25 ms, zero long frames >34 ms.
These numbers are report-only with no threshold. Visual sharpness, touch drag
and rotation, thermal behavior, battery idle, keyboard focus,
reduced-motion/transparency/contrast toggles and real iPhone Safari remain
unverified. No commit, push, publish, deploy or version bump occurred.
