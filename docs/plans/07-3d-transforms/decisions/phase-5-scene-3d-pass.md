# Phase 5 decision: scene 3D multi-plane pass and ordering gate

## Decision

Keep sorted painter planes. `src/scene/scene-3d-pass.ts` wraps one Phase 3
projected-plane pass and draws its planes strictly in the caller's supplied
(painter) order into one destination framebuffer. Depth-buffer accumulation
is rejected as the default transparent-plane strategy, and plane slicing is
rejected for this phase: intersecting planes are a fallback boundary for the
Phase 8 integrator, not something this pass attempts to repair.

## Contract implemented

- `createScene3DPass(gl)` returns `{ render(input), dispose() }` and creates
  exactly one inner `createProjectedPlanePass(gl)`; no homography or shader
  math is duplicated. The inner pass owns the only program and vertex buffer,
  reused for every plane.
- Inputs follow the Phase 5 contract: `planes` (each with texture,
  `sourceRect`, texture size, viewport-coordinate convex `polygons`, 9-number
  row-major `inverseHomography`, `opacity`, optional destination `clips`,
  `localClips`, alpha `mask` and `backfaceVisible`), one destination
  framebuffer and size, viewport size, and optional `maxTextureSize`
  (default 4096) and `maxPixels` (default 2,000,000).
- Validation runs for every plane before the first draw and returns `false`
  with no program allocation and no draw on: a non-array plane list or more
  than 64 planes; a null plane or texture; non-finite or non-positive
  viewport/destination dimensions; an invalid `maxPixels` (non-finite or
  `<= 0`) or `maxTextureSize` (not a positive safe integer); a destination
  with `destinationWidth * destinationHeight > maxPixels`; texture dimensions
  non-finite, `<= 0`, or over `maxTextureSize`; an invalid `sourceRect`
  (non-finite, or width/height `<= 0`); a homography that is not length 9,
  not finite, or singular under the inner pass's scale-invariant determinant
  test; polygons that are empty, over 1024 per plane or 16384 points per
  plane, fewer than 3 points, non-finite, zero-area or non-convex; opacity
  outside `[0, 1]`; more than `MAX_SCENE_CLIPS` clips in either clip list, a
  negative clip radius, a non-positive clip roundness, or negative clip rect
  sizes; an invalid mask texture/rect; a non-boolean `backfaceVisible`; and
  a lost WebGL context. This mirrors the inner pass's geometry validation at
  the scene level so an invalid later plane cannot leave earlier planes
  partially drawn; the inner pass re-validates each plane again as it draws.
- Shared pixel budget (conservative, checked before any draw). For each
  plane, with `scaleX = destinationWidth / viewportWidth` and
  `scaleY = destinationHeight / viewportHeight`:

  ```text
  work(plane) = ceil(textureWidth) * ceil(textureHeight)
              + ceil(aabbWidth * scaleX) * ceil(aabbHeight * scaleY)
  ```

  where the AABB is the union of the plane's viewport-coordinate polygons,
  not clipped to the destination. The sum of `work` over all planes must be
  `<= maxPixels`, and independently the destination pixel count must be
  `<= maxPixels`. Backface-hidden planes are included in the sum (they are
  validated, then skipped), which is deliberately conservative.
- Drawing preserves the input order exactly; this pass never sorts. It
  skips `backfaceVisible === false` planes, and delegates every other plane
  to the inner pass with the shared destination framebuffer/size, viewport
  size, opacity, clips, local clips, mask, `maxTextureSize`, and
  `maxDestinationPixels = maxPixels`. It never clears the destination. Zero
  planes, or a list in which every plane is backface-hidden, render `true`
  with no draw after validation. The first inner-pass failure stops the
  sequence and returns `false`; an earlier plane may already have drawn in
  that case (a mid-sequence GL failure cannot be undone), so the caller must
  treat the whole render as failed and fall back rather than present
  partial pixels.
