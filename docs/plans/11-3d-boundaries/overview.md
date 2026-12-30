# Plan 11 remaining 3D boundary closure

Date: 2026-12-30
Status: planned; implementation awaits explicit user order

## Context

Plan 08 proved fixed and absolute placement inside perspective roots and
projected groups for the common cases and Plan 09 moved the 3D proof into the
lazy 3D runtime. Several explicit native fallback boundaries remain in
`src/scene/containing-block-3d.ts`, `src/scene/dom-scene.ts` and the
documentation:

- `Fixed descendant is anchored to an inner containing block` for a fixed
  descendant inside a 3D capture whose nearest fixed containing block is not
  the 3D root.
- `Unproven 3D containing block placement requires native HTML rendering` for
  fixed or absolute placement that cannot be proved inside the capture,
  including fixed 3D roots without an anchored containing block.
- `preserve-3d` containers with their own box paint are rejected by the
  `!hasBoxPaint(style, readColor)` guard in the geometry path and by the
  `style.transformStyle === 'preserve-3d'` rejection in `projectedStylePlan`.

These boundaries are common in real layouts: a fixed toolbar inside a
transformed card, a perspective scene with a painted floor plane, or a fixed
overlay inside a 3D stage. They are smaller and safer than plane slicing and
should land before Plan 12.

## Scope

Included:

- A pure placement model that identifies an inner fixed containing-block anchor
  chain inside a 3D root and distinguishes root placement from inner anchor
  placement and unanchored viewport placement.
- Compiler support for the proven inner fixed anchor subset in the projected
  capture path, with fail-closed fallback for unsupported anchors.
- A painted preserve-3d container as one projected plane plus its child planes,
  using a box-only capture of the container's own paint. Support simple box
  paint first and keep complex paint on fallback.
- Fixed 3D root placement proof for capture roots that can prove viewport or
  fixed-host coordinates, with scroll-stability probes.
- Tests, lab fixtures, browser probes, report-only measurements and docs.

Excluded:

- Plane slicing for intersecting planes (Plan 12).
- 3D transformed glass panes (Plan 13).
- New CSS coverage unrelated to 3D placement.
- Public API changes, runtime dependencies, thresholds or gates.
- Commit, push, publish, deploy or version bump without explicit user order.

## Constraints

- Keep every existing `proveContainingBlock3D` result shape and reason string
  unchanged unless a new additive helper is used. Existing tests and call
  sites must keep working.
- Keep the 3D proof, projected-plane planning and plane projection inside the
  lazy 3D runtime chunk. Do not add static 3D imports to 2D compiler paths.
- Never emit partial projected items on a failed proof. A rejected boundary
  must keep the explicit native fallback issue.
- Preserve DOM ownership, focus behavior, hit testing and accessibility. The
  visual projection must not change native interactive control behavior.
- Preserve Plan 09 pending, failure and retry semantics.
- Keep pixel behavior unchanged for already-supported cases. New support must
  match Chromium and WebKit pixel probes at fixed viewports and solid colors.
- Never mention the comparison library name, URL or attribute names. Never
  commit review folders, screenshots or raw probe output. Close every browser
  session.

## Alternatives

- **Chosen: extend the pure proof and integrate only the proven subset.**
  Add a placement proof model that names the anchor and chain, then let the
  compiler accept only anchor classes with a matching capture path and fallback
  for the rest. This keeps the old failure reasons and keeps option value.
- **Rejected: neutralize every inner transform during capture.** It could hide
  clipping, overflow and nested fixed geometry bugs and would change existing
  2D pixel behavior.
- **Rejected: render all fixed descendants as if anchored to the 3D root.**
  That misplaces fixed controls and is exactly the kind of silent wrong pixel
  result this repository avoids.
- **Rejected: flatten a painted preserve-3d container into the child capture.**
  That loses its own depth relative to child planes.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: baseline fixtures and decision matrix](phase-0-baseline-fixtures.md) | lab fixture additions, decision note, no engine edits | @research, @frontend-nextjs | Plan 10 Phase 1 |
| 1 | [Phase 1: containing-block placement proof model](phase-1-containing-block-anchor-model.md) | `containing-block-3d.ts`, new proof tests, additive types | @typescript, @javascript | 0 |
| 2 | [Phase 2: inner fixed containing-block integration](phase-2-inner-fixed-anchor-integration.md) | `dom-scene.ts`, isolated geometry/settings, tests, projected plane cases | @javascript, @typescript | 1 |
| 3 | [Phase 3: preserve-3d painted container](phase-3-preserve-3d-painted-container.md) | `dom-scene.ts`, `projected-plane-plan/cache/pass` if needed, tests, lab fixture | @javascript, @frontend-architect-nextjs | 1 |
| 4 | [Phase 4: fixed root and absolute placement closure](phase-4-fixed-root-placement.md) | containing-block proof, `dom-scene.ts`, tests, probes | @javascript, @debugging | 2 |
| 5 | [Phase 5: verification, measurements and docs](phase-5-verification-docs.md) | decision notes, `verify-3d-coverage.mjs`, browser matrix, docs | @comprehensive-script, @documentation, @codereview | 0-4 |

## Definition of done

1. Inner fixed anchor support accepts only proven, pixel-verified anchors and
   keeps explicit fallback for unproven anchors.
2. A painted preserve-3d container renders its own box plane and child planes in
   correct depth order for supported paint, with complex paint falling back.
3. Fixed root placement without an inner anchor is either proven for the
   capture root or kept on explicit fallback with a recorded reason.
4. All Plan 08 and Plan 09 cases, existing tests, 3D coverage, CSS coverage,
   container checks, managed scene assertions and browser probes pass in
   Chromium and WebKit. New probes cover each newly supported case and the
   matching negative fallback.
5. Bundle/workload values remain report-only and no threshold is added.
6. Decision notes and docs are current. No commit, push, publish, deploy or
   version bump occurs without explicit user order.

## Applicable skills

- `poteto-mode` with **Foundational Thinking** for the placement proof model.
- **Boundary Discipline** for proof versus paint separation and fail-closed
  paths.
- **Type System Discipline** for explicit placement states instead of optional
  booleans in the old proof.
- **Separate Before Serializing Shared State** for isolated capture geometry
  owned per compiler entry.
- **Build the Lever** for deterministic lab fixtures and browser probes.
- **Prove It Works** for pixel parity and scroll stability evidence.
