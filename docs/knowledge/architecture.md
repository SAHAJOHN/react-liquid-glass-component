---
title: 'Architecture'
project: 'react-liquid-glass-component'
type: 'architecture'
status: '✅ Active'
last_updated: '2026-12-30'
ai_context: 'Internal architecture of LiquidGlass. SVG filter pipeline, standalone media optics, scene compiler, fallback chain and SSR considerations.'
related:
  - 'api'
  - 'setup'
tags:
  - 'architecture'
  - 'svg-filters'
  - 'react'
---

# Architecture

## Overview

For the managed `LiquidGlassScene` renderer, automatic DOM compilation and shared-frame
WebGL composition, see [Managed scene and showcase](canvas-showcase.md). The pipeline below
describes standalone `LiquidGlass` usage outside that wrapper.

`LiquidGlass` is a React component that renders children inside a visually distorted glass pane. It uses an **SVG filter pipeline** for the liquid/glass effect, with a CSS `backdrop-filter` fallback for browsers that don't support the SVG approach.

```
┌──────────────────────────────────┐
│   <LiquidGlassStyled> (root)     │
│  ┌────────────────────────────┐  │
│  │  <svg> (hidden filter)     │  │
│  │  • feImage                │  │
│  │  • feDisplacementMap ×3   │  │
│  │  • feColorMatrix ×3       │  │
│  │  • feBlend ×2             │  │
│  │  • feGaussianBlur         │  │
│  └────────────────────────────┘  │
│  ┌────────────────────────────┐  │
│  │  .liquid-glass__content    │  │
│  │  │   {children}          │  │
│  └────────────────────────────┘  │
└──────────────────────────────────┘
```

---

## SVG Filter Pipeline

The liquid glass effect is achieved through a multi-stage SVG filter:

### 1. Displacement Map Generation

`feImage` loads an inline SVG created dynamically via `generateDisplacementMap()`:

- A gradient tile with red (horizontal) and blue (vertical) linear gradients
- An inset rectangle with configurable `brightness`, `opacity`, and `blur`
- The `mixBlendMode` controls how the red/blue gradient layers composite

### 2. Channel Displacement

Three `feDisplacementMap` elements apply distortion to each RGB channel:

| Channel | Displacement Source | Extra Offset |
|---------|-------------------|--------------|
| Red     | `xChannel` (default: R) | `redOffset` |
| Green   | `xChannel` (default: R) | `greenOffset` |
| Blue    | `yChannel` (default: G) | `blueOffset` |

Each channel uses `distortionScale + offset` as the displacement scale.

### 3. Color Matrices

After displacement, `feColorMatrix` isolates each channel:

- Red: `[1 0 0 0 0 / 0 0 0 0 0 / 0 0 0 0 0 / 0 0 0 1 0]`
- Green: `[0 0 0 0 0 / 0 1 0 0 0 / 0 0 0 0 0 / 0 0 0 1 0]`
- Blue: `[0 0 0 0 0 / 0 0 0 0 0 / 0 0 1 0 0 / 0 0 0 1 0]`

### 4. Blend + Final Blur

- `feBlend(mode="screen")` composites red+green, then +blue
- `feGaussianBlur` applies final polish with `stdDeviation="0.7"`

---

## Fallback Chain

On mount, `src/standalone-engine.ts` checks the SVG backdrop-filter syntax and engine classification. WebKit and Firefox take the media-optics or CSS fallback path because SVG URL backdrop filters are unusable there even when CSSOM accepts the syntax. The syntax check is not a pixel-level rendering test.

### Tier 1: SVG Filters (`liquid-glass--svg`)

- `backdrop-filter: url(#filter-id)` applies the custom SVG filter
- CSS custom properties `--glass-frost` and `--glass-saturation` configure the glass
- Multiple inset/ambient box-shadows for depth

### Tier 2: Marked media optics on WebKit and Firefox (`liquid-glass--media` and `liquid-glass--webgl`)

- Standalone glass resolves a backdrop element marked with `data-liquid-glass-backdrop` through
  `src/backdrop-target.ts`, `src/standalone-engine.ts`, `src/container-capture.ts` and
  `src/container-backdrop.ts`. The engine helper classifies Firefox and WebKit as media-optics
  even when the CSSOM URL probe accepts the syntax. The topmost marked element in document order
  whose painted box contains the glass center and sits behind the glass wins. Legacy
  `="canvas"` and `="video"` values resolve too.
