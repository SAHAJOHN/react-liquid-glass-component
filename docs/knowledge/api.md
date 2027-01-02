---
title: 'API Reference'
project: 'react-liquid-glass-component'
type: 'reference'
status: '✅ Active'
last_updated: '2026-12-29'
ai_context: 'Complete API reference for LiquidGlass, LiquidGlassScene, SegmentedControl, TabBar, Switch, Studio props, CSS tokens, media backdrops and ScrollEdge.'
related:
  - 'architecture'
  - 'canvas-showcase'
tags:
  - 'api'
  - 'props'
  - 'typescript'
---

# API reference

The managed scene, Studio material props, `ScrollEdge`, `SegmentedControl`, `TabBar`, `Switch` and the
standalone media backdrop contract were added during the `0.4.x` line. Older npm releases may
not contain these exports; install a release that includes them or use the local package during
development.

## Imports

```tsx
import {
  GLASS_STUDIO_DEFAULTS,
  GLASS_STUDIO_RANGES,
  LiquidGlass,
  LiquidGlassScene,
  ScrollEdge,
  SegmentedControl,
  Switch,
  TabBar,
} from 'react-liquid-glass-component'
import type {
  GlassStudioProps,
  GlassStudioPosition,
  GlassStudioTint,
  LiquidGlassProps,
  LiquidGlassSceneProps,
  LiquidGlassSceneStatus,
  ScrollEdgeProps,
  SegmentedControlItem,
  SegmentedControlProps,
  StandaloneBackdropMode,
  SwitchProps,
  SwitchTint,
  TabBarItem,
  TabBarProps,
} from 'react-liquid-glass-component'
```

```tsx
import { ScrollEdge } from 'react-liquid-glass-component/scroll-edge'
import type {
  ScrollEdgeCurve,
  ScrollEdgePosition,
  ScrollEdgePreset,
} from 'react-liquid-glass-component/scroll-edge'
```

The root entry exports `LiquidGlass`, `LiquidGlassScene`, `SegmentedControl`, `TabBar`, `Switch`, Studio
constants and `ScrollEdge`. The `/scroll-edge` entry additionally exports `ScrollEdgePosition`,
`ScrollEdgeCurve` and `ScrollEdgePreset`.

Built entries carry the `"use client"` directive, so Next.js App Router files can import them
directly; interactive children and callbacks still belong in Client Components. The package has
zero runtime dependencies. The library does not require `styled-components`; it forwards
`className`, `style`, refs, native HTML attributes, and runtime polymorphic `as` values to the
root element so it can still be wrapped by a consumer's styling system.

The components render their plain CSS in the React tree, which keeps server-rendered markup and
hydration self-contained. A consumer that manages styles separately can also import
`react-liquid-glass-component/styles.css` from the package and load it before the component is
painted. Each standalone `LiquidGlass` and each `ScrollEdge` renders its own static `<style>` tag;
managed panes inside one `LiquidGlassScene` share the scene's style tag. The external stylesheet
does not suppress those tags or dynamic `style` attributes. It can help with policies that block
inline style elements, but a policy that blocks inline style attributes must also permit the
dynamic attributes used by the components. The demo application keeps `styled-components` for its
own UI and registry.

## `LiquidGlass`

`LiquidGlass` extends `React.HTMLAttributes<HTMLDivElement>`, forwards native attributes and
forwards its ref to the root element. `width` and `height` default to `'auto'`.

### Standalone props

These props apply when `LiquidGlass` is outside a `LiquidGlassScene`.

| Prop                                     | Type                  |        Default | Description                                                          |
| ---------------------------------------- | --------------------- | -------------: | -------------------------------------------------------------------- |
| `children`                               | `ReactNode`           |         `null` | Content inside the surface.                                          |
| `includeStyles`                          | `boolean`             |        `true` | Render the component's embedded static style tag. Set `false` when the package stylesheet is loaded. |
| `width`, `height`                        | `number \| string`    |       `'auto'` | Numeric values are pixels; strings are CSS sizes.                    |
| `borderRadius`                           | `number`              |           `20` | Corner radius in pixels.                                             |
| `borderWidth`                            | `number`              |         `0.07` | Inner border ratio.                                                  |
| `brightness`                             | `number`              |           `50` | Glass brightness.                                                    |
| `opacity`                                | `number`              |         `0.93` | Surface opacity.                                                     |
| `blur`                                   | `number`              |           `11` | Frost blur in pixels.                                                |
| `displace`                               | `number`              |            `0` | Output Gaussian blur.                                                |
| `backgroundOpacity`                      | `number`              |            `0` | Frost fill opacity.                                                  |
| `glassColor`                             | `string`              |              — | CSS tint color.                                                      |
| `saturation`                             | `number`              |            `1` | Saturation multiplier.                                               |
| `distortionScale`                        | `number`              |         `-180` | SVG displacement amount.                                             |
| `redOffset`, `greenOffset`, `blueOffset` | `number`              |            `0` | Per-channel offsets.                                                 |
| `xChannel`, `yChannel`                   | `'R' \| 'G' \| 'B'`   |   `'R'`, `'G'` | Displacement source channels.                                        |
| `mixBlendMode`                           | CSS blend-mode string | `'difference'` | RGB layer blend mode; see `LiquidGlassProps` for the accepted union. |

### Standalone backdrop modes

`StandaloneBackdropMode` is `'svg-filter' | 'media-optics' | 'css-fallback'`.

- Chromium uses `'svg-filter'`: CSS `backdrop-filter: url(#...)` refracts whatever DOM is behind
  the pane. No backdrop marker is needed.
- WebKit, including Safari and iOS browsers, and Firefox cannot render SVG URL backdrop filters.
  `src/standalone-engine.ts` classifies those engines as `'media-optics'` even when CSSOM accepts
  the URL syntax. Unmarked DOM uses `'css-fallback'`: CSS frost, saturation and rim without the
  bend.
- Mark an `img`, `video`, `canvas` or generic container behind standalone glass with
  `data-liquid-glass-backdrop` to use `'media-optics'` on WebKit and Firefox. The resolver picks
  the last marked element in document order whose painted box contains the glass center and sits
  behind the glass. Legacy values `data-liquid-glass-backdrop="canvas"` and `"video"` still
  resolve.
- Marked images sample once and refresh on load or error, resize and scroll. Style, class or
  transform changes do not redraw unless size changes or a resize/scroll event occurs. Marked
  videos update from `requestVideoFrameCallback` (rAF fallback) and stop while paused, ended,
  hidden or offscreen; a paused video does not redraw for a transform-only movement. Marked
  canvases sample per animation frame and stop while hidden or offscreen; live canvases read the
  current pane and source rectangles every frame. Add `data-liquid-glass-static` to a marked
  canvas or an ancestor container in the same document to paint every descendant canvas once and
  stop the loop; toggling the marker resamples or stops it.
