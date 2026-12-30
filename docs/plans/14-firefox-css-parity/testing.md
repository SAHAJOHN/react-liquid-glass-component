# Plan 14 testing contract

## Static commands

- Targeted Vitest: `npx vitest run src/__tests__/scene-list-markers.test.ts` and
  any new marker geometry test file.
- Full suite: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`,
  `node scripts/check-dist.mjs`, `cd web && yarn lint`,
  `cd web && yarn build --webpack`.

## Browser probes

- Existing CSS coverage contract from `web/`:
  - `node scripts/verify-browser-matrix.mjs --engine chromium --only css-coverage`
  - `node scripts/verify-browser-matrix.mjs --engine webkit --only css-coverage`
  - `node scripts/verify-browser-matrix.mjs --engine firefox --only css-coverage`
  - Standalone Chromium script `node scripts/verify-css-coverage.mjs` keeps
    working through agent-browser.
- Full matrix for all engines:
  - `node scripts/verify-browser-matrix.mjs --engine chromium`
  - `node scripts/verify-browser-matrix.mjs --engine webkit`
  - `node scripts/verify-browser-matrix.mjs --engine firefox`
- Existing minimum check counts do not drop: 3D coverage 73, CSS coverage 131
  Chromium and 129 WebKit, container backdrop 32, managed scene 82, contained
  scroll 12 and lazy runtime 47. Firefox CSS coverage must pass the marker
  assertion and report its final check count in the decision note.
- Add deterministic marker fixtures for disc, circle, square and decimal
  markers at fixed viewport and DPR. Save raw output outside the repository.
- Close every browser context, page and agent-browser session.

## Report-only measurements

- If source changes affect the bundle, run
  `node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`
  and `node scripts/measure-lazy-split.mjs --out <tmp>/split.json` before and
  after. Record values without adding thresholds or gates.

## Per-phase gate

- Phase 0 records exact computed marker metrics and line boxes in all three
  engines and a written decision on engine fix versus probe fix.
- Phase 1 proves pure geometry outputs for all supported marker kinds and exact
  limits, with non-mutation and invalid input tests.
- Phase 2 proves Firefox CSS coverage passes while Chromium and WebKit outputs
  and counts do not regress. Any probe change needs a reviewed decision.
- Phase 3 proves YAML syntax, workflow local steps and no publish, deploy or
  secret references before claiming the workflow is ready. A GitHub-hosted run
  is still required before claiming CI green.
- Phase 4 runs the full root, web and browser verification matrix and updates
  docs and decision notes.
- No commit, push, publish, deploy or version bump occurs without explicit user
  order.
