# Parity push plan

Date: 2026-12-28
Status: implemented in the working tree on 2026-12-28; release steps await user order

## Context

The user compared our library with a competing React liquid glass component library. I checked that library's 1.0.2 npm tarball, its published docs bundle, and its GitHub source on 2026-12-28. Verified facts:

- The comparison library ships a packaged `TabBar` with `items` (`value`, `label`, `icon?`, `href?`), `value` / `defaultValue` / `onValueChange`, and `link` (`dist/index.d.ts:486-508` in its 1.0.2 tarball).
- It ships `"use client"` in its built output, declares React >=18 as a peer dependency, and has zero runtime dependencies.
- It renders glass through several browser-dependent paths: CSS backdrop-filter frost, SVG displacement filters, a content-filter lens, a WebKit WebGL drawn lens, and a whole-face WebGL pass over pictures, video and canvas (its `src/internal/optics.ts`, `drawn.ts` and `lens.ts` source headers).
- Its docs state that Chrome bends whatever is behind the glass, while Safari and Firefox need a documented backdrop marker attribute on the image, video or container behind it; without that marker they show frost and a lit rim without the bend.
- Its packaged stylesheet contains reduced-motion, reduced-transparency, contrast and forced-colors handling, and `--lg-*` CSS tokens.
- Repository and npm signals at check time: 2,655 stars, 149 forks, MIT license, 67,521 npm downloads for 2026-12-20 to 2026-12-26.

Our verified gaps today:

- `src/index.ts:1-8` exports only `LiquidGlass`, `LiquidGlassScene`, Studio props and `ScrollEdge`. There is no packaged `TabBar` or `SegmentedControl`. The behavior exists only in demo code: `BottomTabBar` in `web/components/navbar.tsx:381` and the inline segmented control in `web/components/showcase/canvas-showcase.tsx:864-1140`. The demo tab bar has no keyboard handler and no roving tabindex.
- Built entries have no `"use client"` directive (`tsup.config.ts` has no banner; `dist/index.js` starts with `import`). Next.js App Router consumers need a client wrapper like `web/components/liquid-glass-client.tsx`.
- Standalone WebKit glass depends on full-viewport html2canvas captures on a 500 to 850 ms cadence (`src/dom-capture.ts:14`, `src/backdrop-capture.ts:143-186`), and `html2canvas` is a runtime dependency (`package.json:83-85`).
- Direct-media fast paths exist only for fixed, viewport-covering canvas or video elements marked with `data-liquid-glass-backdrop` (`src/canvas-backdrop.ts`, `src/video-backdrop.ts`).
- Inside the scene, every visible canvas or video is treated as live media (`src/scene/dom-scene.ts:3276-3321`), and any compiled canvas keeps the frame loop requesting frames (`src/scene/use-scene.ts:1156-1180`).
- Library CSS only handles reduced motion (`src/styles/glass.css:9`) and a dark color-scheme fallback (`src/styles/glass.css:175`). There is no reduced-transparency, increased-contrast or forced-colors support.

Our lasting advantages to protect:

- Deep studio optics (`LiquidGlassProps` in `src/LiquidGlass.tsx:26-83`).
- The managed scene compiler refracts supported DOM snapshots through WebGL and samples live canvas media (`AGENT-GUIDE.md:54-67`).
- `ScrollEdge` edge masks and blur.

The conclusion that motivates this plan: the comparison library wins today as a drop-in component library. Our gap is packaging and browser-platform basics, not the glass engine.

## Scope

Included:

- Packaged `SegmentedControl` and `TabBar` built from the proven demo behavior, with full keyboard, focus and ARIA handling.
- Standalone support for these components without a mandatory scene wrapper.
- A public backdrop marker contract, direct-media optics for marked `<img>`, `<video>` and `<canvas>` on Chrome and WebKit, and removal of the html2canvas runtime dependency from the default path.
- Cutting scene frame work for static canvases, and deciding the fast path for drag inside a scene.
- `"use client"` build directive, public CSS theme tokens, accessibility media queries, updated shipped agent guide and docs.

Excluded:

- A broad component suite (Button, Switch, Slider, Menu, Modal, Sidebar, Toolbar and similar). We compete on the tab control and the glass engine, not on component count.
- Changing existing optical defaults, the scene compiler output, `ScrollEdge` behavior, or the visual language of the demo.
- Chasing stars, downloads, or marketing claims.
- Committing, pushing, publishing or deploying during implementation unless the user explicitly orders it.

## Definition of done

