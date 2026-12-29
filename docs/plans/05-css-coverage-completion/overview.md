# CSS coverage completion plan

Date: 2026-12-29
Status: implemented locally. Chromium and Playwright WebKit verified; Firefox unverified. No release, commit, push or deploy has been made under this plan.

## Context

Plans 03 and 04 landed the generic container snapshot and the first CSS coverage
restoration. The remaining fallback boundaries are recorded in
`docs/plans/04-css-coverage/decisions.md` and the current compiler checks in
`src/scene/dom-scene.ts`. Practical gaps include multi-layer masks, advanced
clip paths, border images and non-solid borders, list markers, text decoration
combinations, pseudo-element generated content, leaf element filter chains,
general leaf 2D transforms, container overflow paint bounds, group blend and
backdrop chains, open Shadow DOM traversal and negative or escaping stacking
order.

The working tree contains uncommitted plan 03 and plan 04 changes. Treat that
state as the baseline. Do not reset, discard, commit, push, publish or deploy
without explicit user order.

## Scope

Included:

- Multi-layer gradient masks with mask size, position, repeat, alpha or
  luminance mode and composite operations, plus advanced `clip-path` shapes
  including bounded `path()`, `rect()`/`xywh()`, `calc()` lengths and per-corner
  `inset(... round ...)` radii.
- Border images for simple slices, non-solid border styles, unequal rounded
  border widths, simple static list markers, text decoration combinations and
  pseudo-element generated text and image backgrounds.
- Leaf element color filter chains, bounded parser improvements for background
  position and repeat and gradient stops, and media `object-fit` and
  `object-position` coverage.
- Bounded container overflow paint bounds and region-aware snapshot rendering
  within the existing pixel and node budgets.
- General 2D transforms and transform-origin for proven leaves and
  pseudo-elements through bounded sprite rasterization. Bounded group transforms
  remain a follow-up when the leaf proof is stable.
- Prototype-gated coverage for `mix-blend-mode`, extended `backdrop-filter`
  chains and group color filter chains through an isolated offscreen target or
  shader path.
- Open Shadow DOM traversal within node and pixel budgets, and proven paint order
  for negative and escaping stacking contexts within bounded groups.
- Coverage fixture cases, unit and integration tests, browser pixel probes,
  decision records and updated shipped documentation.

Excluded:

- Cross-origin iframe, object and embed content.
- Active text editing, caret, selection, IME composition, password values and
  native control UI.
- Closed Shadow DOM.
- 3D perspective, preserve-3d, external SVG filters, browser-owned scrollbars,
  native form widgets and full CSS specification conformance.
- DOM mirroring, foreignObject full-page capture, html2canvas-style capture and
  new runtime dependencies.
- Bundle-size or performance thresholds. Measurements are report-only. Bundle
  deltas and browser workload results stay informational.
- Committing, pushing, publishing or deploying before explicit user order.

## Constraints

- React and React DOM stay peer dependencies at `>=18`. Runtime dependencies
  stay empty. Public exports and fallback classes stay stable.
- No file or code may mention the comparison library by name, URL or attribute
  names. Refer to it only as `the comparison library`.
- Never commit `web/public/__review__/` or screenshots. Browser artifacts stay in
  the session temp directory. Close every agent-browser session after use.
- Preserve the fallback order for generic containers: compiled snapshot, CSS
  background painter, CSS frost and rim. Preserve the scene compiler issue and
  native fallback contract. Never keep a partial snapshot after a compiler issue.
- Preserve the existing snapshot limits unless a phase proves a bounded region
  or tiling plan: 2048 CSS px per side, 1,500,000 CSS px area and 600 nodes,
  including the root.
- One phase per wave may edit shared files such as `src/scene/dom-scene.ts`,
  `src/scene/paint-box.ts`, `src/scene/renderer.ts` and
  `web/scripts/verify-css-coverage.mjs`. Parallel helper phases run in separate
  worktrees and merge through one integrator.
- Headless browser evidence does not prove real iPhone thermal behavior.
- Firefox runtime is verified when a launchable browser is available. Otherwise
  record the exact launch failure and mark it unverified.
- Report-only bundle and performance commands must stay report-only. Do not
  reintroduce thresholds or gates.

## Alternatives

- **Chosen: pure helper modules first, bounded compiler integration second, then
  renderer work.** Helpers own parsers and local rasterization and can run in
  parallel worktrees. Shared compiler integration serializes through one owner.
  This keeps fallback proof local and lets each phase ship independently.
- **Rejected: rewrite the scene compiler around DOM mirroring or foreignObject
  capture.** Duplicate IDs, form state, accessibility exposure, scroll and
  animation synchronization, cross-origin media and browser serialization make
  it unsafe. It was rejected in plans 03 and 04 and remains rejected.
