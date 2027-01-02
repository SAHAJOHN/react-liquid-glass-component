# Agent guide: usage and performance

This file ships inside the `react-liquid-glass-component` package
(`node_modules/react-liquid-glass-component/AGENT-GUIDE.md`). If you are an AI
agent integrating this library, read it before writing UI or scene code. It
describes the current behavior verified against the source and the demo on
2026-12-29. For complete prop tables use the
[API reference](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md).

## Minimal usage

The built package entries carry `"use client"`, require React and React DOM 18
or newer, and have zero runtime dependencies. You can import the components in
Next.js App Router files without a local client wrapper. Interactive children
and event handlers still belong in a Client Component.

Standalone pane (no managed scene):

```tsx
import { LiquidGlass } from 'react-liquid-glass-component'

export function Card() {
  return <LiquidGlass width={320} height={160}>Pane content</LiquidGlass>
}
```

Packaged controls work standalone or inside a scene:

```tsx
import { SegmentedControl, Switch, TabBar } from 'react-liquid-glass-component'

export function Navigation() {
  return (
    <>
      <SegmentedControl
        aria-label="Edge thickness"
        defaultValue="bold"
        items={[
          { value: 'light', label: 'Light' },
          { value: 'bold', label: 'Bold' },
          { value: 'max', label: 'Max' },
        ]}
      />
      <TabBar
        aria-label="Main sections"
        defaultValue="home"
        items={[
          { value: 'home', label: 'Home', href: '/' },
          { value: 'docs', label: 'Docs', href: '/docs' },
        ]}
      />
      <Switch
        aria-label="Glare follows mouse"
        defaultChecked
        glassProps={{ glareAngleMode: 'interactive' }}
      />
    </>
  )
}
```

Managed scene (several panes refracting one shared backdrop):

