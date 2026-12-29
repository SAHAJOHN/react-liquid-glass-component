# Phase 3: Text decorations and pseudo-element content

[Back to overview](overview.md)

## Goal

Support text decoration lines combined with bounded text effects and simple generated pseudo-element text or background images.

## Changes

- Extend `src/scene/text-effects.ts` and `src/scene/paint-content.ts` so underline, line-through and overline combinations can paint in the same bounded bitmap as shadow, stroke or gradient fill on a proven single-style text leaf. Keep unsupported decoration styles, skip-ink differences and rich inline text trees on native fallback.
- Extend `src/scene/paint-pseudo.ts` to measure and paint simple quoted generated text without counters, attributes or nested quotes, and to load simple URL background images through the existing asset cache. Keep replaced content, complex content expressions and unsupported pseudo layouts on fallback.
- Add tests for positive and negative cases and temporary browser probes for decoration colors and pseudo text pixels.

## Data structures

- `TextDecorationPlan { lines: ('underline' | 'line-through' | 'overline')[]; style; color; thickness; offset }`.
- `PseudoContentPlan { status; text?; source?; rect?; reason? }`.

## Verification

Static checks: targeted Vitest files, `npm run typecheck`, `npm run lint` and `npm test`.

Runtime checks: probe combined decoration, stroke and shadow pixels and generated pseudo text plus an image background in Chromium and Playwright WebKit. Confirm counters, attribute content and rich text trees fall back. Save artifacts in the session temp directory.

## Dependencies and owner

Starts wave 1 after phase 0. Suggested owner is @javascript for text and pseudo paint helpers and tests.
