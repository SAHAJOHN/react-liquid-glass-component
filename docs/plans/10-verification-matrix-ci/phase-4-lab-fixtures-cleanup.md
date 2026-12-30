# Phase 4: lab fixtures and safe cleanup

[Back to overview](overview.md)

## Goal

Expose the recent core behavior in the demo lab and remove only code proven
unreferenced, without deleting modules reserved for Plan 12.

## Changes

- Extend the lab (`web/app/lab/page.tsx`, prefixed `case` views) with Plan 08
  and Plan 09 visual fixtures:
  - near-plane crossing with bounded clip window,
  - intersecting preserve-3d plane fallback,
  - nested preserve-3d transform composition,
  - fixed descendant in a 3D group and unproven containing-block fallback,
  - 3D transformed glass pane fallback,
  - lazy 3D runtime status view with pending, ready and shared-load state.
- Add a new `?case=lazy-runtime` view showing scene status events and loaded
  runtime chunk information without exposing library internals as public API.
- Keep all fixtures deterministic and accessible; do not add test-only hooks to
  public library exports.
- Remove `web/components/showcase/animated-background.tsx` after a repo-wide
  reference search confirms zero imports. Do not remove
  `src/scene/scene-3d-plan.ts` or `src/scene/scene-3d-pass.ts`; record them as
  Plan 12 inputs.
- Check any other dead component candidates with a search result before
  removal. Leave `web/public/__review__/` untouched.

## Data structures

- `LabFixtureDefinition { caseName; label; description; render() }`.
- `LazyRuntimeLabState { statusEvents; sharedChunkRequests; retryCount? }`.

## Verification

- Open affected lab views in Chromium and WebKit and assert no console errors.
- Run existing probes to confirm counts unchanged.
- Run `cd web && yarn lint`, `cd web && yarn build --webpack` and
  `npm run typecheck`.
- Repo-wide search confirms no references to removed files.

## Dependencies and owner

Wave 4 after Phase 1. Owned by `@frontend-nextjs`, `@documentation` and
`@codereview`. Keep shared lab file edits serialized.
