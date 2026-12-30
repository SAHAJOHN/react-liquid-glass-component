# Group compositing and win plan

Date: 2026-12-29
Status: planned; implementation awaits explicit user order

## Context

Release `0.6.0` now covers most static scene and marked container CSS cases and is
published on npm. The remaining practical gap against the comparison library is
group-level compositing. Modern cards, hero overlays and controls often combine
child elements under one group color filter, one `mix-blend-mode`, or one 2D transform.
Today those cases still fall back to native HTML or the CSS background painter because
the scene compiler and renderer prove only leaf filters, leaf transforms, and direct
stacking order.

The comparison library remains the product reference. This plan does not add its
name, URL or attribute names to any file. Refer to it only as `the comparison library`.

The published `0.6.0` baseline records 170 test files and 2123 tests, 92 Chromium CSS
coverage checks, 90 WebKit checks, consumer core gzip 187,037 bytes against the
`0.5.0` baseline, and raw dist ESM gzip 189,467 bytes. Bundle and performance numbers
stay report-only. This plan records them for comparison and does not add thresholds.

## Scope

Included:

- A pure group compositing planner that proves isolation, stacking, shadow boundaries,
  bounds and budgets before the compiler emits a composite group.
- Group color filter chains on bounded elements with children, including color-only
  chains and a bounded blur plus color chain. Ordering outside the proven grammar
  stays fallback.
- `mix-blend-mode` for all sixteen CSS modes on proven isolated leaf or bounded group
  targets through a destination snapshot blend shader.
- Group 2D transforms and transform-origin for bounded element subtrees, using a
  matrix-aware offscreen group and shader sampling, with clip and mask intersection.
- Lazy loading for container capture and the scene compiler/renderer so the consumer
  core entry stays lean while public exports and fast paths remain unchanged.
- Coverage fixtures, Chromium and Playwright WebKit pixel probes, bundle and workload
  measurements recorded as report-only information, real-device Safari/iPhone
  checklist results, and updated shipped documentation.

Excluded:

- 3D perspective, preserve-3d and projective transforms.
- Closed Shadow DOM, URL masks, complex masks, border-image `round`/`space`, custom
  list markers and counters, rich inline text, and unsupported decorations.
- Active editing controls, caret, selection, IME, password fields and native widgets.
- Cross-origin iframe, object and embed content.
- Live media `object-fit: none`/`scale-down` and length `object-position` gaps.
- Broad component suite expansion. The win strategy is engine depth, low bundle cost,
  device proof and demo clarity, not matching a component count.
- A new runtime dependency, public export change, bundle-size threshold or performance
  gate. Measurements are report-only.
- Commit, push, publish, deploy or version bump without explicit user order.

## Constraints

- React and React DOM stay peer dependencies at `>=18`. Runtime dependencies stay empty.
- Existing public exports, fallback classes, DOM ownership and accessibility stay
  unchanged. Never keep a partial snapshot or partial group paint after a proof fails.
- Preserve the scene compiler issue contract and the standalone container fallback
  order: compiled snapshot, CSS background painter, CSS frost and rim.
- Group effects are proven only when every descendant is paintable, no glass pane or
  unsupported media or protected control sits inside the group, bounds fit the existing
  4096 side and 2,000,000 pixel limits, and the shared nested-target budget stays within
  2,000,000 pixels.
- Blending and group filters use unpremultiplied color math where CSS requires it.
  WebGL 1 constructs stay compatible with the existing renderer.
- Lazy loading must keep initial render and SSR behavior safe, cancel or dispose stale
  imports, and keep the CSS background fast path synchronous.
- One phase per wave may edit shared files such as `src/scene/dom-scene.ts`,
  `src/scene/renderer.ts`, `src/scene/types.ts` and `web/scripts/verify-css-coverage.mjs`.
  Parallel helper phases run in separate worktrees and merge through one integrator.
- Browser evidence uses Chromium and Playwright WebKit. Firefox is attempted when
  launchable and marked unverified with the exact error otherwise. Headless evidence
  never proves real iPhone thermal behavior.
- No file or code may mention the comparison library by name, URL or attribute names.
  Never commit `web/public/__review__/` or screenshots. Close every agent-browser session.

## Alternatives

- **Chosen for group filters: extend the existing offscreen filtered group with a
  color pass.** The existing target, blur pass, opacity, clip and pixel budget already
  paint ordered children. Reusing the target avoids a second group model. A separate
  compositing renderer was rejected as redundant and risky for existing blur groups.
- **Chosen for blend modes: destination snapshot plus fullscreen shader.** Copy the
  parent framebuffer region into a bound texture, then sample group and destination in
  one shader. A fixed-function WebGL blend was rejected because non-separable modes
  (`hue`, `saturation`, `color`, `luminosity`) and alpha-correct CSS blending need both
  pixels. A Canvas 2D target was rejected for groups because WebKit Canvas filter and
  blend behavior is not reliably pixel-tested and would round-trip textures.
