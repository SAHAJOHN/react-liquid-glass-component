# Managed scene and demo behavior

Showcase, Demo, and ScrollEdge each use one `LiquidGlassScene` with normal React and HTML.
The scene owns one canvas. The shared navbar is inside the scene. The native settings panel
stays outside it so sliders and buttons remain normal form controls.

Demo and ScrollEdge use a direct video element as their scene source. ScrollEdge's scrolling
examples use page-local foreground portals that follow scene-frame geometry. This is demo
composition, not a general way to refract unsupported DOM.

## Public contract

`LiquidGlassScene`, managed material props, interactive glare, and the experimental layered mode
require the current `0.4.x` package or newer.
`LiquidGlass` keeps its standalone rendering path outside a scene.

The showcase homepage uses the managed `LiquidGlassScene` path only: one renderer captures the
animated `ShowcaseBackdrop` canvas, including its canvas-drawn curved `GLASS • LIQUID GLASS` rows,
together with every glass pane, control and the shared navbar. The standalone 2D comparison lives
in the lab at `?case=compare`, which renders the managed scene lens beside standalone
`LiquidGlass` surfaces over the same animated canvas using the SVG backdrop filter on Chromium
and media optics WebGL on WebKit and Firefox.
Per-glyph rotated DOM text remains unsupported inside `LiquidGlassScene` and falls back; curved
text must be painted in canvas or supplied as an image. Static proven leaf boxes and pseudo boxes
paint 2D transforms through bounded sprites. Group transforms remain fallback.

Managed surfaces accept the material props listed in the API reference. `GLASS_STUDIO_DEFAULTS`
and `GLASS_STUDIO_RANGES` provide values to controls and reset actions. The center is flat by
default. `convexity` is optional. `shapeWidth` and `shapeHeight` are sizing aliases; explicit
`width` and `height` take precedence.

## Rendering

The scene compiler supports text, inline styles, colors, gradients, borders, images, SVG,
video, and canvas elements. It tracks layout, content, fonts, media, scroll, and supported
translate, scale, and opacity animation. It also handles identity `blur(0px)`, supported 2D
translations, static leaf 2D transforms through bounded sprites, advanced clip paths,
multi-layer gradient masks, simple border images, dashed, dotted and double borders, static
list markers, pseudo-element generated text (bounded strings, escapes and supported
decorations) and single URL backgrounds with supported size, position and repeat modes,
leaf element color filters, extended backdrop chains, a
proven open Shadow DOM subset, proven direct stacking order, one alpha-gradient backdrop mask,
uniform-radius backdrop-blur cards, and static opacity groups when their geometry is safe.

The default renderer owns one WebGL context and one composed frame. It reuses render targets and blur
kernels between frames. The scheduler wakes for scrolling, media, animation, resize, and
content changes, then stops when the scene is idle. When a glass-only scene needs a single
source region, WebGL can restrict the final canvas copy to that region. Other panes still
sample the full scene texture.

Glass-only scenes with a fixed `canvasContainer` can retain a bounded vertical scroll capture.
The capture uses a 64–160 pixel safety margin and can extend ahead of fast vertical movement by up
to one viewport, with a 960 pixel cap. Animation relevance checks can reject the extension and keep
the shorter region. Within a retained capture, document geometry follows the current scroll offset
without another DOM compile. Canvas and video pixels still update. Changed content, styles,
viewport or pane bounds, relevant animation, nested scrolling and unsupported geometry
return to normal compilation.
Motion within a validated fixed navigation refreshes that subtree while retaining the document
paint, provided its new optical bounds remain inside the capture and its paint remains last.
Extra content captured ahead of the pane cannot introduce a fallback: a failed speculative
capture is discarded and the current pane is compiled normally. The renderer limits work to the
current optical source and its backdrop dependencies, including when the retained capture is wider.

When DOM changes interrupt a live canvas scroll and the fixed navigation is stationary,
the scene measures the visible area immediately. It waits one mutation-free frame before
attempting a new padded capture and validates that capture from scratch. The scheduler
uses the frame start time for the scroll window so a slow draw cannot consume the next
scheduled sample.

The compiler can skip a fading group when all its flat paints and shadows miss every source
region. It remeasures the group on scroll. A nested fade inside the glass can use an isolated
bitmap when there is no intervening mask and the clips can be applied safely.

