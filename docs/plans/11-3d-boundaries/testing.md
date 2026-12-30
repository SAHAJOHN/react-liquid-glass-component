# Plan 11 testing contract

## Static commands

- Targeted Vitest: `npx vitest run src/__tests__/containing-block-3d.test.ts`
  and new 3D boundary test files.
- Full suite: `npm test`.
- Types: `npm run typecheck`.
- Lint: `npm run lint`.
- Build: `npm run build`.
- Dist contract: `node scripts/check-dist.mjs`.
- Demo lint: `cd web && yarn lint`.
- Demo build: `cd web && yarn build --webpack`.

## Browser and pixel probes

- Existing 3D coverage: `cd web && node scripts/verify-3d-coverage.mjs` and the
  repo-owned WebKit matrix from Plan 10.
- Existing regressions: CSS coverage, container backdrop and managed scene.
- New deterministic 3D boundary probes:
  - positive painted preserve-3d container with solid and gradient box paint,
  - negative preserve-3d container with mask, filter or complex paint fallback,
  - positive inner fixed descendant with a simple axis-aligned anchor,
  - negative inner fixed descendant with an unproven 3D anchor or unreadable
    style fallback,
  - fixed 3D root with capture viewport proof and scroll movement check,
  - unanchored fixed root fallback with exact issue string.
- Every new fixture uses fixed viewport, fixed DPR, solid colors and a saved raw
  output file outside the repo. Close every browser session.

## Report-only measurements

- Record bundle key sizes before and after each wave with
  `node scripts/perf-gate.mjs bundle --baseline 0.6.0` and
  `node scripts/measure-lazy-split.mjs`. Keep all values report-only.
- Record 3D coverage check count and any new render target or texture counts in
  existing optional diagnostics. Do not add thresholds or gates.

## Per-phase gate

- Proof helper tests cover positive, negative, invalid input, cycles, unreadable
  styles and node budget without throwing.
- New compiler paths must have both a positive rendered pixel fixture and a
  negative fallback issue fixture.
- No existing pixel assertions may change for already-supported cases.
- Current Chromium counts must stay at least 72 for 3D coverage, 131 CSS, 32
  container and 82 managed scene assertions. WebKit counts stay at least 72 3D,
  129 CSS and 32 container; its managed scene status is recorded honestly.
- Run `npm test`, typecheck, lint, build, dist contract and web checks for each
  wave. Do not commit, push, publish, deploy or bump version without explicit
  user order.
