# Phase 3 text decorations and pseudo content

Date: 2026-12-29

## Implemented

- `src/scene/text-effects.ts` and `src/scene/paint-content.ts` add `TextDecorationPlan` and accept solid, non-skipping underline, line-through and overline combinations with shadow, stroke and gradient fill in the bounded effect bitmap.
- `src/scene/paint-pseudo.ts` adds `PseudoContentPlan`, `parsePseudoTextContent`, `singlePseudoBackgroundUrl`, `measurePseudoContent` and `paintPseudoContent` for simple quoted generated text and single URL backgrounds in proven absolute pseudo boxes.

## Verification

`npx vitest run src/__tests__/scene-text-effects.test.ts src/__tests__/scene-pseudo-content.test.ts src/__tests__/scene-simple-underline.test.ts src/__tests__/scene-pseudo.test.ts src/__tests__/scene-pseudo-roundrect.test.ts` passed 5 files and 92 tests.

Rich inline text, text emphasis, wavy/dotted decorations, counters, attr(), multiple quoted segments, replaced content, unsupported pseudo layouts and overflowing text stay fallback. Compiler wiring is phase 8; browser probes belong to phase 8 and phase 12.