- `dispose()` is idempotent, disposes the inner pass once, and any render
  after dispose returns `false`.

## Ordering gate: what was probed and what was analytic

Runtime probe harness kept outside the repo under the session temp directory
`plan07/phase5/` (`probe-entry.ts`, `index.html`, `bundle.js`, `chromium.json`,
`chromium-raw.txt`, `webkit-raw.json`, `webkit-stdout.txt`). It builds a
200x200 WebGL canvas, uploads solid 200x200 canvas textures (red, green,
blue, mask) shared across cases, uses the identity homography with
screen-rectangle polygons, renders over a cleared transparent destination,
and reads pixels with `readPixels` (CSS probe `(x, y)` maps to
`(x, H-1-y)`). Blue "semi-transparent" planes are opaque blue textures drawn
with plane `opacity: 0.5`, so the premultiplied expected values are exact:
overlap of blue over opaque red reads `[128, 0, 128, 255]`, blue alone reads
`[0, 0, 128, 128]`.

Scene-pass cases (9 cases, 22 probes; identical pixels in Chromium via
agent-browser and Playwright WebKit, `allPass: true` in both):

| Case | Key pixels |
| --- | --- |
| painter far-to-near `[red, blue 0.5]` | far-only `[255,0,0,255]`, overlap `[128,0,128,255]`, near-only `[0,0,128,128]`, outside `[0,0,0,0]` |
| painter reversed `[blue, red]` | overlap `[255,0,0,255]` (opaque red drawn last wins) |
| backface-hidden middle plane | overlap unaffected `[128,0,128,255]`, hidden-only area `[0,0,0,0]` |
| destination clip | inside `[255,0,0,255]`, clipped side `[0,0,0,0]` |
| mask (left half) | masked-in `[255,0,0,255]`, masked-out `[0,0,0,0]` |
| intersect whole-painter toy | both halves `[128,0,128,255]` — a whole-plane order cannot satisfy a crossing (see below) |

Strategy 1 — sorted painter planes (chosen, probed above): alpha-correct for
separated and overlapping non-intersecting planes in both engines, with one
draw call per visible plane, no extra textures, and no depth attachment. The
reversed-order case proves order is load-bearing and is preserved verbatim.

Strategy 2 — depth-buffer accumulation (probed with a throwaway raw WebGL
program in the same harness, not the scene pass): with depth test `LESS` and
depth writes on, drawing the semi-transparent near plane first and then the
far plane reads the overlap as `[0,0,128,128]` — the far plane is rejected by
the near plane's depth even though the near fragment is only half opaque.
Drawing far first and near second reads the correct `[128,0,128,255]`, but
only because the transparent planes were already painter-sorted; the depth
buffer added nothing and, with depth writes on transparent planes, actively
breaks unsorted order. Rejected as the default. (Analytic, not probed:
depth accumulation would also require a depth attachment on the destination
framebuffer, which the current destination contract does not guarantee.)

Strategy 3 — plane slicing for intersections (basic two-plane split probed,
full slicing rejected): a crossing toy where the left half wants red in
front and the right half wants blue in front cannot be satisfied by any
whole-plane order (both halves read `[128,0,128,255]`). Splitting blue into
left/right sub-polygons and interleaving `[blue-left, red-full, blue-right]`
as separate entries of this same pass reads left `[255,0,0,255]` and right
`[128,0,128,255]`, so slicing is mechanically possible at pass level when a
caller already supplies the split. It is still rejected for Phase 5/8
default integration because: the `Scene3DPassPlane` contract carries no 3D
plane equation, depth key, or intersection data, so this pass cannot compute
where planes intersect in 3D or which sub-piece is in front where; a planner
would have to split each polygon along the true 3D intersection line (not
its 2D projection), re-derive per-piece order, and bound piece growth
(pieces grow with every intersecting pair) inside the shared pixel budget —
and this pass's budget counts texture pixels per entry, so split pieces
sharing one texture would be over-counted unless the contract changed. The
toy used screen rectangles and an identity homography, not real CSS 3D
intersecting geometry; that remains unprobed.