```tsx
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

- Background layers that must appear inside the glass have to live inside
  `LiquidGlassScene`. The scene canvas paints an opaque snapshot full-screen,
  so a fixed background rendered behind the scene root is completely covered.
- The `background` prop sets the opaque snapshot base color. It defaults to the
  wrapper or page background.

## Choose scene or standalone

Use `LiquidGlassScene` (3D managed lens) when:

- multiple panes must refract one shared backdrop of supported DOM: text, images, SVG, video,
  canvas, gradients, borders and layout;
- you need the Studio lens material: refraction thickness and distance, dispersion, Fresnel,
  glare, blur radius, tint, shape radius and roundness, magnification or iOS lens profile;
- you need `glass-only`, native foreground controls, layered pane content, scene scroll capture
  or the grouped GPU paint path.

Do not use a scene when:

- the backdrop is one marked `img`, `video`, `canvas`, simple CSS background container or
  supported marked container DOM snapshot and one lightweight 2D pane is enough;
- the page behind the pane is arbitrary DOM on WebKit or Firefox and you cannot add a backdrop
  marker; standalone unmarked panes fall back to CSS frost and rim there;
- the page relies on unsupported scene content (unproven 3D containing blocks, complex-paint
  preserve-3d containers or intersecting preserve-3d planes, rich inline text inside transformed groups, blur or blend combined with
  group transforms, per-glyph rotated DOM text, closed Shadow DOM, complex masks or clipping,
  iframes) or writes DOM styles every frame; use standalone glass, a marked canvas/video, or
  simplify the scene;
- you only need packaged `SegmentedControl`, `TabBar` or `Switch`; all work without a scene.

Scene constraints: the scene owns an opaque snapshot and its background layers must be inside the
scene. Supported content falls back to native HTML with reasons when it cannot be proven. A
contained scene host can use a host-local canvas; larger or viewport-dependent scenes use the
fixed viewport canvas.

Standalone constraints: Chromium refracts arbitrary DOM with an SVG backdrop filter. WebKit and
Firefox use WebGL media optics for marked `img`, `video`, `canvas` or marked generic container
content. A marked generic container with no visual descendants samples its CSS background; one
with supported DOM descendants uses a bounded compiled snapshot. Unsupported or oversized
containers fall back to the CSS background painter when possible, then CSS frost and rim. Use
`LiquidGlassScene` when the content is outside the compiler's supported DOM or snapshot budget.

## Standalone backdrops and browser contract

- Chromium renders standalone glass with the SVG `backdrop-filter` path
  (`.liquid-glass--svg`). It refracts whatever DOM sits behind the pane and
  needs no marker.
- WebKit, including Safari and iOS browsers, and Firefox cannot render SVG URL
  `backdrop-filter`. `src/standalone-engine.ts` classifies those engines as
  `media-optics` even when the CSSOM probe accepts the URL syntax. Unmarked DOM
  panes render the CSS frost and rim fallback (`.liquid-glass--fallback`)
  without bending the backdrop.
- Mark an `img`, `video`, `canvas` or generic container behind standalone glass
  with `data-liquid-glass-backdrop` to opt into WebGL media optics on WebKit and
  Firefox. The resolver picks the last marked element in document order whose
  painted box contains the glass center and sits behind the glass. Legacy
  values `data-liquid-glass-backdrop="canvas"` and `"video"` resolve too.
- A marked generic container with no visual descendants samples its own CSS
  background only: solid color, `linear-gradient(...)`, radial, conic and
  repeating gradients, and `url(...)` images with background size, position and
  repeat. Containers with element children or visible direct text use a bounded
  offscreen snapshot compiled by the scene compiler. Supported snapshot content
  includes text, images, inline SVG, backgrounds (linear, radial, conic and
  repeating gradients with layer size, position and repeat, four-value edge-offset
  positions, `space` and `round` repeats and `calc()` gradient stops), borders
  (solid, dashed, dotted and double styles, unequal rounded border widths, simple
  border-image slices), box shadows, pseudo-elements (generated text with adjacent
  quoted strings, bounded simple and hex escapes and supported decorations, plus
  single URL backgrounds with supported size, position and repeat modes), overflow
  clipping, normal layout, static disc, circle, square, decimal,
  decimal-leading-zero, alphabetic (including lower/upper latin), Greek and Roman
  list markers, `clip-path` (`path()`, `rect()`, `xywh()`,
  `calc()` lengths, per-corner `inset(... round ...)` radii, inset, circle, ellipse
  and polygon shapes, legacy rectangular `clip`), multi-layer gradient masks with
  size, position, repeat, alpha or luminance mode and composite operations,
  bounded text shadows with combined stroke, gradient fill and solid non-skipping
  solid, dotted, dashed and wavy text decorations, and leaf element color filter chains. `background-blend-mode`
  supports all Canvas blend modes. Leaf color filters paint through Canvas 2D only
  when a pixel-change capability probe proves the browser filter changes pixels;
  otherwise they fall back. Static leaf 2D transforms and transform-origin paint
  through bounded sprites for proven leaf boxes and pseudo boxes. Extended
  `backdrop-filter` chains paint one leading blur plus up to eight ordered color
  operations in the WebGL shader. Open Shadow DOM paints a proven composed subset
  through slot assignment. Direct stacking order paints when a stacking context
  is proven. Group color filter chains on bounded subtrees (color-only chains and one leading blur plus color), `mix-blend-mode` on proven isolated leaves or groups through a destination-snapshot WebGL blend pass, and bounded group 2D transforms through a matrix-aware offscreen group pass. Compiler-unsupported content falls back to the own CSS background
  painter when possible, otherwise to CSS frost and rim. Remaining fallback
  boundaries include unproven 3D containing blocks, complex-paint preserve-3d containers or malformed, unavailable or over-budget preserve-3d border images, intersecting preserve-3d planes, singular or non-finite group matrices, rich inline text inside transformed groups, scaled or transformed ancestors, blur or blend combined with a group transform, masks or shadow boundaries inside groups, glass panes, live media, protected controls, URL or complex masks, malformed, unavailable or over-budget border-image sources or repeats, custom markers and counters, closed Shadow DOM, live media length positions, cross-shadow stacking and active editing controls, rich inline text and unsupported pseudo content functions or text decorations, iframes, object or embed content.
- Snapshot limits are 2048 CSS px per side, 1,500,000 CSS px of container area
  and 600 nodes including the root. A proven paint-union bounds rect can expand
  past the border box within those budgets. Ancestor overflow clipping applies
  per axis. Region-aware sampling uses the proven bounds. Proven paint over
  budget refuses compilation instead of clipping silently. Unproven paint keeps
  the border-box compile. Oversized containers skip compilation and fall back.
  Use `LiquidGlassScene` for content outside these limits. Multiple panes over
  one container share one compile and snapshot render.
- Marked images sample once and refresh on load or error, resize and scroll.
  Style, class or transform changes on the image or glass do not schedule a
  redraw unless they change size or cause a resize or scroll event. Marked
  videos drive updates from `requestVideoFrameCallback`, with an rAF fallback.
  Sampling stops while the video is paused or ended, while the document is
  hidden, and while the pane is offscreen. It resumes on play, visibility and
  intersection changes. A paused video does not redraw when only a CSS
  transform moves the glass or source.
- Marked canvases sample per animation frame while live. Add
  `data-liquid-glass-static` to the canvas or to an ancestor container inside
  the same document to paint every descendant canvas once and stop the loop.
  Toggling the attribute on the canvas or a marked ancestor resamples or stops
  the loop; hidden and offscreen rules still apply.
- For a marked generic container, `data-liquid-glass-static` on the container
  or an ancestor freezes live child canvas, video and animation sampling until
  a later event or marker toggle. Toggling the marker resamples once and starts
  or stops the live loop; hidden and offscreen rules still apply.
- Standalone media optics draws its own rounded SDF rim, inner shadow, dark
  outline, directional top-left specular edge, cool lower-right fill and soft
  sheen, plus stronger bevel refraction, so the 2D pane still reads as glass
  over flat backgrounds. The managed scene lens keeps the full Studio optics.
- Standalone 2D refresh triggers on WebKit and Firefox:
  - Window scroll, window resize, a size change on the pane or source observed
    by `ResizeObserver`, a pane `style` or `class` move, visibility or
    intersection changes, and optics prop changes redraw all static sources.
  - Marked images redraw on load or error and when replaced.
  - Marked videos redraw on play, pause, seek, loadeddata and ended events,
    plus each new video frame while playing.
  - Simple CSS background containers redraw when their own `style`
    or `class` attribute changes, plus the shared scroll, resize, visibility
    and prop triggers above.
  - Marked generic container snapshots redraw on subtree child, character data
    and attribute mutations, size changes on the container or descendants,
    image or font loading, active subtree animations, live child video or
    canvas frames and static marker toggles. Scroll, resize, visibility,
    intersection and prop changes also refresh static snapshots. Simple CSS
    background containers do not compile DOM.
  - Live marked canvases redraw every animation frame and read the current
    pane and source rectangles, so movement is followed while live. Static
    canvases (`data-liquid-glass-static`) redraw only on scroll, resize,
    visibility, prop changes or marker toggles.
  - Chromium standalone glass uses SVG `backdrop-filter`, so the browser
    recomputes it automatically after style or transform changes.
- Standalone glass does not use html2canvas or full-page DOM captures. The
  package has no runtime dependencies.

## How the managed scene decides to work

- The compiler paints supported DOM inside the scene into a snapshot. The
  WebGL canvas refracts that snapshot inside each pane.
- `data-liquid-glass-scene-ready="true"` marks a ready scene. On failure the
  scene falls back to native HTML rendering and reports reasons through
  `onStatusChange`.
- The frame loop keeps requesting frames while the scene is dirty, while CSS
  animations run, while scroll or recovery windows are active, or while live
  media is present (`hasLiveMedia` in `src/scene/use-scene.ts`).
- Live media means compiled playing `<video>` elements and canvases that have
  not opted out. A canvas inside a scene is sampled live every frame unless it
  carries `data-liquid-glass-static`.
- A static canvas is painted once into a normal sprite snapshot and excluded
  from compiled live media, so a scene containing only static content stops
  scheduling frames. Put `data-liquid-glass-static` on the canvas or on any
  ancestor container inside the scene to opt every descendant canvas out of
  live sampling. Plain HTML elements are already static; the marker only
  changes canvas sampling. Changing a marked canvas later requires a scene
  recompile: toggle the attribute or cause another layout/style change that
  marks the scene dirty. The internal `repaint()` call only resubmits the
  compiled scene and does not resample canvas pixels.
- Contained scenes use a host-local canvas. When a `presentation="scene"` host fits
  inside the viewport, has no internal scroll overflow, has no live geometry and
  contains only document-space paints, the canvas sits absolutely inside the host
  and matches the host size. It scrolls with the page on the compositor and page
  scroll does not schedule scene re-renders. Larger scenes, viewport-space paints
  and live-geometry scenes keep the fixed viewport canvas clipped to host bounds.
- Packaged controls apply per-frame lens motion inside a scene with the fast
  path. A glass pane marked `data-liquid-glass-fast-pane` updates its compiled
  rectangle and optics through the scene controller without a DOM compile, and
  inline style writes inside that pane do not mark the scene dirty. A clipped
  accent window marked `data-liquid-glass-fast-clip` updates its owning clip
  rectangles and radii in the same refresh call, which is how the control tint
  window follows the lens during a scrub without recompiling. Keep these
  subtrees small. This path is for regular scene presentation; glass-only and
  scroll-certified or region-rendered scenes fall back to the normal compile
  path. It also requires an error-free compiled scene whose fast pane has a
  translation-only transform and whose owner is present in the compiled paint
  list. Missing any condition causes a normal dirty compile. Mutation
  filtering ignores only `style` attribute writes inside marked fast subtrees;
  aria, state and other attributes still recompile once.

## Packaged controls

### SegmentedControl

Props: `items` (`value`, `label`, optional `icon`), `value`, `defaultValue`,
`onValueChange`, `glassProps`, plus div HTML attributes (except
`defaultValue` and `onChange`). `aria-label`, `aria-labelledby` and
`aria-describedby` move to the radiogroup.

- Roles are `radiogroup` and `radio` with `aria-checked` and roving tabindex.
- Arrow keys, Home and End select and move focus. Horizontal arrows flip under
  RTL.
- Base labels stay real text. Duplicate tint labels are `aria-hidden` so
  accessible names remain single.
- Pointer press lifts the lens for at least 235 ms. Movement past 8 px scrubs
  with a 12 px rubber band at factor 0.55. Pointerup commits the nearest slot;
  pointercancel restores the previous value. Non-primary mouse buttons are ignored.
- The accent label window follows the lens continuously during a scrub and
  lands on the committed slot.
- Controlled `value` wins over internal selection. `onValueChange` fires only
  when the value changes.
- Reduced motion snaps springs through the shared spring hook.

### TabBar

Props: `items` (`value`, `label`, optional `icon`, optional `href`), `value`,
`defaultValue`, `onValueChange`, `link`, `minimized`, `glassProps`, plus div
HTML attributes. Same selection, pointer, keyboard and motion behavior as
`SegmentedControl`.

- When every item has `href`, the row renders role `navigation` with anchors or
  the `link` component and marks the selected link `aria-current="page"`.
- Otherwise the row renders role `tablist` with `role="tab"`,
  `aria-selected` and roving tabindex. Mixed href and button items stay in
  tablist mode and anchors remain links.
- Arrow keys, Home and End are horizontal and RTL aware. Enter and Space use
  native button behavior.
- Any icon item switches the bar into icon mode (icon above a small label).
- `minimized` renders only the selected tab, hides labels and the moving lens,
  and collapses the bar to 62 px. The minimized selected control keeps an
  accessible name from its string label.
- `glassProps` forwards `LiquidGlass` props such as `glareAngleMode`,
  `lensProfile` and `lensMaterial` to both panes.

### Switch

Props: `checked`, `defaultChecked`, `onCheckedChange`, `onColor`, `offColor`,
`tint` (`{ r, g, b }` knob tint), `size` (`'md' | 'sm'`), `disabled`,
`glassProps`, plus div HTML attributes.
`aria-label`, `aria-labelledby` and `aria-describedby` name the inner
`role="switch"` button.

- Click or drag past 26 px to toggle (16 px in `size="sm"`). Pointerup commits,
  pointercancel restores the starting value and non-primary mouse buttons are ignored.
- Controlled `checked` wins over internal state; `onCheckedChange` fires only
  when the value changes.
- `onColor` and `offColor` set the track state colors. The knob tint alpha fades
  from 0.92 to 0.18 while the knob lifts.
- `glassProps` forwards `LiquidGlass` props to both panes, including
  `glareAngleMode`, `refThickness`, `lensProfile` and `lensMaterial`.
- `size="sm"` applies a `0.7` optical scale to size-dependent defaults:
  `refThickness`, `refFresnelRange`, `glareRange`, `shadowExpand`,
  `shadowPosition`, lift thickness and Fresnel range delta, and the knob shadow.
  Explicit `glassProps` values are treated as authored and are not auto-scaled.
- Reduced motion snaps the knob and lift springs through the shared spring hook.
- `refFresnelFactor` and `glareFactor` default to `0` so the knob has no white
  rim; pass `glassProps` explicitly to opt into a rim.
- Keep the homepage motion contract when changing the component: track state
  colors stay opaque, the knob lifts with `scale(1.5, 1.64)`, its tint fades
  from `0.92` to `0.18`, and the drag rubber band stays `12px` for `size="md"`.
- Tiny controls such as `size="sm"` inside a flat panel must render inside a
  contained `LiquidGlassScene` to use the same managed refraction path as the
  homepage. Do not emulate managed optics with standalone SVG displacement on
  tiny panes; it bends the track boundary into crooked shapes. Size the scene
  host with padding for the lifted knob, match the host background to the
  card, and disable scene shadow when it would clip into a dark rectangle.

## Public CSS tokens

Tokens use the `--liquid-glass-*` namespace because `LiquidGlass` writes runtime
`--glass-*` variables inline. Declared on `:root` with the demo fallbacks;
override them on any ancestor.

| Token | Default |
| --- | --- |
| `--liquid-glass-accent` | `#5ac8fa` |
| `--liquid-glass-accent-contrast` | `#062135` |
| `--liquid-glass-lens-tint` | `rgba(255, 255, 255, 0.35)` |
| `--liquid-glass-radius` | `9999px` |
| `--liquid-glass-shadow` | `0 1px 3px rgba(0, 0, 0, 0.25)` |
| `--liquid-glass-focus-ring` | `#b4eaff` |
| `--liquid-glass-tab-height` | `62px` |
| `--liquid-glass-segment-height` | `38px` |

