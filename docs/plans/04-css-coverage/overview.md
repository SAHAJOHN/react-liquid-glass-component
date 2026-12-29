# Maximum CSS coverage plan

Date: 2026-12-29
Status: partially implemented locally on 2026-12-29; bundle/perf thresholds removed by user order

## Context

The local generic container work and `LiquidGlassScene` both depend on the proven scene compiler
in `src/scene/dom-scene.ts`. Supported DOM is painted into scene items and then composed by
`src/scene/renderer.ts`. Content outside the compiler contract reports issues and keeps the
native HTML fallback or falls back to the standalone CSS background painter and CSS frost.

The compiler currently supports common text, images, inline SVG, video, canvas, backgrounds,
borders, shadows, pseudo-elements, clipping, opacity groups, bounded filters and normal layout.
It rejects or narrows many common CSS cases: conic and repeating gradients, multiple text
effects, border images, list markers, most clip-path and mask expressions, general 2D transforms,
full CSS filter chains, blend modes, open Shadow DOM, escaping stacking order and overflow outside
the container box.

This plan maximizes practical CSS and DOM coverage for managed scenes and marked generic
containers without adding runtime dependencies, changing the DOM, or weakening fallback safety.
Every added feature is a proven paint path with positive pixel tests and explicit fallback tests.
Features that cannot be proven safely or cannot fit the bundle and performance budgets are
recorded as excluded instead of shipped partially.

## Scope

Included:

- Backgrounds and gradients: conic, repeating linear, repeating radial, repeating conic and
  layered backgrounds with supported size, position and repeat.
- Text effects: combined text shadow, stroke and gradient on proven leaves, multiple bounded
  shadows, practical text decorations and simple text outlines where deterministic.
- Borders and markers: bounded border image plans, simple outlines and static list markers for
  supported text.
- Clipping and masks: basic `clip-path` shapes, CSS `clip: rect(...)`, simple gradient mask layers
  and bounded mask composition.
- 2D transforms: rotation, scaling, skew, matrix and transform-origin for proven leaves,
  pseudo-elements and bounded groups; individual `rotate`, `scale` and supported `translate`.
- Filters and blending: bounded CSS filter functions on images and groups, proven backdrop-filter
  chains and safe blend-mode compositing where an exact Canvas or WebGL operation exists.
- Structural DOM coverage: open Shadow DOM traversal, painted bounds beyond a marked container
  box when proven, pseudo-element generated content and more proven stacking-order cases.
- One reusable CSS coverage fixture and verification lever, browser evidence, bundle and
  performance measurements, and updated shipped documentation.

Excluded:

- Cross-origin iframe, object and embed content. The browser does not expose it to the parent
  document and it remains native.
- Active text editing, caret, selection, IME composition, password values and native control UI.
  These stay native for correctness and accessibility even if visually capturable.
- Closed Shadow DOM. Its contents are intentionally inaccessible.
- 3D perspective. A separate architecture decision may be needed; this plan targets proven 2D
  affine transforms.
- Full CSS specification conformance, external SVG filters, browser-owned scrollbars and native
  form widgets.
- Replacing the scene compiler with DOM mirroring, full-page capture or a runtime dependency.
- Bundle-size or performance thresholds. The user removed those criteria on 2026-12-29;
  measurements are recorded as information. General transforms, non-image filters and
  structural DOM items remain deferred engineering work.
- Committing, pushing, publishing or deploying before explicit user order.

## Coverage targets and risk

| Category | Current gap | Phase | Risk |
| --- | --- | ---: | --- |
| Gradients and layered backgrounds | Conic, repeating and richer layer syntax | 1 | Low |
| Text effects, borders and markers | Combined effects, border images, list markers | 2 | Medium |
| Clipping and masks | Basic clip-path, legacy clip and simple masks | 3 | Medium to high |
| 2D transforms | Rotate, scale, skew, matrix and transform-origin | 4, 5 | High |
| Filters and blend modes | Filter chains, backdrop chains and blend compositing | 6 | High |
| Structural DOM | Open Shadow DOM, overflow bounds, pseudo content, stacking | 7 | High |
| Browser and bundle proof | Full matrix, bundle and performance budgets | 8 | Gate |

Riskier phases start with a prototype and a recorded keep or reject decision. The sequence moves
from independent paint helpers to geometry and renderer changes, then to structural traversal so
each step keeps a passing fallback contract.

## Constraints

- React and React DOM stay peer dependencies at `>=18`. Runtime dependencies stay empty.
- Existing public exports and fallback classes stay stable. New behavior must be documented in
  `AGENT-GUIDE.md` and `docs/knowledge/*`.
