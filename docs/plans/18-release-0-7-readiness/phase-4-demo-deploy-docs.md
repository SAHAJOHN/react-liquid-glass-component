# Phase 4: demo alignment, deploy gate and release docs

[Back to overview](overview.md)

## Goal

Align the demo to the published `0.7.0` package, verify the built demo and
complete release documentation with deploy and tag actions behind explicit
orders.

## Changes

- After publish, update `web/package.json` dependency from `0.6.0` to `0.7.0`
  and refresh `web/yarn.lock` with yarn; ensure no `file:..` dependency remains.
- Run `yarn install --frozen-lockfile`, `yarn lint` and
  `LIQUID_GLASS_DIST_DIR=.next-release yarn build --webpack` inside `web/`.
- Verify the demo preview routes, lab fixtures and responsive checks against
  the published dependency build; keep raw review artifacts outside the repo.
- After explicit deploy order, deploy the demo through the repository's existing
  Vercel flow or user-approved mechanism and verify production URLs return 200.
- Tag and push release metadata only if explicitly ordered.
- Update `README.md`, `AGENT-GUIDE.md`, `docs/knowledge/setup.md`,
  `docs/knowledge/performance.md` and decision notes with published version,
  proof status, unresolved platform gaps and no secret details.
- Confirm `web/public/__review__/` remains untracked and close every browser
  session.
- Write `decisions.md` and `decisions/phase-4-release.md` with final release
  evidence and rollback notes.

## Data structures

- `DemoReleaseVerification { version; lockfile; lint; build; routes; deployUrl? }`.
- `FinalReleaseRecord { version; published; demoDependency; deploy; tag; verification; residualGaps }`.

## Verification

Run frozen-lock web install, lint, webpack build, responsive/lab checks against
the published dependency build, and production URL checks after deploy. No
deploy, tag push or new publish occurs without explicit order.

## Dependencies and owner

Wave 4 after Phase 3. Owned by `@documentation`, `@frontend-nextjs` and
`@comprehensive-script`. Requires explicit deploy order for deploy actions.
