# Phase 8: Packaged SegmentedControl

[Back to overview](overview.md)

## Goal

Ship a packaged `SegmentedControl` that matches the demo pill behavior and adds complete radiogroup accessibility.

## Changes

- `src/segmented-control.tsx` (new): `items`, `value`, `defaultValue`, `onValueChange`, and HTML attributes pass-through including `aria-label` and `aria-labelledby`. Uses the phase 6 engine and phase 4 springs.
  - Roles: `radiogroup`, option buttons `role="radio"` with `aria-checked` and roving tabindex; Arrow keys, Home and End through phase 2 math.
  - Glass: track pane and lifted lens pane through `LiquidGlass` with the demo lift ramp (`refThickness={3 + 5 * lift}`, `refDistance={0.002 + 0.005 * lift}`, lens tint from tokens, lift size expansion and shadow), matching `web/components/showcase/canvas-showcase.tsx:1052-1137`.
  - Accessible name and label behavior: base labels stay real text; duplicate tint labels are `aria-hidden`.
  - Reduced motion snaps through the spring hook.
- `src/styles/glass.css`: `.liquid-glass-segmented*` BEM classes consuming phase 7 tokens.
- `src/__tests__/segmented-control.test.tsx` (new).
- `web/app/lab/page.tsx` (new, client component): renders the packaged controls for browser checks; reused by phases 9, 10, 14 and 16.
- One-line export in `src/index.ts` (integrator edit, not a parallel edit).

## Data structures

- `SegmentedControlItem { value: string; label: ReactNode; icon?: ReactNode }`
- `SegmentedControlProps extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> { items: SegmentedControlItem[]; value?: string | null; defaultValue?: string | null; onValueChange?: (value: string) => void }`

## Verification

Static: `npx vitest run src/__tests__/segmented-control.test.tsx`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-dist.mjs`.

Test groups (five): radiogroup and radio roles with roving tabindex; click and pointer drag select once; keyboard moves focus and selection; controlled value wins; duplicate tint labels hidden while accessible names remain.

Runtime: temporarily point `web` to `file:..`, open the lab page at 390x844 and exercise click, drag and keyboard in Chrome. Capture a screenshot and confirm the console is clean. Close agent-browser after use. Restore the published pin before finishing.

## Dependencies and owner

Depends on phases 1, 6 and 7. Suggested owner: @frontend-nextjs with @typescript. Runs in wave 4.