- Images sample into a viewport region canvas and render through the shared WebGL refraction
  path. `src/standalone-optics-runtime.ts` is a lazy ESM chunk containing the WebGL refraction
  renderer and CSS container background painter; the eager `LiquidGlass` entry keeps only a
  small shared loader and detector state. Videos drive updates from `requestVideoFrameCallback` with an rAF fallback. Canvases
  update from rAF while live.
- Generic marked containers without visible descendants sample their own CSS background: solid
  color, linear, radial, conic and repeating gradients, and `url()` images with background size,
  position and repeat. Containers with element children or visible direct text use
  `src/container-snapshot.ts`, which compiles the marked subtree with `createSceneCompiler`,
  renders it through one shared offscreen `createSceneRenderer` context with alpha and preserved
  drawing buffer, and copies the container-local bitmap into each pane's sample region. Snapshot
  limits are 2048 CSS px per side, 1,500,000 CSS px area and 600 nodes. The paint path adds conic
  and repeating gradient stops, gradient layer size/position/repeat, four-value background
  positions, `space` and `round` repeats, `calc()` gradient stops, Canvas blend operations for
  all supported `background-blend-mode` values, `clip-path` `path()`, `rect()`, `xywh()`, `calc()`
  lengths, per-corner rounded inset, inset, circle, ellipse and polygon shapes, legacy
  rectangular `clip`, multi-layer gradient masks with size, position, repeat, mode and composite,
  simple border-image slices, dashed, dotted and double borders, unequal rounded border widths,
  static disc, circle, square, decimal, decimal-leading-zero, alphabetic (including lower/upper latin), Greek and Roman list markers,
  pseudo-element generated text (adjacent quoted strings, bounded simple and hex escapes and
  supported decorations) and single URL backgrounds with supported size, position and repeat
  modes, bounded text shadows with combined stroke, gradient fill and solid
  decorations, leaf element color filters with a Canvas pixel-change capability probe, static
  leaf 2D transforms through bounded sprites, extended `backdrop-filter` chains in the WebGL
  shader, a proven open Shadow DOM subset and proven direct stacking order. A proven paint-union
  bounds rect can expand past the border box within budget, with per-axis ancestor clipping and
  region-aware sampling. Proven paint over budget refuses compilation. Unproven paint keeps the
  border-box compile. Unsupported compiler content, group color filters, `mix-blend-mode`, group
  transforms, URL or complex masks, image or font failures and budget overflow fall back to the
  own CSS background painter when possible, then to CSS frost and rim.
- A snapshot store keyed by container element shares one compiler, observers and snapshot render
  across panes over the same container. Subtree mutations, container and descendant resize,
  image and font loading, active animations, video events, live canvas frames, visibility,
  intersection, scroll, window resize and marker toggles invalidate or redraw the snapshot. The
  markup is untouched; no DOM mirror or full-page capture is created.
- The standalone shader adds an SDF rim with dark outline, inner shadow, top-left specular
  highlight, cool lower-right fill, soft sheen and stronger bevel refraction so the 2D pane reads
  as glass even over flat backgrounds.
- Sampling stops while the document is hidden, while the pane is offscreen, and for video while
  paused or ended. A canvas marked `data-liquid-glass-static` on itself or an ancestor paints
  once and stops; toggling the marker resamples or stops the loop. The same marker on a marked
  generic container or ancestor freezes live child canvas, video and animation sampling and
  resumes or stops on toggle.
- There is no html2canvas or full-page DOM capture path. The package has zero runtime
  dependencies. If WebGL creation or rendering fails, the CSS fallback stays active.

### Tier 3: CSS `backdrop-filter` (`liquid-glass--fallback`)

- Subtle backdrop blur, saturation, tint and a lit rim
- Used for WebKit and Firefox unmarked DOM and fallback cases; it approximates glass without displacing the
  backdrop

### Managed scene path

