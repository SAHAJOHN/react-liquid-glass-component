# Release hardening plan

Date: 2026-12-28
Status: implemented locally on 2026-12-28; npm publish and deploy await explicit user order

## Context

Current repository state:

- `main` is at `65bd040 fix(demo): build the workspace package on Vercel`.
- The new controls, standalone media optics, static scene canvas support, CSS tokens, accessibility media queries, zero dependency build, and updated agent guide are deployed to production through Vercel.
- npm latest is still `0.4.25`. The published package does not contain the new exports or the updated `AGENT-GUIDE.md`.
- `web/package.json` still links `react-liquid-glass-component` with `file:..`. `web/vercel.json` builds the root package before the demo so the Vercel deployment succeeds.
- There is an uncommitted local change that lets a scene canvas inherit `data-liquid-glass-static` from an ancestor container. It touches `src/scene/dom-scene.ts`, `src/__tests__/scene-static-media.test.ts`, `AGENT-GUIDE.md`, `README.md` and `docs/knowledge/api.md`.

Known gaps after the parity pass:

- Standalone WebKit/Firefox support only handles marked `img`, `video` and `canvas`. A generic marked container background falls back to CSS frost and rim. Arbitrary DOM refraction requires `LiquidGlassScene`.
- Firefox has not been tested. The SVG backdrop-filter feature check may classify Firefox as SVG capable even when URL backdrop filters do not render.
- The strict `perf-gate` verdict is FAIL. `frameWorkP95` is 5.3 to 5.2 ms against a required 5% improvement, the heap guard measured +15.57% on a noisy single sample, and bundle gzip is +6.74% against the 2% guard for `0.4.18`.
- Fast pane and fast clip paths have unit tests but no scene integration coverage for mutation ignoring, clip updates, or fallback behavior in glass-only and layered presentation.
- Several older verification scripts (`web/scripts/verify-managed-scene.mjs`, `web/scripts/verify-viewport-assets.mjs`, and the 320px responsive check) fail on the prior HEAD. Web lint has 3 warnings.
- No real iPhone or Safari thermal test exists for the new static canvas and media optics behavior.

## Scope

Included:

- Commit-ready baseline capture and current working tree reconciliation.
- Cross-browser standalone detection with verified Firefox behavior.
- A measured decision and scoped implementation for generic marked container backgrounds without a mandatory scene wrapper.
- Consistent static canvas container semantics for standalone marked canvases.
- A trustworthy performance gate, profiling evidence, and only measured performance or bundle changes.
- Integration coverage for fast pane, fast clip and scene modes.
- Verification script and lint debt cleanup.
- Updated shipped agent guide, knowledge docs, decisions and release checklist.
- A gated `0.5.0` release when the user explicitly orders publishing.

Excluded:

- A full component suite.
- Generic arbitrary DOM mirrors for standalone glass if the decision phase does not prove a safe, dependency-free, accessible design.
- Publishing, pushing, or deploying before explicit user order.
- Rewriting the scene renderer architecture or changing existing optical defaults without measurements.

## Definition of done

1. The working tree is clean and all prior tests, builds, checks and pending container static tests pass.
2. Firefox, WebKit and Chromium standalone behavior is verified and documented with tests.
3. Generic marked container background behavior is decided and the chosen scope is implemented, tested in real browsers, and documented with its supported subset and fallback.
4. `data-liquid-glass-static` container inheritance works for scene canvases and for standalone marked canvases where supported, with tests and documentation.
5. One performance baseline and gate policy are recorded. Every optimization or gate change is justified by measured runs, not guesses.
6. Fast pane and fast clip have integration tests covering compile counts, clip rectangle updates and fallback paths.
7. Web lint and the listed verification scripts pass.
8. `AGENT-GUIDE.md` and knowledge docs match the code and browser checks. The npm tarball still includes the guide and has zero runtime dependencies.
9. Release `0.5.0` is published only after the user orders it, the web pin is moved to the published version, and production `/` and `/lab` are verified.

## Constraints

- React >=18 and React DOM >=18 stay peer dependencies. Runtime dependencies stay empty.
- Existing public exports stay in the root entry. Any new export or attribute must be documented in `AGENT-GUIDE.md`.
- No file or code may mention the comparison library by name, URL or attribute names. Refer to it as `the comparison library`.
- The demo normally pins a published npm release. `file:..` is a local testing link until the next npm release restores the pin.
- Never commit `web/public/__review__/` or screenshot artifacts.
- Headless browser measurements do not prove iPhone thermal behavior. Record real device checks separately or label them unverified.
- Tests use Vitest with jsdom. No new test library is required for unit coverage.
- Do not commit, push, publish or deploy without explicit user order.

## Alternatives

