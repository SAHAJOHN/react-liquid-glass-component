# Phase 1: hosted CI, reference probe and device checklist

[Back to overview](overview.md)

## Goal

Close external proof gaps using hosted CI, an optional reference checkout and
physical device verification without performing unrequested external actions.

## Changes

- After an explicit push or PR order, push the release candidate to the agreed
  remote branch and run the hosted root, web and browser workflows.
- Download and record workflow artifacts, browser engine results and failures.
- If a failure appears, return to the owning plan instead of patching release
  evidence.
- Run `verify-studio-renderer.mjs` when a clean pinned reference checkout is
  available; otherwise record the exact skip reason and keep the probe
  unverified.
- Execute the manual checklist in `docs/knowledge/device-checklist.md` on a
  physical iPhone when available. Record device model, iOS version, build ID,
  results and notes for every item.
- If hardware is unavailable, leave checklist rows `Unverified` and record
  that status in the release decision.
- Write `decisions/phase-1-external-proof.md` with evidence links, artifact
  paths and remaining gaps.

## Data structures

- `ExternalProofRow { proof; environment; result; artifact; notes }`.
- `DeviceRunRecord { device; os; browser; buildId; checklist; notes }`.

## Verification

Run hosted workflows after explicit push order and verify downloaded artifacts.
Run local commands corresponding to any failed remote step. No publish, deploy,
version bump or tag occurs in this phase.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@comprehensive-script` and `@research`.
Requires explicit push order before any remote write.