- **Chosen for group transforms: matrix-aware offscreen group sampling after a
  prototype gate.** Prefer a transformed group quad with inverse sampling so output is
  sharp at frame raster scale, with clip and mask intersection in shader space. A baked
  group sprite remains the fallback prototype if shader clipping cannot be proven
  within budget. 3D projection stays out of scope.
- **Chosen for bundle: lazy dynamic imports inside browser-only effects.** Keep the
  public root entry and semantic exports stable, defer the heavy container snapshot and
  scene compiler/renderer modules until a browser needs them. A new required subpath
  export or a duplicate entry was rejected because it fragments the consumer API.

### Design gates

- Phase 1 records the isolation proof contract before any group paint wiring.
- Phase 4 prototypes destination snapshot blending and records WebKit capability
  evidence before the renderer integration phase.
- Phase 6 prototypes matrix group sampling against bounded sprites and records the keep
  or reject decision before the compiler integration phase.
- Phase 8 and phase 9 each measure consumer core gzip and browser workload against
  `0.6.0`. No threshold decides acceptance; the goal is measurable reduction without
  changing behavior.
- Phase 10 records real iPhone Safari and Firefox status honestly. Missing hardware
  stays unverified, not silently claimed.

## Applicable skills

- **poteto-mode** for principles, decisions, verification and reply style.
- **how** over the scene compiler, filtered group plan, renderer, backdrop pass and
  media optics before changing them.
- **test-driven-development** for planners, shader passes, compiler integration and
  fallback decisions.
- **systematic-debugging** and **verification-before-completion** when pixel probes or
  engine behavior disagree.
- **typescript-best-practices** for scene types and discriminated plan unions.
- **control-ui** or the repository agent-browser workflow for browser-visible phases.
  Close every session.
- **show-me-your-work** for phase decision records and measurement notes.
- **unslop** for prose and **deslop** over each diff before any ordered commit.
- **requesting-code-review** and **babysit** after any PR the user requests.

## Work distribution

Shared write targets are `src/scene/dom-scene.ts`, `src/scene/renderer.ts`,
`src/scene/types.ts`, `src/scene/filtered-group-plan.ts`, `src/media-optics.ts`,
`src/LiquidGlass.tsx`, `src/LiquidGlassScene.tsx`, `src/scene/use-scene.ts`,
`tsup.config.ts`, `web/app/lab/page.tsx`, `web/scripts/verify-css-coverage.mjs`,
`AGENT-GUIDE.md`, `README.md` and `docs/knowledge/*`. Only one phase per wave may edit a
shared file. Helper modules and their unit tests may run in parallel worktrees and merge
through one integrator in phase order.

| Wave | Phase | Suggested owner | Main write scope | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: Fixture, baseline and verification contract](phase-0-fixture-baseline.md) | @comprehensive-script, @frontend-nextjs | lab fixtures, coverage script baseline probes, baseline decision note | none |
| 1 | [Phase 1: Group compositing plan core and isolation proof](phase-1-plan-core.md) | @typescript, @javascript | `src/scene/group-compositing.ts`, unit tests, decision note | 0 |
| 1 | [Phase 2: Group filter pass and filtered-group data shape](phase-2-group-filter-pass.md) | @javascript | `src/scene/group-filter-pass.ts`, `src/scene/filtered-group-plan.ts`, `src/scene/types.ts`, unit tests | 0 |
| 1 | [Phase 4: Destination snapshot blend pass](phase-4-blend-pass.md) | @javascript, @frontend-architect-nextjs | `src/scene/group-blend-pass.ts`, unit tests, blend decision note | 0 |
| 1 | [Phase 6: Group transform core and prototype decision](phase-6-group-transform-core.md) | @frontend-architect-nextjs, @typescript, @javascript | `src/scene/group-transform.ts`, unit tests, transform decision note | 0 |
| 1 | [Phase 8: Lazy container snapshot loading](phase-8-lazy-container.md) | @typescript, @javascript | `src/media-optics.ts`, `src/LiquidGlass.tsx`, `tsup.config.ts`, tests, bundle note | 0 |
| 1 | [Phase 9: Lazy scene runtime loading](phase-9-lazy-scene.md) | @javascript, @typescript | `src/LiquidGlassScene.tsx`, `src/scene/use-scene.ts`, tests, bundle note | 0, 8 if tsup changes |
| 2 | [Phase 3: Group filter compiler and renderer integration](phase-3-group-filter-integration.md) | @javascript, @typescript | `src/scene/renderer.ts`, `src/scene/dom-scene.ts`, compiler tests, coverage probes | 1, 2 |
| 3 | [Phase 5: Mix-blend compiler and renderer integration](phase-5-blend-integration.md) | @javascript, @typescript | `src/scene/renderer.ts`, `src/scene/dom-scene.ts`, compiler tests, coverage probes | 1, 4 |
| 4 | [Phase 7: Group transform compiler and renderer integration](phase-7-group-transform-integration.md) | @javascript, @typescript | `src/scene/types.ts`, `src/scene/renderer.ts`, `src/scene/dom-scene.ts`, compiler tests, coverage probes | 1, 6 |
| 5 | [Phase 10: Device proof, docs and release readiness](phase-10-device-docs-release.md) | @documentation, @comprehensive-script, @codereview | guide, README, knowledge docs, final matrix, decision summary | 0, 3, 5, 7, 8, 9 |

