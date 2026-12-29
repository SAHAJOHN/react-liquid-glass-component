# Phase 0: Baseline and container fixture

[Back to overview](overview.md)

## Goal

Freeze the `0.5.0` generic container behavior and build a deterministic lab fixture and
verification script that every later phase reuses.

## Changes

- Expand the `?case=container` lab fixture in `web/app/lab/page.tsx` with a deterministic
  content-rich container. Include nested text, a child image or inline SVG, a bordered
  and shadowed card, a pseudo-element, a layered gradient and a toggle for a simple solid
  background versus the complex container.
- Add `web/scripts/verify-container-backdrop.mjs` as the reusable browser lever. It
  records the active mode class, visible optics canvas size, sample output changes on
  container mutations, idle rAF count, and console errors. Phase 0 records the current
  gap instead of pretending descendants are sampled.
- Capture the `0.5.0` baseline package sizes, bundle input, and browser observations in
  `docs/plans/03-generic-container/decisions/phase-0-baseline.md`. Save screenshots only
  in the session temp directory.

## Data structures

- `ContainerFixtureCase { id: 'simple' | 'complex' | 'unsupported' | 'oversized'; selector: string; expectedRoute: 'css-background' | 'snapshot' | 'fallback' }`
  for the lab script report.
- No production capture types in this phase.

## Verification

Static checks: run `npm run typecheck`, `npm run lint`, the targeted container tests and
`npm test`. Run web lint and the webpack build after the lab fixture edit.

Runtime checks: run `web/scripts/verify-container-backdrop.mjs` in Chromium and
Playwright WebKit at mobile and desktop viewports. Record that descendants are currently
visible in the page but absent from the refracted sample on WebKit. Try Firefox and mark
it unverified when launch fails. Close every agent-browser session.

## Dependencies and owner

None. Suggested owners are @comprehensive-script for the script and baseline record and
@frontend-nextjs for the lab fixture. This runs in wave 0 before parallel work. The two
agents may work in separate worktrees because the script and lab page are disjoint, but
the lab page has only one writer.