The root rules also declare `color-scheme: light dark` because the stylesheet
uses `light-dark()`.

## Accessibility media behavior

- `prefers-reduced-motion: reduce`: spring hooks snap, glass and packaged
  control transitions are off, and ScrollEdge overlays drop their opacity
  transition.
- `prefers-reduced-transparency: reduce`: glass surfaces become opaque and
  backdrop filtering is disabled, including the WebGL media canvas display.
- `prefers-contrast: more`: borders and focus outlines strengthen, labels
  inherit high-contrast text color, and faint shadows are removed.
- `forced-colors: active`: surfaces, borders, active indicators and focus
  outlines use system colors (`Canvas`, `ButtonText`, `Highlight`,
  `HighlightText`).
- A ready scene listens for color scheme, reduced motion, reduced
  transparency, contrast and forced-colors changes and marks itself dirty.
- Focusable controls keep visible `:focus-visible` outlines and roving
  tabindex. Icon-only minimized tabs retain an accessible name.

## Performance rules

### 1. Never write DOM styles per frame inside the scene

A `MutationObserver` watches the whole scene subtree with `attributes: true`
and calls `markDirty()` on style changes (`src/scene/use-scene.ts`). Every
per-frame style write therefore forces a full scene recompile, except inline
style writes inside a `data-liquid-glass-fast-pane` subtree, which the scene
treats as part of the packaged control fast path.

