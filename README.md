# React Liquid Glass

React components for glass surfaces, WebGL scenes, and scroll edge effects.

[![npm](https://img.shields.io/npm/v/react-liquid-glass-component)](https://www.npmjs.com/package/react-liquid-glass-component)
[![license](https://img.shields.io/npm/l/react-liquid-glass-component)](LICENSE)

[Showcase](https://react-liquid-glass-component.vercel.app/) · [Interactive demo](https://react-liquid-glass-component.vercel.app/demo) · [ScrollEdge demo](https://react-liquid-glass-component.vercel.app/scroll-edge) · [API reference](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md)

![Glass surfaces in the showcase](https://raw.githubusercontent.com/SAHAJOHN/react-liquid-glass-component/main/web/public/images/showcase-current.png)

![Glass settings in the interactive demo](https://raw.githubusercontent.com/SAHAJOHN/react-liquid-glass-component/main/web/public/images/demo-current.png)

![ScrollEdge examples](https://raw.githubusercontent.com/SAHAJOHN/react-liquid-glass-component/main/web/public/images/scroll-edge-current.png)

Sites using the library include [KA Technology](https://dev.kacorptech.com/) and [Code Terminal](https://codeterminal.io/).

## For AI agents

If you are an AI coding agent integrating this library, read [AGENT-GUIDE.md](AGENT-GUIDE.md) in the installed package before writing UI code. The non-negotiable rules:

- Built entries carry `"use client"` and the package has zero runtime dependencies. You can import the components directly in Next.js App Router files; keep interactive children in Client Components.
- Background layers that must appear inside glass must live **inside** `LiquidGlassScene`. The scene canvas paints an opaque snapshot, so fixed siblings behind the scene root are covered.
- Never write DOM styles every frame inside a scene. A `MutationObserver` recompiles the whole scene on any descendant style change. Animate inside a `<canvas>` instead (live media is sampled without mutations), or with compiler-safe CSS animations.
- Mark non-animated canvases inside a scene with `data-liquid-glass-static` on the canvas or an ancestor container so they paint once and the scene can stop scheduling frames.
- CSS animations inside a scene may only use translate transforms and plain-number opacity. `scale()`, `calc(var(...))` in keyframes and rotated DOM text send the scene to native fallback. Static proven leaf transforms are a separate bounded sprite path and do not extend keyframes.
- Budget live media: one background canvas with DPR capped at 1.5, and deliberate `maxPixelRatio` / `maxCanvasPixels` scene caps. A live canvas or video keeps the renderer running every frame and heats phones.
- For standalone glass on WebKit and Firefox, mark an `img`, `video`, `canvas` or generic container behind it with `data-liquid-glass-backdrop`. Chromium refracts unmarked DOM with the SVG backdrop filter. WebKit and Firefox unmarked DOM shows frost and rim without the bend. Marked generic containers use the CSS background fast path when they have no visual descendants and a bounded compiled DOM snapshot when they do. Supported additions include conic and repeating gradients, gradient layer size/position/repeat, four-value background positions, `space` and `round` repeats, `calc()` gradient stops, Canvas background blend modes, advanced `clip-path` (`path()`, `rect()`, `xywh()`, `calc()` lengths, per-corner rounded inset, inset, circle, ellipse and polygon), legacy rectangular `clip`, multi-layer gradient masks with size, position, repeat, mode and composite, simple border-image slices including `round` and `space` repeats, dashed, dotted and double borders, unequal rounded border widths, static disc, circle, square, decimal, decimal-leading-zero, alphabetic (including lower/upper latin), Greek and Roman list markers, solid, dotted, dashed and wavy text decorations including combined text effects, pseudo-element generated text (including adjacent quoted strings, bounded simple and hex escapes and supported decorations) and single URL backgrounds with supported size, position and repeat modes, leaf element color filters where a Canvas pixel probe proves the filter changes pixels, static leaf 2D transforms through bounded sprites, extended `backdrop-filter` chains in the WebGL shader, group color filter chains on bounded subtrees (color-only chains and one leading blur plus color), `mix-blend-mode` on proven isolated leaves or groups through a destination-snapshot WebGL blend pass, and bounded group 2D transforms through a matrix-aware offscreen group pass, a proven open Shadow DOM subset, and proven direct stacking order. Remaining fallback boundaries include intersecting preserve-3d plane pairs outside slice budgets, cyclic or ambiguous depth order or near-plane slicing, near-plane crossings outside the bounded clip window, preserve-3d containers with complex paint or malformed, unavailable or over-budget border images, singular or non-finite group matrices, rich inline text inside transformed groups, scaled or transformed ancestors, blur or blend combined with a group transform, masks or shadow boundaries inside groups, glass panes, live media, protected controls, URL or complex masks, custom markers and counters, unsupported pseudo content functions or decorations, closed Shadow DOM, live media length positions, cross-shadow stacking and active editing controls. ESM builds split the container snapshot, scene compiler/renderer and the 3D runtime behind browser-only dynamic imports; pure 2D scenes and container snapshots request no 3D chunk, and 3D content loads one shared chunk. The synchronous CSS background painter remains the first-paint fast path. CJS builds stay single-file. Report-only measurement against 0.6.0: raw dist ESM gzip including lazy chunks is 238,813 bytes and the perf-gate consumer metric is 231,609 bytes; splitting-aware 2D reachable gzip is 160,482 bytes for a managed scene and 169,044 bytes for a container snapshot with zero 3D modules in either set.
- Honor `prefers-reduced-motion`, reduced transparency, increased contrast and forced colors. Packaged controls and scene preferences include support for all four.

Full guide: [AGENT-GUIDE.md](AGENT-GUIDE.md). Complete API reference: [docs/knowledge/api.md](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md).

## Install

Install the package with React 18 or newer and React DOM 18 or newer:

```bash
npm install react-liquid-glass-component
```

The library supplies its own CSS. No stylesheet import or `styled-components` dependency is required for the default setup. Built entries include the `"use client"` directive, so App Router files can import them directly. Interactive children and callbacks still need a Client Component.

## Quick start

Use `LiquidGlass` on its own for a single surface:

```tsx
'use client'

import { LiquidGlass } from 'react-liquid-glass-component'

export function Card() {
  return (
    <LiquidGlass width={320} borderRadius={24}>
      <p>Hello through glass.</p>
    </LiquidGlass>
  )
}
```

`width` and `height` default to `auto`. Use props, `className`, or `style` to size the surface. Children remain regular React elements.

## Packaged controls

`SegmentedControl`, `TabBar` and `Switch` ship with keyboard support, pointer dragging, spring motion, reduced-motion snapping and glass panes. They work standalone or inside a `LiquidGlassScene`.

```tsx
import { SegmentedControl, Switch, TabBar } from 'react-liquid-glass-component'

export function Controls() {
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

`SegmentedControl` and `TabBar` accept `items`, controlled `value` or `defaultValue`, `onValueChange` and `glassProps`; `TabBar` also accepts `link` for router links and `minimized` for the collapsed scroll state. `Switch` accepts controlled `checked` or `defaultChecked`, `onCheckedChange`, `onColor`, `offColor`, `tint`, `size`, `disabled` and `glassProps`. Theme the controls and lens with the `--liquid-glass-*` tokens, including `--liquid-glass-accent`, `--liquid-glass-lens-tint`, `--liquid-glass-radius` and `--liquid-glass-focus-ring`. The stylesheet also handles reduced transparency, increased contrast, forced colors and reduced motion.

## Standalone backdrops

On Chromium, standalone `LiquidGlass` refracts whatever DOM sits behind it through an SVG backdrop filter. On WebKit and Firefox, unmarked DOM panes show a CSS frost and rim without the bend. Mark an `img`, `video`, `canvas` or generic container behind standalone glass with `data-liquid-glass-backdrop` to sample it through the WebGL media optics path on WebKit and Firefox:

```tsx
<div style={{ position: 'relative' }}>
  <img src="/photo.jpg" alt="" data-liquid-glass-backdrop="" style={{ width: 480, height: 300, objectFit: 'cover' }} />
  <LiquidGlass style={{ position: 'absolute', inset: '72px 120px' }}>Optics</LiquidGlass>
</div>
```

A marked generic container with no visual descendants samples its own CSS background: solid color, `linear-gradient(...)`, radial, conic and repeating gradients, and `url(...)` images with background size, position and repeat. A container with element children or visible direct text uses a bounded offscreen snapshot compiled by the scene compiler. Supported snapshot content includes text, images, inline SVG, backgrounds with layer size/position/repeat, four-value positions, `space` and `round` repeats and `calc()` stops, solid, dashed, dotted and double borders, unequal rounded border widths, simple border-image slices including `round` and `space` repeats, box shadows, pseudo-element generated text (including adjacent quoted strings, bounded simple and hex escapes and supported decorations) and single URL backgrounds with supported size, position and repeat modes, overflow clipping, normal layout, static disc, circle, square, decimal, decimal-leading-zero, alphabetic (including lower/upper latin), Greek and Roman list markers, advanced `clip-path` (`path()`, `rect()`, `xywh()`, `calc()` lengths, per-corner rounded inset, inset, circle, ellipse and polygon) and legacy rectangular `clip`, multi-layer gradient masks with size, position, repeat, mode and composite, bounded text shadows combined with stroke, gradient fill and solid, dotted, dashed or wavy decorations, leaf element color filters where a Canvas 2D probe changes pixels, static leaf 2D transforms through bounded sprites, extended `backdrop-filter` chains, group color filter chains on bounded subtrees (color-only chains and one leading blur plus color), `mix-blend-mode` on proven isolated leaves or groups through a destination-snapshot WebGL blend pass, and bounded group 2D transforms through a matrix-aware offscreen group pass, a proven open Shadow DOM subset, and proven direct stacking order. `background-blend-mode` supports Canvas blend modes. Static canvas and video media support `object-fit: none` and `scale-down` plus pixel and keyword `object-position`. Unsupported compiler content, image or font errors and containers over budget (2048 px per side, 1,500,000 px area or 600 nodes) fall back to the own CSS background painter when possible, otherwise to CSS frost and rim. Remaining fallback boundaries include 3D perspective or preserve-3d, singular or non-finite group matrices, rich inline text inside transformed groups, scaled or transformed ancestors, blur or blend combined with a group transform, masks or shadow boundaries inside groups, glass panes, live media, protected controls, URL or complex masks, malformed, unavailable or over-budget border-image sources or repeats, custom markers and counters, closed Shadow DOM, live media length positions, cross-shadow stacking and active editing controls, rich inline text and unsupported decorations, live `object-fit: none` or `scale-down` and live length `object-position`, iframes, object and embed content. A proven paint-union bounds rect can expand past the border box within budget, with per-axis ancestor clipping and region-aware sampling. Proven paint over budget refuses compilation instead of clipping silently. Use `LiquidGlassScene` for content outside these limits. Multiple panes over one container share one compile and snapshot. Add `data-liquid-glass-static` to a marked container or ancestor to freeze live child canvas, video and animation sampling. Marked videos stop sampling while paused, ended, hidden or offscreen. Marked canvases sample per animation frame; add `data-liquid-glass-static` to the canvas or an ancestor container in the same document to paint every descendant canvas once and stop. Toggling the marker resamples or stops the loop. Standalone glass no longer uses html2canvas or full-page DOM captures, and the package has zero runtime dependencies.

## Refract page content

Wrap the content and its glass surfaces in `LiquidGlassScene`. The scene builds a WebGL view of supported content and updates it as the page changes.

```tsx
'use client'

import { LiquidGlass, LiquidGlassScene } from 'react-liquid-glass-component'

export function Page() {
  return (
    <LiquidGlassScene background="#142334">
      <main>
        <h1>Your page</h1>
        <p>Content behind the glass can be refracted.</p>
        <LiquidGlass width={320} refThickness={24} refFactor={1.4}>
          <button type="button">Open</button>
        </LiquidGlass>
      </main>
    </LiquidGlassScene>
  )
}
```

Use `presentation="glass-only"` to keep the page visible outside managed panes. It requires `shapeRoundness={2}` and `shadowFactor={0}`. Each visible pane must fit inside the scene and viewport. For multiple separate panes, the browser also needs CSS `clip-path: path(...)` support.

For fixed navigation, pass the element containing the glass to `canvasContainer`. This keeps the scene canvas with the native controls during scrolling:

```tsx
'use client'

import { useState } from 'react'
import { LiquidGlass, LiquidGlassScene } from 'react-liquid-glass-component'

export function FixedNavigation() {
  const [navigation, setNavigation] = useState<HTMLElement | null>(null)

  return (
    <LiquidGlassScene presentation="glass-only" canvasContainer={navigation}>
      <main>Page content</main>
      <nav ref={setNavigation} style={{ position: 'fixed', bottom: 24 }}>
        <LiquidGlass shapeRadius={100} shapeRoundness={2} shadowFactor={0}>
          <button type="button">Open</button>
        </LiquidGlass>
      </nav>
    </LiquidGlassScene>
  )
}
```

The container must be inside the scene, use `position: fixed`, and contain every managed pane. It must not be scaled, and its ancestors must not use transforms, perspective, or filters. Passing `null` waits for the element to mount.

For a fixed navigation bar whose logo and controls must stay browser-sharp, opt into the native foreground mode. Keep the glass pane in the container, and mark only the controls that should remain HTML above the canvas:

```tsx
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
```

`foreground="native"` is opt-in and only applies to a glass-only scene with a `canvasContainer`. The marked subtree stays as normal HTML above the scene canvas, so text, logos, links, buttons, focus rings, and pointer interaction are not rasterized into the canvas. Mark the foreground controls only. Do not put the marker on the glass pane or on page content that should be refracted. Keep the container shell transparent and place marked controls above the canvas and every managed pane using CSS stacking; unsupported content still follows the normal native fallback path.

For a glass-only scene with both fixed navigation and scrolling cards, use
`foreground="attached"` without a `canvasContainer`. Each pane displays its own
glass surface under its HTML content. Browser scrolling moves the surface and
content together between shader frames. See the local API guide for limitations.

```tsx
<LiquidGlassScene presentation="glass-only" foreground="attached">
  <header style={{ position: 'fixed' }}><LiquidGlass>Menu</LiquidGlass></header>
  <main><LiquidGlass>Card</LiquidGlass></main>
</LiquidGlassScene>
```

For a regular scene, the experimental layered mode keeps pane contents as native HTML while retaining their captured image for other panes to refract:

```tsx
<LiquidGlassScene foreground="layered">
  <LiquidGlass nativeContent>Sharp text and controls</LiquidGlass>
</LiquidGlassScene>
```

If any pane uses `nativeContent`, enable it on every managed pane in that scene. The page outside the panes is displayed as native HTML, so apply its background in CSS; the `background` prop only sets the captured scene's base color. Layered mode currently supports untransformed, opaque panes without borders or stacking-context ancestors between the pane and scene content. Other overlapping DOM content and shadows extending outside panes can have incorrect stacking; check your layout before using this experimental mode. It copies a snapshot for each visible pane, so test performance on your target devices. Unsupported detected layouts use the normal scene fallback.

Scene rendering supports common text, images, SVG, video, canvas, backgrounds, borders, and layout changes. Some CSS and DOM combinations cannot be captured safely. In that case the scene keeps the original HTML visible and reports `fallback` through `onStatusChange`; the native fallback does not refract the background. Cross-origin media needs CORS permission. See the [scene support and limitations](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md#liquidglassscene) for proven text effects and decorations, leaf color filters, pseudo content, static leaf transforms, advanced masks and clip paths, borders and markers, extended backdrop chains, open Shadow DOM traversal, stacking order, quarter-turned leaf images, bounded blurred image, and regional deferral rules.

Add `data-liquid-glass-static` to a `<canvas>` or an ancestor container inside a scene, or an ancestor container in the same document for a standalone canvas, to paint every descendant canvas once into the snapshot instead of sampling it every frame. Plain HTML elements are already static and need no marker. A scene with only static content stops scheduling animation frames. Redrawing that canvas later requires toggling the attribute or another change that recompiles the scene.

The scene also has a bounded GPU path for grouped artwork. It can capture ordered sprites, solid paints, nested Gaussian blur groups, proven `backdrop-filter` layers, group color filter chains (color-only or one leading blur plus color), destination-snapshot `mix-blend-mode` groups, and bounded matrix-aware group 2D transforms into depth-limited offscreen targets before compositing the result into the glass. Extended backdrop chains apply one leading blur plus up to eight ordered color operations in the WebGL shader. A backdrop layer inside a rounded overflow clip can sample the already-painted clipped foreground, then the renderer applies the rounded clip once; this avoids a backdrop crossing the curved edge of the Logistics-style card. The shared GPU budget includes nested targets, blur working targets, backdrop scratch targets, and source textures. A proven inner overflow clip can be isolated as an ordered zero-blur subgroup before the parent blur, subject to the same depth and pixel budgets. Groups containing media, glass panes, unsupported masks, native controls, ambiguous stacking, or effects that cross a backdrop root remain native HTML fallback. This path is internal; consumers still use `LiquidGlassScene` without creating a canvas.

Animated transforms beyond the keyframe rules, group transforms on rich inline text, scaled or transformed ancestors, blur or blend combined with group transforms, 3D perspective, and complex clipping remain conservative fallback cases. Static rotation and scaling paint for proven leaf boxes and pseudo boxes through bounded sprites, and bounded group subtrees use the matrix-aware offscreen group pass. A nested group may use a cutting inner overflow clip only when the renderer can isolate that ordered subgroup without backdrop content and within its resource budget. Narrow proven paths may also handle a uniformly rounded solid box with one `aria-hidden` Lucide SVG, a single-line text node with an explicit solid underline, a small protected-safe SVG made from paths or circles, or a leaf image with a uniform solid rounded outline. The image outline path reproduces only a strict opaque solid outline with a uniform radius and matching negative offset; other outline styles, masks, shadows, and interactive images stay native. Protected SVG descendants, masks, shadows, non-uniform transforms, and uncertain geometry remain fallback. Disabled native controls with computed opacity `0` may be omitted from a grouped snapshot without reading their value, placeholder, option state, or text; the real opacity-zero controls remain in the DOM and accessibility tree. A `display: none` control follows normal browser accessibility behavior and is not accessible while hidden.

Focused text inputs (`text`, `search`, `email`, `url`, and `tel`) and textareas can stay native while the scene remains 3D when their paint bounds, including focus effects, are proven outside every expanded glass sampling region. If an active control or its focus ring reaches a glass region, or its bounds cannot be proven, the scene keeps native HTML fallback so the browser can render the caret, selection, and IME correctly. Unmarked password inputs and number inputs remain native fallback paths.

For a glass-only scene, sensitive controls can opt out of capture with a marker on the control itself:

```tsx
<input data-liquid-glass-ignore="" style={{ contain: 'paint' }} type="password" autoComplete="current-password" />
```

The marker is limited to native text inputs and textareas, must be present on the initial render, and requires paint containment. The compiler never reads their value, placeholder, text, or pseudo-element content. If the control or its focus bounds cannot be proven outside every expanded glass sampling region, the scene falls back to native HTML. A password field that switches to `type="text"` remains protected. Keyboard, autofill, password-manager, selection, and IME UI remain native and are not refracted. Protected markers disable scroll-capture certification conservatively because selectors such as `:has()` can style other content from control state.

The renderer is conservative around effects that can paint outside an element's bounds. It may defer
a provably bounded subtree while it is away from every glass pane, but it keeps native HTML when an
effect reaches the pane and cannot be reproduced safely. Proven bounded paths include direct text
with gradient fill, shadows, stroke and solid decorations, leaf color filter chains behind a
Canvas pixel probe, an isolated `brightness(0) invert(1)` image, a single clipped image with
`filter: blur(...)`, pseudo-element generated text with bounded strings, escapes and supported decorations, single URL backgrounds with supported size, position and repeat modes, static leaf box
and pseudo transforms, advanced clip paths and masks, simple border images and markers, extended
backdrop chains, and proven open Shadow DOM and stacking subsets. Rich inline text, group color
filters, `mix-blend-mode`, group transforms, transformed or escaping content beyond the proven
paths, tainted images, and failed loads continue through the native fallback path.

### Main scene options

| Prop | Default | Purpose |
| --- | --- | --- |
| `background` | Page or wrapper background | Base color behind the scene. |
| `maxPixelRatio` | `2` | Limits canvas backing resolution. |
| `maxCanvasPixels` | `2000000` | Limits total canvas backing pixels; larger values increase GPU memory use. |
| `presentation` | `'scene'` | Choose `'scene'` or `'glass-only'`. |
| `canvasContainer` | `undefined` | Fixed container for a glass-only canvas. |
| `allowViewportClip` | `false` | Opt in to partially clipped glass-only panes; edge samples are approximate. |
| `foreground` | `'canvas'` | Use `'attached'` for scrolling glass-only panes, `'native'` for marked fixed controls or `'layered'` for native pane content in a regular scene. |
| `onStatusChange` | `undefined` | Receives `ready`, `pending`, or `fallback`. |
| `includeStyles` | `true` | Include the scene's CSS in rendered markup. |

## Glass settings

Inside a scene, use material props to adjust the surface. A few useful starting points:

```tsx
'use client'

import { LiquidGlass, LiquidGlassScene } from 'react-liquid-glass-component'

export function MaterialExample() {
  return (
    <LiquidGlassScene>
      <LiquidGlass
        refThickness={24}
        refFactor={1.4}
        refDispersion={0}
        blurRadius={2}
        tint={{ r: 255, g: 255, b: 255, a: 0.08 }}
      >
        Content
      </LiquidGlass>
    </LiquidGlassScene>
  )
}
```

`refThickness` controls the refracting edge, `refFactor` changes how it bends the background, and `refDispersion` adds color separation. `blurRadius` and `tint` adjust the material. `GLASS_STUDIO_DEFAULTS` and `GLASS_STUDIO_RANGES` are exported for building controls. Set `lensProfile="ios"` for the iOS Liquid Glass material: a fold-free CSS-pixel lens, a directional specular rim that follows `glareAngle` and interactive glare, edge-weighted tint, adaptive Regular frost/vibrancy, and a dimming Clear variant (`lensMaterial="clear"`). For an iOS capsule use `shapeRadius={100} shapeRoundness={2}`. See the [full list of props and defaults](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md#liquidglass) and the [iOS optics notes](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/ios-liquid-glass.md).

Set `glareAngleMode="interactive"` on a managed `LiquidGlass` to move the glare with a touch, including while scrolling, or with the mouse on desktop. The highlight updates on animation frames and uses elapsed time to keep its motion consistent across refresh rates. Scrolling alone does not move the glare. `glareAngle` sets the base angle. This mode does not use device sensors or ask for permission, and respects reduced-motion preferences.

```tsx
<LiquidGlass glareAngle={-45} glareAngleMode="interactive">
  Content
</LiquidGlass>
```

## ScrollEdge

Use `ScrollEdge` to fade or blur the edges of a scrollable area. The subpath keeps the import focused on this component:

```tsx
'use client'

import { ScrollEdge } from 'react-liquid-glass-component/scroll-edge'

export function List() {
  return (
    <ScrollEdge edges={['top', 'bottom']} shadowSize={24} style={{ height: 240 }}>
      {Array.from({ length: 20 }, (_, index) => (
        <p key={index}>Item {index + 1}</p>
      ))}
    </ScrollEdge>
  )
}
```

The default fade uses transparent masks, so it blends with the background. To use blur without the fade, pass `shadow={false}` and `blur`. `onScroll` receives events from the inner viewport; the forwarded ref points to the outer wrapper. See [ScrollEdge options](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md#scrolledge).

## CSS

By default, each standalone `LiquidGlass` and `ScrollEdge` renders its own static `<style>` tag. Managed glass panes inside one `LiquidGlassScene` share the scene's tag. The CSS is present in server-rendered HTML, and no import is needed.

To load the rules once yourself, import the stylesheet and disable embedded styles on each independent component:

```tsx
'use client'

import 'react-liquid-glass-component/styles.css'
import { LiquidGlass, LiquidGlassScene, ScrollEdge } from 'react-liquid-glass-component'

export function Page() {
  return (
    <>
      <LiquidGlassScene includeStyles={false}>
        <LiquidGlass>Managed pane</LiquidGlass>
      </LiquidGlassScene>
      <ScrollEdge includeStyles={false} style={{ height: 240 }}>
        Scrollable content
      </ScrollEdge>
    </>
  )
}
```

`includeStyles={false}` on a scene also covers its managed glass panes. Set it on each standalone `LiquidGlass` and `ScrollEdge` that uses the external stylesheet. The components still use dynamic `style` attributes, so importing the CSS alone does not satisfy a CSP that blocks those attributes.

## Browser behavior

Managed scenes and marked standalone media use WebGL. Chromium standalone glass uses an SVG backdrop filter. WebKit and Firefox standalone glass fall back to CSS frost and rim for unmarked DOM and use WebGL media optics for marked images, videos, canvases and supported container content. Marked generic containers keep the CSS background painter as a fast path and use a bounded scene-compiler snapshot for supported DOM descendants. Performance depends on the page, device, and effects behind the glass; no frame rate is guaranteed. Real iPhone sharpness, glass quality, scroll, interaction, reduced-motion, contrast and thermal checks are listed in the [device checklist](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/device-checklist.md); `/device-checklist` auto-runs browser, scene and 20-second scroll checks on open. One physical iPhone Chrome iOS automatic run is recorded; manual items and Safari remain unverified.

## Local development

```bash
npm install
npm run typecheck
npm test
npm run lint
npm run build

cd web
yarn install
yarn dev
```

Browser probes use the root dev-only `playwright` dependency. Install browser binaries once with `npx playwright install chromium webkit` and run the repo-owned matrix from `web/`:

```bash
node scripts/verify-browser-matrix.mjs --engine chromium
node scripts/verify-browser-matrix.mjs --engine webkit
node scripts/verify-browser-matrix.mjs --engine chromium --only 3d-coverage,lazy-3d
```

The runner writes structured JSON outside the repository with checks, console and page errors and resource requests. CI workflows run root and web checks plus an optional scheduled Chromium/WebKit probe matrix and were locally validated only until a GitHub-hosted run happens.

The demo normally pins the published package in `web/package.json` and keeps `styled-components` for its own UI. Before a release, it can link the local package with `file:..` so the demo can exercise unreleased exports; restore the published version before deploying. See the [setup guide](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/setup.md).

## License

[MIT](LICENSE)

### CSS 3D transforms and scenes

Managed scenes and container snapshots support CSS 3D transforms for HTML leaf
boxes and images, lucide icons, pseudo boxes, bounded groups (opacity, blur,
color filters, blend modes, clips and masks), perspective and perspective-origin,
3D transform origins, backface visibility and depth-sorted `preserve-3d` planes.
Proven fixed and absolute containing blocks inside perspective roots and projected
groups are supported, including fixed descendants anchored to the 3D group root
or to an inner perspective-only containing block. Painted preserve-3d containers
with solid or gradient backgrounds, borders, radius, supported border images and
supported shadows project their own box plane alongside child planes, including
depth occlusion.
Fixed 3D roots project on a proven viewport fixed host and stay viewport-stable
across scroll. Intersecting visible preserve-3d planes are sliced into bounded
convex fragments and depth-ordered with shared source textures up to 16 planes,
64 fragments, 16 fragments per plane and 16 vertices per fragment; coplanar
overlaps stay in DOM order. Bounded near-plane crossings, nested preserve-3d
intermediate transforms and intersecting-plane detection are supported.
Near-plane crossings outside the bounded clip window, intersecting pairs that
exceed slice budgets, have cyclic or ambiguous depth order, cross the near plane
or mix non-plane paint, singular matrices, over-budget projections, projected 3D glass panes (Plan 13 gate rejected
because the glass shader lacks a plane homography input), live media, complex masks, preserve-3d container masks, filters, backdrop
filters, clip paths, overflow clips, direct text, complex paint, rich inline
text, active controls, shadow roots, fixed or absolute placement without a
proven containing block inside the capture (including inner anchors that are not
perspective-only or fixed descendants without a proven anchor) and arbitrary
polygon CSG keep native fallback.

Verified with the repo-owned Playwright matrix in Chromium, Playwright WebKit
and Firefox. Chromium and WebKit pass 3D coverage 141 checks each, CSS coverage
202/200, container backdrop 32, managed scene 82, contained scroll 12 and lazy
runtime 57 (Chromium) or 58 (WebKit). Firefox passes 3D coverage 141, CSS coverage 202, container
backdrop 32, managed scene 82, contained scroll 12 and lazy runtime 58.
Real iPhone Safari thermal and device behavior remain unverified and are tracked
in the [device checklist](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/device-checklist.md).
