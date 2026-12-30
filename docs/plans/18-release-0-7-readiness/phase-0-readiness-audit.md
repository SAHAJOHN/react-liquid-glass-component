# Phase 0: readiness audit and proof gate

[Back to overview](overview.md)

## Goal

Audit every completed or deferred plan and record exact release blockers and
proof status before requesting any external action.

## Changes

- Record status of Plans 10 to 17 with decision note links, completed check
  counts and unresolved items.
- Run root, web, browser matrix and report-only measurement commands; record
  exact counts and zero-console-error statuses.
- Check package contract: version currently `0.6.0`, zero runtime dependencies,
  peer ranges, exports, `use client` directives and tarball file list.
- Check workflow files parse and have no publish, deploy or secret references.
- Check repository hygiene: no review folders or screenshots staged, no
  temporary runner dependencies, no comparison library references in new docs,
  and browser sessions closed.
- Write `decisions/phase-0-readiness.md` with a pass/fail/open table and a
  recommendation to proceed or pause.
- No version, package or source edits in this phase.

## Data structures

- `ReleaseReadinessRow { gate; command; expected; result; evidence }`.
- `ReleaseBlocker { area; issue; owner; requiredAction }`.

## Verification

Run all static, browser and report-only commands in [testing.md](testing.md)
except publish/deploy actions. Save raw output outside the repository. Confirm
no external order was consumed and no repository artifact was created.

## Dependencies and owner

Wave 0. Owned by `@research`, `@comprehensive-script` and `@codereview`.
Depends on Plans 10 to 17.