- Marked generic containers with no visual descendants redraw when their own `style` or `class`
  attribute changes. Containers with supported DOM descendants use a bounded snapshot and redraw
  on subtree child, character data and attribute mutations, container or descendant resize,
  image or font loading, active subtree animations, live child video or canvas frames, scroll,
  window resize, visibility, intersection and prop changes. Static markers on the container or an
  ancestor freeze live child canvas, video and animation sampling and resume or stop on toggle.
  Chromium standalone glass uses SVG `backdrop-filter` and updates natively.
- A marked generic container fast path samples its own CSS background only: solid color,
  `linear-gradient(...)`, radial, conic and repeating gradients, and `url(...)` images with
  background size, position and repeat. Containers with element children or visible direct text
  compile a bounded snapshot through the scene compiler. Supported content follows the scene
  compiler contract. It covers conic and repeating gradients, gradient layer
  size/position/repeat, four-value background positions, `space` and `round` repeats,
  `calc()` gradient stops, Canvas `background-blend-mode` operations, `clip-path` `path()`,
  `rect()`, `xywh()`, `calc()` lengths, per-corner rounded inset, inset, circle, ellipse and
  polygon shapes, legacy rectangular `clip`, multi-layer gradient masks with size, position,
  repeat, alpha or luminance mode and composites, simple border-image slices including `round` and `space` repeats, dashed, dotted
  and double borders, unequal rounded border widths, static disc, circle, square, decimal,
  decimal-leading-zero, alphabetic (including lower/upper latin), Greek and Roman list markers,
  pseudo-element generated text (adjacent quoted strings, bounded simple and hex escapes and
  solid, dotted, dashed or wavy decorations) and single URL backgrounds with supported size,
  position and repeat modes, bounded text
  shadows combined with stroke, gradient fill and solid, dotted, dashed or wavy non-skipping decorations, leaf element
  color filter chains, static leaf 2D transforms through bounded sprites, extended
  `backdrop-filter` chains, a proven open Shadow DOM subset, and proven direct stacking order.
  Leaf color filters paint only when a Canvas 2D pixel-change capability probe proves the
  browser filter changes pixels. Static canvas and video media support `object-fit: none` and
  `scale-down` with pixel and keyword `object-position`. 3D transforms, rich inline text inside transformed groups,
  blur or blend combined with group transforms, URL or complex masks, malformed, unavailable or over-budget border-image sources or repeats, custom markers and counters, rich inline text, unsupported pseudo content functions or decorations, live media
  `none` or `scale-down` fitting and live length positions, closed Shadow DOM, cross-boundary
  stacking, iframes, object and embed content, and active editing controls fall back to the own
  CSS background painter when possible, then CSS frost and rim. Snapshot limits are 2048 CSS px
  per side, 1,500,000 CSS px area and 600 nodes including the root. A proven paint-union bounds
  rect can expand past the border box within budget, with per-axis ancestor clipping and
  region-aware sampling. Proven paint over budget refuses compilation instead of clipping
  silently. Unproven paint keeps the border-box compile. Use `LiquidGlassScene` for content
  outside the supported compiler contract or snapshot limits. Multiple panes over one container
  share one compile and snapshot render. Standalone media optics samples only the marked backdrop
  box: keep transformed or scaled standalone panes inside that box (including drag and lift
  margins), or enlarge the marked backdrop to cover their maximum bounds. Pixels outside the
  source lose refraction and show a cut edge.
- Mode classes are `.liquid-glass--svg`, `.liquid-glass--media` and `.liquid-glass--fallback`;
  the WebGL canvas only becomes visible when rendering succeeds (`.liquid-glass--webgl`).
- Standalone glass has no html2canvas path and performs no full-page DOM capture.

### Managed Studio props

Use these props inside `LiquidGlassScene`. `GlassStudioProps` describes the complete
material; `LiquidGlassProps` extends `Partial<GlassStudioProps>`, so each material prop is
optional. Omitted values resolve from `GLASS_STUDIO_DEFAULTS`.

```tsx
export function StudioExample() {
  return (
    <LiquidGlassScene background="#142334">
      <main>Content behind the surface</main>
      <LiquidGlass refThickness={28} refDistance={0.05} blurRadius={2} shapeRadius={80}>
        Content remains normal React content.
      </LiquidGlass>
    </LiquidGlassScene>
  )
}
```

| Prop                  |                            Default | Range / meaning                              |
| --------------------- | ---------------------------------: | -------------------------------------------- |
| `refThickness`        |                               `20` | `1–80`, refracting edge thickness in CSS px. |
| `refDistance`         |                             `0.05` | `0–0.2`, optical background distance.        |
| `refFactor`           |                              `1.4` | `1–4`, refraction factor.                    |
| `refDispersion`       |                                `0` | `0–50`, RGB dispersion.                      |
| `refFresnelRange`     |                               `30` | `0–100`, Fresnel size.                       |
| `refFresnelHardness`  |                               `20` | `0–100`.                                     |
| `refFresnelFactor`    |                               `20` | `0–100`, Fresnel intensity.                  |
| `glareRange`          |                               `30` | `0–100`, glare size.                         |
| `glareHardness`       |                               `20` | `0–100`.                                     |
| `glareFactor`         |                               `90` | `0–120`, glare intensity.                    |
| `glareConvergence`    |                               `50` | `0–100`.                                     |
| `glareOppositeFactor` |                               `80` | `0–100`.                                     |
| `glareAngle`          |                              `-45` | `-180–180` degrees.                          |
| `glareAngleMode`      |                         `'manual'` | `'interactive'` follows touch or mouse position. |
| `nativeContent`       |                            `false` | Keep pane children as native HTML in an experimental layered scene. |
| `blurRadius`          |                                `1` | `1–200`, Gaussian kernel radius. iOS Regular adds a size-scaled baseline (3–10) unless `lensMaterial="clear"`. |
| `blurEdge`            |                             `true` | Blur throughout the refracting edge.         |
| `tint`                | `{ r: 255, g: 255, b: 255, a: 0 }` | RGB `0–255`, alpha `0–1`.                    |
| `shadowExpand`        |                               `25` | `2–100`.                                     |
| `shadowFactor`        |                               `15` | `0–100`.                                     |
| `shadowPosition`      |                 `{ x: 0, y: -10 }` | Each axis `-20–20`.                          |
| `shapeRadius`         |                               `80` | `1–100`, percent of half the shorter side.   |
| `shapeRoundness`      |                                `5` | `2–7`, superellipse exponent.                |
| `lensProfile`         |                          `'studio'` | `'studio'` or `'ios'`, edge optics model.    |
| `lensMaterial`        |                        `'regular'` | `'regular'` or `'clear'`, iOS material variant. |

