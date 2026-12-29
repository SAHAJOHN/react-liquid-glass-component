# Phase 7 decision: container overflow bounds and region snapshots

Date: 2026-12-29
Status: implemented in `src/container-bounds.ts` and `src/container-snapshot.ts`; browser script cases added but not run in this wave.

## Data shapes

- `ContainerPaintBounds { rect; source: 'border-box' | 'paint-bounds'; clipped; status: 'ready' | 'unsupported'; reason? }`. `rect` is a viewport-space CSS-pixel rectangle (`x`/`y` are the `getBoundingClientRect` origin).
- `RegionSnapshotPlan { rect; rasterRatio; budgetStatus: 'ready' | 'unsupported'; reason? }` from `planRegionSnapshot`. Raster ratio stays `1`, matching the existing snapshot compile frame.
- Budgets stay in one place: `CONTAINER_PAINT_BUDGET` in `container-bounds.ts` (2048 px per side, 1,500,000 px area, 600 nodes including the root), re-exported as `CONTAINER_SNAPSHOT_BUDGET`.

## Semantics

- **Ready:** the union of the root border box, descendant border boxes (which already include 2D transforms and every scroll offset in effect), and grown shadow/outline extents is proven and within budget. The snapshot compiles that rect and draws the bounds-local canvas back at the stored bounds origin shifted by the root border box delta, so pure scrolling moves expanded paint without recompiling. Invalidations from mutations, resize observation of the root and descendants, media events, the live/animation dirty path, and compiler invalidation all recompute bounds on the next compile.
- **Unproven (`status: 'unsupported'`, `source: 'border-box'`, rect is the root border box):** filter or backdrop-filter paint, zoom, 3D transforms (`perspective`, `preserve-3d`, `matrix3d`, non-2D functions), `outline: auto`, unparseable shadow/outline lengths, form controls, editable subtrees, shadow roots, custom elements, popovers, and open dialogs. The snapshot keeps the pre-phase border-box compile, so the compiler still decides supported versus unsupported exactly as before.
- **Proven but over budget (`status: 'unsupported'`, `source: 'paint-bounds'`, rect is the expanded union):** the snapshot refuses to compile instead of silently clipping proven overflow to the border box, so `container-capture` falls back to the CSS background painter or frost path. Node-budget overflow keeps the existing hard rejection.
- **Clipping:** each descendant paint rect is intersected per axis with ancestors up to the root whose `overflow` is `hidden`, `clip`, `auto`, or `scroll`, or that establish paint containment. The root's own shadow and outline are not clipped by the root's own overflow, because overflow clips descendants, not the element's own paint. A fixed descendant escapes ancestor clipping unless an ancestor establishes its containing block (transform, individual transform properties, filter, backdrop filter, perspective, layout/paint containment, or relevant `will-change`), matching CSS anchoring. Sticky descendants are measured at their current stuck border box and rely on the existing live-geometry recompile path when they move.
- **Outsets:** box-shadow and text-shadow layers use the compiler's existing extent heuristic (`max(0, spread) + blur * 2 + 2`, shifted by the shadow offset); outlines use `max(0, width + offset) + 2`. Axis-aligned scale transforms scale each outset side; rotated or skewed transforms grow both axes by the full outset magnitude times the matrix row sums, keeping the result a superset of the transformed paint. Unparsed transform functions fall back as unproven above.
- **Sampling region:** only a ready expanded union (`source: 'paint-bounds'`) passes `samplingRegion` (the bounds rect in viewport CSS pixels) as the compiler's fifth argument. Border-box compiles pass no region, preserving the previous compiler and renderer paths exactly. This gates the new relevance/culling behavior to cases whose paint was actually proven inside the region.

## Boundaries kept

- Protected `[data-liquid-glass-ignore]` subtrees are skipped rather than measured; the compiler already excludes them from snapshots.
- Measurement reads geometry and computed paint styles only. It never reads form values, text content, or caret/selection state, and form-control subtrees are unproven.
- Ancestor clipping above the marked root is out of scope, matching the existing snapshot which compiles the root subtree in isolation.
- Blurred shadow extents use the existing finite heuristic rather than a strict proof; the gaussian tail beyond `blur * 2 + 2` is accepted as in the current compiler outset handling.

## Verification state

- Unit: `container-bounds.test.ts` covers visible and hidden overflow, per-axis and inner-wrapper clipping, scrollport clipping, fixed/sticky placement, shadow and outline outsets, root shadow under overflow hidden, 2D transform scaling and 3D fallback, pixel and node budgets, unproven filter/form content, protected subtrees, and region planning. `container-snapshot.test.ts` covers expanded compile/render frames, sampling region passing, border-box mapping under hidden overflow, shadow/outline frames, over-budget refusal without compiling, invalidation recomputation, and scroll-delta origin mapping.
- Browser: `web/scripts/verify-container-backdrop.mjs` now has an overflowing badge with a shadow (probes above the container top and in the shadow-only area) and an over-budget expanded badge (expects the CSS background route with no partial pixels). The script was syntax-checked only in this wave; the lead still needs to run it in Chromium and WebKit against the built demo and confirm the pixel probes, since headless runs here were deferred to avoid racing other agents' web edits.
