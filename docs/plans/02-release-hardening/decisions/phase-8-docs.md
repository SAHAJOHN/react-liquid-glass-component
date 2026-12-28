# Phase 8 guide, docs and parity evidence

Date: 2026-12-28

## Updated documents

- `AGENT-GUIDE.md`: WebKit and Firefox standalone contract, generic container CSS background
  subset and fallback, standalone static canvas ancestor inheritance and toggle behavior, fast
  pane and fast clip fallback conditions, gate baseline 0.4.25, median heap sampling, consumer
  core bundle guard and integration coverage.
- `README.md`: standalone browser contract for WebKit and Firefox, generic container support and
  limits, standalone static canvas container inheritance, browser behavior summary.
- `docs/knowledge/api.md`: standalone backdrop modes, engine classification, container support
  and fallback, ancestor static marker toggle.
- `docs/knowledge/architecture.md`: engine helper, container backdrop module, container CSS
  sampling subset and static marker inheritance for standalone canvases.
- `docs/knowledge/performance.md`: baseline 0.4.25, heap median method, consumer core bundle
  guard, raw dist informational reporting, release hardening measurements and verdict.
- `docs/knowledge/canvas-showcase.md`: lab cases including `?case=container`, script status and
  reference checkout prerequisite.
- `docs/knowledge/setup.md`: current branch scope, AGENT-GUIDE in the tarball, clear `.next` when
  local dependency changes, pre-publish checklist additions.

## Checks

- Full root suite: 148 files, 1665 tests pass.
- Root typecheck, lint, build and `node scripts/check-dist.mjs` pass.
- Web lint reports 0 warnings; `yarn build --webpack` passes after clearing stale `.next`.
- Web verification scripts listed in phase 7 pass; `verify-studio-renderer` requires an external
  reference checkout path.
- Plan markdown links checked, zero em dashes in new plan files, forbidden comparison library
  name absent from the repository.
- `npm pack --dry-run` includes `AGENT-GUIDE.md` and reports zero runtime dependencies.

## Follow-up update

After the contained scene canvas scroll fix, `AGENT-GUIDE.md`, `docs/knowledge/api.md` and
`docs/knowledge/architecture.md` also document the host-local absolute canvas contract and
fallback conditions. `docs/knowledge/agent-guide.md` pointer stub date is refreshed to
2026-12-28. Decision record: [contained-scene-canvas.md](contained-scene-canvas.md).