- Measured in the demo: orb size/color writes plus idle parallax writes caused
  10,266 mutations in 20 seconds and steady JS heap growth.
- After moving animation into a canvas and stopping idle writes: 0 mutations
  in 20 seconds and flat heap.
- Packaged control lens drag measured 90 scene frame submissions with 3 scene
  generations (focus and selection commit), against 90 generations for the old
  React-state recompile path.
- Do instead:
  - Animate inside a `<canvas>` (live media, sampled without mutations), or add
    `data-liquid-glass-static` when the canvas picture does not change and let
    animated content live elsewhere.
  - Springs that drive transforms should write to element refs, not React
    state every frame, unless the pane uses the fast path.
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

Static leaf transforms are a separate path. A proven static leaf box or pseudo
box can paint through a bounded sprite. That path does not extend keyframes.
Animated scale, rotation and skew in keyframes still fall back.

If panes disappear after a CSS change, bisect the newest animation first.

### 3. Static leaf and bounded group transforms

A proven static leaf box or pseudo box with a finite 2D transform and
transform-origin paints into one bounded sprite (`src/scene/paint-transform.ts`).
Existing quarter-turn image, affine image wrapper and affine icon paths keep
their own proofs. Bounded group subtrees with element children and a finite 2D
transform use the matrix-aware offscreen group pass. Perspective and preserve-3d
use the 3D projected-plane path when its proof passes; singular or non-finite
matrices, scaled or transformed ancestors, rich inline text, and blur or blend
combined with a group transform require native rendering.
Per-glyph rotated DOM spans inside a scene therefore break it. Draw rotated or
curved text into a canvas instead. The demo runs three curved text rows this
way: per-glyph placement on an arc-length-parameterized sine path,
`setTransform` per glyph, no DOM nodes.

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
- Mark non-animated canvases with `data-liquid-glass-static` on the canvas or an
  ancestor container inside a scene so they paint once and drop out of live media.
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

