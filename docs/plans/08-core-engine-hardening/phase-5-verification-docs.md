# Phase 5 browser matrix, performance and docs

[Back to overview](overview.md)

## Goal

Verify the complete core-engine matrix in Chromium and Playwright WebKit,
record report-only measurements, and leave shipped docs ready for release.

## Changes

- Run all root and web checks, 3D coverage, CSS coverage, container and managed
  scene probes in both engines. Attempt Firefox and record the launch result.
- Record report-only bundle/workload numbers and real iPhone checklist status.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/*` and
  `docs/plans/08-core-engine-hardening/decisions.md`.
- Keep `web/public/__review__/` untracked and close every agent-browser session.

## Verification

All commands in [testing.md](testing.md).

## Dependencies and owner

Wave 4 after Phases 0-4. Owned by `@documentation`, `@comprehensive-script`
and `@codereview`.