`glareAngleMode="interactive"` applies to managed glass inside a scene and adjusts the glare
around the configured `glareAngle` while a finger touches the screen, including during scrolling,
or follows mouse movement on desktop. Scrolling alone does not affect the glare. It does not use
device sensors or request permission. Reduced-motion preferences disable the effect.
The highlight follows animation frames with time-based easing, so more frequent updates
preserve the response speed. The animation stops when it reaches its target.

`lensProfile="ios"` switches managed panes to the iOS Liquid Glass optical model.
It uses an analytic distance field, a fold-free quadratic lens displaced in CSS
pixels (independent of device pixel ratio, capped to 0.47× the refraction bezel),
a directional specular rim derived from `glareAngle` with a crisp hairline, soft
bloom, and inner reflection, and an edge-weighted tint mask. The rim stays visible
when `refThickness` is small or zero (for example a resting tab lens) and needs no
extra DOM layers. Interactive glare rotates the light around the glass.

`lensMaterial="regular"` (default) adds a size-scaled frost baseline via
`effectiveStudioBlurRadius` (kernel radius `clamp(round(minSide * 0.07), 3, 10)`
when `blurRadius` is lower), slight vibrancy, and a small luminance-driven wash.
`lensMaterial="clear"` stays transparent, skips the baseline frost, and applies a
~32% dark dim over bright backdrops. The iOS capsule recipe is
`shapeRadius={100} shapeRoundness={2}` (radius = half the height). `'studio'`
remains the default and preserves the reference material. See
`docs/knowledge/ios-liquid-glass.md` for the optical model and measurements.

`shapeWidth` and `shapeHeight` are pixel sizing aliases. When supplied, they become the
defaults for `width` and `height`; explicit `width` or `height` props take precedence.
`shapeRadius` is a percentage of half the shorter surface side. Compatibility aliases are
`thickness` → `refThickness`, `displace` → `blurRadius`, and the magnitude of
`distortionScale` → `refDistance` when canonical props are omitted. `convexity` ranges from
`0` (flat) to `1`; `magnification` defaults to `1` and is used when `convexity` is omitted.
`GLASS_STUDIO_RANGES` contains numeric `[min, max, step]` tuples.

## `LiquidGlassScene`

`LiquidGlassScene` captures supported HTML behind its panes and draws one managed WebGL canvas.
A contained scene whose host fits the viewport, has no internal scroll overflow, has no live
geometry and contains only document-space paints uses a host-local absolute canvas, so page
scroll moves it with the host without per-scroll scene re-renders. Larger scenes and
viewport-dependent or live-geometry content keep the fixed viewport canvas clipped to the host.
The canvas tracks host bounds changes when the layout resizes or content changes.

`LiquidGlassScene` owns one composed canvas and reads supported HTML, text, images, SVG, video
and canvas content from its children. Consumers do not create a canvas or add markers.

| Prop                          | Type              |                 Default | Description                                           |
| ----------------------------- | ----------------- | ----------------------: | ----------------------------------------------------- |
| `background`                  | `string`          | wrapper/page background | Opaque base behind the scene.                         |
| `minPixelRatio`               | `number`          |                     `1` | Minimum canvas backing pixel ratio for supersampling small scenes on low-DPR displays. |
| `maxPixelRatio`               | `number`          |                     `2` | Maximum canvas backing pixel ratio. |
| `maxCanvasPixels`             | `number`          |               `2000000` | Pixel budget; finite values of at least 1 are capped at 4096². |
| `presentation`                | `'scene' \| 'glass-only'` |              `'scene'` | Canvas coverage; `glass-only` retains native content outside the pane. |
| `allowViewportClip`            | `boolean`          |                 `false` | Allow partly viewport-clipped panes in glass-only mode; edge samples are approximate. |
| `onStatusChange`              | `(state) => void` |                       — | Receives `ready`, `pending`, or `fallback` with reasons. |
| `canvasContainer`             | `HTMLElement \| null` | — | In `glass-only`, mounts the canvas inside a fixed container that contains every managed pane. |
| `foreground`                  | `'canvas' \| 'native' \| 'layered' \| 'attached'` | `'canvas'` | `'attached'` follows each glass-only pane in the DOM. `'native'` retains marked controls in glass-only mode; experimental `'layered'` supports native pane content in a regular scene. |
| `includeStyles`               | `boolean`             |                  `true` | Render the scene's embedded static style tag. Set `false` when the package stylesheet is loaded. |
| `children`, `ref`, HTML attrs | React/HTML types  |                       — | Normal React content and root attributes.             |

The effective backing ratio is `max(device DPR, minPixelRatio)` limited by `maxPixelRatio`,
`maxCanvasPixels`, and 4096 pixels per canvas side. Increasing the pixel budget raises memory and rendering cost;
individual captured bitmaps and effects may have separate limits, and devices can still fall back
when WebGL allocations fail. Invalid pixel budgets use the default of 2,000,000 pixels.

```tsx
export function SceneWithStatus() {
  const handleStatus = (state: LiquidGlassSceneStatus) => {
    if (state.status === 'fallback') console.warn(state.reasons)
  }
  return (
    <LiquidGlassScene onStatusChange={handleStatus}>
      <main>Supported page content</main>
      <LiquidGlass refThickness={24}>Glass</LiquidGlass>
    </LiquidGlassScene>
  )
}
```

Unsupported CSS/DOM keeps original HTML visible and reports fallback reasons. Current limits
include unsupported CSS effects, unsupported generated pseudo-content, group transforms,
perspective, iframes, closed Shadow DOM, cross-boundary stacking, deeply nested clipping and
active native editing controls when their paint cannot be proven outside the glass sampling
regions. Proven subsets for pseudo content, static leaf transforms, open Shadow DOM and direct
stacking order are listed below. Focused `text`, `search`, `email`, `url`, and `tel` inputs plus
textareas remain native and do not force a scene fallback when their bounds, focus effects, and
ancestors are proven outside every expanded sampling region. If the control or focus effect
intersects a glass region, or the proof is incomplete, the scene keeps native fallback so the
browser owns caret, selection, and IME rendering. Unmarked password inputs and number inputs remain
fallback paths.
In a glass-only scene, mark a sensitive native input or textarea directly when it must never be
captured:

```tsx
<input data-liquid-glass-ignore="" style={{ contain: 'paint' }} type="password" />
```

