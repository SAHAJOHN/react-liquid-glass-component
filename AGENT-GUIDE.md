# Agent guide: usage and performance

This file ships inside the `react-liquid-glass-component` package
(`node_modules/react-liquid-glass-component/AGENT-GUIDE.md`). If you are an AI
agent integrating this library, read it before writing scene code. It contains
only rules verified against the current source or measured in the demo on
2026-12-27. For complete prop tables use the
[API reference](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md).

## Minimal usage

Standalone pane (no managed scene):

```tsx
'use client'

import { LiquidGlass } from 'react-liquid-glass-component'

export function Card() {
  return <LiquidGlass width={320} height={160}>Pane content</LiquidGlass>
}
```

Managed scene (several panes refracting one shared backdrop):

```tsx
'use client'

import { LiquidGlass, LiquidGlassScene } from 'react-liquid-glass-component'

export function Page() {
  return (
    <LiquidGlassScene background="#142334">
      <main>Content behind the surfaces</main>
      <LiquidGlass refThickness={28} refDistance={0.05} blurRadius={2} shapeRadius={80}>
        Pane content stays normal React content.
      </LiquidGlass>
    </LiquidGlassScene>
  )
}
```

Rules:

- In Next.js App Router, import from a client component or a module marked
  `'use client'`.
- Background layers that must appear inside the glass have to live inside
  `LiquidGlassScene`. The scene canvas paints an opaque snapshot full-screen,
  so a fixed background rendered behind the scene root is completely covered.
  Verified by screenshot: a sibling background behind the root was invisible.
- The `background` prop sets the opaque snapshot base color. It defaults to the
  wrapper or page background.

## How the managed scene decides to work

- The compiler paints supported DOM inside the scene into a snapshot. The
  WebGL canvas refracts that snapshot inside each pane.
- `data-liquid-glass-scene-ready="true"` marks a ready scene. On failure the
  scene falls back to native HTML rendering and reports reasons through
  `onStatusChange`.
- The frame loop keeps requesting frames while the scene is dirty, while CSS
  animations run, while scroll/recovery windows are active, or while live
  media is present (`src/scene/use-scene.ts`, `hasLiveMedia`).
- Live media means compiled `<canvas>` or playing `<video>` elements
  (`src/scene/dom-scene.ts`). A canvas inside the scene is sampled live every
  frame as a media item. That is the supported way to animate content behind
  glass.

## Performance rules

### 1. Never write DOM styles per frame inside the scene

A `MutationObserver` watches the whole scene subtree with `attributes: true`
and calls `markDirty()` on style changes (`src/scene/use-scene.ts`). Every
per-frame style write therefore forces a full scene recompile.

- Measured in the demo: orb size/color writes plus idle parallax writes caused
  10,266 mutations in 20 seconds and steady JS heap growth.
- After moving animation into a canvas and stopping idle writes: 0 mutations
  in 20 seconds and flat heap.
- Do instead:
  - Animate inside a `<canvas>` (live media, sampled without mutations).
  - Springs that drive transforms should write to element refs, not React
    state every frame: per-frame renders mutate attributes and recompile the
    scene for the whole animation. Reserve per-frame state for renderer
    props that must change.
  - Or use CSS animations the compiler can measure (rule 2).
  - Or write styles only when the value actually changes (epsilon check), from
    one persistent rAF loop that syncs targets instead of restarting per event.

### 2. CSS animations inside the scene are restricted

The compiler only accepts keyframes whose properties are:

- `transform` with `translate*`, or a pure-translation matrix (`scale(1)`
  components equal to 1, offsets arbitrary),
- the individual `translate` property with supported values,
- `opacity` with plain numeric values between 0 and 1.

This is enforced by `safeKeyframes`/`safeTransform` in
`src/scene/animation-relevance.ts`. Anything else can send the whole scene to
fallback. Verified by bisect in the demo:

- `transform: scale(...)` breathing: fallback.
- `opacity: calc(var(--x) * 0.8)` in keyframes: fallback.
- Plain opacity pulse (`0.8` to `1`): panes stayed ready.

If panes disappear after a CSS change, bisect the newest animation first.

### 3. Rotated DOM elements fall back; canvas text does not

Rotated, skewed, mirrored, or perspective transforms require native rendering
(`transformError`, `src/scene/dom-scene.ts`). Per-glyph rotated DOM spans
inside a scene therefore break it. Draw rotated or curved text into a canvas
instead. The demo runs three curved text rows this way: per-glyph placement on
an arc-length-parameterized sine path, `setTransform` per glyph, no DOM nodes.

### 4. Avoid stacked animated transparent layers

Separately painted overlapping items under group opacity can differ from
native CSS (opacity-group painter in `src/scene/dom-scene.ts`). Verified by
bisect: static stacked gradient layers were fine, JS-crossfaded stacked
opacity layers fell back to native rendering, and a single layer whose
gradient colors are mixed numerically in JS worked. Prefer one layer and mix
colors in the gradient (CSS or canvas), not several crossfading divs.

### 5. Budget live media; it keeps the renderer hot

