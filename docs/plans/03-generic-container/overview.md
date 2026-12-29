# Generic container backdrop plan

Date: 2026-12-29
Status: implemented locally on 2026-12-29; awaits explicit commit, push, publish or deploy order

## Context

`0.5.0` ships bounded standalone media optics for WebKit and Firefox. A marked generic
container currently samples only its own CSS background through
`src/container-backdrop.ts`. It paints solid color, `linear-gradient(...)` layers and
`url(...)` images with some background size, position and repeat forms. Descendants,
borders, shadows, pseudo-elements, radial and conic gradients, child images and live
content are not captured. Those cases keep the CSS frost and rim fallback.

Chromium already refracts arbitrary DOM with its SVG backdrop-filter path.
`LiquidGlassScene` already compiles supported DOM for managed refraction. This plan
closes the standalone generic container gap on WebKit and Firefox for content the
existing scene compiler supports. The implementation stays bounded, dependency-free
and event-driven when static.

The comparison library remains the product reference for a marked container backdrop.
This plan does not add any comparison library name, URL or attribute names to the
repository.

## Scope

Included:

- A bounded offscreen container snapshot route that compiles the marked container
  subtree with the existing scene compiler capabilities and feeds a sample into
  standalone media optics on WebKit and Firefox.
- A route selector that keeps the existing CSS background painter as a fast path for
  simple containers and as the first fallback for snapshot cases that cannot be
  compiled safely.
- Safe fallback order: compiled snapshot, CSS background painter, CSS frost and rim.
- Budget limits for container area, pixel count and node count. Oversized or
  unsupported containers must fall back without partial captures.
- Invalidation for DOM mutations, style or class changes, size changes, image and font
  loading, live video or canvas content, active animations, visibility, intersection,
  scroll and resize. Static containers schedule no animation frames at idle.
- Shared snapshot work for multiple standalone panes over the same marked container.
- A deterministic lab container fixture, browser verification script, unit and
  integration tests, decision records, and updated shipped documentation.

Excluded:

- A broad component suite. That work stays deferred to a later plan.
- New runtime dependencies, full-page DOM capture, or a return to html2canvas style
  capture.
- Automatically wrapping consumer DOM in `LiquidGlassScene`, or changing DOM ownership,
  layout and stacking around the marked container.
- Changes to the Chromium SVG backdrop-filter path.
- Expanding the scene compiler's supported CSS and DOM matrix beyond its current rules.
  Unsupported content keeps the documented fallback path.
- Performance gate threshold changes and speculative scroll optimizations unrelated to
  container capture.
- Publishing, pushing, deploying or bumping package versions before explicit user order.
- Real iPhone thermal claims. Headless browser evidence stays labeled as harness
  evidence only.

## Constraints

- React and React DOM stay peer dependencies at `>=18`. Runtime dependencies stay empty.
- Public exports stay unchanged. New marker behavior and refresh semantics must be
  documented in `AGENT-GUIDE.md` and the knowledge docs.
- No file or code may mention the comparison library by name, URL or attribute names.
  Refer to it only as `the comparison library`.
- Never commit `web/public/__review__/` or screenshots. Browser artifacts stay in the
  session temp directory.
- Close every agent-browser session after use.
- Do not commit, push, publish or deploy without explicit user order.
- Keep `src/container-backdrop.ts` as the simple CSS background fast path. It must not
  start compiling DOM for containers it already paints cheaply.
- Only one phase per wave may edit a shared file. Parallel phases use separate
  worktrees.
- Headless browser measurements do not prove iPhone thermal behavior. Record device
  checks separately or mark them unverified.
- Preserve the existing backdrop marker and static marker contracts unless a phase
  explicitly documents a compatible extension.

## Alternatives

- **Chosen: scene-compiler-backed container snapshot into media optics.** Compile only
  the marked container subtree with the existing compiler support, rasterize a bounded
  sample for the pane region, and feed it into the existing WebGL media optics path.
  This reuses tested DOM paint, fallback and media detection rules. The main risks are
  compile cost, live invalidation and renderer or WebGL context cost. Phase 1 measures
  these risks before production code changes.
