# Plan 09 lazy 3D runtime decision summary

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased

## Implemented

- Phase 0: added `scripts/measure-lazy-split.mjs` and recorded the clean
  `27796da` baseline in `decisions/phase-0-baseline.md`. Baseline 2D scene
  reachable gzip was 165429 bytes and 2D container reachable gzip was 172635
  bytes, both reaching all seven 3D modules. Raw dist ESM gzip was 226069 bytes
  and the consumer metric was 219921 bytes. No threshold or gate was added.
- Phase 1: added pure `scene-3d-detector.ts` with 157 unit tests, including a
  parser parity sweep that never misses a ready `planTransform3D` style with
  `uses3d: true`. Added `scene-3d-runtime.ts` as the single 3D runtime value
  object and `scene-3d-host.ts` with the pending and failure issue constants and
  the `Scene3DHost` contract. Split `containing-block.ts` so fixed and absolute
  containing-block helpers stay in the 2D runtime while `containing-block-3d.ts`
  keeps the 3D proof.
- Phase 2: removed static 3D imports from `dom-scene.ts` and `renderer.ts`.
  The compiler receives an optional `Scene3DHost`; the renderer receives an
  optional synchronous 3D provider getter. The detector runs before any 3D
  helper. A missing runtime adds `3D runtime is loading`, calls `request()` once
  per compile and emits no projected items. Pending compilation filters the 2D
  transform fallback issue so the pending state stays pure loading. Extended
  `scene-runtime-loader.ts` with shared `loadScene3DRuntime` and
  `currentScene3DRuntime` exports, per-loader `load3D`, `current3D` and
  `threeDStatus`, shared in-flight promise, failure retry and cancel isolation.
  `use-scene.ts` reports pending status without drawing, recompiles after load
  resolution and reports the explicit failure reason. Nested group compilers
  inherit the same host.
- Phase 3: `container-snapshot.ts` passes an entry-scoped 3D host backed by the
  shared loader to its compiler and passes `currentScene3DRuntime` to the shared
  snapshot renderer. Pending issues return `{ status: 'loading', issues }`,
  keep the entry dirty, and notify subscribers on resolution or failure. The
  synchronous CSS background painter remains the first-paint fallback.
- Phase 4: added lifecycle tests for loader sharing, cancel, failure and retry,
  compiler pending to ready parity, explicit failure, preserve-3d pending, 2D
  no-request behavior, scene pending to ready, scene failure, unmount and
  container dispose before 3D resolution. Added bounded optional `runtime3d`
  counters (`requests`, `ready`, `failed`) to the existing `?glassPerf=1`
  report without thresholds.
- Phase 5: ran root and web checks, Chromium and Playwright WebKit probes, the
  report-only bundle and workload measurements, and updated `AGENT-GUIDE.md`,
  `README.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md` and `docs/knowledge/setup.md`. Detailed
  verification is in `decisions/phase-5-verification.md`.

## Architecture choices

| Choice | Rationale | Rejected alternative |
| --- | --- | --- |
| Optional `Scene3DHost` plus two-phase synchronous compile | Keeps compile and render synchronous, preserves every 2D/3D pixel result and produces a real 2D-only chunk reduction | Async compile would ripple through scenes, containers, tests and types |
| Pure lexical detector with conservative false positives | Finds 3D candidates without pulling matrix math into 2D; never misses a ready `uses3d` style | A second full 3D parser would drift from `transform3d` |
| One shared lazy 3D runtime chunk | One network request for concurrent scenes and containers, failed loads retry, cancel stays per loader | Build-time split that still loads 3D on every scene gives no 2D win |
| Pending issue and explicit failure issue | Prevents partial 3D pixels and gives the scene and snapshot paths a stable loading and fallback contract | Silent omission would hide fallback boundaries |
| Separate `containing-block.ts` | Fixed/absolute helper checks are needed by the 2D geometry path and must not pull the 3D proof | Keeping the proof and helpers together kept 3D code in the 2D chunk |

## Verification summary

- Root suite: 192 files, 2761 tests passed. Typecheck, lint, build and dist
  contract passed.
- Web: lint passed with the existing `<img>` warning; webpack build passed.
- Lazy probe: 47 checks in Chromium and 47 in WebKit with zero console errors.
  2D scenes and containers request no 3D chunk. 3D scenes and containers request
  one chunk. Two concurrent scenes or containers share one request. Forced
  failure reports the explicit reason with no projected item and retry succeeds.
- Regression matrix: 3D coverage 72 checks in both engines; CSS coverage 131
  Chromium and 129 WebKit; container backdrop 32 checks in both engines; managed
  scene 82 assertions in Chromium. WebKit managed scene still stops at the
  unchanged legacy blur assertion.
- Bundle report: 2D scene reachable gzip 165429 -> 156392 bytes (-5.46%) and
  container reachable gzip 172635 -> 164955 bytes (-4.45%), both with zero 3D
  modules. Raw dist ESM gzip 189467 -> 229637 bytes (+21.2%), consumer metric
  187026 -> 223229 bytes (+19.36%), dist 3D chunk 12692 gzip bytes. No 3D module
  enters eager reachability. Paired dist eager gzip 49812 -> 50408 bytes (+596
  bytes) through the shared loader entry in the already eager loader module.
- Firefox failed to launch with `Could not find profile folder`. Real iPhone
  Safari sharpness, glass quality, scroll, interaction and thermal behavior
  remain unverified without hardware. Headless Chromium and WebKit evidence
  cannot prove thermal behavior.
- No commit, push, publish, deploy or version bump was performed.
  `web/public/__review__/` remains untracked. Every agent-browser session was
  closed.

## Applied principles

- **Foundational Thinking** set the runtime value object, host contract and
  shared loader state before compiler changes.
- **Boundary Discipline** kept validation and error handling in the loader and
  host boundary while the detector stayed a pure function.
- **Type System Discipline** modeled the 3D runtime and host as explicit types
  and kept illegal partial pending states out of projected items.
- **Separate Before Serializing Shared State** made each snapshot entry own its
  host while sharing one module-level lazy promise.
- **Sequence Verifiable Units** landed detector, compiler/renderer, container
  and lifecycle layers with targeted checks before the full matrix.
- **Build the Lever** added the splitting-aware measurement script and lazy
  runtime probe so a reviewer can rerun the proof.
- **Prove It Works** verified with real browser resource, pixel, status and
  failure probes in Chromium and WebKit, not only unit tests.
