# Phase 0 context inventory and decision

## Existing context sources

- `src/webgl-refraction.ts` owns one module-level shared WebGL context and
  internal WebGL canvas per document with ref-counted panes and 2D presentation
  canvases.
- `src/media-optics.ts` performs per-pane sampling and drawing but calls the
  shared `createWebGLRefraction` renderer.
- `src/container-snapshot.ts` owns a separate shared scene renderer context for
  marked generic containers with visual descendants; it is not part of the
  standalone media optics context.
- Lazy `container-capture` imports do not create additional optics contexts.

## Decision

Chosen layout: existing single-document shared optics context, already
implemented in `webgl-refraction.ts`. Rejected: adding a second coordinator
layer over an already shared ref-counted renderer. Phase 1 and 2 implementation
is limited to a regression browser probe and documentation so the existing
ownership stays locked in.
