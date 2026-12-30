# Plan 14 Firefox CSS coverage parity and scheduled Firefox matrix

Date: 2026-12-30
Status: planned; implementation awaits explicit user order

## Context

Plan 10 made Firefox launchable through the temporary `CFFIXED_USER_HOME`
workaround in `web/scripts/browser-probe-runner.mjs`. Firefox 162.0 now passes
the 3D coverage, container backdrop, managed scene, contained scroll and lazy
runtime probes. CSS coverage still stops at `List marker paints the disc pixel`
after the image color filter case was fixed.

The fixture uses a standard outside disc marker. Firefox computes a 15.3667px
`::marker` width and a 16px line box with top 43.6px, while Chromium computes a
7px marker width and an 18px line box at top 40px. `supportedListMarker` in
`src/scene/dom-scene.ts` uses the browser marker width and the line box center,
so the synthetic marker disc lands at a different pixel than the
Chromium-calibrated probe expects. Firefox passed the image color filter,
mask, transform and earlier CSS cases before this assertion.

This plan closes the remaining Firefox CSS coverage gap without weakening the
existing pixel assertion silently. After the gap closes and the full Firefox
matrix passes, Firefox joins the scheduled browser workflow if the gate is
green.

## Scope

Included:

- Baseline marker metrics and probe contract across Chromium, Playwright
  WebKit and Firefox 162.0.
- A deterministic marker geometry model that produces stable disc, circle,
  square and built-in counter marker placement across engines while preserving
  existing Chromium and WebKit output.
- Compiler integration and regression tests for list markers, including a
  negative case for unsupported marker styles.
- CSS coverage parity in Firefox and, only after a green full matrix, Firefox in
  `.github/workflows/browser-probes.yml` with artifact upload.
- Report-only bundle and workload records if source changes affect bundle size.
- Docs and decision notes updates.

Excluded:

- Changing the comparison library references or writing any external library
  name, URL or attribute names in a new file.
- Broad CSS coverage expansion beyond the marker parity decision; see Plan 17.
- Plane slicing, 3D containing-block expansion and 3D glass panes; see Plans
  11, 12 and 13.
- Firefox on real iOS hardware or iOS Chrome; the manual checklist remains in
  `docs/knowledge/device-checklist.md`.
- Bundle or performance thresholds, publish, deploy, version bump, commit or
  push without explicit user order.

## Constraints

- Keep the existing CSS coverage assertion unless Phase 0 proves the probe is
  measuring the wrong thing. Any probe change needs a documented reviewed
  decision and must keep Chromium and WebKit counts and pixels unchanged.
- Preserve existing list marker pixels in Chromium and WebKit. Use pixel probes
  at fixed viewport, DPR and solid colors.
- Do not add browser user-agent detection to the marker painter. The geometry
  must come from bounded layout and font metrics.
- Keep `list-markers.ts` pure and non-mutating. Keep list marker paint within
  existing marker budgets (`MAX_MARKER_SIDE`, `MAX_MARKER_PIXELS`).
- Firefox must remain fail-closed for unsupported list styles and complex
  markers. No partial marker paint.
- Browser probes use isolated sessions and close every context and page.
- No commit, push, publish, deploy or version bump without explicit user order.

## Alternatives

- **Chosen: normalize synthetic marker geometry with one engine-independent
  placement model, verified pixel-for-pixel on Chromium and WebKit.** Compute
  the marker glyph box and line center from stable local geometry and explicit
  marker metrics, then compare all three engines against the same probe.
- **Rejected: loosen the marker pixel assertion for Firefox.** It would hide
  engine drift and weaken a shared pixel contract.
- **Rejected: add Firefox user-agent branches in the marker painter.** That
  keeps two geometry models and makes future engine behavior harder to test.
- **Rejected: skip marker checks in Firefox.** The matrix would stay incomplete
  and a scheduled Firefox workflow would not be meaningful.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: baseline marker metrics and probe contract](phase-0-baseline-marker-geometry.md) | decision note, probe metrics, no engine edits | @research, @debugging | Plan 10 |
| 1 | [Phase 1: marker geometry model and unit tests](phase-1-marker-geometry-model.md) | `list-markers.ts`, optional new pure helper, tests | @typescript, @javascript | 0 |
| 2 | [Phase 2: compiler integration and CSS coverage parity](phase-2-compiler-probe-integration.md) | `dom-scene.ts`, `verify-css-coverage.mjs` only if Phase 0 requires, tests, lab fixture | @javascript, @frontend-nextjs | 1 |
| 3 | [Phase 3: Firefox scheduled matrix and CI](phase-3-firefox-matrix-ci.md) | `.github/workflows/browser-probes.yml`, CI docs/tests | @comprehensive-script, @codereview | 2 |
| 4 | [Phase 4: verification, measurements and docs](phase-4-verification-docs.md) | decision notes, AGENT-GUIDE, README, knowledge docs | @documentation, @comprehensive-script, @codereview | 0-3 |

## Definition of done

1. CSS coverage passes with the same explicit pixel assertion in Chromium,
   WebKit and Firefox, or a reviewed decision records why Firefox uses a
   different documented branch without hiding the mismatch.
2. Chromium and WebKit CSS coverage counts and pixel outputs stay at least at
   their Plan 10 baselines of 131 and 129.
3. All existing probe counts, including 73 3D, 32 container, 82 managed scene,
   12 contained scroll and 47 lazy runtime checks, remain at least equal in all
   three engines.
4. If the full Firefox matrix is green, the browser workflow installs Firefox
   and runs the Firefox matrix with artifact upload. If not, the exact
   remaining gap is recorded and Firefox stays unverified.
5. Root and web checks pass, docs are current, no threshold or gate is added,
   and no commit, push, publish, deploy or version bump occurs without explicit
   user order.

## Applicable skills

- `poteto-mode` with **Fix Root Causes** for the marker metric mismatch.
- **Boundary Discipline** for a pure geometry model versus browser layout reads.
- **Type System Discipline** for explicit supported marker geometry states.
- **Sequence Verifiable Units** for baseline, geometry, compiler, CI and docs.
- **Build the Lever** for repeatable cross-engine marker fixtures.
- **Prove It Works** for Chromium, WebKit and Firefox pixel evidence.