- No file or code may mention the comparison library by name, URL or attribute names. Refer to it
  only as `the comparison library`.
- Never commit `web/public/__review__/` or screenshots. Browser artifacts stay in the session temp
  directory.
- Close every agent-browser session after use.
- Headless measurements do not prove real iPhone thermal behavior.
- Preserve the fallback order for generic containers: compiled snapshot, CSS background painter,
  CSS frost and rim. Never keep a partial snapshot after a compiler issue.
- Preserve the scene compiler issue and fallback contract. Native fallback must remain visible
  and accessible.
- Bundle and performance measurements are recorded for comparison and engineering visibility.
  `scripts/perf-gate.mjs compare` is report-only and no longer enforces thresholds. The 2026-12-29
  user order removed bundle guard and performance gate criteria.
- One phase per wave may edit shared files. Use separate worktrees for parallel helper work and
  merge compiler integration in phase order.

## Alternatives

- **Chosen: extend proven compiler paint paths category by category.** Add bounded parsers,
  paint plans and renderer primitives while keeping the existing scene compiler and fallback
  machinery. Each feature is independently testable and can be stopped at a known coverage
  boundary.
- **Rejected: DOM mirroring or foreignObject capture for every CSS rule.** Duplicate IDs, form
  state, accessibility exposure, scroll and animation synchronization, cross-origin media, font
  loading and browser-specific serialization make this unsafe. It was rejected in the previous
  container decision and remains rejected.
- **Rejected: add html2canvas or a headless browser dependency.** Violates zero runtime
  dependencies, adds capture cost and cannot promise fidelity for live content, fonts, masks or
  cross-origin resources.
- **Rejected: keep CSS frost fallback only.** Safe but does not meet the coverage goal.
- **Rejected: promise full CSS specification coverage.** A browser engine owns layout, text
  shaping, native controls and cross-origin documents. The plan maximizes proven rasterizable
  content and records the native boundary honestly.

## Definition of done

1. Every category in scope has a documented supported subset, pixel/unit tests, browser evidence
   and explicit fallback behavior for unsupported syntax.
2. The coverage fixture exercises gradients, text effects, borders and markers, masks and
   clipping, 2D transforms, filters and blend modes, Shadow DOM and overflow cases.
3. New features paint identically enough in Chromium and Playwright WebKit at mobile and desktop
   viewports; Firefox is verified when launchable and otherwise marked unverified.
4. Unsupported CSS and DOM never produce a partial snapshot and keep the expected native or CSS
   fallback.
5. Root typecheck, lint, full tests, build, dist contract, web lint, webpack build and applicable
   browser scripts pass after every phase.
6. Consumer core bundle and browser performance deltas are recorded per phase as informational
   measurements.
7. `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/api.md`, `architecture.md`, `performance.md`,
   `setup.md` and `canvas-showcase.md` match the final coverage matrix.
8. No commit, push, publish, version bump or deploy occurs without explicit user order.

## Work distribution

Shared write targets are `src/scene/dom-scene.ts`, `src/scene/types.ts`,
`src/scene/renderer.ts`, `src/scene/paint-box.ts`, `src/scene/paint-content.ts`,
`src/scene/paint-pseudo.ts`, `src/scene/paint-shadow.ts`, `src/scene/text-effects.ts`,
`web/app/lab/page.tsx`, `web/scripts/verify-css-coverage.mjs`, `AGENT-GUIDE.md`, `README.md` and
`docs/knowledge/*`. Only one phase per wave may edit a shared file. Helper modules and their unit
tests may be developed in parallel worktrees and merged by one integrator.