1. A Next.js App Router consumer can import and render `<TabBar items value onValueChange link />` and `<SegmentedControl />` directly, with no client wrapper and no scene requirement.
2. TabBar covers the full comparison TabBar API (`items` with value/label/icon/href, controlled and uncontrolled value, `onValueChange`, `link` component) and adds roving tabindex, RTL-aware arrow keys, visible focus and reduced-motion behavior.
3. Standalone glass over a marked image, video or canvas refracts on Chrome and WebKit without full-page html2canvas capture. Unmarked DOM glass on WebKit falls back to frost and rim as the comparison library documents. The package has zero runtime dependencies.
4. A canvas inside a scene can be declared static and the scene then schedules no animation frames while nothing else animates.
5. Dragging the packaged controls inside the scene has a measured frame cost target from phase 5, with no per-frame full DOM recompile.
6. Public `--liquid-glass-*` tokens and reduced-transparency, increased-contrast, forced-colors and reduced-motion rules exist and are exercised.
7. The demo uses the packaged controls with visual parity, and all before/after numbers are recorded against `baseline.json`.
8. `AGENT-GUIDE.md` in the npm tarball documents the new APIs and tells agents the truth about each browser path.

## Constraints

- React >=18 and React DOM >=18 stay peer dependencies. The library must keep zero runtime dependencies after phase 15.
- Package entries stay `.` and `./scroll-edge`; new components are exported from the main entry unless measurement argues for a subpath.
- CSS delivery stays static in `src/styles/*.css`, imported with `?inline` through `src/styles.tsx`. Any new CSS file must be added to `src/styles.tsx` and the hard-coded list in `tsup.config.ts` (`onSuccess`). Prefer adding component rules to `src/styles/glass.css` to avoid touching build plumbing.
- `LiquidGlass` writes `--glass-*` custom properties inline (`src/LiquidGlass.tsx:408-427`), so public theme tokens must use a separate `--liquid-glass-*` namespace to be overridable from an ancestor.
- Demo pins the published npm release. Runtime checks of unreleased phases need a temporary `file:..` dependency that is restored before push or deploy (`AGENTS.md`).
- Tests use Vitest with jsdom and `@testing-library/react`. No `@testing-library/user-event` is installed; drive pointer events with `fireEvent.pointerDown` and similar.
- Never commit `web/public/__review__/` or other screenshot artifacts.
- Headless Chrome cannot prove iPhone thermal behavior. Safari claims need WebKit or a user device test, otherwise they are marked unverified.

## Alternatives

- **Approach A: build a full component suite like the comparison library.** Rejected. It fights at breadth, multiplies maintenance, and ignores our actual advantage. Experience First says ship fewer polished features.
- **Approach B: improve only the engine and documentation, keep primitives only.** Rejected. The verified gap is packaging: the comparison library gives a TabBar in one import and we give nothing importable. Users who need a tab bar choose it.
- **Approach C: engine-first parity wedge (chosen).** Package the two controls our demo already proves, make them usable standalone through a small backdrop contract and direct-media optics, harden the platform basics (`"use client"`, tokens, accessibility, dependency removal), and keep the scene as the specialist differentiator. This is the smallest change that removes the comparison library's reasons to be chosen while widening our technical lead.
- **Standalone backdrop route alternatives.** (1) Keep the current Chromium SVG backdrop-filter plus WebKit full-page html2canvas capture. Rejected because the capture cadence and cost are what make WebKit glass look dated. (2) Chosen: whole-face WebGL optics from a marked media element on every engine, CSS frost and rim for unmarked DOM on WebKit. (3) Bend arbitrary marked DOM by filtering content like the comparison library does. Not chosen for v1 because it duplicates paint work our scene compiler already does; revisit only if direct media is not enough.

## Work distribution

Shared write targets: `src/index.ts`, `src/styles/glass.css`, `src/LiquidGlass.tsx`, `src/scene/use-scene.ts`, and `web/app/lab/page.tsx`. Only one phase in a wave may edit a shared file. Phases in the same wave touch disjoint files and run in separate git worktrees. The integrator merges in phase order, resolves one-line export edits, and runs the full static checks after each merge. Run at most four worktrees at once; the waves list logical independence, not a demand to launch every agent in one batch.

Waves:

- Wave 1 (parallel): 0, 1, 2, 3, 4, 7, 11.
- Wave 2 (parallel, after wave 1): 5 (needs 0), 12 (needs 11), 14 (needs 0). If phase 5 lands a scene helper that edits `src/scene/use-scene.ts`, run phase 14 after phase 5 instead of beside it.
- Wave 3 (parallel, after wave 2): 6 (needs 2, 3, 4, 5), 13 (needs 12).
- Wave 4 (parallel, after wave 3): 8 (needs 6, 7), 15 (needs 12, 13).
- Wave 5: 9 (needs 6, 7, 8).
- Wave 6 (parallel, after wave 5): 10 (needs 8, 9), 16 (needs 7, 9, 14).
- Wave 7: 17 (after all).

Suggested agent per phase is listed in each phase file. Review every phase with @codereview before merge.

## Phases

- [Phase 0: Baseline measurement lever](phase-0-baseline.md)
- [Phase 1: Client boundary for Next.js consumers](phase-1-client-boundary.md)
- [Phase 2: Segment selection core](phase-2-selection-core.md)
- [Phase 3: Pointer geometry core](phase-3-pointer-geometry.md)
- [Phase 4: Spring runtime](phase-4-spring-runtime.md)
- [Phase 5: Scene drag fast path decision](phase-5-drag-fast-path.md)
- [Phase 6: Shared segments engine](phase-6-segments-engine.md)
- [Phase 7: Public theme tokens](phase-7-theme-tokens.md)
- [Phase 8: Packaged SegmentedControl](phase-8-segmented-control.md)
- [Phase 9: Packaged TabBar](phase-9-tab-bar.md)
- [Phase 10: Demo migration and visual parity](phase-10-demo-migration.md)
- [Phase 11: Backdrop marker contract](phase-11-backdrop-contract.md)
- [Phase 12: Direct-media optics for images](phase-12-image-optics.md)
- [Phase 13: Live media optics for video and canvas](phase-13-live-media-optics.md)
- [Phase 14: Static canvas opt-in for the scene](phase-14-scene-static-canvas.md)
- [Phase 15: Retire html2canvas from the default path](phase-15-retire-html2canvas.md)
- [Phase 16: Accessibility media queries](phase-16-a11y-media.md)
- [Phase 17: Shipped guide, docs and release](phase-17-guide-release.md)

## Verification

Project-level commands and per-phase gates live in [testing.md](testing.md). Every phase must pass `npm run typecheck`, `npm run lint`, the targeted Vitest file, and the full `npm test` before merge. Phases with a visible surface need a browser exercise with screenshots and a fresh `measure-parity` sample. Performance regressions are judged against `baseline.json` with `perf-gate` rules (`scripts/perf-gate.mjs:18-26`).

## Applicable skills

- **how** over the scene compiler, renderer and backdrop capture before phases 5, 12, 13, 14, 15.
- **architect** for the shared segments boundary (phases 6 to 9) and the scene fast path (phase 5), with parallel design exploration before implementation.
- **interrogate** on the standalone backdrop policy before phases 12 to 15 ship.
- **test-driven-development** for every pure function phase and behavior fix.
- **systematic-debugging** and **verification-before-completion** when runtime results disagree or before any done claim.
- **typescript-best-practices** for public component types.
- **frontend-design** for the packaged control visuals and focus states.
- **control-ui** (or the repo's agent-browser workflow) for every browser surface.
- **dispatching-parallel-agents** and **using-git-worktrees** for the wave execution.
- **show-me-your-work** for the decision trail in this plan directory.
- **deslop** over each diff before commit, **unslop** over all prose, and **create-skill** rules for the shipped agent guide in phase 17.
- **requesting-code-review** and the **babysit** rule after any PR.

## Implementation guidance

- Read the `how` explanation of the touched subsystem before editing scene or capture code.
- Name the data shape before writing any new component logic; phases 2 to 6 already fix those shapes. Do not introduce a parallel type in a later phase.
- Keep each phase independently shippable. Shared-file edits (`src/index.ts`, `src/styles/glass.css`, `tsup.config.ts`, `package.json`) land through the integrator or in the owning phase only.
- Fix demo debt while extracting: the demo springs miss callbacks in their effect dependencies and `settling` never resets in the bottom tab bar (`web/components/navbar.tsx:403-420`). The packaged engine must not copy those defects.
- Preserve demo visual constants: lift ramp `refThickness` 3 + 5 * lift, `refDistance` 0.002 + 0.005 * lift, 235 ms minimum lift hold, 8 px scrub threshold, rubber band 12 px with factor 0.55, tint `#5ac8fa` until phase 7 moves it to a token.
- Record runtime evidence for every interactive phase. Close every agent-browser session when done.
- Write tests first or alongside the implementation. Before declaring a phase done, run the named commands and read their output yourself.
- Do not publish, push or deploy unless the user orders it.
