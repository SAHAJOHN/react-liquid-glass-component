# Phase 5: painted preserve-3d container border image

[Back to overview](overview.md)

## Goal

Allow supported border-image paint on a painted preserve-3d container through
the existing box-only capture path while keeping complex or unavailable border
images on exact fallback.

## Changes

- Update the painted preserve-3d box planning in `src/scene/dom-scene.ts` so a
  ready supported border-image plan is allowed into the box-only capture.
- Keep border-image owner issue handling limited to the existing supported
  parser state and let box-only compile issues fail closed when the border
  image source is unavailable or over budget.
- Keep masks, filters, backdrop filters, clip paths, overflow clips, direct
  text and pseudo content on existing fallback.
- Add compiler tests and 3D probes for a positive gradient border-image painted
  preserve-3d container with a child plane and a negative unavailable or
  malformed border-image fixture.

## Data structures

- Reuse `BorderImagePlan` and existing `Preserve3DBoxPlan` capture options.
- Reuse existing box-only capture cache and cleanup lifecycle.

## Verification

Run targeted border-image and 3D boundary tests, full root checks, and 3D
coverage probes in Chromium, WebKit and Firefox. Existing 3D check count must
not drop.

## Dependencies and owner

Wave 5 after Phase 0. Owned by `@javascript` and `@typescript`.