Because live media keeps the frame loop requesting frames (`hasLiveMedia` in
`src/scene/use-scene.ts`), every live canvas costs a texture upload plus a
full-screen WebGL pass per frame. On desktop this is invisible. On phones it
heats the device, thermal throttling then makes stutter worse over time. The
demo's `?bg=off` switch (canvas removed from the scene) was dramatically
smoother on iPhone, which isolates this cost.

Controls that work:

- Cap canvas DPR at 1.5 (demo). A 1.0 cap on a 3x phone visibly blurs canvas
  text, while 2.0 costs 78% more raster and texture upload than 1.5 and was
  measurably hotter on iPhone. Start at 1.5 and raise only with measurements.
- Compute positions from accumulated elapsed time so motion stays smooth and
  does not jump after tab switches or resizes. Do not drop frames on mobile:
  redraw every frame. The savings that matter are the DPR and backing-store
  caps, not the frame rate.
- Keep one background canvas. Each additional live canvas is another
  per-frame upload.
- Cap the scene backing store with `maxPixelRatio` / `maxCanvasPixels`
  (defaults 2 / 2,000,000 in `src/LiquidGlassScene.tsx`; demo uses
  2 / 4,000,000 on all form factors). The scene backing resolution is the
  "glass DPR": it sets how sharp pane edges and the through-glass backdrop
  render, while foreground DOM text above the glass stays at device
  resolution regardless. Lower it only with measurements in hand.

Tune the caps to your content, not by habit:

- Foreground text and UI above the glass are native DOM layers. They render
  at device resolution regardless of these caps; never trade them away, and
  do not debug their sharpness by raising caps.
- Canvas-drawn text users must read needs DPR 2. Large, faint, decorative
  glyphs tolerate 1.5 (the demo). The bigger the glyph on screen, the less a
  lower cap shows.
- Through-glass backdrop detail sets the scene caps: photos or fine texture
  behind panes want 2 / 4,000,000; flat color or soft gradients tolerate
  lower caps.
- Re-measure after every change on the weakest target device (see Measuring
  correctly). A setting that is sharp and smooth on desktop can still melt a
  phone over minutes.

### 6. Keep the scene subtree small and mostly static

Compiler DOM walks and native style reads dominate frame work. Static content
compiles once. Anything that forces recompiles (rule 1) multiplies that cost
by the frame count. Large generated gradients (the demo ruler uses 128
explicit stops because the compiler paints plain gradients) are acceptable
when static and expensive when repainted every frame.

### 7. Unsupported paint features fall back the whole scene

Content inside a scene must avoid CSS filters, masks, clip paths, text
shadows, text strokes, text-clipped backgrounds, and fixed backgrounds. The
compiler records these as issues and falls back to native HTML rendering
(error constants at the top of `src/scene/dom-scene.ts`). When panes vanish
after a styling change, check `onStatusChange` reasons before touching JS.

### 8. Use `data-liquid-glass-ignore` narrowly

A protected subtree is excluded from every capture pass
(`src/scene/dom-scene.ts`, protected roots). If the exclusion cannot be proven
safe, the scene falls back instead. Observed: marking a viewport-covering
animated layer caused fallback on mobile (panes disappeared), while small
patches are the intended use. Verify panes after adding the attribute
anywhere.

### 9. Reduced motion and pausing are part of the design

- Gate rAF loops and CSS animations behind
  `@media (prefers-reduced-motion: reduce)`; render one static frame.
- Stop loops when the page is hidden. rAF already pauses in background tabs;
  accumulated-elapsed clocks must not jump on return.
- A `paused` prop that freezes the background to one static frame is the
  pattern the demo uses for its Motion toggle.

## Mobile checklist

- [ ] Zero idle DOM mutations inside the scene over a 20s window.
- [ ] At most one live canvas; canvas DPR capped at 1.5; positions from an
      accumulated clock with no frame dropping.
- [ ] `maxPixelRatio` / `maxCanvasPixels` set deliberately from measurements,
      not lowered blindly (they cost sharpness).
- [ ] CSS animations inside the scene use only translate transforms and
      plain-number opacity.
- [ ] No per-glyph rotated DOM text; curved text is drawn in canvas.
- [ ] `prefers-reduced-motion` renders a static frame with loops stopped.
- [ ] Verified on a real phone for at least 2 minutes. Headless fps saturates
      at the display refresh and hides thermal throttling; compare the first
      and last 5s frame buckets and watch heap growth.

## Measuring correctly

- Use the built-in diagnostics (`?glassPerf=1`) and the release gate in
  `docs/knowledge/performance.md` on GitHub. The primary metric is median
  `frameWorkP95`; guards are `rafP95`, heap, `fallbackFrames`, and bundle gzip.
- Add a `MutationObserver` counter over the scene subtree, a
  `PerformanceObserver` for longtasks, and `performance.memory` sampling for
  leak checks. Run at least 20 seconds and compare early versus late buckets:
  degradation over time is the signature of thermal throttling or growing
  per-frame work.
- Do not trust fps alone. A page capped at 60fps can still be recompiling the
  scene every frame and melting a phone.

## Routing

- Complete props and defaults:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md
- Renderer, capture, and fallback internals:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/architecture.md
- Release gate and optimization history:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/performance.md
- Demo scene limits and verification scripts:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/canvas-showcase.md
- iOS lens optics and measured values:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/ios-liquid-glass.md
- Install, build, test, and release flow:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/setup.md