The marker must exist on the initial render and requires paint containment. The compiler never reads
the control value, placeholder, text, or pseudo-element content. It admits the control only when its
complete paint and focus bounds are proven outside every expanded glass sampling region; otherwise
the scene falls back to native HTML. Password fields that switch to `type="text"` remain protected.
Keyboard, autofill, password-manager, selection, and IME UI stay native and are not refracted. Any
protected marker disables scroll-capture certification conservatively because selectors such as
`:has()` can style other content from control state.

A single `brightness()` filter
is supported when its value darkens from `0` through `1`; `blur(0px)` is treated as an identity
while preserving containing-block semantics. Bounded leaf element color filter chains are
supported for proven leaves when a Canvas 2D pixel-change capability probe proves the filter
changes pixels. Group color filter chains on non-leaf elements remain unsupported. Pure 2D
translations are supported on eligible positioned elements and pseudo-elements. Static 2D
rotation, scale, skew, matrix and transform-origin paint for proven leaf boxes and pseudo boxes
through bounded sprites. Existing quarter-turn image, affine image wrapper and affine icon paths
keep their own proofs. Group transforms, 3D transforms, perspective, animated transform keyframes
beyond the existing translate rules, and nested text trees remain unsupported unless they match
one of the dedicated proven paths below.

The scene can also defer a bounded unsupported subtree while it is outside every glass sampling
region. This keeps the native page visible and avoids compiling pixels that cannot affect the pane.
The proof is conservative: generated content, media, box shadows, unknown filter functions, fixed
backgrounds, transformed subtrees, escaping descendants, and unmanaged clipping keep the native
fallback. When the effect or its halo reaches a glass region, the scene must render it or report
fallback; it never hides the source content just to keep WebGL active.

The following effects have dedicated raster paths when their structure is provable:

- A direct text node with a `background-clip: text` gradient, bounded text shadows, stroke and
  solid non-skipping decorations in supported combinations. Proven plain solid decorations paint
  on a single text leaf when thickness and offset are pixel-explicit. Rich inline text, wavy or
  dotted decorations, skip-ink forms and text emphasis remain fallback.
- An isolated image using exactly `brightness(0) invert(1)`.
- A leaf element color filter chain on a proven leaf box, inline SVG leaf or single text leaf.
  The path uses Canvas 2D behind a pixel-change capability probe. Group color filters on
  non-leaf elements, `drop-shadow`, blur chains beyond existing isolated paths and unsupported
  functions remain fallback.
- A pseudo-element with bounded generated text or one URL background in a proven absolute
  box. Generated text supports adjacent quoted strings, bounded simple and hex escapes and
  solid, dotted, dashed or wavy decorations whose bounds fit the measured box. Single URL
  backgrounds support the box painter's size, position and repeat modes. Counters, `attr()`,
  replaced content, newline or unsupported escapes, overflowing generated text or decorations,
  unavailable or over-budget images and unsupported pseudo layouts remain fallback.
- A static leaf box or pseudo box with a finite 2D transform and transform-origin. The leaf
  paints into a bounded sprite under the composed matrix. Group transforms, perspective,
  preserve-3d, singular matrices and non-finite values remain fallback.
- An isolated element with one image child and `filter: blur(...)`, a translation-only geometry,
  and a bounded overflow/radius clip. The image must pass the normal same-origin or CORS checks.
- A small SVG that contains only directly painted `path` and `circle` leaves with supported solid
  sRGB fill/stroke values. The SVG must be protected-safe (it or an ancestor has `aria-hidden="true"`,
  with no ignore/foreground/contenteditable markers), use a supported view box, and avoid masks, markers,
  external resources, filters, text, or unsupported animation. Animated dash and stroke values can
  update the cached bitmap in place; unchanged frames reuse the previous bitmap.
- A leaf image with a strict unit-scale quarter-turn (`transform: rotate(90deg)` or
  `rotate(-90deg)`), `object-fit: fill`, and no border, padding, filter, mask, pseudo paint, or
  ancestors transformed beyond pure translation. This is the dedicated quarter-turn path. A
  separate affine image-wrapper path can support other proven 2D rotations or positive uniform
  scales when the wrapper, image bounds, overflow, and paint effects are all safe; `cover`/`contain`
  and unproven geometry remain native fallback paths.
- A uniformly rounded solid badge containing one `aria-hidden` Lucide SVG. The icon may use a
  proven 2D rotation or positive uniform scale, including a positive uniform scale on an ancestor.
  Protected SVG descendants, masks, shadows, non-uniform or 3D transforms, and uncertain SVG
  geometry remain native fallback.
- A leaf image with one opaque, solid, uniformly rounded outline. The supported form uses a pixel
  outline width, a negative offset equal to half that width, equal corner radii, and no transform,
  filter, mask, shadow, padding, or interactive state on the image. A supported border is painted
  separately before the image and outline. The outline is emitted as a cached alpha sprite and its
  extra paint area is included in the sampling boundary, so the scene can notice when the outline
  halo enters or leaves a glass region. Other outline colors/styles, non-uniform radii, and
  unsupported geometry remain native fallback.
- A single-line text node with an explicit solid underline. The implementation requires integer-pixel
  `text-underline-offset`, integer-pixel `text-decoration-thickness`, `text-decoration-style: solid`,
  `text-decoration-skip-ink: none`, `text-underline-position: auto`, and an opaque underline color
  equal to the text color. Wrapped or multi-line underlines remain native fallback because browser
  line breaking and skip-ink metrics differ across engines.

These paths use bounded canvases and caches. Complex text trees, unsupported effect combinations,
unsupported filter chains, arbitrary font overhang, unproven scaled or rotated geometry, group
transforms and filters, `mix-blend-mode`, tainted images, and failed asset loads remain native
HTML and report their reason through `onStatusChange`. Proven affine image wrappers and Lucide
badges keep their dedicated paths.

#### Grouped GPU blur

When a filtered element contains a paintable subtree, the compiler can isolate the subtree, preserve
its paint order, and send it through a bounded GPU blur target. Nested groups are limited to three
levels. Each group includes its blur halo in the source bounds and restores ancestor clips after the
filter. Supported group children are static sprites, solid paints, nested filtered groups, and
proven backdrop layers. Group opacity is applied once after the source is composited. The renderer
reuses same-sized targets and counts nested framebuffers, blur targets, backdrop scratch targets,
the active source bitmap, and kernel storage against a shared 2-million-pixel budget. When a group
exceeds its capacity, eligible groups retry at a lower raster scale while retaining their CSS blur
radius. This can soften fine detail; groups that cannot fit safely still fall back.