Accepted intersection rule and fallback boundaries:

- Accepted: planes whose depth order is consistent over their whole overlap
  (separated, or overlapping with one plane entirely in front), supplied in
  far-to-near painter order by the planner.
- Rejected (native/CSS fallback for the whole context, no partial paint):
  any intersecting plane pair whose front/back relationship reverses over
  the overlap; more than 64 planes; any plane over the shared pixel budget
  or texture-size limit; and every upstream planner rejection (unproven
  matrix, near-plane, clip, mask, stacking or containing-block proof), which
  Phase 8 owns. Detecting 3D intersection is the planner's job (it owns the
  3D geometry); this pass cannot detect it from polygons plus a homography
  alone, so Phase 8 must not hand intersecting whole planes to this pass.

Measurements from the probe (report-only): the scene pass allocates no
textures of its own (caller textures; the probe used 4 shared 200x200
textures), one reused inner program/buffer, one draw per visible plane, and
the 200x200 = 40,000-pixel destination. Shader cost per plane is the inner
pass's existing per-fragment homography sampling over the plane AABB.

Exact commands run:

```text
node_modules/.bin/esbuild <temp>/plan07/phase5/probe-entry.ts --bundle --platform=browser --format=iife --outfile=<temp>/plan07/phase5/bundle.js
agent-browser --session plan07p5 open "file://<temp>/plan07/phase5/index.html"
agent-browser --session plan07p5 wait 800
agent-browser --session plan07p5 eval --stdin   # __probeDone + JSON.stringify(__probeResults)
agent-browser --session plan07p5 close          # session closed, confirmed "Browser closed"
node <temp>/plan07/phase5/webkit-probe.mjs      # Playwright WebKit (playwright-core from the pre-existing pw166 temp install), browser closed in finally
```

Chromium was agent-browser's headless Chrome; WebKit was Playwright-core
WebKit. No agent-browser session was left open. Firefox was not attempted;
headless evidence does not prove iPhone Safari behavior. Not probed: real
CSS 3D intersecting geometry, non-identity homographies through the
multi-plane pass (Phase 3 probed perspective sampling for one plane),
destination/viewport ratios other than 1 in a real GL context (the
destination-scaled AABB budget is asserted at the mock-GL level), a non-null
destination framebuffer in a real GL context (mock tests assert the same
framebuffer is bound for every plane), and exact edge-antialias pixels
(probes are interior points).

## Static verification

```text
npx vitest run src/__tests__/scene-3d-pass.test.ts   # 13 passed
npm run typecheck                                    # exit 0
npm run lint                                         # exit 1, see below
npx eslint src/scene/scene-3d-pass.ts src/__tests__/scene-3d-pass.test.ts   # exit 0
npm run build                                        # exit 0, ESM/CJS/DTS success
node scripts/check-dist.mjs                          # exit 0, OK 4 entries...
```

The whole-repo `npm run lint` (exit 1) reported exactly one error, in
`src/scene/projected-plane-plan.ts` line 18 (`'Point2' is defined but never
used`), a parallel Phase 2 file in the same workspace; no diagnostics
referenced the files added here. The lead should re-run `npm run lint` once
the parallel work settles. The new module is not yet reachable from the
package entry, so `npm run build` succeeding does not by itself prove dist
inclusion; entry/tsup wiring is integrator work outside this phase.

## Files

- `src/scene/scene-3d-pass.ts` (new)
- `src/__tests__/scene-3d-pass.test.ts` (new, mocked GL: order preservation,
  backface skip, clips/mask propagation, pre-draw validation including an
  invalid second plane, shared and destination-scaled pixel budgets,
  context loss, mid-sequence failure stop, dispose)
- `docs/plans/07-3d-transforms/decisions/phase-5-scene-3d-pass.md` (this note)