Bounded forms of masks, clip paths, text shadows, text strokes,
text-clipped backgrounds, leaf filters, borders, pseudo content, static leaf
transforms, group color filter chains on bounded subtrees (color-only chains and one leading blur plus color), `mix-blend-mode` on proven isolated leaves or groups through a destination-snapshot WebGL blend pass, and bounded group 2D transforms through a matrix-aware offscreen group pass now paint through proven paths. Unsupported forms still fall back.
Remaining forms include unproven 3D transforms or containing blocks, URL or
complex masks, rich inline text, unsupported decorations, custom list markers,
closed Shadow DOM and fixed backgrounds. The compiler
records unsupported forms as issues and falls back to native HTML rendering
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
- Marked standalone video optics stop while paused, ended, hidden or offscreen.
  Marked canvas optics stop while hidden or offscreen; a static canvas marked
  directly or through an ancestor container paints once and schedules no loop.

## Mobile checklist

- [ ] Zero idle DOM mutations inside the scene over a 20s window.
- [ ] Zero idle scene frames when no live media, animation or scroll window is
      active; static canvases opt in with `data-liquid-glass-static`.
- [ ] At most one live canvas; canvas DPR capped at 1.5; positions from an
      accumulated clock with no frame dropping.
- [ ] `maxPixelRatio` / `maxCanvasPixels` set deliberately from measurements,
      not lowered blindly (they cost sharpness).
- [ ] CSS animations inside the scene use only translate transforms and
      plain-number opacity.