Backdrop layers inside a filtered group sample the group's own framebuffer after earlier siblings have
been painted. They never sample the outer scene by accident. A proven rounded overflow clip keeps
the parent prefix and clipped child prefix in the backdrop source, then applies the clip once after
the foreground is composited. This preserves the curved edge when a backdrop is inside the clip.
Flat grouped paints can use a proven inner overflow clip before blur. A recursive nested group can
also isolate a cutting inner overflow clip as an ordered zero-blur subgroup when the clip owner and
paint order are proven, the subgroup contains no backdrop layer, and the depth and pixel budgets
remain available. A group with media,
a glass pane, unsupported nested opacity, a protected or active native control, an ambiguous stacking
order, or an allocation beyond the budget remains native fallback. This preserves the authored DOM
when the GPU path cannot reproduce the browser's ordering.

The grouped path is verified with Chromium pixel fixtures. The installed headless WebKit builds in
the development environment do not render the native `backdrop-filter` fixture reliably, so they are
not an oracle for iPhone backdrop parity. Validate backdrop-heavy designs in Safari on the target
iPhone before treating them as production-equivalent. No physical iPhone verification is implied by
the library test suite.

#### Privacy-safe native controls

A disabled `input`, `textarea`, `select`, or `button` is eligible for pruning from a grouped snapshot
when its own computed opacity is zero and it is not focused, hovered with a title, protected,
custom-element-backed, or nested with another native control. The actual opacity-zero control stays
in the DOM and accessibility tree. A `display: none` control follows normal browser semantics and
is not accessible while hidden. The proof does not read `value`, `placeholder`, option state, text
content, or pseudo-element content. If the control becomes visible, enabled, focused, or otherwise
uncertain, the group returns to native fallback.

The renderer has an internal `data-liquid-glass-nonpainting-anchor` marker for an empty, invisible,
noninteractive `<i aria-hidden="true">` used only to track position. The renderer ignores eligible
2D translation and positive-scale animations only when it can prove the element and its effects
cannot paint. Otherwise it processes the animation normally. The marker neither positions nor
schedules a glass pane and must not be used to exclude visible content from capture.

Managed panes use native backdrop blur during fallback. The fallback approximates Studio `tint`
and `blurRadius` when the browser supports them; it does not refract the background.

Bounded static subtrees can use one or more linear, radial and conic gradient mask layers with
mask size, position, repeat, alpha or luminance mode and add, subtract, intersect or exclude
composites. Compact one-pixel orthogonal linear masks and the intersecting pair path keep their
existing behavior. The combined mask is limited to 4096 pixels per side and 2 million pixels
total. URL masks, conflicting or unsupported mask lists, gradients the safe-gradient gate cannot
prove, unsupported nested opacity, live media and unproven clipping within the subtree still
trigger fallback.

In `glass-only` mode, a button can fade inside a fading card when its text, fill and shadow fit
in a single isolated bitmap. The renderer applies the button's opacity to that bitmap before
compositing the card. A masked subtree can also contain a bounded static nested fade. Groups that cannot be isolated
safely keep native HTML when they reach the glass.

Some solid boxes with a single rounded bottom border use a verified, self-contained SVG image for
their background and border. The raster can preserve half-pixel or quarter-pixel grid widths when
the backing size stays aligned and within the existing dimension and pixel limits. If data images
or SVG `foreignObject` are unavailable, or if raster verification fails, the normal fallback
remains active.

The scene composes bounded group color filters, destination-snapshot `mix-blend-mode` groups
through a WebGL destination snapshot pass, and bounded group 2D transforms through a
matrix-aware inverse-sampling pass. ESM builds load the scene compiler/renderer and container
capture behind browser-only dynamic imports while the CSS background fast path stays
synchronous. The scene has limited backdrop-filter support. It can compose an empty element with one alpha
`linear-gradient()` mask, and a uniform-radius card with `backdrop-filter: blur(...)`, when the
element has safe geometry and no unsupported backdrop-root ancestor. Backdrop blur may be followed
by up to eight ordered color operations within parser bounds. Supported operations are
`saturate(...)`, `brightness(...)`, `contrast(...)`, `grayscale(...)`, `sepia(...)`,
`invert(...)` and `hue-rotate(...)`. The WebGL shader applies them in written order after blur.
The legacy saturate-then-brightness subset keeps its exact prior output. Out-of-bounds amounts,
more than eight operations, `url(...)`, `drop-shadow`, and missing or repeated blur remain
fallback. Supported sprite and video
groups are composited before group opacity is applied. A 2D canvas inside such a group must declare
`data-liquid-glass-canvas="2d"`; do not use this attribute on a WebGL canvas. A group can also fade
one shadowless Studio pane or one supported backdrop when it is the group's first paint and the scene
background is opaque. Static opacity groups within the 4096-pixel side limit are rasterized at a
reduced scale when needed to stay within the 2-million-pixel budget.

When a glass-only scene starts with canvas content, the renderer can use WebGL2 to upload
just the source pixels needed by the panes. This works with unmarked canvases, including
WebGL animation. The scene never acquires a context on an unmarked source. It uploads the
current frame at the original pixel density. WebGL1 keeps full uploads for unmarked sources.

For a default sRGB 8-bit 2D canvas, its owner may set `data-liquid-glass-canvas-format="srgb8"`
after verifying the existing context, in addition to `data-liquid-glass-canvas="2d"`.
This enables a separate bounded 2D copy on either WebGL version. Both optimizations require
a single use outside opacity groups, `object-fit: fill` and a proven sampling region.

With `presentation="glass-only"`, `foreground="native"` and a fixed `canvasContainer`,
the scene can load an optional WebGPU renderer when four consecutive WebGL draws
each meet the current cost threshold and include a live fill canvas of at least one million backing pixels.
The threshold follows the browser's animation frame interval automatically. It starts at
8 ms and drops to about 4 ms at 120 Hz. The browser and device determine the actual frame rate.
The canvas can mount after the first ready frame, for example when a chart scrolls into view.
The WebGL context stays the same throughout. WebGPU supports a single final shadowless Studio pane.
On supported devices it samples a fresh video frame from a verified canvas or copies
the required pixels from a declared sRGB 2D canvas. No new props are required.
WebGPU can also composite independently blurred text and images over live canvases.
It uses the same padded bounds and Gaussian weights as WebGL. The two passes for
each visible image share a total budget of two million texture pixels across the scene.
Moving an image can reuse its filtered pixels. Changing the image, its dimensions or
the blur kernel requires a new pass. Nested filters that reach the sampling region
still use WebGL. Switching between the two GPU renderers keeps the scene ready.
WebGL continues drawing while the device initializes. WebGL also draws frames that need
other effects, fail the source checks or encounter device loss. Both renderers share
the same asset readiness checks and scene status events.

