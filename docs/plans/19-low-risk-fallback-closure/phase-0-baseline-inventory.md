# Phase 0: baseline inventory and safe subset decision

[Back to overview](overview.md)

## Goal

Confirm the exact current fallback behavior and select only low-risk parser and
shared-painter gaps before touching engine source.

## Changes

- Search current fallback strings in `src/scene/list-markers.ts`,
  `src/scene/paint-pseudo.ts`, `src/scene/paint-content.ts`,
  `src/scene/text-effects.ts` and `src/scene/dom-scene.ts` for the candidate
  areas.
- Record existing CSS coverage and 3D coverage counts and the current fallback
  pixels for each candidate:
  - additional built-in list marker styles,
  - pseudo generated text with adjacent strings or escapes,
  - pseudo generated text with decorations,
  - pseudo URL background with sizing or repeat modes,
  - painted preserve-3d container with border-image.
- Record rejected candidates with exact reasons, including 3D glass panes,
  complex masks, custom counters, external marker images, rich inline text,
  `list-style-position: inside`, `text-decoration-skip-ink: auto`,
  `text-decoration-thickness: auto` and preserve-3d complex paint.
- Write `decisions/phase-0-inventory.md` with the chosen phase scope and any
  candidate dropped after feasibility review.
- No engine source edits in this phase.

## Data structures

- `FallbackCandidate { name; currentIssue; files; risk; decision }`.
- `FallbackBaseline { engine; probe; checks; fallbackPixels; issues }`.

## Verification

Run the existing CSS and 3D browser matrix probes in Chromium, WebKit and
Firefox, save raw output outside the repository, confirm no source edits and
close every browser context.

## Dependencies and owner

Wave 0. Owned by `@research` and `@codereview`. Depends on Plan 17.
