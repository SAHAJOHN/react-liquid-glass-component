---
title: 'Architecture'
project: 'react-liquid-glass-component'
type: 'architecture'
status: '✅ Active'
last_updated: '2026-12-28'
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
  `src/backdrop-target.ts`, `src/standalone-engine.ts` and `src/container-backdrop.ts`. The
  engine helper classifies Firefox and WebKit as media-optics even when the CSSOM URL probe
  accepts the syntax. The topmost marked element in document order whose painted box contains the
  glass center and sits behind the glass wins. Legacy `="canvas"` and `="video"` values resolve
  too.
- Images sample into a viewport region canvas and render through the shared WebGL refraction
  path. Videos drive updates from `requestVideoFrameCallback` with an rAF fallback. Canvases
  update from rAF while live.
- Generic marked containers sample their own CSS background: solid color, `linear-gradient`
  layers and `url()` images with background size, position and repeat. Descendants, borders,
  shadows, radial or conic gradients and unsupported layers return to the CSS fallback.
- The standalone shader adds an SDF rim with dark outline, inner shadow, top-left specular
  highlight, cool lower-right fill, soft sheen and stronger bevel refraction so the 2D pane reads
  as glass even over flat backgrounds.
- Sampling stops while the document is hidden, while the pane is offscreen, and for video while
  paused or ended. A canvas marked `data-liquid-glass-static` on itself or an ancestor paints
  once and stops; toggling the marker resamples or stops the loop.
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
use this fast path.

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