Unmarked canvases inside opacity groups, additional backdrop layers in a group, unsupported inset shadows,
URL or complex masks, clip paths the parser rejects, SVG `url(...)` filters, and unproven complex
clipping remain native HTML paths. Simple border-image slices, static disc, circle, square, decimal, decimal-leading-zero, alphabetic (including lower/upper latin), Greek and Roman list markers, dashed, dotted and double borders and unequal rounded border widths paint
through proven paths. Malformed or over-budget border-image repeats, unloadable or malformed sources, custom list
markers and counters, and unproven marker boxes remain fallback. Open Shadow DOM paints a proven
composed subset. Slot assigned nodes paint in slot order. Unassigned light children stay hidden.
Closed shadow roots, unreadable assignment, protected markers inside a shadow tree and leaf hosts
remain fallback. Direct stacking order paints inside a proven stacking context with no escaping
participant. Escaping nonzero stacking beyond the existing fixed hoist, cross-shadow stacking and
cross-boundary stacking remain fallback. Static canvas and video media support `object-fit: none`
and `scale-down` with pixel and keyword `object-position`. Live media keeps keyword and percentage
positions and falls back for `none`, `scale-down` and length positions. In glass-only mode, a blur
layer crossing the viewport edge mirrors the visible snapshot. Its edge may differ from native blur
that samples pixels outside the viewport. Text selection is not mirrored into the canvas; cross-origin media needs CORS.

`presentation="glass-only"` shows the canvas only inside the visible managed panes. Each pane
must fit inside the scene and viewport unless `allowViewportClip` is enabled. That opt-in keeps a
partly visible pane in the scene with approximate, edge-clamped samples. This mode requires
`shapeRoundness={2}`, `shadowFactor={0}`
and CSS `clip-path` support; separate panes also require `clip-path: path(...)`. Content outside the panes
remains native and interactive. Unsupported content or geometry reports `fallback`.
The scene can prepare an incomplete image inside a nearby mask once the browser has selected
its URL and reported dimensions. It skips image pixels fully hidden by an overflow clip and
keeps the element's own box and shadow. A lazy responsive image with no selected candidate
waits for the browser to choose its source before the scene requests a copy.

During a short pending image or SVG load, this mode can retain the last rendered frame and report
`pending`; the visible backdrop may briefly belong to the previous frame. A prolonged load or
unsupported content reports `fallback` and restores native HTML.

For a fixed navigation bar on iOS, pass `canvasContainer` with the fixed element that contains
every registered pane. The scene portals its canvas into that element so the
canvas and native controls stay together during elastic scrolling:

```tsx
const [navigation, setNavigation] = useState<HTMLElement | null>(null)

return (
  <LiquidGlassScene presentation="glass-only" canvasContainer={navigation}>
    <main>Page content</main>
    <nav ref={setNavigation} style={{ position: 'fixed' }}>
      <LiquidGlass shapeRadius={100} shapeRoundness={2} shadowFactor={0}>
        <button type="button">Open</button>
      </LiquidGlass>
    </nav>
  </LiquidGlassScene>
)
```

The container must be inside the scene, use `position: fixed`, and have no scale. Its
ancestors must not use `transform`, `perspective`, or `filter`; every
registered pane must be inside the container. Unsupported geometry reports `fallback` and
keeps native HTML visible. Omitting the prop keeps the default canvas placement.
Passing `null` waits for the container to mount before starting the scene.

### Native foreground controls

Set `foreground="native"` when a fixed glass container also contains text, logos, links, or
buttons that must remain crisp and interactive:

```tsx
const [navigation, setNavigation] = useState<HTMLElement | null>(null)

return (
  <LiquidGlassScene
    presentation="glass-only"
    canvasContainer={navigation}
    foreground="native"
  >
    <main>Page content</main>
    <nav ref={setNavigation} style={{ position: 'fixed', inset: '16px 16px auto', height: 64 }}>
      <LiquidGlass shapeRadius={100} shapeRoundness={2} shadowFactor={0} style={{ position: 'absolute', inset: 0 }} />
      <a data-liquid-glass-foreground href="#contact" style={{ position: 'relative', zIndex: 1 }}>Contact</a>
    </nav>
  </LiquidGlassScene>
)
```

In this mode, descendants marked with `data-liquid-glass-foreground` stay in the native DOM
layer above the scene canvas. The marker is intended for the foreground controls only. Do not
mark a `LiquidGlass` pane, its wrapper, or background content, because marked content is omitted
from the canvas capture and will not be refracted as scene pixels. Keep the fixed container transparent where the canvas must show through, and use CSS stacking
to place the marked controls above the canvas and every managed pane. The option does not
change the default `foreground` behavior, and it does not remove native HTML fallback when the
scene cannot safely capture other content.

### Attached glass-only surfaces

Use `presentation="glass-only" foreground="attached"` with no `canvasContainer`
for fixed navigation and cards that scroll within the same scene. Each pane owns
a clipped canvas under its native HTML. The renderer copies the glass surface
before painting its children, so a second pane can still sample those children.
The viewport canvas remains hidden and skips its final full-screen copy.
No `nativeContent` flag or visibility handler is needed.

The browser clips partially visible surfaces. Newly exposed pixels and changing
backdrops update on the next rendered frame. The renderer still has to copy
visible pane regions, so limit the backing resolution on constrained devices.
Use normal layout, untransformed panes, and zero shader shadow for these clipped
surfaces. Existing scene capture limits and protected-control checks still apply.

### Experimental layered pane content

Use `foreground="layered"` with a regular scene and `nativeContent` on each managed pane:

```tsx
<LiquidGlassScene foreground="layered">
  <LiquidGlass nativeContent>Sharp text and controls</LiquidGlass>
</LiquidGlassScene>
```

The scene retains captured pane content for other panes to refract, while a per-pane canvas
shows the glass beneath native HTML. Outside panes, the page is displayed as native HTML; set its
background with CSS because the `background` prop controls only the captured scene's base color.
If any pane uses `nativeContent`, all managed panes in
that scene must use it. Mixing pane types triggers fallback. The current mode supports opaque,
untransformed panes without borders or intervening stacking-context ancestors; detected
unsupported layouts fall back. Other overlapping DOM content and shadows outside a pane can
still render in the wrong order. Snapshot copying and stacking checks add work, so verify
performance and visual ordering on the intended devices before adopting this experimental API.

## `SegmentedControl`

```tsx
export interface SegmentedControlItem {
  value: string
  label: ReactNode
  icon?: ReactNode
}

export interface SegmentedControlProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> {
  items: SegmentedControlItem[]
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string) => void
  glassProps?: Partial<LiquidGlassProps>
}
```

- Renders `role="radiogroup"` with option buttons using `role="radio"`, `aria-checked` and
  roving tabindex. `aria-label`, `aria-labelledby` and `aria-describedby` go to the radiogroup.
