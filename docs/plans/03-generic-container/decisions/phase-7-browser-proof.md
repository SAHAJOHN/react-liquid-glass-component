# Phase 7 browser proof

Date: 2026-12-29

## Browser matrix

| Engine | Result | Evidence |
| --- | --- | --- |
| Chromium headless via agent-browser | PASS | `web/scripts/verify-container-backdrop.mjs` passed 25 checks: route selection, child pixels, mutation refresh, shared panes, CSS fast path, fallback cases, budgets and live/static child canvas behavior. |
| Playwright WebKit 27.2 | PASS | Mobile lab page 390x844 DPR 3. Complex and simple marked containers use `liquid-glass--fallback liquid-glass--media liquid-glass--webgl`; unsupported container keeps `--media` without `--webgl`; child color and live child canvas both change the optics canvas; 0 idle rAF before interactions and after stopping live child; no console errors. |
| Playwright Firefox 162 | UNVERIFIED | Cached Firefox failed headless launch with `Could not find profile folder`. Detection remains unit tested; runtime behavior is not claimed. |

## WebKit lab evidence

Build id: `mG5jWEhV-6Hz0w9cAqo6n`.

- Initial complex pane canvas hash: `28486:758468902`.
- After child color mutation: `28670:3659043752` (`colorChanged` true).
- Live child start: `23518:2253971779`; live child run: `23514:2029726887`
  (`liveAnimated` true).
- Idle rAF before interactions and after stopping live child: `0` and `0`.
- Console errors: `[]`.
- Screenshot saved outside repository at
  `/private/var/folders/nd/w8y2d9px6ng4ztssf38ml5bw0000gn/T/opencode/webkit-container-lab.png`.
- Chromium lab page report: pane class `liquid-glass--svg`, 3 source children, no media WebGL
  path, as expected.

## Regression scripts

- `cd web && node scripts/verify-responsive-pages.mjs http://127.0.0.1:3100`: PASS 33
  route/viewport combinations and interaction checks.
- `node scripts/verify-managed-scene.mjs`: PASS 82 assertions.
- `node scripts/verify-viewport-assets.mjs`: PASS 95 checks.
- Root typecheck, lint, 152 test files / 1688 tests, build and dist contract pass.
- Web lint 0 warnings and webpack production build pass.

## Caveats

- Headless WebKit and Chromium do not prove real iPhone thermal behavior.
- Firefox runtime remains unverified on this host.
