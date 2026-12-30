# Plan 15 shared standalone media-optics renderer

Date: 2026-12-30
Status: proposed plan; implementation awaits explicit user order

## Context

On WebKit and Firefox, standalone `LiquidGlass` over marked media and marked
containers renders through `useMediaOptics` in `src/media-optics.ts`. Each pane
currently creates its own `createWebGLRefraction(output)` renderer with its own
WebGL context, its own sample canvas and its own redraw scheduling. Multiple
panes on one page therefore multiply WebGL contexts and can hit browser context
limits, trigger context loss and increase memory and frame work.

The managed scene already shares one WebGL renderer and one frame across panes.
Standalone media optics does not yet share a renderer across multiple panes.
The marked container path also creates a lazy `ContainerCapture` per pane when
snapshot compilation is needed; Phase 0 measures both context sources before
choosing the exact shared boundary.

## Scope

Included:

- Measurement and inventory of standalone WebGL contexts per pane, per page and
  per browser for marked images, videos, canvases, generic containers and
  lazy container snapshots.
- A document-level shared standalone optics coordinator that owns one bounded
  WebGL refraction renderer per document or one bounded pool where a single
  context cannot satisfy independent sizes.
- Per-pane 2D presentation surfaces for standalone panes, fed from the shared
  renderer without changing public components, DOM structure, class names,
  markers or accessibility attributes.
- Ref-counted pane registration, shared frame scheduling, visibility and idle
  rules, reduced-motion behavior, context-loss recovery and disposal.
- Browser probes for pixel parity and WebGL context counts in Chromium, WebKit
  and Firefox, plus lab fixture and docs.

Excluded:

- Changing the managed `LiquidGlassScene` renderer, which already shares one
  WebGL context.
- Changing scene compiler, container snapshot compiler, 3D projection, glass
  pane projection or plane slicing.
- Public API changes, runtime dependencies, bundle or performance thresholds.
- Commit, push, publish, deploy or version bump without explicit user order.

## Constraints

- Keep the existing synchronous CSS background painter and CSS frost/rim
  fallbacks. A shared renderer that is not loaded or fails must leave the
  current fallback visible with no blank pane.
- Keep standalone glass classes, DOM ownership, `data-liquid-glass-*`
  attributes, hit testing and accessibility unchanged.
- Preserve pixel outputs for Chromium SVG-filter panes and WebKit/Firefox media
  optics panes. Pixel probes must use fixed viewport, DPR and solid colors.
- Keep lazy container capture behavior and `data-liquid-glass-static` live/static
  semantics unchanged.
- Shared renderer lifecycle must be SSR-safe, unmount-safe, cancel-safe and
  retryable after failure or context loss. Do not start rAF loops while idle,
  hidden or offscreen.
- Respect `prefers-reduced-motion`, reduced transparency, contrast and forced
  colors behavior already used by standalone panes.
- Close every browser context and page. No comparison library references in any
  file.
- No commit, push, publish, deploy or version bump without explicit user order.

## Alternatives

- **Chosen: one shared standalone WebGL refraction renderer per document with
  per-pane 2D presentation canvases, bounded by Phase 0 measurements.**
  It gives one WebGL context to many panes and keeps pane geometry, DOM and
  fallback separated from shader rendering.
- **Rejected: keep one WebGL context per pane and add context-loss recovery
  only.** This tolerates the symptom but multiplies memory and GPU work.
- **Rejected: draw every standalone pane directly in one shared WebGL canvas.**
  It would move ownership away from each pane, complicate hit testing,
  scrolling, clipping and fallback visibility, and change DOM class contracts.
- **Rejected: merge standalone optics into `LiquidGlassScene`.** Standalone
  panes outside a scene must remain independently mountable and must keep the
  SVG filter path on Chromium.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: baseline contexts and prototype decision](phase-0-baseline-contexts.md) | measurement script/raw output outside repo, decision note, no engine edits | @research, @javascript | Plan 10 |
| 1 | [Phase 1: shared optics coordinator core](phase-1-shared-optics-coordinator.md) | new pure/shared module, unit tests with fake WebGL | @typescript, @javascript | 0 |
| 2 | [Phase 2: standalone pane migration and lab fixture](phase-2-standalone-migration.md) | `media-optics.ts`, `LiquidGlass.tsx`, lab fixture, tests | @frontend-nextjs, @javascript | 1 |
| 3 | [Phase 3: lifecycle parity and browser probes](phase-3-lifecycle-parity-probes.md) | coordinator lifecycle, fallback/lost tests, Playwright probe | @javascript, @debugging | 2 |
| 4 | [Phase 4: verification, measurements and docs](phase-4-verification-docs.md) | decision notes, AGENT-GUIDE, README, knowledge docs | @documentation, @comprehensive-script, @codereview | 0-3 |

## Definition of done

1. Multiple standalone marked media and container panes on one page use one
   shared WebGL refraction renderer context per document or the bounded pool
   chosen in Phase 0, measured by a browser probe.
2. Chromium SVG-filter path pixels remain unchanged; WebKit and Firefox media
   optics pixels remain within the existing probe tolerances with no console or
   page errors.
3. Live video/canvas panes, paused/static panes, hidden/offscreen panes,
   reduced motion, static markers, container background painter, lazy snapshot
   capture and context loss all keep documented behavior and cleanup.
4. Unmount, dispose, duplicate registration and failed renderer setup leave no
   leaked contexts, textures, animation frames or stale callbacks.
5. Report-only bundle, context and workload measurements are recorded with no
   threshold or gate.
6. Docs and decision notes are current. No commit, push, publish, deploy or
   version bump occurs without explicit user order.

## Applicable skills

- `poteto-mode` with **Exhaust the Design Space** for shared context and
  presentation canvas options.
- **Foundational Thinking** for coordinator ownership, pane registration and
  frame scheduling.
- **Boundary Discipline** for DOM/presentation versus WebGL renderer ownership.
- **Type System Discipline** for explicit pane and lifecycle states.
- **Separate Before Serializing Shared State** for per-pane registration and
  document-level renderer coordination.
- **Build the Lever** for a repeatable multi-pane context probe.
- **Prove It Works** for real Chromium, WebKit and Firefox evidence.
