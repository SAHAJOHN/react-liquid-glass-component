# Phase 1 capture route decision

Date: 2026-12-29

## Chosen route

Use the existing scene compiler and scene renderer for a bounded offscreen container snapshot,
then draw the rendered snapshot into the media optics sample canvas.

- Root the compiler at the marked container element with an empty glass map.
- Compile with document scroll coordinates and render with a container-local frame shift so the
  resulting bitmap is local to the container box.
- Render into one shared offscreen `createSceneRenderer` canvas created with `alpha: true` and
  `preserveDrawingBuffer: true`, copy into a per-container 2D snapshot canvas, and crop into each
  pane's sample region.
- Keep the existing CSS background painter as the fast path for containers without visible
  descendants and as the first fallback when the snapshot route is unsupported.
- Bound container dimensions, pixel count and node count before compiling.

## Rejected routes

- **Bounded 2D rasterizer over scene items.** Rejected because it duplicates the scene renderer's
  filtering, clipping, opacity grouping, media, blur and compositing semantics and would drift
  from the tested renderer. Reuse of the existing renderer gives one paint contract.
- **Mirrored filtered DOM layer.** Rejected for duplicate IDs, form state, accessibility exposure,
  scroll and animation synchronization, cross-origin media and browser filter differences. This
  matches the previous container decision.
- **Expanded CSS background painter only.** Rejected as the general route because it duplicates
  the compiler and cannot reach arbitrary DOM. It remains the simple fast path and fallback.
- **Scene delegation only or automatic scene wrapping.** Rejected because it does not close the
  standalone container gap and changes DOM ownership, layout and stacking.

## Prototype evidence

An offscreen renderer spike was exercised in Chromium and WebKit against the generated
container fixture before integration. The final integration used the same path and passed direct
capture checks in Chromium and full `LiquidGlass` checks in WebKit. The shared renderer keeps
one additional WebGL context for all container snapshots instead of one per container or pane.

## Risks carried into implementation

- Compiler rejection of rotated transforms, CSS filters and unsupported content causes a
  documented fallback to the existing CSS background painter or CSS frost.
- Snapshot compile and render happen only on invalidation or live media frames; static
  containers do not schedule animation frames.
- Container overflow outside its border box is clipped to the container bounds, consistent with
  the existing CSS background painter.
