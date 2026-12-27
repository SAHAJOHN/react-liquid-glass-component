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

If you are an AI coding agent integrating this library, read [AGENT-GUIDE.md](AGENT-GUIDE.md) in the installed package before writing scene code. The non-negotiable rules:

- Background layers that must appear inside glass must live **inside** `LiquidGlassScene`. The scene canvas paints an opaque snapshot, so fixed siblings behind the scene root are covered.
- Never write DOM styles every frame inside a scene. A `MutationObserver` recompiles the whole scene on any descendant style change. Animate inside a `<canvas>` instead (live media is sampled without mutations), or with compiler-safe CSS animations.
- CSS animations inside a scene may only use translate transforms and plain-number opacity. `scale()`, `calc(var(...))` in keyframes, filters, masks, and rotated DOM text send the scene to native fallback.
- Budget live media: one background canvas, DPR at most 1.5 (1.0 on small screens), and lower `maxPixelRatio` / `maxCanvasPixels` on mobile. A live canvas or video keeps the renderer running every frame and heats phones.
- Honor `prefers-reduced-motion` with a static first frame and stopped loops.

Full guide: [AGENT-GUIDE.md](AGENT-GUIDE.md). Complete API reference: [docs/knowledge/api.md](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md).

## Install

Install the package with React 18 or newer and React DOM 18 or newer:

```bash
npm install react-liquid-glass-component
```

The library supplies its own CSS. No stylesheet import or `styled-components` dependency is required for the default setup. In Next.js App Router, use the components from a client component.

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

Scene rendering supports common text, images, SVG, video, canvas, backgrounds, borders, and layout changes. Some CSS and DOM combinations cannot be captured safely. In that case the scene keeps the original HTML visible and reports `fallback` through `onStatusChange`; the native fallback does not refract the background. Cross-origin media needs CORS permission. See the [scene support and limitations](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/api.md#liquidglassscene) for the supported single-leaf text effects, color-only image filter, quarter-turned leaf images, bounded blurred image, and regional deferral rules.

The scene also has a bounded GPU path for grouped artwork. It can capture ordered sprites, solid paints, nested Gaussian blur groups, and proven `backdrop-filter` layers into depth-limited offscreen targets before compositing the result into the glass. A backdrop layer inside a rounded overflow clip can sample the already-painted clipped foreground, then the renderer applies the rounded clip once; this avoids a backdrop crossing the curved edge of the Logistics-style card. The shared GPU budget includes nested targets, blur working targets, backdrop scratch targets, and source textures. A proven inner overflow clip can be isolated as an ordered zero-blur subgroup before the parent blur, subject to the same depth and pixel budgets. Groups containing media, glass panes, unsupported masks, native controls, ambiguous stacking, or effects that cross a backdrop root remain native HTML fallback. This path is internal; consumers still use `LiquidGlassScene` without creating a canvas.

General rotation, scaling, nested text trees, and complex clipping remain conservative fallback cases. A nested group may use a cutting inner overflow clip only when the renderer can isolate that ordered subgroup without backdrop content and within its resource budget. Narrow proven paths may also handle a uniformly rounded solid box with one `aria-hidden` Lucide SVG, a single-line text node with an explicit solid underline, a small protected-safe SVG made from paths or circles, or a leaf image with a uniform solid rounded outline. The image outline path reproduces only a strict opaque solid outline with a uniform radius and matching negative offset; other outline styles, masks, shadows, and interactive images stay native. Protected SVG descendants, masks, shadows, non-uniform transforms, and uncertain geometry remain fallback. Disabled native controls with computed opacity `0` may be omitted from a grouped snapshot without reading their value, placeholder, option state, or text; the real opacity-zero controls remain in the DOM and accessibility tree. A `display: none` control follows normal browser accessibility behavior and is not accessible while hidden.

Focused text inputs (`text`, `search`, `email`, `url`, and `tel`) and textareas can stay native while the scene remains 3D when their paint bounds, including focus effects, are proven outside every expanded glass sampling region. If an active control or its focus ring reaches a glass region, or its bounds cannot be proven, the scene keeps native HTML fallback so the browser can render the caret, selection, and IME correctly. Unmarked password inputs and number inputs remain native fallback paths.

For a glass-only scene, sensitive controls can opt out of capture with a marker on the control itself:

```tsx
<input data-liquid-glass-ignore="" style={{ contain: 'paint' }} type="password" autoComplete="current-password" />
```

The marker is limited to native text inputs and textareas, must be present on the initial render, and requires paint containment. The compiler never reads their value, placeholder, text, or pseudo-element content. If the control or its focus bounds cannot be proven outside every expanded glass sampling region, the scene falls back to native HTML. A password field that switches to `type="text"` remains protected. Keyboard, autofill, password-manager, selection, and IME UI remain native and are not refracted. Protected markers disable scroll-capture certification conservatively because selectors such as `:has()` can style other content from control state.

The renderer is conservative around effects that can paint outside an element's bounds. It may defer
a provably bounded subtree while it is away from every glass pane, but it keeps native HTML when an
effect reaches the pane and cannot be reproduced safely. Supported special cases include one direct
text node with a single linear gradient, one text shadow or stroke, an isolated
`brightness(0) invert(1)` image, and a single clipped image with `filter: blur(...)`. Nested text,
unknown filter chains, transformed or escaping content, tainted images, and failed loads continue
through the native fallback path.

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

Managed scenes use WebGL. Standalone surfaces use browser-specific SVG or WebKit capture paths and can fall back to native blur. Performance depends on the page, device, and effects behind the glass; no frame rate is guaranteed.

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

The demo uses the published package pinned in `web/package.json` and keeps `styled-components` for its own UI. To test library changes before publishing, use a temporary local package build. See the [setup guide](https://github.com/SAHAJOHN/react-liquid-glass-component/blob/main/docs/knowledge/setup.md).

## License

[MIT](LICENSE)
