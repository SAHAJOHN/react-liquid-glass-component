# Phase 4: fixed root and absolute placement closure

[Back to overview](overview.md)

## Goal

Prove fixed 3D root placement only where the capture root provides a stable
containing block, and keep all other fixed or absolute placement on explicit
fallback.

## Changes

- Use the Phase 1 placement model to identify a fixed 3D root with no inner
  containing block.
- Support it only when:
  - the capture root is the document viewport or a proven fixed host, and
  - the root's own placement is measurable without scroll-dependent offset, and
  - the capture root contains the root and the fixed coordinate space matches
    the scene space.
- Add a scroll probe that proves a supported fixed 3D element stays at the same
  viewport coordinates while the page scrolls.
- Keep the current fallback for fixed roots anchored to an unprovable
  containing block, inner 3D anchors and zero-area or unreadable styles.
- Review absolute placement paths for the same proof closure and add negative
  cases rather than broadening support silently.

## Data structures

- `FixedRootPlacementProof { stable: boolean; space: 'viewport' | 'fixed-host' | 'unanchored'; reason?: string }`.
- Reuse `BoundaryFixture` and probe result shapes from Phase 0.

## Verification

Run targeted tests, full Vitest, typecheck, lint, build, dist contract and
Chromium/WebKit probes with scroll assertions. Confirm existing
`Fixed 3D element without an anchored containing block` and inner-block
fallbacks remain explicit for negative fixtures.

## Dependencies and owner

Wave 4 after Phase 2. Owned by `@javascript` and `@debugging`. Shared 3D proof
and compiler files stay serialized.