`LiquidGlassScene` compiles supported DOM into a snapshot and draws every pane through the
shared WebGL scene renderer. `src/scene/media-optics` is standalone only; inside a scene, live
canvases and videos are sampled by the scene compiler unless a canvas carries
`data-liquid-glass-static` on the canvas or an ancestor container, which paints it once into a
sprite snapshot. Standalone canvases inherit the same marker contract. A contained
`presentation="scene"` host that fits the viewport, has no internal scroll overflow, no live
geometry and only document-space paints renders into a host-local absolute canvas that scrolls
with the page; larger or viewport-dependent scenes keep the fixed viewport canvas clipped to
host bounds. Glass panes marked `data-liquid-glass-fast-pane` can patch their compiled rectangle
and optics through the scene controller without a DOM recompile; the packaged control lens panes
use this fast path. The scene compiler owns the bounded parsers and paint plans for masks, clip
paths, borders, markers, text effects, pseudo content, leaf filters and leaf transforms. The
walk enumerates proven open Shadow DOM composed children and orders direct children only inside
a proven stacking context. The backdrop pass applies blur plus up to eight ordered color
operations in its composite shader. The group filter pass reuses the same ordered color math on
offscreen group targets, the blend pass copies the destination rectangle and composites all
sixteen CSS modes, and the transform pass samples an untransformed group texture through the
inverse effective matrix. 3D or perspective transforms, rich inline text in transformed groups
and unproven isolation or stacking stay on native fallback. ESM builds split the scene runtime
and container capture behind browser-only dynamic imports; the CSS background painter remains
synchronous and the CJS build stays single-file. The 3D runtime is a further lazy ESM chunk
(`scene-3d-runtime`) that owns `matrix4`, `transform3d`, projected-plane planning, caching and
passes, plane intersection and the 3D containing-block proof. A pure lexical detector
(`scene-3d-detector`) recognizes 3D transform candidates without importing matrix math. The
compiler and renderer accept an injected 3D host and renderer provider. Before the chunk resolves,
a candidate adds `3D runtime is loading`, requests one shared load through
`scene-runtime-loader` and emits no projected items. Scene and container paths report pending,
recompile on resolution and report `3D runtime failed to load; native HTML rendering remains
active` on failure. `containing-block` keeps the shared fixed/absolute containing-block helpers
in the 2D runtime while `containing-block-3d` stays in the 3D chunk.

### Tier 4: No `backdrop-filter` support (`@supports not`)

- Plain semi-transparent background
- Plain translucent fill when backdrop filtering is unavailable

---

## Resize Handling

A `ResizeObserver` attached to the root element regenerates the displacement map SVG whenever the element's dimensions change. This ensures the distortion effect always matches the element's actual size.

The observer callback is debounced via `setTimeout(updateDisplacementMap, 0)` and the timeout is cleaned up on unmount.

---

## Props / HTML Attributes Passthrough

`LiquidGlassProps` extends `React.HTMLAttributes<HTMLDivElement>`. All native HTML attributes (`tabIndex`, `role`, `aria-*`, `onClick`, `data-*`, etc.) are forwarded to the root element via `...rest`.

**Width/Height defaults:** `width` and `height` default to `'auto'`. When set to `'auto'`, no inline `width`/`height` is set on the root element, allowing CSS or the `style` prop to control sizing freely.

CSS custom properties (`--glass-frost`, `--glass-saturation`, `--filter-id`) are set inline on the root element.

---

## SSR Considerations

- `useId()` generates stable filter/gradient IDs between server and client
- `svgSupported` initializes as `false`, matching server and client first paint
- Feature detection runs in `useEffect` → client-only, never during SSR
- `typeof window` / `typeof document` guards in the detection function

## 3D projected plane path

`matrix4` and `transform3d` own the CSS 3D math and parsing. `projected-plane-plan`
composes element placement, 3D transform-origin and ancestor perspective into a
scene-space homography, clips the plane quad against positive `w`, and checks
facing and budgets. `projected-plane-pass` samples the source texture through
the inverse homography in WebGL1 with destination/local rounded clips, local
masks, opacity and backface visibility.

The compiler captures 3D HTML elements and bounded groups through the existing
isolated group compiler, then attaches `transform3d` metadata to the filtered
group item. Blur and filter passes run before projection; blend plus 3D projects
into a bounded transparent destination target and then uses the existing blend
pass. `preserve-3d` contexts resolve perspective through flat intermediates and
sort projected plane items far-to-near by transformed depth. Visible finite
intersecting quads enter `plane-slicing`, a pure 4D plane-covector core that
clips each local rectangle by the other plane half-spaces, orders convex
fragments by camera-side classification and topological sort with deterministic
tie-breaks, and enforces 16 plane, 64 fragment, 16 fragment per plane and 16
vertex budgets. Fragments reuse the source texture, local bounds, homography and
matrix through `planProjectedPlaneFragment`; coplanar overlaps keep DOM order.
Near-plane, cyclic, ambiguous-depth, over-budget, invalid or mixed non-plane
slicing contexts keep the explicit fallback issue. The unwired Plan 07
`scene-3d-plan.ts` and `scene-3d-pass.ts` builders were retired. Nested
preserve-3d intermediate transforms compose via Geometry `preserve3dParent` and
planner `parentMatrix`. Near-plane clipped
polygons clip to a bounded scene window before AABB budget checks. 3D glass panes are
rejected by the Phase 10 gate and remain native fallback.