- **Rejected: extend the renderer with transform matrices and blend passes
  before leaf proofs exist.** Renderer clip, stacking and backdrop isolation
  would change before pixel tests define the contract. This plan starts with
  bounded leaf sprites and only extends the renderer after the phase 9
  prototype decision.
- **Rejected: full CSS conformance or new runtime dependencies.** The browser
  owns layout, text shaping, native controls, cross-origin documents and 3D
  projection. The plan adds proven rasterizable subsets and records the native
  boundary honestly.

### Design gates

- **Masks and clipping:** prefer the existing single-bitmap mask pipeline and
  composite layers in canvas space. Per-layer renderer masks add draw calls and
  clip complexity without improving proven output.
- **Leaf transforms:** prototype bounded sprite rasterization first. Extending
  scene items with a 2D matrix and shader clip intersection is a later
  alternative if sprite sharpness or paint bounds fail.
- **Blend, backdrop and group filters:** compare an isolated Canvas 2D
  `globalCompositeOperation` target with a WebGL shader path in phase 9. Record
  keep or reject before wiring the renderer. WebKit Canvas filter capability
  still needs a pixel probe because the property can be accepted without
  changing pixels.
- **Structural DOM:** open Shadow DOM traversal and stacking order are
  implemented only where composed-tree geometry and paint order can be proven.
  Ambiguous custom elements, closed roots and unproven stacking contexts keep
  native fallback.

## Applicable skills

- **poteto-mode** for principles, decisions, verification and reply style.
- **how** over the scene compiler, paint helpers, renderer and container
  snapshot before changing them.
- **test-driven-development** for parsers, paint plans, fallback decisions and
  geometry tests.
- **systematic-debugging** and **verification-before-completion** when pixel
  probes or browser results disagree.
- **typescript-best-practices** for scene types and parser result unions.
- **control-ui** or the repository agent-browser workflow for browser-visible
  phases. Close every session.
- **frontend-design** for lab fixture additions and visible controls.
- **show-me-your-work** for phase decision records and coverage matrix notes.
- **unslop** for prose and **deslop** over each diff before any ordered commit.
- **requesting-code-review** and **babysit** after any PR the user requests.

## Work distribution

Shared write targets are `src/scene/dom-scene.ts`, `src/scene/subtree-mask.ts`,
`src/scene/backdrop-mask.ts`, `src/scene/paint-box.ts`,
`src/scene/paint-pseudo.ts`, `src/scene/text-effects.ts`,
`src/scene/filtered-group-plan.ts`, `src/scene/renderer.ts`,
`src/container-snapshot.ts`, `web/app/lab/page.tsx`,
`web/scripts/verify-css-coverage.mjs`, `AGENT-GUIDE.md`, `README.md` and
`docs/knowledge/*`. Only one phase per wave may edit a shared file. Helper modules
and their unit tests may run in parallel worktrees and merge through one
integrator in phase order.

| Wave | Phase | Suggested owner | Main write scope | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: Fixture and baseline](phase-0-fixture-baseline.md) | @comprehensive-script, @frontend-nextjs | lab coverage cases, coverage script scaffold, baseline record | none |
| 1 | [Phase 1: Mask layers and advanced clip paths](phase-1-masks-clipping.md) | @javascript, @typescript | `src/scene/mask-layers.ts`, `src/scene/clip-shapes.ts`, unit tests | 0 |
| 1 | [Phase 2: Border images, border styles and list markers](phase-2-borders-markers.md) | @javascript, @typescript | `src/scene/border-image.ts`, `src/scene/paint-box.ts`, `src/scene/list-markers.ts`, unit tests | 0 |
| 1 | [Phase 3: Text decorations and pseudo-element content](phase-3-text-pseudo.md) | @javascript | `src/scene/text-effects.ts`, `src/scene/paint-pseudo.ts`, unit tests | 0 |
| 1 | [Phase 4: Leaf element filters](phase-4-leaf-filters.md) | @javascript, @typescript | `src/scene/image-filter.ts`, `src/scene/element-filter.ts`, unit tests | 0 |
| 1 | [Phase 5: Transform core and leaf painter](phase-5-transform-leaf.md) | @frontend-architect-nextjs, @javascript, @typescript | `src/scene/transform2d.ts`, `src/scene/paint-transform.ts`, unit tests, transform decision note | 0 |
| 2 | [Phase 6: Compiler integration for masks, clipping and borders](phase-6-compiler-mask-borders.md) | @typescript, @javascript | `src/scene/dom-scene.ts`, `src/scene/subtree-mask.ts`, `src/scene/backdrop-mask.ts`, compiler and browser tests | 0, 1, 2 |
| 2 | [Phase 7: Container overflow bounds and region snapshots](phase-7-container-overflow.md) | @javascript, @frontend-architect-nextjs | `src/container-bounds.ts`, `src/container-snapshot.ts`, container tests and browser script | 0 |
| 3 | [Phase 8: Compiler integration for text, filters and leaf transforms](phase-8-compiler-text-filters-transform.md) | @javascript, @typescript | `src/scene/dom-scene.ts`, `src/scene/paint-box.ts`, compiler and browser tests | 3, 4, 5, 6 |
| 3 | [Phase 9: Blend, backdrop and group filter plans](phase-9-blend-backdrop-groups.md) | @frontend-architect-nextjs, @javascript | `src/scene/mix-blend-plan.ts`, `src/scene/backdrop-filter.ts`, prototype decision note | 0, 4 |
| 4 | [Phase 10: Renderer integration for blend and filter chains](phase-10-renderer-blend-filters.md) | @frontend-architect-nextjs, @javascript | `src/scene/filtered-group-plan.ts`, `src/scene/renderer.ts`, `src/scene/dom-scene.ts`, tests | 8, 9 |
| 5 | [Phase 11: Open Shadow DOM and proven stacking order](phase-11-shadow-stacking.md) | @frontend-architect-nextjs, @javascript, @typescript | `src/scene/shadow-tree.ts`, `src/scene/stacking-order.ts`, `src/scene/dom-scene.ts`, tests | 8 |
| 6 | [Phase 12: Documentation and browser matrix](phase-12-docs-verification.md) | @documentation, @comprehensive-script, @codereview | guide, README, knowledge docs, coverage matrix, final browser and static checks | all phases |

