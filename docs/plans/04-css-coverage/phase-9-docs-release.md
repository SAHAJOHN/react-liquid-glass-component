# Phase 9: Documentation and release readiness

[Back to overview](overview.md)

## Goal

Make the final CSS coverage contract explicit in shipped documentation and finish checks without
performing release actions.

## Changes

- Update `AGENT-GUIDE.md` with the supported CSS/DOM coverage matrix, new paint behaviors,
  fallback boundaries, transform and mask rules, Shadow DOM limits and bundle/performance notes.
- Update `README.md`, `docs/knowledge/api.md`, `architecture.md`, `performance.md`, `setup.md`
  and `canvas-showcase.md` with only verified behavior and measured numbers from phases 0
  through 8.
- Assemble `docs/plans/04-css-coverage/decisions.md` from phase decisions. Include the coverage
  matrix, measurement policy, unverified engines and deferred features.
- Confirm no file contains the comparison library name, URL or attribute names. Confirm
  `AGENT-GUIDE.md` remains in the npm tarball and runtime dependencies remain empty.
- Do not commit, push, publish, bump the version or deploy without explicit user order.

## Data structures

- No production type changes in this phase.
- Documentation and decision summary only.

## Verification

Static checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`,
`node scripts/check-dist.mjs`, `cd web && yarn lint`, `cd web && yarn build --webpack`,
`npm pack --dry-run` and a forbidden-name scan.

Runtime checks: rerun the CSS coverage script in Chromium and WebKit, try Firefox and record
unverified status if launch fails. Run applicable existing browser scripts. Verify screenshots
stay outside the repository and close every agent-browser session.

## Dependencies and owner

Depends on phase 8. Suggested owners are @documentation for the guide and knowledge docs and
@codereview for the final read-only review. Starts wave 8. Shared files are `AGENT-GUIDE.md`,
`README.md` and `docs/knowledge/*`.