Blocking first step: phase 0 owns the shared fixture ids and coverage probes. Helper
phases start after phase 0 lands their fixture contract. Phases 3, 5 and 7 serialize
through one integrator because all edit `src/scene/dom-scene.ts` and
`src/scene/renderer.ts`. Phases 8 and 9 edit disjoint files and can run in wave 1; phase
9 waits for phase 8 only if a shared `tsup.config.ts` change is required. Phase 10 runs
after every feature and bundle phase.

Smallest safe decomposition: phases 1, 2, 4 and 6 are independent pure helper modules.
Phases 3, 5 and 7 are serialized integration units. Phase 8 and phase 9 are independent
lazy-load units. No phase moves unrelated renderer behavior.

## Implementation guidance

- Read the affected modules and their `how` explanations before editing. Name data
  shapes before writing paint or renderer code.
- Keep unsupported forms conservative. Never emit a group item unless isolation, bounds,
  child paint and fallback checks all hold. Never leave partial pixels after a failure.
- Reuse the existing filtered-group target, backdrop pass, mix-blend plan, stacking
  helpers and nested pixel budget. Do not add a parallel renderer or a second scene
  traversal.
- Keep WebGL 1 compatibility, existing shader compaction and `use client` outputs.
- Record one decision note per phase under
  `docs/plans/06-group-compositing/decisions/` before calling the phase complete.
- Add positive, negative and regression pixel probes for every new CSS form in Chromium
  and Playwright WebKit. Record engine, viewport, build id, pixel tolerance and console
  errors. Save artifacts outside the repository and close every agent-browser session.
- Record bundle delta and browser workload against `0.6.0` as report-only information.
  Never add or restore a gate threshold.
- Keep the real iPhone Safari checklist and Firefox launch status explicit in phase 10.
  Missing hardware or a failed launch is unverified, never a pass.
- Do not commit, push, publish, deploy or bump the version unless the user orders it.

## Definition of done

1. Group filter chains, `mix-blend-mode` and bounded group transforms paint through
   proven group compositing paths in both engines, with explicit native fallback for
   unsupported forms and isolation failures.
2. Every feature has positive, negative and regression pixel checks in Chromium and
   Playwright WebKit, plus unit and compiler integration tests.
3. Consumer core gzip and browser workload measurements against `0.6.0` are recorded as
   report-only information, with a measurable lazy-loading reduction where possible.
4. `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/*` and the plan decision summary match
   the implemented coverage, fallback boundaries, browser matrix and device status.
5. Full root and web checks pass. No commit, push, publish, deploy or version bump happens
   without explicit user order. `web/public/__review__/` stays uncommitted.

## Phases

- [Phase 0: Fixture, baseline and verification contract](phase-0-fixture-baseline.md)
- [Phase 1: Group compositing plan core and isolation proof](phase-1-plan-core.md)
- [Phase 2: Group filter pass and filtered-group data shape](phase-2-group-filter-pass.md)
- [Phase 3: Group filter compiler and renderer integration](phase-3-group-filter-integration.md)
- [Phase 4: Destination snapshot blend pass](phase-4-blend-pass.md)
- [Phase 5: Mix-blend compiler and renderer integration](phase-5-blend-integration.md)
- [Phase 6: Group transform core and prototype decision](phase-6-group-transform-core.md)
- [Phase 7: Group transform compiler and renderer integration](phase-7-group-transform-integration.md)
- [Phase 8: Lazy container snapshot loading](phase-8-lazy-container.md)
- [Phase 9: Lazy scene runtime loading](phase-9-lazy-scene.md)
- [Phase 10: Device proof, docs and release readiness](phase-10-device-docs-release.md)

## Verification

Project commands and browser rules live in [testing.md](testing.md). Every phase must
pass `npm run typecheck`, `npm run lint`, targeted Vitest files and the full `npm test`.
Browser-visible phases use the real lab fixture and save evidence outside the repository.
Bundle and performance measurements are recorded as information only. Every phase
records decisions and measurements under
`docs/plans/06-group-compositing/decisions/`.