Blocking first step: phase 0 owns the shared lab fixture and coverage script
contract. Helper phases start only after its fixture ids and probe structure
land. Phase 1 and phase 2 share no files. Phase 9 runs its prototype in a
throwaway worktree before any renderer edit. Shared-file integration waves
serialize through one owner.

Smallest safe decomposition: phases 1 through 5 are independent pure helpers.
Phase 6 through 8 are serialized compiler integration units because they edit
`src/scene/dom-scene.ts`. Phases 7 and 9 can run alongside those integration
waves because their files are disjoint. Phase 10 waits for the phase 9 decision.
Phase 11 waits for stable compile output from phase 8.

## Implementation guidance

- Read the affected modules and its `how` explanation before editing. Name data
  shapes before writing paint code.
- Keep unsupported syntax conservative. Never add a partial paint path that
  silently drops a mask layer, border edge, transform component or decoration.
- Reuse existing paint helpers and renderer primitives. Do not create a second
  scene traversal or a parallel renderer.
- Bound every allocation with the existing 4096 side and 2,000,000 pixel limits,
  plus the container snapshot budgets where applicable. Check bounds before
  allocating canvases.
- Keep browser verification on the real lab surface and save artifacts outside
  the repository. Record engine, viewport, build id, pixel probes and console
  errors.
- Write one decision record per phase under
  `docs/plans/05-css-coverage-completion/decisions/` before calling the phase
  complete.
- Update coverage cases with positive and negative fixture tests for every new
  CSS feature. Add regression pixel checks for existing text, image, SVG,
  shadow, border, opacity, static canvas and container snapshot cases.
- Do not change public exports, peer dependencies, zero runtime dependencies or
  fallback class names unless a phase records a compatible extension.
- Do not commit, push, publish, deploy or bump the package version unless the
  user orders it.

## Phases

- [Phase 0: Fixture and baseline](phase-0-fixture-baseline.md)
- [Phase 1: Mask layers and advanced clip paths](phase-1-masks-clipping.md)
- [Phase 2: Border images, border styles and list markers](phase-2-borders-markers.md)
- [Phase 3: Text decorations and pseudo-element content](phase-3-text-pseudo.md)
- [Phase 4: Leaf element filters](phase-4-leaf-filters.md)
- [Phase 5: Transform core and leaf painter](phase-5-transform-leaf.md)
- [Phase 6: Compiler integration for masks, clipping and borders](phase-6-compiler-mask-borders.md)
- [Phase 7: Container overflow bounds and region snapshots](phase-7-container-overflow.md)
- [Phase 8: Compiler integration for text, filters and leaf transforms](phase-8-compiler-text-filters-transform.md)
- [Phase 9: Blend, backdrop and group filter plans](phase-9-blend-backdrop-groups.md)
- [Phase 10: Renderer integration for blend and filter chains](phase-10-renderer-blend-filters.md)
- [Phase 11: Open Shadow DOM and proven stacking order](phase-11-shadow-stacking.md)
- [Phase 12: Documentation and browser matrix](phase-12-docs-verification.md)

## Verification

Project commands and browser rules live in [testing.md](testing.md). Every phase
must pass `npm run typecheck`, `npm run lint`, targeted Vitest files and the full
`npm test`. Browser-visible phases use the real lab fixture and save evidence
outside the repository. Bundle and performance measurements are recorded as
information only. Every phase records decisions and measurements under
`docs/plans/05-css-coverage-completion/decisions/`.
