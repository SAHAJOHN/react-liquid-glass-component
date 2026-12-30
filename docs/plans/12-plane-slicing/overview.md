# Plan 12 preserve-3d plane slicing

Date: 2026-12-30
Status: planned; implementation awaits explicit user order

## Context

Plan 08 added true 3D plane intersection detection in
`src/scene/plane-intersection.ts`. The compiler's preserve-3d painter sort in
`src/scene/dom-scene.ts` still rejects every finite intersecting pair with
`Intersecting 3D planes require native HTML rendering`. Coplanar overlapping
planes stay in DOM order and plane slicing is explicitly not shipped.

The repository already contains two tested but currently uncompiled Plan 07
building blocks:

- `src/scene/scene-3d-plan.ts` plans a bounded multi-plane 3D context, computes
  depth keys, rejects intersections and ambiguous depth, and enforces a shared
  pixel budget.
- `src/scene/scene-3d-pass.ts` renders multiple projected planes through the
  shared projected-plane pass with per-plane budgets.

Any slicing design must decide whether to extend these modules or integrate
their concepts into the compiler path. Do not keep two divergent multi-plane
planners.

Plan 12 splits intersecting projected planes into bounded convex fragments and
orders the fragments correctly so simple intersecting cards, flaps and floor or
wall scenes render on the canvas path instead of native fallback.

## Scope

Included:

- A pure plane slicing math module that derives intersection segment data from
  the existing 3D plane math, clips convex local plane rectangles into bounded
  fragments and returns deterministic ordering metadata.
- Extension of projected-plane planning so one source texture can render from
  one or more local convex polygons with the same local bounds, source rect and
  homography.
- Compiler integration for preserve-3d contexts: replace the pair rejection
  with sliced fragments when the proof and budgets pass, otherwise keep the
  existing explicit fallback.
- Correct depth ordering across pairs and multiple planes, including
  tie-breaks, coplanar overlap policy, backface visibility, clip rect, masks,
  opacity and nested preserve-3d parent matrices.
- Budgets for plane count, fragment count, polygon vertices and pixels with
  deterministic fallback reasons.
- Tests, lab fixture, Chromium and WebKit pixel probes, report-only
  measurements and docs.

Excluded:

- 3D transformed glass panes (Plan 13).
- Arbitrary CSG, holes inside polygons, self-intersecting planes, non-planar
  surfaces, 3D meshes, physics or WebXR.
- Changing the existing `planeIntersection3D` result values or the current
  fallback string for unsupported cases.
- Bundle or performance gates and any commit, push, publish, deploy or version
  bump without explicit user order.

## Constraints

- Keep all 3D math and projection inside the lazy 3D runtime chunk. Pure math
  modules stay total, deterministic, non-mutating and free of DOM reads.
- Preserve every existing supported 3D case pixel-for-pixel. A context that
  does not contain intersecting visible finite planes must keep its current
  output and item count.
- Never emit partially sliced geometry. If one required pair or budget fails,
  the whole context uses the current native fallback issue.
- Preserve `SceneProjectedPlane` fields and cache key semantics; extend them
  additively only if needed. Reuse one bitmap texture per source plane across
  fragments where the renderer supports it.
- Keep current 2,000,000 pixel nested budget, 4096 texture limits and existing
  max clip limits.
- Slicing must stay conservative: tolerance decisions must match the existing
  `plane-intersection.ts` tolerance rules (`1e-6` length scale, `1e-9` parallel
  normal, `1e-12` degenerate axes).
- Never mention the comparison library name, URL or attribute names. Never
  commit review folders, screenshots or raw probe output. Close every browser
  session.

## Alternatives

- **Chosen: pure local-quad slicing plus existing homography and projected
  pass.** Clip each plane's local rectangle into convex polygons against other
  plane half-spaces, keep the original texture and homography, and emit one
  fragment item per polygon order segment. This gives exact edges, reuses the
  existing projected-plane shader and stays bounded.
- **Rejected: per-pixel depth compositing in the shader.** It needs depth
  output or extra targets for WebGL1, changes blending semantics and risks
  inconsistent alpha and clip behavior across engines.
- **Rejected: stencil or z-buffer per draw.** Existing WebGL1 API and context
  creation do not request a depth buffer, and plane items can include masks,
  clips, backdrop samples and nested groups that break naive depth writes.
- **Rejected: integrate `scene-3d-plan.ts` unchanged.** It rejects
  intersections and plans only rectangular quads. It may still be the right
  shared multi-plane planner after extension; Phase 0 decides.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: baseline, fixtures and prototype decision](phase-0-baseline-prototype.md) | new lab fixtures, decision note, no engine edits | @research, @frontend-architect-nextjs | Plan 10 Phase 1 |
| 1 | [Phase 1: plane slicing math module](phase-1-plane-slicing-math.md) | new `src/scene/plane-slicing.ts`, optional additive helper in `plane-intersection.ts`, new tests | @javascript, @typescript | 0 |
| 2 | [Phase 2: projected polygon plan support](phase-2-projected-polygon-plan.md) | `projected-plane-plan.ts`, `projected-plane-pass.ts`, `types.ts`, tests | @javascript, @typescript | 1 |
| 3 | [Phase 3: compiler ordering integration](phase-3-compiler-order-integration.md) | `dom-scene.ts`, maybe `scene-3d-plan.ts`, `scene-3d-pass.ts`, renderer tests, lab fixture | @javascript, @frontend-architect-nextjs | 1, 2 |
| 4 | [Phase 4: multi-plane budgets and cycle handling](phase-4-multiplane-budgets.md) | pure ordering/budget tests, diagnostics counters, fallback probes | @javascript, @codereview | 3 |
| 5 | [Phase 5: verification, measurements and docs](phase-5-verification-docs.md) | `verify-3d-coverage.mjs`, matrix runner, decision notes, docs | @comprehensive-script, @documentation, @codereview | 0-4 |

## Definition of done

1. Two intersecting finite preserve-3d planes render with deterministic
   fragments and correct front/back pixels in Chromium and Playwright WebKit.
2. Three-plane and nested preserve-3d fixtures produce stable ordering or
   explicit fallback when order is cyclic or over budget.
3. Projects without intersecting visible planes keep their prior item count and
   pixels unchanged. Unsupported cases keep the exact fallback issue.
4. All budgets are deterministic and tested at the boundary. No threshold or
   gate is added to existing measurements.
5. All root and web checks pass, existing probe counts do not drop and new
   probes cover positive slicing, negative fallback, coplanar overlap and
   budget overflow.
6. Docs and decision notes are current. No commit, push, publish, deploy or
   version bump occurs without explicit user order.

## Applicable skills

- `poteto-mode` with **Foundational Thinking** for the polygon plan shape and
  shared multi-plane planner decision.
- **Boundary Discipline** for pure math validation versus compiler integration.
- **Type System Discipline** for discriminated slice and fallback results.
- **Sequence Verifiable Units** for math, plan support, compiler and budgets.
- **Build the Lever** for deterministic fixtures and pixel probes.
- **Prove It Works** for real Chromium and WebKit pixel evidence.
- **Interrogate** before shipping if the ordering or budget model is contested.
