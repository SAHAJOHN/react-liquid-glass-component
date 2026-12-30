# Plan 16 standalone LiquidGlass eager bundle reduction

Date: 2026-12-30
Status: proposed plan; implementation awaits explicit user order

## Context

Plan 09 split the managed scene, container snapshot and 3D runtime into lazy
ESM chunks. The standalone `LiquidGlass` eager entry still statically reaches
the standalone media-optics modules because `LiquidGlass.tsx` imports
`useMediaOptics`, which statically imports `container-backdrop` and
`webgl-refraction`. The current splitting-aware `liquid-glass-eager` measurement
reports 16,190 reachable gzip bytes; the perf-gate consumer metric includes all
chunks at 223,492 bytes.

Chromium's standalone glass path uses the SVG backdrop filter and does not need
media-optics WebGL for ordinary DOM. WebKit and Firefox need media optics for
marked media and containers, but the runtime can load after paint while the CSS
frost and rim fallback remains visible. Reducing this eager set makes the
standalone component lighter for every consumer without changing behavior.

## Scope

Included:

- Baseline module graph and a splitting-aware measurement for standalone
  `LiquidGlass` eager modules and the standalone media-optics runtime chunk.
- A lazy standalone media-optics runtime boundary for `webgl-refraction`,
  `container-backdrop`, lazy container capture imports and their helpers.
- Pending, failure, cancel, retry and shared-load semantics for standalone
  panes, reusing the patterns established by `scene-runtime-loader` without
  pulling scene runtime code into the standalone entry.
- Preserve synchronous CSS fallback paint, SVG-filter path on Chromium, SSR
  first render, DOM ownership, classes, markers, accessibility and fallback
  rejection behavior.
- New browser probe for resource requests and pixels in Chromium, WebKit and
  Firefox, plus report-only bundle and workload records and docs.

Excluded:

- Changing the managed scene renderer, container snapshot renderer, plane
  slicing, containing blocks or 3D glass panes.
- Changing public exports, component props, CSS class names or runtime
  dependencies.
- Changing the SVG displacement map behavior or adding performance thresholds.
- Commit, push, publish, deploy or version bump without explicit user order.

## Constraints

- Runtime `dependencies` stays empty; React and React DOM peer ranges stay
  `>=18`; public exports and `use client` directives stay unchanged.
- Keep ESM lazy chunks browser-only dynamic imports. Preserve CJS output
  contract and verify `node scripts/check-dist.mjs` and `npm pack --dry-run`.
- No partial WebGL pixels or blank panes while the chunk loads. Pending and
  failure states keep the CSS fallback presentation.
- Two standalone panes needing media optics share one runtime load; failed loads
  retry on a later request or prop change and cancelled loads do not poison a
  later mount.
- Standalone previews must load no new runtime chunk on the Chromium SVG-filter
  path unless a marked source or media-optics engine requires it.
- Keep SSR output identical for first paint; no top-level DOM reads or dynamic
  import during render.
- Close every browser session. No comparison library references in any file.
- No commit, push, publish, deploy or version bump without explicit user order.

## Alternatives

- **Chosen: lazy standalone media-optics runtime chunk behind a small eager
  state and detector boundary.** It gives a measurable eager reduction while
  preserving the synchronous CSS fallback and existing DOM contract.
- **Rejected: move only one shader module to a dynamic import while leaving
  container painters eager.** It produces a smaller win and leaves a mixed
  runtime boundary.
- **Rejected: lazy-load `LiquidGlass` itself.** The component and its CSS
  fallback are needed on first render and public exports must stay synchronous.
- **Rejected: replace media optics with CSS-only fallback on WebKit and
  Firefox.** That removes documented marked media optics behavior.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: baseline graph and target split](phase-0-baseline-graph.md) | measurement script/logs outside repo, decision note, no source edits | @research, @typescript | Plan 10 |
| 1 | [Phase 1: standalone optics detector and loader](phase-1-detector-loader.md) | new pure detector/loader module, unit tests | @typescript, @javascript | 0 |
| 2 | [Phase 2: lazy media-optics runtime and LiquidGlass migration](phase-2-lazy-runtime-migration.md) | `LiquidGlass.tsx`, `media-optics.ts`, runtime entry, tests | @frontend-nextjs, @javascript | 1 |
| 3 | [Phase 3: lifecycle probes and fallback parity](phase-3-lifecycle-probes.md) | new browser probe, matrix entry, lifecycle tests | @javascript, @debugging | 2 |
| 4 | [Phase 4: verification, measurements and docs](phase-4-verification-docs.md) | decision notes, AGENT-GUIDE, README, knowledge docs | @documentation, @comprehensive-script, @codereview | 0-3 |

## Definition of done

1. A Chromium standalone `LiquidGlass` without marked media requests zero
   standalone media-optics chunks and renders the same SVG-filter pixels.
2. Multiple WebKit or Firefox standalone panes share one standalone media-optics
   chunk request and keep pixels, fallback, live/static and container behavior.
3. Standalone pending, failure, cancel, retry and unmount cases emit no partial
   pixels, no stale callbacks and no leaked animation/WebGL work.
4. Splitting-aware eager gzip and new runtime chunk sizes are recorded report
   only; no threshold or gate is added. Existing scene/container/3D splitting
   measurements do not regress beyond documented values.
5. Root tests, typecheck, lint, build, dist contract, web lint, webpack build
   and all browser probes pass in Chromium, WebKit and Firefox with existing
   check counts preserved.
6. Docs and decision notes are current. No commit, push, publish, deploy or
   version bump occurs without explicit user order.

## Applicable skills

- `poteto-mode` with **Foundational Thinking** for the standalone runtime
  boundary and loader state.
- **Boundary Discipline** for keeping the eager component separate from the
  lazy optics runtime.
- **Type System Discipline** for explicit pending, ready and failed states.
- **Make Operations Idempotent** for shared load, retry and cancel behavior.
- **Build the Lever** for a reusable splitting-aware standalone measurement.
- **Prove It Works** for real browser resource and pixel probes.
