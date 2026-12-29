# Phase 9: Documentation and release readiness

[Back to overview](overview.md)

## Goal

Ship-ready documentation that matches the implemented generic container behavior, with
all checks passing and no release action taken without user order.

## Changes

- Update `AGENT-GUIDE.md` with the marked generic container snapshot contract, simple CSS
  background fast path, supported content, fallback order, budgets, refresh triggers,
  static marker behavior and limitations.
- Update `README.md`, `docs/knowledge/api.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and
  `docs/knowledge/canvas-showcase.md` with only behavior and numbers verified in phases
  0 through 8.
- Assemble `docs/plans/03-generic-container/decisions.md` from phase decision files and
  include the parity summary against `0.5.0`, open gaps and explicit unverified items.
- Confirm no file contains the comparison library name, URL or attribute names. Confirm
  `AGENT-GUIDE.md` stays in the npm tarball and runtime dependencies stay empty.
- Do not commit, push, publish, bump the version or deploy in this phase without explicit
  user order.

## Data structures

- No production data shape changes.
- Documentation only, plus the final decisions summary.

## Verification

Static checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`,
`node scripts/check-dist.mjs`, `cd web && yarn lint`, `cd web && yarn build --webpack`,
`npm pack --dry-run`, and a repository scan for forbidden comparison library strings.
Confirm no em dashes in the new plan files and that every claim matches a command or
browser run recorded in this plan.

Runtime checks: rerun the container browser script in Chromium and WebKit, try Firefox
and record unverified status if launch fails. Run the applicable web verification
scripts. Close every agent-browser session.

## Dependencies and owner

Depends on phases 7 and 8. Suggested owners are @documentation for the guide and
knowledge docs and @codereview for a read-only final review. This runs in wave 9. Shared
files are `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/*` and the plan decision files.
