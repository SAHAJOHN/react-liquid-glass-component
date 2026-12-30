# Phase 0 standalone eager graph decision

The eager `LiquidGlass` entry previously statically reached `media-optics.ts`,
`webgl-refraction.ts`, `shader-source.ts` and `container-backdrop.ts` through
the hook import. The SVG filter path does not need WebGL or container paint
runtime. Decision: keep `media-optics.ts` as the small hook shell with type-only
imports and a shared loader; move WebGL refraction and container backdrop paint
into `src/standalone-optics-runtime.ts` behind a browser-only dynamic import.
The lazy container capture import remains unchanged.