- Arrow keys, Home and End select and move focus. Horizontal arrows flip under RTL.
- Pointer press lifts the lens for at least 235 ms. Movement past 8 px scrubs with a 12 px rubber
  band at factor 0.55. Pointerup commits the nearest slot; pointercancel restores the previous
  value. Non-primary mouse buttons are ignored. The accent label window follows the lens during
  the scrub and lands on the committed slot.
- Uncontrolled `defaultValue` and controlled `value` both work. `onValueChange` fires only when
  the value changes. Reduced motion snaps springs.

## `Switch`

```tsx
type SwitchTint = Pick<GlassStudioTint, 'r' | 'g' | 'b'>

export interface SwitchProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  onColor?: string
  offColor?: string
  tint?: SwitchTint
  glassProps?: Partial<LiquidGlassProps>
  size?: 'md' | 'sm'
  disabled?: boolean
}
```

- Renders a root `.liquid-glass-switch` with an inner `role="switch"` button carrying
  `aria-checked`. `aria-label`, `aria-labelledby` and `aria-describedby` target that button.
- Click or drag past 26 px to toggle (16 px in `size="sm"`). Pointerup commits; pointercancel
  restores the starting value. Non-primary mouse buttons are ignored.
- `onColor` defaults to `#30d158`, `offColor` to `#5a5a5e`. `tint` is the knob RGB; the knob
  fades from 0.92 to 0.18 while it lifts. `refFresnelFactor` and `glareFactor` default to `0`
  so the knob has no white rim unless `glassProps` opts in.
- `size="sm"` renders a 42 × 20 px track for dense control rows while keeping the same spring
  and drag behavior. It applies a `0.7` optical scale to size-dependent defaults such as
  `refThickness`, `refFresnelRange`, `glareRange`, shadow spread and position, and lift deltas.
  Explicit `glassProps` values are kept as authored. `disabled` disables the button and ignores
  pointer input.
- Controlled `checked` wins over internal state. `onCheckedChange` fires only when the value
  changes. Reduced motion snaps the knob and lift springs.
- `glassProps` forwards `LiquidGlass` props to both the track and knob panes, including
  `glareAngleMode`, `refThickness`, `lensProfile` and `lensMaterial`.
- Compact `size="sm"` switches inside a flat panel should sit in a contained `LiquidGlassScene`
  so they share the managed refraction path. Standalone SVG displacement on a tiny pane produces
  a crooked track boundary instead of the managed lens result.

## `TabBar`

```tsx
export interface TabBarItem {
  value: string
  label: ReactNode
  icon?: ReactNode
  href?: string
}

export interface TabBarProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> {
  items: TabBarItem[]
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string) => void
  link?: ElementType
  minimized?: boolean
  glassProps?: Partial<LiquidGlassProps>
}
```

- If every item has `href`, the row has role `navigation` and renders anchors or the supplied
  `link` component with `aria-current="page"` on the selected item.
- Otherwise the row has role `tablist` with `role="tab"`, `aria-selected` and roving tabindex.
  Mixed href and button items stay in tablist mode and anchors remain links.
- Keyboard support matches `SegmentedControl` (horizontal arrows, Home, End, RTL aware). Enter
  and Space follow native button behavior.
- If any item has `icon`, the bar uses icon mode with an icon above a small label.
- `minimized` renders only the selected tab, hides labels and the lens, and collapses the bar to
  62 px. The selected control keeps an accessible name from a string label.
- `glassProps` forwards `LiquidGlass` props to both glass panes, including `glareAngleMode`,
  `lensProfile` and `lensMaterial`.

## CSS tokens and accessibility

Public tokens use the `--liquid-glass-*` namespace because `LiquidGlass` writes runtime
`--glass-*` values inline. They are declared on `:root` with the demo defaults and inherit from
any ancestor override.

| Token | Default |
| --- | --- |
| `--liquid-glass-accent` | `#5ac8fa` |
| `--liquid-glass-accent-contrast` | `#062133` |
| `--liquid-glass-lens-tint` | `rgba(255, 255, 255, 0.35)` |
| `--liquid-glass-radius` | `9999px` |
| `--liquid-glass-shadow` | `0 1px 3px rgba(0, 0, 0, 0.25)` |
| `--liquid-glass-focus-ring` | `#b4eaff` |
| `--liquid-glass-tab-height` | `62px` |
| `--liquid-glass-segment-height` | `38px` |

The stylesheet also declares `color-scheme: light dark` and honors `prefers-reduced-motion`,
`prefers-reduced-transparency`, `prefers-contrast: more` and `forced-colors: active`. Ready
scenes listen for these preference changes and mark themselves dirty. Reduced motion snaps
springs and disables transitions, reduced transparency makes surfaces opaque and disables
backdrop filtering, increased contrast strengthens borders and focus outlines, and forced
colors uses system color keywords for surfaces, indicators and focus.

## `ScrollEdge`

`ScrollEdge` renders a root wrapper and an inner `.scroll-edge__scrollable` viewport. With the
default `target="parent"`, `shadow` uses transparent CSS masks that fade content into the real
background. It does not paint a shadow color. `blur` adds masked backdrop-blur layers.
Parent fade length is clamped between zero and half the viewport on each axis.

```tsx
export function ScrollExample() {
  return (
    <ScrollEdge edges={['top', 'bottom']} shadowSize={24} style={{ height: 240 }}>
      {Array.from({ length: 20 }, (_, index) => (
        <p key={index}>Item {index + 1}</p>
      ))}
    </ScrollEdge>
  )
}
```