- [ ] No per-glyph rotated DOM text; curved text is drawn in canvas.
- [ ] `prefers-reduced-motion` renders a static frame with loops stopped.
- [ ] Packaged controls keep their focus rings and accessible names in
      minimized and forced-colors modes.
- [ ] Verified on a real phone for at least 2 minutes. Headless fps saturates
      at the display refresh and hides thermal throttling; compare the first
      and last 5s frame buckets and watch heap growth.

## Measuring correctly

- Use the built-in diagnostics (`?glassPerf=1`) and the measurement tooling in
  `docs/knowledge/performance.md` on GitHub. Performance and bundle results are
  recorded for comparison and engineering visibility; they are not release
  blocking thresholds. Metrics include median `frameWorkP95`, `rafP95`, heap,
  `fallbackFrames`, and the tree-shaken consumer import gzip for `LiquidGlass`,
  `LiquidGlassScene` and `ScrollEdge`. Raw `dist/*.js` gzip totals are reported
  as information.
- Heap is sampled three times before the workload and five times after it,
  then reduced by median. The raw samples and spread are stored in the run
  result so a noisy sample is visible instead of hiding in one number.
- Fast pane and fast clip behavior is covered by unit tests plus scene
  controller integration tests for ignored style mutations, single compile on
  other attributes, combined pane and clip refresh, and fallback to compile.
- Add a `MutationObserver` counter over the scene subtree, a
  `PerformanceObserver` for longtasks, and `performance.memory` sampling for
  leak checks. Run at least 20 seconds and compare early versus late buckets:
  degradation over time is the signature of thermal throttling or growing
  per-frame work.
- Do not trust fps alone. A page capped at 60fps can still be recompiling the
  scene every frame and melting a phone.
- WebKit claims need WebKit or a real Safari device test. Chromium headless
  cannot prove iPhone behavior. Firefox launches through the browser matrix
  runner with a temporary `CFFIXED_USER_HOME` on macOS 27 and passes 3D
  coverage, CSS coverage, container backdrop, managed scene and lazy runtime
  probes with normalized marker geometry. Real iPhone sharpness, scroll, interaction and thermal
  results stay unverified without hardware; use
  `docs/knowledge/device-checklist.md` and headless metrics never replace a
  real phone run.

## Routing

- Complete props and defaults:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md
- Renderer, capture, and fallback internals:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/architecture.md
- Performance measurements and optimization history:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/performance.md
- Demo scene limits and verification scripts:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/canvas-showcase.md
- iOS lens optics and measured values:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/ios-liquid-glass.md
- Install, build, test, and release flow:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/setup.md
- Real iPhone manual verification checklist:
  https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/device-checklist.md

## Layout ownership and persistent chrome

Decide what belongs to a layout before writing glass UI. A demo or site usually
has route content and persistent chrome (navbar, bottom navigation, shared menu
state, mode providers, site-wide overlays). Persistent chrome belongs in the
root layout or a shared route-group layout, not in an individual page component.
Moving chrome into a page-local component remounts its glass on navigation,
resets its state, and can change its dimensions between routes.

- Keep one `Navbar` instance in the layout on every route where the top
  navigation appears. Do not render a page-local duplicate or move the navbar
  back into a route layout. If the layout lives inside a client wrapper that
  reads `usePathname()`, render a memoized navbar subtree with stable props and
  let small child components (`NavbarLinks`, `BottomTabBar`) subscribe to
  `usePathname()` for active state. Then route changes update the active link and
  tab without re-rendering the glass nav shell.
- A managed `LiquidGlassScene` only samples DOM inside that scene. If the navbar
  must refract the page behind it, the page content has to be inside the same
  scene as the navbar. The showcase demonstrates this with `app-shell-scene`
  wrapping the page children plus the persistent navbar, so top and bottom
  navigation share the page backdrop.
- If navigation floats over pages that own their own contained scenes and needs
  no page-content refraction, use a fixed nav scene clipped to the pane shapes
  (`kit-nav-scene` with `clip-path`) instead of wrapping the page in another
  scene. Do not put a fixed nav scene with an opaque `background` over a page and
  expect the navbar to show the page behind it: the glass only sees that scene's
  solid backdrop.
- Never nest `LiquidGlassScene` wrappers. A nested scene makes the outer scene
  report `Nested LiquidGlassScene wrappers require native HTML rendering` and
  fall back. One scene owns one surface group.
- For a fixed glass-only navigation where the page content stays inside the
  scene, use `presentation="glass-only"` with a fixed `canvasContainer` that
  contains every pane, or `foreground="attached"` for scrolling cards plus fixed
  navigation. Every pane in a glass-only scene must use `shapeRoundness={2}` and
  `shadowFactor={0}`.