| Wave | Phase | Suggested owner | Main write scope |
| --- | --- | --- | --- |
| 0 | [Phase 0: Coverage baseline and fixture matrix](phase-0-baseline.md) | @comprehensive-script, @frontend-nextjs | lab coverage cases, verification script, baseline and budget record |
| 1 | [Phase 1: Gradients and layered backgrounds](phase-1-gradients-backgrounds.md) | @javascript, @typescript | gradient/background parser and paint plans, tests |
| 1 | [Phase 2: Text effects, borders and markers](phase-2-text-borders-markers.md) | @javascript, @typescript | text effect stack, border image and marker plans, tests |
| 2 | [Phase 3: Clipping and masks](phase-3-clipping-masks.md) | @frontend-architect-nextjs, @javascript, @typescript | clip shape and mask plan decision, renderer and compiler integration |
| 3 | [Phase 4: Transform core and renderer](phase-4-transform-core.md) | @frontend-architect-nextjs, @javascript, @typescript | 2D transform types, renderer geometry and synthetic tests |
| 4 | [Phase 5: Transform compiler coverage](phase-5-transform-compiler.md) | @javascript, @typescript | leaf, image, icon, pseudo and stacking transform paths |
| 5 | [Phase 6: Filters, backdrop filters and blend modes](phase-6-filters-blend.md) | @frontend-architect-nextjs, @javascript | bounded filter chains, backdrop plans and blend plans |
| 6 | [Phase 7: Structural DOM coverage](phase-7-structural-dom.md) | @javascript, @typescript | open Shadow DOM, overflow bounds, pseudo content and stacking cases |
| 7 | [Phase 8: Browser proof, bundle and performance](phase-8-verification-budget.md) | @comprehensive-script, @frontend-architect-nextjs, @codereview | full browser matrix, bundle/packaging strategy and measurements |
| 8 | [Phase 9: Documentation and release readiness](phase-9-docs-release.md) | @documentation, @codereview | guide, README, knowledge docs and decision summary |

Phases 1 and 2 can start in parallel worktrees when their helper modules are disjoint. Their
compiler integration and `dom-scene.ts` issue changes merge in phase order through one owner.
Phases 3 through 7 stay ordered because they share the scene types, renderer and compiler seam.
Phase 8 starts only after the final feature phase so browser and bundle measurements use one
build. Phase 9 runs after phase 8.

## Applicable skills

- **how** over the scene compiler, scene item types, renderer shaders and canvas paint helpers
  before phases 3 through 7.
- **architect** for the mask representation, 2D transform representation and filter/blend plan
  before phase 3, phase 4 and phase 6.
- **interrogate** on mask/clip, transform and filter/blend designs before shipping those paths.
- **test-driven-development** for parsers, paint plans, fallback decisions and geometry tests.
- **systematic-debugging** and **verification-before-completion** when pixel tests or browser
  results disagree.
- **control-ui** or the repository agent-browser workflow for every browser-visible phase. Close
  every session.
- **typescript-best-practices** for scene types and parser result unions.
- **frontend-design** for the coverage lab fixture and visible controls.
- **show-me-your-work** for the decision trail and coverage matrix records.
- **unslop** for prose and **deslop** over each diff before commit.
- **requesting-code-review** and **babysit** after any PR.

## Phases

- [Phase 0: Coverage baseline and fixture matrix](phase-0-baseline.md)
- [Phase 1: Gradients and layered backgrounds](phase-1-gradients-backgrounds.md)
- [Phase 2: Text effects, borders and markers](phase-2-text-borders-markers.md)
- [Phase 3: Clipping and masks](phase-3-clipping-masks.md)
- [Phase 4: Transform core and renderer](phase-4-transform-core.md)
- [Phase 5: Transform compiler coverage](phase-5-transform-compiler.md)
- [Phase 6: Filters, backdrop filters and blend modes](phase-6-filters-blend.md)
- [Phase 7: Structural DOM coverage](phase-7-structural-dom.md)
- [Phase 8: Browser proof, bundle and performance](phase-8-verification-budget.md)
- [Phase 9: Documentation and release readiness](phase-9-docs-release.md)

## Verification

Project commands and browser rules live in [testing.md](testing.md). Every phase must pass
`npm run typecheck`, `npm run lint`, targeted Vitest files and the full `npm test`. Every feature
needs a positive paint test and an unsupported fallback test. Browser-visible phases capture
evidence outside the repository. Every phase records decisions and measurements under
`docs/plans/04-css-coverage/decisions/`.

## Implementation guidance

- Read the `how` explanation of the affected paint helper and scene item type before editing.
- Name parser and plan data shapes before writing paint code. Prefer pure parser functions and
  deterministic `{ status: 'ready' | 'unsupported', ... }` results modeled on existing modules.
- Keep unsupported syntax conservative. Never add a partial paint path that silently drops a
  shadow, mask, blend layer or transform component.
- Keep raster work bounded by existing texture and pixel limits. Check bounds before allocating
  canvases or textures.
- Record consumer core bundle, browser workload and parity measurements per phase. Thresholds no
  longer decide feature inclusion.
- Reuse existing helper modules and renderer primitives where possible. Do not create a parallel
  renderer or duplicate scene traversal.
- Keep Chromium standalone SVG behavior, generic container fallback order, native control
  fallback and public exports unchanged unless a phase records a compatible extension.
- Do not commit, push, publish or deploy unless the user orders it.
