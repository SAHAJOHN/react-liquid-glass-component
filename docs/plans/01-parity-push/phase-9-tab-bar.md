# Phase 9: Packaged TabBar

[Back to overview](overview.md)

## Goal

Ship a packaged `TabBar` that covers the verified comparison TabBar API and adds stronger keyboard, focus and RTL behavior while preserving the demo look and scroll minimize.

## Changes

- `src/tab-bar.tsx` (new): shared phase 6 engine and phase 4 springs.
  - API: `items` with value, label, optional icon and optional href; `value`, `defaultValue`, `onValueChange`; `link` component for href tabs; `minimized` to preserve the demo scroll-minimize behavior.
  - Modes: all items with href render a `navigation` role with anchors or the `link` component and `aria-current="page"` on the selected tab; otherwise `tablist` with `role="tab"`, `aria-selected`, roving tabindex and roving focus. Mixed href and button items stay in tablist mode, anchors remain links, document the behavior.
  - Keyboard: Arrow keys (horizontal, RTL aware), Home, End, native Enter and Space on buttons.
  - Icon mode when any item has an icon: icon above a small label, with fixed sizing taken from the demo and tokens. Plain mode otherwise.
  - Glass and tint: bar pane and lifted lens pane with the demo lift ramp and tinted selected-label window (`web/components/navbar.tsx:541-635`); minimized hides non-selected tabs, labels and pill and collapses the bar like the demo.
- `src/styles/glass.css`: `.liquid-glass-tab-bar*` BEM classes consuming phase 7 tokens.
- `src/__tests__/tab-bar.test.tsx` (new).
- `web/app/lab/page.tsx`: add a TabBar example (same file as phase 8).
- One-line export in `src/index.ts` (integrator edit).

## Data structures

- `TabBarItem { value: string; label: ReactNode; icon?: ReactNode; href?: string }`
- `TabBarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> { items: TabBarItem[]; value?: string | null; defaultValue?: string | null; onValueChange?: (value: string) => void; link?: ElementType; minimized?: boolean }`

## Verification

Static: `npx vitest run src/__tests__/tab-bar.test.tsx`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-dist.mjs`.

Test groups (five): tablist roles, aria-selected and roving tabindex; keyboard arrows with LTR and RTL plus Home and End; navigation mode with href, custom `link` and `aria-current`; icon mode accessible names; pointer drag selection, controlled value and minimized rendering.

Runtime: lab page at 390x844 and 1920x1200. Exercise mouse, keyboard, drag and minimized toggle in Chrome. Capture screenshots and check the console. Close agent-browser after use.

## Dependencies and owner

Depends on phases 6, 7 and 8. Suggested owner: @frontend-nextjs with @typescript. Runs in wave 5.