- **Rejected: mirrored filtered DOM layer.** Duplicating a container subtree creates
  duplicate IDs, form state, accessibility exposure, scroll and animation sync problems,
  cross-origin media failures, and browser-specific CSS filter behavior. It was rejected
  during the previous container decision and remains rejected.
- **Rejected as the only route: expand the standalone CSS painter with child primitives.**
  Painting text, images, borders, shadows, pseudo-elements and live media in a second
  painter duplicates the scene compiler and never reaches arbitrary DOM. The existing
  painter stays as the fast path and fallback, not as the general DOM answer.
- **Rejected: scene delegation only or automatic scene wrapping.** Delegation does not
  close the standalone container gap. Automatic wrapping changes DOM ownership, layout
  and stacking, and can duplicate compilation per pane. A snapshot that consumes
  compiled scene output keeps the DOM untouched.

## Definition of done

1. On WebKit, and on Firefox where runtime launch is available, a marked generic
   container with compiler-supported DOM content is sampled as a whole. Text, images,
   SVG, backgrounds, borders, shadows, pseudo-elements and layout are refracted by
   standalone glass without wrapping the page in `LiquidGlassScene`.
2. Simple CSS background containers still use the existing CSS painter fast path with
   no DOM compile and no additional animation frames.
3. Unsupported content, oversized containers, image or font failures and compiler
   issues fall back predictably to the CSS background painter when possible, otherwise
   to CSS frost and rim. Stale samples and stale WebGL classes are cleared.
4. Mutations, live media, size changes, visibility, scroll and resize refresh the
   snapshot within a bounded frame budget. Static containers schedule zero animation
   frames at idle.
5. Multiple standalone panes over one marked container share compilation and snapshot
   work through one store entry with correct subscriber cleanup.
6. Chromium keeps the existing SVG path. Package exports and zero runtime dependencies
   stay unchanged.
7. Chromium and Playwright WebKit runtime checks pass at mobile and desktop viewports.
   Firefox runtime is checked when a launchable browser is available and marked
   unverified with the exact fallback when it is not.
8. All root and web checks pass, the consumer core bundle is measured against `0.5.0`
   without weakening the gate, and `AGENT-GUIDE.md`, `README.md` and knowledge docs
   match the implemented behavior.

## Work distribution

Shared write targets are `src/container-backdrop.ts`, `src/media-optics.ts`,
`src/LiquidGlass.tsx`, `web/app/lab/page.tsx`, `web/scripts/verify-container-backdrop.mjs`,
`AGENT-GUIDE.md`, `README.md` and `docs/knowledge/*`. Only one phase in a wave may edit a
shared file.

| Wave | Phase | Suggested owner | Main write scope |
| --- | --- | --- | --- |
| 0 | [Phase 0: Baseline and container fixture](phase-0-baseline.md) | @comprehensive-script, @frontend-nextjs | lab fixture, verification script, baseline decision |
| 1 | [Phase 1: Capture route prototypes and decision](phase-1-route-decision.md) | @frontend-architect-nextjs, @javascript, @research | three throwaway spikes in worktrees, route decision |
| 2 | [Phase 2: Capture seam and route selector](phase-2-capture-seam.md) | @typescript, @javascript | capture abstraction, media optics seam, tests |
| 3 | [Phase 3: Static DOM snapshot backend](phase-3-static-snapshot.md) | @javascript, @typescript | snapshot compiler adapter, integration, tests |
| 4 | [Phase 4: Budgets and fallback order](phase-4-budgets-fallback.md) | @javascript, @typescript | budget checks, fallback chain, tests |
| 5 | [Phase 5: Live invalidation and static marker](phase-5-live-invalidation.md) | @javascript, @typescript | observers, media loops, static behavior, tests |
| 6 | [Phase 6: Shared snapshots and performance](phase-6-shared-performance.md) | @javascript, @frontend-architect-nextjs | shared store, multi-pane tests, measurements |
| 7 | [Phase 7: Lab fixture and browser proof](phase-7-browser-proof.md) | @comprehensive-script, @frontend-nextjs, @codereview | final fixture, script assertions, browser evidence |
| 8 | [Phase 8: Performance and parity record](phase-8-performance-parity.md) | @comprehensive-script, @frontend-architect-nextjs | bundle, browser and parity measurements against 0.5.0 |
| 9 | [Phase 9: Documentation and release readiness](phase-9-docs-release.md) | @documentation, @codereview | guide, README, knowledge docs, decision summary |

