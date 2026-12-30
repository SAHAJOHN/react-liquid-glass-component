# Plan 11 remaining 3D boundary closure decision summary

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased

## Implemented

- Phase 0: added painted preserve-3d container and inner perspective fixed anchor
  lab fixtures, selected the bounded support subsets, and recorded current
  fallback behavior in `decisions/phase-0-baseline.md`.
- Phase 1: extended `src/scene/containing-block-3d.ts` with additive
  `proveContainingBlock3DPlacement` and `createsFixedContainingBlockByPerspective`
  helpers. `proveContainingBlock3D` stays result-compatible through a shared
  traversal and legacy reason wrapper. Added placement, perspective-only anchor,
  inner chain, multiple anchor, budget and fail-closed tests.
- Phase 2: projected-group capture accepts fixed descendants anchored to proven
  inner perspective-only containing blocks. The compiler validates the anchor
  chain, rejects non-perspective anchors, and passes the existing explicit
  fallback issue for every unproven anchor. Details in
  `decisions/phase-2-inner-fixed-anchor.md`.
- Phase 3: painted preserve-3d containers with simple box paint project a
  box-only captured plane that is depth-sorted with child planes. Added a
  box-only isolated compiler option, post-order container box item insertion,
  and a layout-border offset fix in `groupLayoutViewportRect` for children inside
  bordered transformed ancestors. Complex paint, masks, filters, backdrop
  filters, clip paths, overflow clips, direct text, pseudo content and opacity
  below 1 keep native fallback. Details in `decisions/phase-3-preserve-3d-box-plane.md`.
- Phase 4: added `proveFixedRootPlacement` and compiler proof for a fixed 3D root
  only when the capture root is a viewport-aligned fixed host. The projected item
  stays in viewport space across scroll. Unanchored fixed roots and absolute
  placement without a capture anchor keep the explicit fallback issue. Details in
  `decisions/phase-4-fixed-root.md`.
- Phase 5: extended the browser matrix probe to 105 checks per engine, ran root
  and web checks, browser matrices in Chromium, WebKit and Firefox, report-only
  bundle and split measurements, and updated shipped docs.

## Architecture choices

| Choice | Rationale | Rejected alternative |
| --- | --- | --- |
| Additive placement model with legacy wrapper | Preserves every existing proof result and reason string while exposing root, inner anchor and unanchored classes | Changing `ContainingBlockProof` fields or its reason text |
| Perspective-only inner fixed anchor subset | Layout offsets stay exact in the neutral capture and no transform or filter re-anchoring is hidden | Neutralizing arbitrary inner transforms during capture |
| Box-only isolated compiler option | Reuses the existing paint pipeline for backgrounds, borders, radius and shadows instead of a parallel rasterizer | Flattening the container into the child capture |
| Depth-sort container box with child planes | Keeps near and behind child planes pixel-correct against the container plane | Painting the container box as a flat 2D rectangle |
| Reuse preserved 3D capture compiler slot with `boxOnly` flag | Keeps compiler reuse and disposal lifecycle in one map with a mode check | Adding a second cache and lifecycle |
| Viewport-host proof for fixed 3D roots | Supports only a proven viewport-aligned fixed host and keeps viewport-space scroll stability | Accepting every fixed 3D root as root-anchored |
| Border-aware `groupLayoutViewportRect` | Child layout offsets are relative to a padding edge and need ancestor border offsets | Allowing silent 6px shifts on bordered transformed containers |

## Verification summary

- Root suite: 194 files, 2,808 tests passed. Typecheck, lint, build and dist
  contract checks passed.
- Web: lint passed with the existing image warning; webpack build passed with
  the local dist and `.next-plan11` build directory removed afterwards.
- Browser matrix Chromium: 3D coverage 105, CSS coverage 131, container backdrop
  32, managed scene 82, contained scroll 12, lazy runtime 47, zero errors.
- Browser matrix WebKit: 3D coverage 105, CSS coverage 129, container backdrop
  32, managed scene 82, contained scroll 12, lazy runtime 47, zero errors.
- Browser matrix Firefox: 3D coverage 105, container backdrop 32, managed scene
  82, contained scroll 12, lazy runtime 47; CSS coverage remains stopped at
  `List marker paints the disc pixel` as tracked by Plan 14.
- Standalone `verify-contained-scroll.mjs`: 12 checks passed.
- Report-only bundle measurements against 0.6.0: raw ESM gzip total
  189,467 -> 232,756 bytes (+22.85%); consumer gzip 187,026 -> 226,063 bytes
  (+20.87%). Splitting-aware 2D reachable gzip: managed scene 158,093,
  container snapshot 166,656, both with zero 3D modules; 3D runtime module
  21,051 bytes with 7 3D modules. No threshold or gate was added.

## Remaining

- Preserve-3d containers with complex paint, masks, filters, backdrop filters,
  clip paths, overflow clips, direct text or pseudo content remain native
  fallback.
- Inner fixed anchors that create transforms, filters, containment or will-change
  remain fallback, as do absolute roots without a capture containing block.
- Intersecting preserve-3d plane pairs still fall back until Plan 12.
- 3D glass panes, Firefox CSS parity, standalone media optics sharing, eager
  bundle reduction and extended container CSS coverage remain Plans 13 to 17.
- Real iPhone behavior remains unverified without physical hardware.
- No commit, push, publish, deploy or version bump occurred.