`containing-block-3d` proves fixed and absolute placement for perspective roots
and projected groups: it detects fixed-containing-block creators (transform,
individual transforms, perspective, filter, backdrop filter, paint/layout
containment, non-visible content-visibility and relevant will-change), records
proven inner perspective-only fixed anchors with their ancestor chain, requires
offset-parent chains to reach the 3D root, classifies the 3D root's own
fixed/absolute placement against the capture root, and falls back on unreadable
styles, cycles, invalid input or the 512-node budget. A fixed 3D root on a
proven viewport-aligned fixed host compiles in viewport space and stays stable
across scroll; other fixed or absolute placements without an anchor inside the
capture stay native fallback. Painted preserve-3d containers with simple box
paint, including supported border images, project one box-only captured plane sorted with child planes; complex
paint, malformed or unavailable border images, masks, filters, backdrop filters, clips,
overflow clips and direct text stay fallback. Geometry tracks `fixedContaining` so fixed
descendants anchored to a transform or perspective root keep the inherited scene
space instead of viewport space; `proveGroupIsolation` accepts fixed descendants
only through the caller-proven `allowFixedDescendants` flag used by the projected
group path.

`projected-plane-cache` keys ready or unsupported plane plans by the
`ProjectedPlaneCacheKey` value tuple (bounds, matrix, perspective context, parent
matrix, clip rect, raster scale, backface visibility, extra target pixels and
texture/pixel budgets) with normalized defaults and a bounded 64-entry LRU per
compiler. Nested isolated projected captures stay keyed by element and are
reused across compiles; DOM mutation still repaints through existing style and
bitmap keys. Compiler reuse counters flow through `onCacheCounters` into
`performance-diagnostics`, which reports `cache` counters per scroll session
without thresholds or gates. Optional `runtime3d` counters report 3D runtime
load requests, ready loads and failures with bounded integers.

The 3D runtime boundary is loaded only through `scene-runtime-loader`. The
loader caches one shared chunk promise, exposes a synchronous `current3D()`
accessor, keeps failed loads retryable and lets `cancel()` invalidate only its
own loader state. The compiler accepts an optional `Scene3DHost` with a current
runtime, optional failure reason and request callback. Missing host or missing
runtime never produces partial projected items. The container snapshot entry
owns an equivalent host backed by the same shared loader and reuses the shared
snapshot renderer with a synchronous 3D provider getter.

## Browser verification and cross-engine notes

`web/scripts/browser-probe-runner.mjs` owns the shared Playwright launch and
probe evaluation contract for Chromium, WebKit and Firefox. It launches
browsers through the root dev-only `playwright` dependency with fixed viewport,
device scale factor, color scheme and reduced-motion context options; captures
console and page errors; records resource requests; and evaluates the existing
probe verify functions through matching esbuild bundles. The
`verify-browser-matrix.mjs` CLI filters by engine and probe name and writes
structured JSON outside the repository. `verify-lazy-3d.mjs` uses the same
launch helper and no longer depends on an external path.

Two cross-engine engine adjustments sit behind the matrix. `createDisplacementMapSvg`
uses an SVG `<feGaussianBlur>` filter primitive for positive blur because WebKit
does not rasterize CSS `filter: blur(...)` inside a data URL SVG drawn to a 2D
canvas. Chromium output stays within 2 of 255 per channel of the prior CSS
filter map. `measurePseudoBox` returns none for replaced `HTMLImageElement`
elements because Firefox reports an empty string computed `img::before` content
instead of none; that prevented isolated image color filters from reaching the
snapshot path in Firefox.

The seven-probe matrix passes in Chromium, WebKit and Firefox for 3D coverage, CSS coverage,
container backdrop, managed scene, contained scroll, media optics sharing and lazy runtime probes.
Projected 3D items
stay in document space with scroll-stable geometry, so contained 3D scenes use
the same host-local absolute canvas as contained 2D scenes and follow compositor
scroll without scene-frame events. Contained canvas dimensions and local frame
origin use the host padding box inside borders so canvas overflow cannot trip
the internal host scroll check. Firefox launches on macOS 27 through a per-process temporary `CFFIXED_USER_HOME`
and passes all probes including CSS coverage after the marker geometry model
clamps engine marker box width to the stable font-derived width and anchors the
marker line center to computed line metrics. `.github/workflows/ci.yml` runs
root and demo checks and is locally validated with no publish or deploy steps.
Real iPhone checks remain unverified in
`docs/knowledge/device-checklist.md`.