Phase 0 can split its lab fixture and script work across two agents in separate
worktrees because the files are disjoint. Phase 1 runs three prototype spikes in
parallel worktrees. After phase 6, phases 7 and 8 stay ordered so browser assertions and
measurements use the same final fixture and build. Phase 9 runs after both.

## Applicable skills

- **how** over the scene compiler, renderer, media optics and invalidation loop before
  phases 2 through 6.
- **architect** for the capture seam and shared snapshot design before phase 2 and
  phase 6.
- **interrogate** on the chosen capture route before phase 3 ships.
- **test-driven-development** for the route selector, compiler adapter, fallback and
  invalidation phases.
- **systematic-debugging** and **verification-before-completion** when runtime results
  disagree or before any done claim.
- **control-ui** or the repository agent-browser workflow for browser phases. Close
  every session.
- **typescript-best-practices** for internal capture types and any public typing that
  remains.
- **frontend-design** for the container lab fixture controls.
- **show-me-your-work** for the decision trail under this plan directory.
- **unslop** for every prose surface and **deslop** over each diff before commit.
- **requesting-code-review** and **babysit** after any PR.

## Phases

- [Phase 0: Baseline and container fixture](phase-0-baseline.md)
- [Phase 1: Capture route prototypes and decision](phase-1-route-decision.md)
- [Phase 2: Capture seam and route selector](phase-2-capture-seam.md)
- [Phase 3: Static DOM snapshot backend](phase-3-static-snapshot.md)
- [Phase 4: Budgets and fallback order](phase-4-budgets-fallback.md)
- [Phase 5: Live invalidation and static marker](phase-5-live-invalidation.md)
- [Phase 6: Shared snapshots and performance](phase-6-shared-performance.md)
- [Phase 7: Lab fixture and browser proof](phase-7-browser-proof.md)
- [Phase 8: Performance and parity record](phase-8-performance-parity.md)
- [Phase 9: Documentation and release readiness](phase-9-docs-release.md)

## Verification

Project-level commands and browser rules live in [testing.md](testing.md). Every phase
must pass `npm run typecheck`, `npm run lint`, the targeted Vitest files and the full
`npm test` before merge. Browser-visible phases exercise the real lab surface and capture
evidence outside the repository. Every phase writes its decision notes under
`docs/plans/03-generic-container/decisions/`.

## Implementation guidance

- Read the `how` explanation of the scene compiler, compiled scene item rendering and
  media optics lifecycle before editing shared capture code.
- Name the data shape before adding capture, invalidation or shared-store logic. Keep
  the existing `ContainerBackdropPainter` contract stable until the seam phase replaces
  its internal caller.
- Keep the marked container root as the compiler root. Do not compile the whole page,
  ancestors, siblings or unrelated viewport content. Clip snapshot work to the pane
  region plus its optical apron.
- Keep the CSS background painter as the first route when the container has no
  meaningful descendants or unsupported content is cheaper to paint directly. Route
  choice must be deterministic and unit tested.
- Preserve the compiler's issue reporting. Never silently produce a partial capture for
  content the compiler marks unsupported. Fall back and clear prior pixels.
- Use measured budgets. Do not guess pixel, node or timing thresholds without recording
  a workload measurement and a fallback case.
- Do not add a runtime dependency or reuse html2canvas. The package stays zero
  dependency and does not perform full-page capture.
- Record browser evidence with the exact engine, viewport and build id. Mark Firefox or
  real-device claims unverified when the runtime is unavailable.
- Do not commit, push, publish or deploy unless the user orders it.
