# Phase 0: baseline inventory and subset decision

[Back to overview](overview.md)

## Goal

Inventory current container snapshot CSS fallbacks and select the bounded 2D
subset that Plan 17 will implement.

## Changes

- Search `src/scene/dom-scene.ts`, `src/scene/container-*.ts`,
  `src/container-*.ts` and the CSS coverage scripts for active fallback strings
  related to markers, text decorations, border images, backgrounds, shadows and
  clips.
- Build a feasibility table for the initial candidates:
  - alphabetic and Roman built-in list marker counters,
  - dotted, dashed and wavy text decorations with bounded offset,
  - border-image `round` and `space` repeat modes.
- Record current browser probe behavior and existing check counts in Chromium,
  WebKit and Firefox.
- Compare each candidate with Plans 11, 12 and 13 to avoid overlapping 3D
  boundaries.
- Write `decisions/phase-0-subset.md` with the chosen subset, budgets, rejected
  candidates and exact fallback strings that must stay unchanged.
- No engine source edits in this phase.

## Data structures

- `ContainerCoverageCandidate { name; currentFallback; planShape; dependencies; risk; decision }`.
- `ContainerSubsetDecision { selected; rejected; budgets; fallbackStrings }`.

## Verification

Run read-only searches, the existing container and CSS coverage probes and the
browser matrix. Save raw output outside the repository. Confirm no source
changes and close every browser session.

## Dependencies and owner

Wave 0. Owned by `@research` and `@frontend-architect-nextjs`. Depends on Plan
10 verification tooling.