- Keep layout responsibilities explicit when a page changes. A shared menu state
  may hide page controls, show an external mobile menu, or feed a page scene.
  Consume it through context instead of duplicating state in the navbar and the
  page. When a route intentionally has no shared nav (for example a lab or
  device checklist), remove the nav scene cleanly and restore any temporary clip
  variables on unmount.
- Before finishing navigation or layout work, check four questions: what must
  be a layout, what must live inside a scene, what must persist across routes,
  and what should re-render for the active route only. If a navbar loses its
  background refraction after being moved into a layout, first check whether its
  scene still contains the page content behind it.

## Scene canvas scroll containment invariants

Read this before changing `src/scene/use-scene.ts`, projected 3D compiler paths,
scene CSS or embedded scene fixtures. The contained scene canvas is a library
contract, not a lab-only convenience.

- A `presentation="scene"` host that fits inside the viewport, has no internal
  scroll overflow, contains only document-space items and has scroll-stable
  geometry must render into a host-local `position: absolute` canvas sized to
  the host padding box. The compositor then scrolls the host and canvas together
  with zero `liquid-glass:scene-frame` events. Never leave a small static scene
  on the fixed viewport clip canvas path.
- Keep `liveGeometry` for geometry that truly changes on scroll. Do not set
  `liveGeometry` on nested projected 3D captures that stay in document space.
  Static projected items must keep `liveGeometry === false` and document-space
  items. Genuinely live geometry keeps the documented fixed canvas fallback.
- The contained canvas sits at the host padding edge. Its size, local frame
  origin and `scrollX`/`scrollY` use the host padding box inside borders
  (`containedFrameBounds`). Sizing the border box at the padding edge overflows
  the host scroll box in WebKit and makes a later compile switch back to the
  fixed canvas. Chromium also needs the layout read between switching from fixed
  to absolute and sizing the canvas.
- Any lab fixture or custom scene CSS that sets scene dimensions must override
  the base scene `min-height: 100vh` with `min-height: 0` and size
  `.liquid-glass-scene__content` to the intended height.
- Required proof after touching these areas: run
  `npx vitest run src/__tests__/scene-contained-canvas.test.tsx`,
  `cd web && node scripts/verify-browser-matrix.mjs --engine chromium --only 3d-coverage,contained-scroll`,
  `cd web && node scripts/verify-browser-matrix.mjs --engine webkit --only 3d-coverage,contained-scroll`,
  and `cd web && node scripts/verify-contained-scroll.mjs`. Chromium, WebKit and
  Firefox must pass the contained scroll probe and the 3D coverage check
  `Managed leaf rotateY keeps scroll-stable document geometry`.

## CSS 3D transforms and 3D scenes

Managed scenes and container snapshots now compile CSS 3D transforms through a
shared matrix and inverse-homography projected-plane pass. Supported 2D leaf
capabilities have 3D counterparts, and 3D adds `perspective`,
`perspective-origin`, 3D transform-origin, `backface-visibility` and
`preserve-3d` depth-sorted planes.

Supported: HTML leaf boxes, leaf images, lucide icons, pseudo boxes, bounded
groups with opacity/blur/color filters/blend/ancestor clips/local masks, 3D
origins, negative signs, depth sorting inside preserve-3d contexts, and proven
fixed/absolute containing blocks inside perspective roots and projected groups.
Fixed descendants may anchor to the 3D group root or to an inner perspective-only
containing block; inner anchors that create other transforms, filters, containment
or will-change fall back. Painted preserve-3d containers project their own box
plane with solid or gradient backgrounds, borders, radius, supported border
images and supported shadows alongside child planes; masks, filters, backdrop
filters, clip paths, overflow clips, direct text, pseudo content, complex paint
and opacity below 1 fall back.
Fixed 3D roots project only on a proven viewport-aligned fixed host or anchored
capture containing block; unanchored fixed 3D roots keep the explicit fallback
issue. Intersecting visible preserve-3d planes are sliced into bounded convex
fragments with shared textures and depth-ordered; budgets are 16 planes, 64
fragments, 16 fragments per plane and 16 vertices per fragment. Coplanar overlaps
stay in DOM order. Projected plane plans and reusable isolated 3D captures are
cached by stable input keys; reuse counters are reported by existing optional
diagnostics (`?glassPerf=1`) without gates.

Remaining native fallback boundaries: near-plane crossing projections outside
the bounded clip window or over budget, singular or non-finite matrices,
over-budget projected AABBs, 3D transformed glass panes (Plan 13 proof gate rejected; keep native fallback), live media, URL/complex
masks, rich inline text, active controls, closed shadow roots, transformed or
scaled ancestors whose matrix cannot be composed within budget, fixed or
absolute placement without a proven containing block inside the capture
(including inner fixed anchors that are not perspective-only and unanchored fixed
3D roots without a proven viewport host), escaping stacking, intersecting
preserve-3d pairs that exceed slice budgets, have cyclic or ambiguous depth
order, cross the near plane or mix non-plane paint, preserve-3d containers with
complex paint, and arbitrary polygon CSG. Coplanar overlaps keep DOM order.
Nested preserve-3d intermediate transforms compose into child planes.