3D perspective or preserve-3d, rich inline text inside transformed groups, blur or blend combined
with a group transform, unsupported combinations of shadows and opacity, URL or complex masks,
iframes, closed Shadow DOM, cross-boundary stacking and complex nested clipping can trigger
fallback. Proven subsets for pseudo content, leaf transforms, bounded group color filter chains,
isolated `mix-blend-mode` groups, bounded group 2D transforms, open Shadow DOM and direct stacking
order paint through bounded paths. The original HTML stays visible. `onStatusChange` reports the reasons.
Backdrop blur is fail-closed when its Gaussian sampling footprint reaches unavailable viewport
pixels, and cross-origin media needs CORS.

An animated 2D canvas inside an opacity group needs `data-liquid-glass-canvas="2d"` on the canvas.
Only declare this for a 2D context. Outside opacity groups, the owner can also set
`data-liquid-glass-canvas-format="srgb8"` after creating a default sRGB 8-bit context.
One eligible declared source can use a 2D staging canvas of up to one million pixels.
Glass-only scenes containing a canvas prefer WebGL2 for the output when available. Each
eligible unmarked canvas can upload a native source rectangle of up to two million pixels.
Both paths require a proven sampling region and keep the full source pixel density. The
renderer counts skip rows from the bottom because uploads use `UNPACK_FLIP_Y_WEBGL`. It
resets the offsets before the next upload. A rejected rectangle can retry the same frame
with the full source. Allocation errors, inaccessible sources and context loss still surface.

### Optional WebGPU rendering for live canvases

The native foreground path can load a second renderer for an expensive glass-only scene.
Each scene estimates its frame interval from the timestamps of its existing animation callbacks.
Six consistent intervals in the last eight provide a cadence estimate. Near 60 Hz the estimator
requires stronger evidence before lowering the threshold. A hidden document or a gap of at
least 100 ms resets the estimate. There is no background sampling loop.

The renderer measures WebGL work with a separate clock. It starts setup when four consecutive
successful draws with a fill canvas of at least one million backing pixels each consume roughly
48% of the estimated interval, with the threshold bounded to 3–8 ms. This is about 8 ms at
60 Hz, 5.3 ms at 90 Hz and 4 ms at 120 Hz. A faster estimate leaves more time for the page's
other work by trying WebGPU sooner. The WebGL version is chosen when the scene mounts. The cost check uses
the current scene, so a canvas added later can qualify even on a WebGL1 output.
Setup runs once per mount and requires WebGPU and `VideoFrame`.
WebGL stays visible during setup. Only a submitted frame can take over the presentation
canvas marker. Listen for `liquid-glass:scene-frame` in the capture phase on the scene
root if you need to follow the current canvas across renderer changes.

The WebGPU renderer accepts one final shadowless Studio pane over an opaque scene with
a single proven sampling region. It composites sprites, solids, supported canvases and
flat masked groups in paint order. It allocates the two blur targets and the intermediate
compositing textures around the optical region on the original pixel grid. The WGSL and
GLSL passes share Gaussian weights and the bound on grazing-angle refraction.

For an unmarked canvas the renderer compares a small translucent sample with a 2D
composite before using external textures. It checks dimensions and color metadata on
each subsequent frame and closes all video frames after submission. A declared sRGB8
source uses regional texture copies when possible. Unverified formats, unsupported paint,
three outstanding submissions or device loss return the current scene to WebGL.
The frame event measures submission. GPU completion and display timing are separate.

## ScrollEdge in the demo

`target="parent"` uses transparent CSS masks to fade content into the real background.
Optional blur uses masked `backdrop-filter` layers. `target="page"` keeps fixed compatibility
overlays and supports `shadowColor` for that mode.

The demo separates the effects into four examples: vertical fade, vertical blur, four-edge
fade, and four-edge blur.

## Lab cases

`/lab` exercises the packaged components and standalone paths without a scene wrapper:
`?case=controls` (packaged controls), `?case=image` (marked image), `?case=container` (marked
generic container with gradient background, badge text, color-changing swatch, inline SVG, pseudo
element, optional live child canvas and controls for background, child color and live child),
`?case=css-coverage` (conic gradient, combined gradient/stroked/shadow text and rounded child),
`?case=canvas` (live marked canvas with FPS readout), `?case=video` (marked video from a 60fps
captureStream source with display and video frame FPS readouts), `?case=scene` (static scene
canvas) and `?case=compare` (side-by-side managed scene lens against standalone 2D optics over
the same animated canvas and pane bounds, with a pause control that also respects reduced
motion). `?case=lazy-runtime` shows scene status events for a 2D scene and two shared 3D scenes
that report pending then ready, plus loaded script resource names; it uses only public
`LiquidGlassScene` props and browser performance entries. Its 160px cards use contained
host-local canvases for all three scenes so the cards follow page scroll with the compositor.
The container case verifies that standalone media optics refreshes on background class
and child style changes, updates live child content, and stops requesting frames when idle or
when the live child stops.