- **Release the current state immediately.** Publish `0.5.0` now and handle hardening in `0.6.0`. Rejected as the default because the plan should first resolve the known browser, performance and quality gaps. Available as an explicit user override in phase 9.
- **Keep `LiquidGlassScene` as the only generic DOM refraction answer.** Low effort and technically sound. It does not close the standalone marked container gap. Phase 2 will evaluate a bounded container background path instead of promising arbitrary DOM mirrors.
- **Rewrite standalone capture to support arbitrary marked containers.** Rejected. It duplicates the scene compiler, reintroduces DOM capture cost, and conflicts with the zero dependency and performance goals.
- **Tune performance thresholds without measurements.** Rejected. Phase 4 must measure heap stability, consumer bundle size, and scroll frame work before any gate change.

## Work distribution

Shared write targets: `src/LiquidGlass.tsx`, `src/scene/use-scene.ts`, `src/scene/fast-pane.ts`, `src/backdrop-target.ts`, `src/media-optics.ts`, `web/app/lab/page.tsx`, `web/package.json`, `web/vercel.json`, `package.json`, `scripts/perf-gate.mjs`, `AGENT-GUIDE.md`, and `docs/knowledge/*`.

Only one phase in a wave may edit a shared file. Use a separate worktree per parallel phase and merge in phase order. At most four worktrees may run at once. Each phase writes its decision notes to a separate file under `docs/plans/02-release-hardening/decisions/`; the final summary is assembled in phase 8.

Waves:

- Wave 0 (sequential): phase 0, baseline and reconcile the pending container-static change.
- Wave 1 (parallel): phase 1 (Firefox detection), phase 2 (container optics decision), phase 4 (performance gate method and profiling), phase 6 (fast path integration coverage).
- Wave 2 (parallel, after wave 1): phase 3 (container optics v1 and standalone static inheritance), phase 5 (measured performance and bundle changes).
- Wave 3: phase 7 (verification scripts and lint debt), after phase 3 owns the lab page.
- Wave 4: phase 8 (guide, docs and parity evidence), after all code phases.
- Wave 5: phase 9 (release 0.5.0), gated on explicit user publish order.

## Suggested owners

| Phase | Suggested owner | Wave | Main write scope |
| --- | --- | ---: | --- |
| 0 Baseline | @comprehensive-script | 0 | baseline artifact, state note |
| 1 Firefox detection | @typescript, @research | 1 | engine helper, `LiquidGlass.tsx`, tests |
| 2 Container decision | @frontend-architect-nextjs, @research | 1 | decision note, throwaway prototype |
| 4 Performance gate | @frontend-architect-nextjs, @comprehensive-script | 1 | `scripts/perf-gate.mjs`, perf decision |
| 6 Fast path coverage | @typescript, @javascript | 1 | fast path and scene tests |
| 3 Container optics | @javascript, @typescript | 2 | backdrop target, media optics, lab case |
| 5 Perf changes | @javascript, @frontend-architect-nextjs | 2 | measured hot path or gate changes |
| 7 Quality debt | @frontend-nextjs, @javascript | 3 | web scripts, lint fixes, lab smoke |
| 8 Docs parity | @documentation, @codereview | 4 | guide, knowledge docs, decision summary |
| 9 Release | @comprehensive-script, user OTP | 5 | version, npm publish, web pin |

## Phases

- [Phase 0: Baseline and working tree reconciliation](phase-0-baseline.md)
- [Phase 1: Cross-browser detection and Firefox contract](phase-1-firefox-detection.md)
- [Phase 2: Standalone container backdrop decision](phase-2-container-decision.md)
- [Phase 3: Standalone container optics v1 and static contract](phase-3-container-optics.md)
- [Phase 4: Performance gate method and profiling](phase-4-perf-decision.md)
- [Phase 5: Measured performance and bundle changes](phase-5-perf-changes.md)
- [Phase 6: Fast path integration coverage](phase-6-fastpath-coverage.md)
- [Phase 7: Verification scripts and lint debt](phase-7-quality-debt.md)
- [Phase 8: Guide, docs and parity evidence](phase-8-docs-parity.md)
- [Phase 9: Release 0.5.0](phase-9-release.md)

## Verification

Project commands and per-phase gates live in [testing.md](testing.md). Every phase must pass `npm run typecheck`, `npm run lint`, the targeted Vitest files, and the full `npm test` before merge. Browser visible phases need real browser exercise with screenshots saved outside the repository and a fresh `measure-parity` sample when metrics change.

Applicable skills:

- **how** for scene compiler, renderer and fast path internals before phases 3, 5 and 6.
- **architect** for phase 2 container design alternatives and phase 4 gate policy.
- **test-driven-development** for detection, optics and fast path tests.
- **systematic-debugging** and **verification-before-completion** before any done claim.
- **frontend-design** and **typescript-best-practices** for public contracts.
- **control-ui** or the repo's agent-browser workflow for browser checks. Close every browser session.
- **unslop** and agent-facing prose rules for phase 8 documentation.
- **deslop** before commit.
