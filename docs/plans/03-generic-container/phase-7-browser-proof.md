# Phase 7: Lab fixture and browser proof

[Back to overview](overview.md)

## Goal

Finalize the reusable lab fixture and browser verification script, then prove the
generic container behavior on real browser engines.

## Changes

- Finalize the `?case=container` lab fixture with deterministic simple, complex,
  unsupported, oversized, live child media and multi-pane cases. Keep the fixture
  controls minimal and accessible.
- Finish `web/scripts/verify-container-backdrop.mjs` assertions for mode classes,
  canvas output changes, route changes, fallback clearing, idle rAF, live media pause
  rules and console errors. Include mobile and desktop viewports and Chromium and
  Playwright WebKit runs.
- Update the responsive or lab verification script if the new fixture changes layout.
- Write browser evidence, exact build ids, engine versions and unverified claims to
  `docs/plans/03-generic-container/decisions/phase-7-browser.md`.

## Data structures

- `ContainerBrowserReport { engine; viewport; case; modeClass; canvasSize; sampleChanged; idleRaf; consoleErrors }`.
- No new public library types.

## Verification

Static checks: run targeted container and media optics tests, `npm test`,
`npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-dist.mjs`,
`cd web && yarn lint` and `cd web && yarn build --webpack`.

Runtime checks: run `web/scripts/verify-container-backdrop.mjs` on Chromium and WebKit at
mobile and desktop viewports. Try Firefox and mark it unverified when launch fails.
Capture screenshots under the session temp directory and confirm no console errors. Run
the existing responsive and lab scripts that apply. Close every agent-browser session.

## Dependencies and owner

Depends on phase 6. Suggested owners are @comprehensive-script for the browser script and
evidence, @frontend-nextjs for the lab fixture and @codereview for read-only review of
the assertions and source changes. This runs in wave 7. Shared files are
`web/app/lab/page.tsx` and `web/scripts/verify-container-backdrop.mjs`.