The container verification lever is `web/scripts/verify-container-backdrop.mjs`. It bundles the
capture module with esbuild and checks route selection, child pixels, mutation refresh, shared
panes, CSS fast path, fallback cases, budgets, bounded overflow paint probes and live/static
child sampling in Chromium. The CSS coverage lever is `web/scripts/verify-css-coverage.mjs`. It
checks conic sectors, repeating gradient tiles, multiply background blending, combined text
fill/stroke/shadow and gradient-clipped text, solid, dotted, dashed and wavy text decorations, clip-path
inset/circle/ellipse/polygon/path/rect/xywh, radial and multi-layer masks, multiple text shadows,
image and leaf color filters, border images, dashed borders, list markers, pseudo content, leaf
transforms, extended backdrop chains, group color filter chains, blur plus color, destination
snapshot blend modes, bounded group transforms, open Shadow DOM, stacking order and fallback
checks. The current browser matrix record is 140 checks in Chromium, 138 in
Playwright WebKit and 140 in Firefox with zero console errors in all three
engines. The repo-owned matrix runner is
`cd web && node scripts/verify-browser-matrix.mjs --engine chromium|webkit|firefox`.
Firefox launches through the runner's temporary `CFFIXED_USER_HOME` workaround
on macOS 27 and passes CSS coverage with the stable marker geometry model.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm pack --dry-run
```

From `web/`, run the responsive browser check against a running build:

```bash
node scripts/verify-responsive-pages.mjs http://127.0.0.1:3102
```

The responsive check covers 33 route and viewport combinations including 320px compact layouts,
the compact bottom tab bar, desktop navbar, four native ScrollEdge modes and route cleanup.
The repo-owned Playwright matrix is:

```bash
cd web
node scripts/verify-browser-matrix.mjs --engine chromium
node scripts/verify-browser-matrix.mjs --engine webkit
node scripts/verify-browser-matrix.mjs --engine chromium --only 3d-coverage,lazy-3d
```

It covers 3D coverage, CSS coverage, container backdrop, managed scene,
contained scroll, media optics sharing and lazy runtime probes and writes structured JSON outside the
repository. The contained scroll probe runs 12 checks in Chromium, WebKit and
Firefox. Root and demo checks plus the optional scheduled Chromium/WebKit probe
workflow live in `.github/workflows/`; they were locally validated only and
contain no publish or deploy step. The managed scene and viewport asset scripts accept the current
multi-clip scene shape. The showcase renderer check passes. The studio renderer check needs a clean pinned reference
checkout passed as an argument or through `LIQUID_GLASS_REFERENCE`; without it the script
exits before running browser assertions.

The shader comparison script needs a clean pinned reference checkout passed as an argument or
through `LIQUID_GLASS_REFERENCE`. The checkout is used only for verification. License and
attribution details remain in `THIRD_PARTY_NOTICES.md`.

```bash
LIQUID_GLASS_DIST_DIR=.next-preview-check yarn build --webpack
LIQUID_GLASS_DIST_DIR=.next-preview-check yarn start
```

## 3D coverage lab case

`?case=3d-coverage` renders deterministic 3D fixtures: leaf rotateY, matrix3d,
image, lucide icon, pseudo box, bounded group, blur/color/blend/mask combinations,
preserve-3d two-plane depth order, sliced crossing preserve-3d planes, a
three-plane fan, coplanar overlap, nested preserve-3d composition, painted
preserve-3d container, painted preserve-3d border-image container, inner fixed anchor, bounded near-plane crossing with
clip, fixed descendant in a 3D group, unproven fixed containing-block fallback,
backface visibility, perspective-origin, a 3D glass pane fallback case, proven
fixed/absolute containing-block cases, and negative near-plane, singular,
over-budget, masked crossing and inner containing-block cases.
The browser script `web/scripts/verify-3d-coverage.mjs` probes the container and
managed-scene paths in Chromium and Playwright WebKit (141 checks each); the
Playwright matrix also passes 141 checks in Firefox.
