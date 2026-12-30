# Phase 5: verification, decisions and docs

[Back to overview](overview.md)

## Goal

Run the complete post-change verification matrix and leave shipped docs and
decision notes accurate.

## Changes

- Run root tests, typecheck, lint, build and dist contract.
- Run web lint and webpack build with the local dist.
- Run Chromium and WebKit browser matrix plus all existing probe scripts.
- Check CI workflow syntax and local step order.
- Record report-only bundle and workload measurements if bundle-affecting
  changes occurred; otherwise record that numbers are unchanged.
- Update `docs/knowledge/setup.md` with browser install and matrix commands,
  `docs/knowledge/performance.md` with any new measurements, and
  `AGENT-GUIDE.md` / `README.md` with only confirmed changes.
- Write `decisions/phase-5-verification.md` and `decisions.md` with exact
  evidence, unresolved platform status and unverified device notes.

## Data structures

- `VerificationMatrixRow { command; engine; result; checks; artifact }`.
- `UnresolvedProof { item; exactError; impact; decision }`.

## Verification

All commands in [testing.md](testing.md). No commit, push, publish, deploy or
version bump occurs without explicit user order. Close every browser session
and keep `web/public/__review__/` untracked.

## Dependencies and owner

Wave 5 after Phases 0 to 4. Owned by `@documentation`,
`@comprehensive-script` and `@codereview`.