Browser evidence: Chromium and Playwright WebKit pass 141 3D coverage checks,
202/200 CSS coverage checks, 32 container checks, 82 managed scene assertions,
12 contained scroll checks and 57 lazy runtime checks (58 on WebKit and Firefox).
Firefox passes the same contained scroll probe and 3D (141), CSS coverage (202),
container, managed scene and lazy checks. Real iPhone
Safari sharpness, glass quality, scroll, interaction and thermal behavior remain
unverified without hardware and are tracked in `docs/knowledge/device-checklist.md`.

The 3D runtime is its own lazy ESM chunk (`scene-3d-runtime`). The 2D scene
compiler, renderer and container snapshot import no 3D math, parser, projected
pass or 3D containing-block proof statically. A pure lexical detector
(`scene-3d-detector`) recognizes potential 3D transform candidates before any
3D helper runs. When a candidate appears before the chunk resolves, compile
returns the pending issue `3D runtime is loading`, requests one shared chunk
load and writes no projected items. Scenes and container snapshots report
pending without partial pixels, recompile when the chunk resolves, and report
`3D runtime failed to load; native HTML rendering remains active` on failure.
Retry uses a fresh load attempt and one 3D chunk load is shared by concurrent
scenes and containers.

Optional `?glassPerf=1` reports include bounded `runtime3d` counters
(`requests`, `ready`, `failed`) alongside the existing cache counters.

The `media-optics-sharing` probe verifies one shared standalone WebGL context across five marked image and container panes on WebKit and Firefox, zero WebGL contexts on the Chromium SVG path, pixel output and remount cleanup. Lazy runtime probe evidence passes 57 checks in Chromium and 58 in Playwright WebKit and Firefox with zero console errors, including standalone split resource checks. The standalone media optics runtime is a lazy ESM chunk loaded by one shared loader; Chromium SVG panes request it zero times while marked WebKit and Firefox panes share one request. A 2D-only managed scene and a 2D-only
container snapshot request no 3D chunk. A 3D scene or container requests one
chunk; two scenes or two containers share one request; forced failure reports
the explicit reason, writes no projected pixels and succeeds on retry.
`cd web && node scripts/verify-browser-matrix.mjs --engine chromium|webkit|firefox`
runs the repo-owned Playwright matrix for all seven probes and writes structured
JSON outside the repository. Root checks pass 194 test files and 2,900 tests.
Chromium and WebKit pass 3D coverage 141, CSS coverage 202/200, container
backdrop 32, managed scene 82, contained scroll 12 and lazy runtime 57 checks (58 on WebKit).
Firefox passes 3D coverage 141, CSS coverage 202, container backdrop 32,
managed scene 82, contained scroll 12 and lazy runtime 58. The
`?case=3d-coverage` lab adds sliced crossing preserve-3d planes, a three-plane
fan, coplanar overlap, painted preserve-3d container, inner fixed anchor,
bounded near-plane clip and fixed containing-block positive and unproven
fixtures; `?case=lazy-runtime` shows pending and ready status events
for shared 3D scenes plus loaded script resources. The unused
`web/components/showcase/animated-background.tsx` was removed and the old
unwired `scene-3d-plan.ts` and `scene-3d-pass.ts` building blocks were retired in
favor of the shared plane slicing core and projected polygon plans.
Projected 3D items keep document-space scroll-stable geometry, so contained
3D scenes use host-local canvases that follow compositor scroll. Contained
canvases size to the host padding box inside borders so WebKit does not count
the canvas as internal host scroll. CI workflows
run local root and web checks and an optional scheduled Chromium/WebKit probe
matrix; they were locally validated only. A physical iPhone Chrome iOS 27.2.1
automatic run of `/device-checklist` on 2026-12-30 recorded all automatic
checks passing; manual checklist items and Safari remain unverified on real
hardware.

Bundle measurements are report-only with no thresholds. Against 0.6.0, raw ESM
gzip is 189,467 -> 238,813 bytes (+26.04%) and consumer gzip is 187,026 ->
231,609 bytes (+23.84%). Splitting-aware 2D reachable gzip is 160,482 bytes for
a managed scene and 169,044 bytes for a container snapshot, with zero 3D modules
in either reachable set. The separate dist 3D runtime chunk is 21,846 gzip
bytes. No 3D module enters `LiquidGlass` eager reachability.