| Prop                                      | Type                             |                Default | Description                                                                                  |
| ----------------------------------------- | -------------------------------- | ---------------------: | -------------------------------------------------------------------------------------------- |
| `edges`                                   | `ScrollEdgePosition[]`           |    `['top', 'bottom']` | Active edges.                                                                                |
| `shadow`                                  | `boolean`                        |                 `true` | Transparent content fade for parent target.                                                  |
| `blur`                                    | `boolean`                        |                `false` | Gradual backdrop blur layers.                                                                |
| `disabled`                                | `boolean`                        |                `false` | Disable edge effects.                                                                        |
| `includeStyles`                           | `boolean`                        |                 `true` | Render the component's embedded static style tag. Set `false` when the package stylesheet is loaded. |
| `shadowSize`                              | `number \| string`               |                   `24` | Fade length.                                                                                 |
| `shadowColor`                             | `string`                         |      `rgba(0,0,0,.55)` | Deprecated for parent target; used by page overlays.                                         |
| `blurStrength`                            | `number`                         |                    `1` | Blur multiplier.                                                                             |
| `edgeSize`                                | `string`                         |               `'24px'` | Blur overlay size.                                                                           |
| `divCount`                                | `number`                         |                    `8` | Blur layer count.                                                                            |
| `exponential`                             | `boolean`                        |                 `true` | Exponential blur progression.                                                                |
| `opacity`                                 | `number`                         |                    `1` | Blur opacity.                                                                                |
| `curve`                                   | `ScrollEdgeCurve`                |             `'bezier'` | Blur progression curve.                                                                      |
| `responsive`                              | `boolean`                        |                `false` | Enable responsive `edgeSize` selection.                                                      |
| `mobileSize`, `tabletSize`, `desktopSize` | `string`                         |                      — | `edgeSize` values for widths `≤480`, `≤768` and `≤1024`; widths above `1024` use `edgeSize`. |
| `animated`                                | `boolean \| 'scroll'`            |                `false` | Animate opacity or intersection visibility.                                                  |
| `duration`, `easing`                      | `string`                         | `'0.3s'`, `'ease-out'` | Animation timing.                                                                            |
| `zIndex`                                  | `number`                         |                 `1000` | Overlay stacking level.                                                                      |
| `hoverIntensity`                          | `number`                         |                      — | Hover blur multiplier.                                                                       |
| `target`                                  | `'parent' \| 'page'`             |             `'parent'` | Parent masks or fixed page overlays.                                                         |
| `preset`                                  | `ScrollEdgePreset`               |                      — | Named preset; explicit props take precedence.                                                |
| `dependencies`                            | `React.DependencyList`           |                   `[]` | Re-run observers when dependencies change.                                                   |
| `onScroll`                                | `UIEventHandler<HTMLDivElement>` |                      — | Called by the actual scrolling viewport.                                                     |
| `onAnimationComplete`                     | `() => void`                     |                      — | Called after an `animated="scroll"` intersection transition.                                 |
| `ref`                                     | `Ref<HTMLDivElement>`            |                      — | Ref to the root wrapper.                                                                     |

`target="page"` retains colored fixed overlays for compatibility and uses `shadowColor`.
It does not mask the host document. The public position, curve and preset unions are exported
from the `/scroll-edge` entry. Preset values resolve in this order: explicit props, then the
selected preset, then component defaults. The `page-header` and `page-footer` presets select
`target="page"` unless you override `target` explicitly.

`ScrollEdgePosition` is `'top' | 'bottom' | 'left' | 'right'`. `ScrollEdgeCurve` is
`'linear' | 'bezier' | 'ease-in' | 'ease-out' | 'ease-in-out'`. `ScrollEdgePreset` includes
`top`, `bottom`, `left`, `right`, `subtle`, `intense`, `smooth`, `sharp`, `header`, `footer`,
`sidebar`, `page-header`, and `page-footer`.

With `animated="scroll"`, visibility is observed with `IntersectionObserver` and
`onAnimationComplete` runs after the component becomes visible and the configured duration
elapses. Page-target overlays use that visibility; parent-target blur overlays remain visible.
For the callback, use a duration in seconds such as `0.3s`: the current implementation
parses the numeric value as seconds, even when a different CSS unit is supplied.

## CSS hooks and release status

`LiquidGlass` exposes `.liquid-glass`, `.liquid-glass__content`, `.liquid-glass--managed`,
`.liquid-glass--svg`, `.liquid-glass--media`, `.liquid-glass--webgl` and
`.liquid-glass--fallback`. `SegmentedControl`, `TabBar` and `Switch` expose
`.liquid-glass-segmented*`, `.liquid-glass-tab-bar*` and `.liquid-glass-switch*` BEM classes. `ScrollEdge` exposes `.scroll-edge`,
`.scroll-edge__scrollable`, mask wrappers and blur overlay classes. Treat these as styling
hooks rather than a stable DOM contract.

Older npm releases contain only part of this public API. `SegmentedControl`, `TabBar`, `Switch`,
standalone media backdrops, `--liquid-glass-*` tokens and static scene canvases are newer than
the earliest `0.4.x` releases; check the installed package or use the local package during
development.

Marker contracts:

- `data-liquid-glass-backdrop` on an `img`, `video`, `canvas` or generic container selects the
  standalone media optics source on WebKit and Firefox. A generic container with no visual
  descendants samples its supported CSS background layers. A container with element children or
  visible direct text uses the bounded compiled snapshot route; unsupported content or budget
  overflow falls back to the CSS background painter when possible, then CSS frost and rim.
- `data-liquid-glass-static` on a canvas or an ancestor container paints descendant canvases
  once. It applies inside a scene and to standalone marked canvases in the same document. On a
  marked generic container or ancestor it also freezes live child canvas, video and animation
  sampling. Toggle the marker to resample once and stop or resume sampling.
- `data-liquid-glass-fast-pane` on a managed glass pane and `data-liquid-glass-fast-clip` on a
  clipped control row let `scene.refresh` patch geometry, optics and clip rectangles without a
  scene compile in regular scene presentation. Unsupported presentations or missing compiled
  owners fall back to a normal dirty compile.

## CSS 3D transforms in managed scenes and containers

`LiquidGlassScene` and `createContainerCapture` compile static CSS 3D matrices
through the shared projected-plane renderer. Supported inputs include 3D leaf
boxes, images, lucide icons, pseudo boxes, bounded groups with blur/color/blend/
clip/mask combinations, `perspective`, `perspective-origin`, 3D transform-origin,
`backface-visibility`, and depth-sorted `preserve-3d` planes.

Proven fixed and absolute containing blocks inside perspective roots and
projected groups are supported: fixed descendants anchored to the 3D group root
or fixed leaves under a perspective root paint inside the projected snapshot.
Containing-block proofs check ancestor containing-block creators, offset-parent
chains, capture-root containment and node budgets; inner fixed containing blocks
and unanchored fixed 3D roots keep native fallback.

Unsupported 3D cases keep the existing fallback contract and native DOM: near-
plane crossing outside the bounded clip window or over budget, singular/non-finite
matrices, over-budget AABBs, 3D transformed glass panes, live media, URL/complex
masks, rich inline text, active controls, closed shadow roots, fixed or absolute
placement without a proven containing block inside the capture, escaping
stacking, intersecting preserve-3d plane pairs (detected and rejected),
preserve-3d containers with their own paint, and coplanar slicing (not shipped).
Near-plane crossing polygons are clipped to a bounded scene window before budget
checks, and nested preserve-3d intermediate transforms compose into child planes.

Projected plane computations and reusable isolated 3D captures are cached per
compiler by stable value keys (bounds, matrix, perspective, parent matrix, clip,
raster scale, backface and budgets); DOM mutations change the key or repaint
through existing style keys. Optional `?glassPerf=1` diagnostics report
`cache.projectedPlanHits`, `cache.projectedPlanMisses`,
`cache.projectedCaptureReuses` and `cache.projectedCaptureMisses` without
thresholds.
