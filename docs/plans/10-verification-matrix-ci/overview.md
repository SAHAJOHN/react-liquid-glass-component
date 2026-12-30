# Plan 10 verification matrix, browser runners, CI and cleanup

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased (2026-12-30)

## Context

Plans 06 to 09 are implemented and pushed on `main` at `147435b`.
The library and demo already have strong deterministic probes, but the proof
pipeline still has gaps:

- The WebKit parity runner lives only in temporary scripts outside the repo.
- `web/scripts/verify-lazy-3d.mjs` accepts `--engine webkit` but still asks for
  `PLAYWRIGHT_CORE_PATH` and uses agent-browser for Chromium.
- The WebKit managed-scene probe stops at `Legacy blur changes rendered pixels: 0`.
- Firefox headless launch fails with `Could not find profile folder`.
- Real iPhone Safari sharpness, glass quality, scroll, interaction and thermal
  checks have no checked-in checklist.
- The repository has no `.github/workflows` CI.
- `/lab` has fixed fixtures for older coverage groups but no dedicated Plan 08
  and Plan 09 cases.
- `web/components/showcase/animated-background.tsx` is no longer imported.
- `src/scene/scene-3d-plan.ts` and `src/scene/scene-3d-pass.ts` are covered by
  tests but are not imported by the compiler. Keep them for Plan 12 instead of
  deleting them.

Current baseline from the Plan 09 verification:

- Root suite: 192 files, 2,761 tests.
- Lazy runtime probe: 47 checks in Chromium and 47 in Playwright WebKit.
- 3D coverage: 72 checks in both engines.
- CSS coverage: 131 Chromium and 129 WebKit.
- Container backdrop: 32 checks in both engines.
- Managed scene: 82 assertions in Chromium.
- Bundle values are report-only: raw ESM gzip 229,637 bytes, consumer metric
  223,229 bytes.

## Scope

Included:

- A repo-owned Playwright probe runner covering Chromium and WebKit for the
  existing verification scripts.
- A root `playwright` devDependency contract for browser binaries. Runtime
  dependencies stay empty and public package exports stay unchanged.
- Updating `verify-lazy-3d.mjs` to resolve Playwright from the repo instead of
  an environment path.
- Diagnosing and fixing, or honestly documenting, the WebKit managed-scene blur
  assertion and the Firefox headless launch failure.
- A checked-in real iPhone manual checklist with explicit unverified status
  until a device run happens.
- CI workflows for root checks, web checks against the local dist and browser
  probes.
- Lab fixtures for Plan 08 and Plan 09 cases plus a lazy runtime status view.
- Safe cleanup of `web/components/showcase/animated-background.tsx` after a
  reference check.
- Docs and decision notes updates.

Excluded:

- New 3D geometry or optics changes beyond bugs proven by probes.
- Plane slicing, painted preserve-3d containers, containing-block expansion and
  3D glass panes. Those are Plans 11, 12 and 13.
- Deleting `src/scene/scene-3d-plan.ts` or `src/scene/scene-3d-pass.ts`.
- New bundle or performance thresholds, gates, publish, deploy, version bump,
  commit or push.

## Constraints

- Keep zero runtime dependencies and React peer dependencies at `>=18`.
- Keep public exports, fallback classes, DOM ownership and `data-liquid-glass-*`
  attributes unchanged.
- Playwright is a development-only dependency. Do not add it to the published
  package runtime.
- Browser probes use fixed viewport, fixed DPR and solid colors where pixels
  are asserted. Close every browser context, page and agent-browser session.
- Never write the comparison library name, URL or attribute names in any file.
- Never commit `web/public/__review__/`, screenshots or raw probe output.
- Do not commit, push, publish, deploy, version bump or run npm publish until
  the user orders it.
- Shared files stay with one integrator per wave. Probes and scripts can run in
  parallel when their write scopes are disjoint.

## Alternatives

- **Chosen: add a root `playwright` devDependency and a repo-owned matrix
  runner.** One dependency covers Chromium, WebKit and Firefox launch paths,
  removes the environment path requirement and makes CI deterministic. This
  changes development tooling only.
