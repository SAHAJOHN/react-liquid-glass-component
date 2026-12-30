# Plan 09 lazy 3D runtime and bundle split

Date: 2026-12-30
Status: planned; implementation awaits explicit user order

## Context

Plans 06, 07 and 08 are implemented and pushed on `main` (`cf95d3d`, `27796da`).
The managed scene runtime already loads the scene compiler, renderer and container
capture behind dynamic imports, and the standalone `LiquidGlass` entry stays at
49,653 bytes gzip. The remaining bundle gap is that the lazy scene and container
runtimes still include every 3D helper in the same chunk graph:

- `src/scene/dom-scene.ts` imports `matrix4`, `transform3d`,
  `projected-plane-cache`, `plane-intersection` and `containing-block-3d` at
  module top level.
- `src/scene/renderer.ts` imports `projected-plane-pass` and
  `projected-plane-plan` at module top level.
- `src/container-snapshot.ts` imports `createSceneCompiler`, so container
  snapshots inherit the same 3D payload even for pure 2D DOM snapshots.

Current report-only measurements after Plan 08 and the 27796da fixes:

- Raw dist ESM gzip: 225,966 bytes against 189,467 bytes for published `0.6.0`.
- Consumer `LiquidGlass + LiquidGlassScene + ScrollEdge` gzip: 219,810 bytes
  against 187,026 bytes for `0.6.0`.
- Splitting-aware `LiquidGlass`-only eager gzip: 49,653 bytes.
- Headless WebKit 1280x900: 3D homepage around 10 ms/frame; 2D standalone mode
  around 15.8 ms/frame because ten separate WebGL panes resample the animated
  backdrop every frame.

The last gap was recorded in Plan 07 Phase 11 and Plan 08 Phase 4. Plan 09 splits
the 3D runtime into its own lazy chunk while keeping compile synchronous and
preserving all 2D and 3D behavior.

## Scope

Included:

- A 3D runtime boundary that owns `matrix4`, `transform3d`,
  `projected-plane-plan`, `projected-plane-cache`, `projected-plane-pass`,
  `plane-intersection` and the 3D containing-block proof.
- A lightweight detector for 3D transform candidates that does not pull `matrix4`
  or `transform3d` into the 2D runtime.
- Compiler and renderer dependency injection for the loaded 3D runtime. When a
  scene or container needs 3D content before that chunk is loaded, it reports a
  pending loading issue, requests one shared chunk load, and recompiles after the
  load resolves.
- Container snapshot integration with the same shared loader and loading status,
  keeping the synchronous CSS background painter as the first-paint fast path.
- Failure, retry, cancel and dispose handling for concurrent scenes, containers
  and nested group compilers.
- Browser probes that prove a 2D-only scene and a 2D-only container snapshot do
  not request the 3D chunk, while the first 3D use loads it once and renders the
  same pixels.
- Report-only bundle and workload measurements, updated docs and decision notes.

Excluded:

- Changing 3D optics, plane slicing, 3D glass panes, containing-block support or
  any existing 2D/3D fallback boundary.
- New CSS coverage, new public exports, new runtime dependencies, bundle
  thresholds or performance gates.
- Lazy split inside `LiquidGlassScene` public component code beyond the scene
  runtime loader.
- Commit, push, publish, deploy or version bump without explicit user order.

## Constraints

- React and React DOM stay peer dependencies at `>=18`; runtime dependencies stay
  empty. Keep every current public export and fallback class unchanged.
- Keep DOM ownership, accessibility, focus behavior and `data-liquid-glass-*`
  attributes unchanged.
- Preserve compiled item shapes, cache keys, budget limits (4096 px per side and
  2,000,000 nested pixels), and all current pixel results when the 3D runtime is
  present.
- A missing 3D runtime must never produce partial 3D pixels. It produces only a
  pending issue until the chunk resolves; a failed load falls back explicitly.
- Keep the 2D compile path synchronous. Do not convert `compile`, `render` or
  `createSceneCompiler` to async APIs.
- Keep the synchronous container CSS background painter first; snapshot loading
  and 3D chunk loading must not block it.
- Detection must be conservative and fail toward requesting the 3D runtime rather
  than silently changing 3D behavior. False positives only cost one lazy load;
  false negatives are not allowed.
