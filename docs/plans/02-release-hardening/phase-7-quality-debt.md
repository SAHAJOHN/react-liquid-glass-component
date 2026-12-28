# Phase 7: Verification scripts and lint debt

[Back to overview](overview.md)

## Goal

Make the demo verification surface green and remove lint noise before the next release.

## Changes

- Diagnose and fix the older verification failures recorded before this pass:
  - `web/scripts/verify-managed-scene.mjs`
  - `web/scripts/verify-viewport-assets.mjs`
  - the 320px responsive check in `web/scripts/verify-responsive-pages.mjs`
  Fix root causes or the outdated assertion where the product behavior intentionally changed. Do not weaken checks to hide a regression. Record root cause and result in `docs/plans/02-release-hardening/decisions/phase-7-quality.md`.
- Resolve web lint warnings:
  - `web/components/showcase/canvas-showcase.tsx` local spring effect dependency warning.
  - `web/components/showcase/animated-background.tsx` unused `keyframes`.
  - `web/app/lab/page.tsx` image element warning, using a justified approach that keeps the lab functional.
- Build only on lab cases introduced in phase 3 when updating `web/app/lab/page.tsx`.
- Add or refresh one deterministic browser smoke check for the lab cases if a script fits the existing workflow. Close every browser session it opens and keep artifacts out of the repository.
- Run the full web verification set and record pass/fail with commands.

## Data structures

- No new public API. Test scripts can define local check result objects.

## Verification

Static: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint && yarn build --webpack`.

Runtime: run all `web/scripts/verify-*.mjs` checks that apply to this repo and the lab smoke check. Report exact failures if any environment lacks a browser. Close every agent-browser session.

## Dependencies and owner

Depends on phase 3 for lab page ownership. Suggested owner: @frontend-nextjs with @javascript. Runs in wave 3.