- **Rejected: keep the temporary playwright-core path and env variable.**
  It cannot be rerun by a reviewer or CI without local knowledge.
- **Rejected: only add Chromium CI and leave WebKit manual.** It keeps the
  engine with the most rendering differences outside required checks.
- **Rejected: mark the WebKit managed-scene assertion as skipped.** That hides
  a real engine difference instead of proving whether the engine or the probe
  is wrong.

## Program order

| Plan | Work | Depends on |
| --- | --- | --- |
| 10 | Verification matrix, browser runners, CI and low-risk cleanup | none |
| 11 | Remaining 3D containing-block and preserve-3d boundaries | 10 |
| 12 | Preserve-3d plane slicing | 10, 11 |
| 13 | 3D projected glass pane proof gate | 10, 12 |

Planned follow-up plans:

| Plan | Work | Depends on |
| --- | --- | --- |
| 14 | Firefox CSS coverage parity and scheduled Firefox matrix | 10 |
| 15 | Shared standalone media-optics renderer for fewer WebGL contexts on WebKit | 10 |
| 16 | Standalone `LiquidGlass` eager bundle reduction beyond Plan 09 | 10 |
| 17 | Extended container snapshot CSS coverage | 10 |
| 18 | Release `0.7.0` readiness, hosted CI proof, reference probe, real-device checklist and publish/deploy gates | 10-17 |

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: baseline, inventory and proof gaps](phase-0-baseline-inventory.md) | decisions note, inventory script/output outside repo, no source edits | @research, @comprehensive-script | none |
| 1 | [Phase 1: repo-owned Playwright probe runner](phase-1-playwright-probe-runner.md) | root `package.json` devDependency, new shared runner script, `verify-lazy-3d.mjs`, docs for browser install | @comprehensive-script, @typescript | 0 |
| 2 | [Phase 2: WebKit and Firefox gap closure, device checklist](phase-2-browser-gaps-and-device-checklist.md) | WebKit/Firefox probe fixes or decisions, device checklist doc, targeted source fixes if a real engine bug is proven | @debugging, @research, @javascript | 1 |
| 3 | [Phase 3: CI workflows](phase-3-ci-workflows.md) | new `.github/workflows/*.yml`, CI notes in setup docs | @comprehensive-script, @codereview | 1, 2 |
| 4 | [Phase 4: lab fixtures and safe cleanup](phase-4-lab-fixtures-cleanup.md) | `web/app/lab/*`, `web/components/showcase/animated-background.tsx`, fixture tests | @frontend-nextjs, @documentation, @codereview | 1 |
| 5 | [Phase 5: verification matrix and docs](phase-5-verification-docs.md) | decision notes, `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/*` | @documentation, @comprehensive-script, @codereview | 0-4 |

## Definition of done

1. A reviewer can run Chromium and WebKit probes from the repo without temp
   scripts or environment paths. Every existing probe keeps its current check
   count or has a documented and reviewed change.
2. WebKit managed-scene behavior is either fixed or recorded with a precise
   root-cause decision. Firefox either launches in a documented environment or
   keeps the exact launch error and remains labeled unverified.
3. A checked-in real iPhone checklist exists and explicitly records what has
   not been verified without hardware.
4. CI runs root checks and web lint/build against the local dist. An optional
   browser workflow runs the Playwright matrix with Chromium and WebKit.
5. `/lab` shows Plan 08 and Plan 09 fixtures with deterministic states. Truly
   unused dead code is removed and reserved Plan 12 modules stay.
6. Docs and decision notes are current. No threshold, gate, publish, deploy,
   version bump, commit or push occurs without explicit user order.

## Applicable skills

- `poteto-mode` and its principles for the full implementation pass.
- **Foundational Thinking** for the runner, CI job and fixture boundaries.
- **Build the Lever** for the repo-owned browser matrix and CI workflows.
- **Sequence Verifiable Units** for the wave order above.
- **Prove It Works** for browser evidence and device checklist honesty.
- **Laziness Protocol** for safe cleanup and avoiding duplicate runners.
- `/deslop` over the diff before any later commit order; `unslop` for prose.