- Shared files (`dom-scene.ts`, `renderer.ts`, `container-snapshot.ts`,
  `scene-runtime-loader.ts`, `use-scene.ts`) keep one integrator per wave. Pure
  detector and helper modules may run in parallel.
- Browser evidence runs Chromium and Playwright WebKit. Firefox and real iPhone
  status stay explicit and unverified when unavailable.
- Never mention the comparison library name, URL or attribute names. Never commit
  `web/public/__review__/` or screenshots. Close every agent-browser session.

## Alternatives

- **Chosen: dependency injection plus two-phase compile with a shared 3D loader.**
  The 2D runtime accepts an optional `Scene3DHost`. A pure detector recognizes a
  3D candidate before any 3D helper is called. Missing host module emits a pending
  issue and requests the shared chunk; after the chunk resolves, the compiler is
  recreated with the module and normal synchronous compilation continues. This
  gives a real 2D-only chunk reduction without changing the compiler contract.
- **Rejected: build-time chunk split that still loads 3D with every scene.**
  Splitting files without moving the load trigger would not reduce bytes for 2D
  managed scenes or container snapshots.
- **Rejected: duplicate a tiny 3D parser in the 2D runtime.** Two parsers would
  drift on transform syntax, `uses3d` and error reasons. The detector stays
  intentionally lexical and conservative; the real parser remains one module.
- **Rejected: make the compiler asynchronously await dynamic imports.** It would
  ripple through `use-scene`, `container-snapshot`, renderer calls, tests and
  public types for no extra correctness.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: baseline and measurement lever](phase-0-baseline-and-levers.md) | new measurement/network probe script, baseline decision note | @comprehensive-script, @research | none |
| 1 | [Phase 1: 3D detector and runtime entry](phase-1-3d-detector-and-runtime-entry.md) | new `src/scene/scene-3d-runtime.ts`, new detector helper, split containing-block helpers, new tests | @typescript, @javascript | 0 |
| 2 | [Phase 2: compiler and renderer injection](phase-2-compiler-renderer-injection.md) | `dom-scene.ts`, `renderer.ts`, `scene-runtime-loader.ts`, `use-scene.ts`, `continuity.ts`, tests | @javascript, @typescript | 1 |
| 3 | [Phase 3: container snapshot integration](phase-3-container-snapshot.md) | `container-snapshot.ts`, container tests and loader wiring | @javascript | 2 |
| 4 | [Phase 4: lifecycle, failure and reuse](phase-4-lifecycle-failure-reuse.md) | loader cancel/retry tests, lifecycle tests, bounded diagnostics counters | @javascript, @codereview | 2, 3 |
| 5 | [Phase 5: verification, measurements and docs](phase-5-verification-measurements-docs.md) | browser probes, decision summary, `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/*` | @comprehensive-script, @documentation, @codereview | 0-4 |

## Definition of done

1. A 2D-only managed scene and a 2D-only container snapshot load no 3D runtime
   chunk in Chromium and Playwright WebKit, proven by resource/network probes.
2. The first 3D use in a managed scene or marked container requests one shared 3D
   chunk, reports a pending loading state without partial pixels, and renders the
   same pixels as the current implementation after the chunk resolves.
3. Chunk load failure reports an explicit fallback reason and remains retryable.
   Unmount, disposal, cancel and concurrent scene/container mounts leave no stale
   compilers, lost pixels or active agent-browser sessions.
4. All existing root and web checks pass, including 3D coverage (72 checks each
   engine), CSS coverage (131 Chromium / 129 WebKit), container backdrop (32
   checks), managed scene assertions and dist contract checks.
5. Report-only bundle measurements show the 2D-only scene/container chunk
   reduction and updated totals against `0.6.0` and commit `27796da`; no threshold
   or gate is added. Shipped docs and decision notes are current.

## Applicable skills

- `poteto-mode` for the full implementation pass, with principle names recorded
  per decision.
- **Foundational Thinking** before changing the compiler/renderer data flow.
- **Boundary Discipline** around the runtime host and pending issue contract.
- **Sequence Verifiable Units** for the wave order above.
- **Prove It Works** via real browser network and pixel probes.
- **Build the Lever** for the reusable lazy-chunk probe and bundle measurement.
- **the how skill** over the scene runtime loader, compiler and renderer before
  editing shared modules.
- **unslop** for any shipped prose surface and decision notes.
- `/deslop` over the implementation diff before any later commit order.
