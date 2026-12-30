# Phase 0 baseline, inventory and proof gaps

Date: 2026-12-30
Git HEAD: `147435b` (`fix: remove moving light sweep from showcase backdrop`)

No source files were changed in this phase. Every number below came from a
command run on this commit. Raw logs were written outside the repository under
the session temp directory (`plan10/phase0`).

## Proof inventory

| Script | Engine | Status | Checks | Limitation | Owner plan |
| --- | --- | --- | --- | --- | --- |
| `verify-3d-coverage.mjs` | Chromium via agent-browser | pass | 72 | WebKit parity uses an external runner | Plan 10 Phase 1 |
| `verify-3d-coverage.mjs` | WebKit via external Playwright runner | pass | 72 | Not rerunnable from repo | Plan 10 Phase 1 |
| `verify-css-coverage.mjs` | Chromium via agent-browser | pass | 131 | WebKit parity uses an external runner | Plan 10 Phase 1 |
| `verify-css-coverage.mjs` | WebKit via external Playwright runner | pass | 129 | Not rerunnable from repo | Plan 10 Phase 1 |
| `verify-container-backdrop.mjs` | Chromium via agent-browser | pass | 32 | WebKit parity uses an external runner | Plan 10 Phase 1 |
| `verify-container-backdrop.mjs` | WebKit via external Playwright runner | pass | 32 | Not rerunnable from repo | Plan 10 Phase 1 |
| `verify-managed-scene.mjs` | Chromium via agent-browser | pass | 82 assertions | none in Chromium | Plan 10 Phase 1 |
| `verify-managed-scene.mjs` | WebKit via external Playwright runner | fail | stops after checked probes | `Legacy blur changes rendered pixels: 0` | Plan 10 Phase 2 |
| `verify-lazy-3d.mjs` | Chromium via agent-browser | pass | 47 | agent-browser CLI dependency | Plan 10 Phase 1 |
| `verify-lazy-3d.mjs` | WebKit via Playwright | pass | 47 | requires `PLAYWRIGHT_CORE_PATH` | Plan 10 Phase 1 |
| `verify-glass-edges.mjs` | Chromium via agent-browser | not rerun | n/a | separate optics probe with `--report` flag | later |
| `verify-glass-interior.mjs` | Chromium via agent-browser | not rerun | n/a | separate optics probe with `--report` flag | later |
| `verify-glass-thickness.mjs` | Chromium via agent-browser | not rerun | n/a | separate optics probe | later |
| `verify-ios-lens.mjs` | Chromium via agent-browser | not rerun | n/a | separate optics probe | later |
| `verify-responsive-pages.mjs` | Chromium via agent-browser | not rerun | n/a | needs a running preview URL | later |
| `verify-scene-shadow.mjs` | Chromium via agent-browser | not rerun | n/a | run from repository root | later |
| `verify-showcase-renderer.mjs` | Chromium via agent-browser | not rerun | n/a | optional media URL | later |
| `verify-studio-renderer.mjs` | Chromium via agent-browser | not rerun | n/a | needs a pinned external reference checkout | later |
| `verify-viewport-assets.mjs` | Chromium via agent-browser | not rerun | n/a | separate viewport asset probe | later |

Inventory of runner mechanics across `web/scripts/*.mjs`:

- Thirteen scripts spawn the `agent-browser` CLI directly for Chromium checks.
- `verify-lazy-3d.mjs` uses `agent-browser` for Chromium and Playwright for
  WebKit through `PLAYWRIGHT_CORE_PATH`, and writes split bundles into a
  temporary directory.
- Only `verify-lazy-3d.mjs` currently accepts `--engine`.
- `verify-responsive-pages.mjs` and `verify-scene-shadow.mjs` write temporary
  files under the OS temp directory. `verify-studio-renderer.mjs` reads an
  external reference checkout. All other scripts bundle source in memory with
  esbuild.
- None of the scripts resolve browser binaries from a repo-owned dependency.

## Exact baseline outputs

Root suite:

```text
Test Files  192 passed (192)
     Tests  2761 passed (2761)
```

3D coverage WebKit log ended with `72 checks` and zero console errors. CSS
coverage WebKit ended with `129 checks` and zero console errors. Container
backdrop WebKit ended with `32 checks` and zero console errors. Lazy runtime
ended with `PASS lazy 3D runtime: 47 checks (chromium)` and
`PASS lazy 3D runtime: 47 checks (webkit)`.

Managed scene Chromium details:

```text
PASS managed scene: 82 assertions; 473 refracted DOM text pixels; 8 asset invalidations.
Legacy optics changed pixels: {"blur":1386,"borderWidth":3771,"brightness":3880,"mixBlendMode":890,"opacity":3890,"reversedChannels":36,"xChannel":3052,"yChannel":4335}
Central DOM text pixels changed by body lens: 1766
```

Managed scene WebKit failure, verbatim:

```text
page.evaluate: Error: Legacy blur changes rendered pixels: 0
```

Firefox launch attempt, verbatim:

```text
browserType.launch: Failed to launch the browser process.
<launching> /Users/johnnydev/Library/Caches/ms-playwright/firefox-1586/firefox/Nightly.app/Contents/MacOS/firefox -no-remote -headless -profile /var/folders/nd/w8y2d9px6ng4ztssf38ml5bw0000gn/T/playwright_firefoxdev_profile-h7Xjqj -juggler-pipe -silent
[pid=81127][err] *** You are running in headless mode.
[pid=81127][err] Could not find profile folder.
[pid=81127] <process did exit: exitCode=1, signal=null>
```

## Lab fixture inventory

`web/app/lab/page.tsx` has these `?case=` views: `controls` (default),
`scene`, `image`, `canvas`, `container`, `css-coverage`, `3d-coverage`,
`video`, `compare`.

The `3d-coverage` lab currently shows leaf rotateY, leaf matrix3d, leaf image,
leaf icon, pseudo box, bounded group, group blur plus 3D, group blend plus 3D,
clipped group, masked group, preserve-3d planes, backface, perspective origin,
3D glass pane (fallback), negative near plane, negative singular and negative
overbudget fixtures.

Missing Plan 08 and Plan 09 lab fixtures:

- near-plane crossing with a bounded clip window (the existing negative near
  plane is a different near-plane case),
- intersecting preserve-3d plane fallback,
- nested preserve-3d transform composition,
- fixed descendant in a 3D group and its positive containing-block anchor,
- unproven containing-block fallback for a fixed descendant anchored to an
  inner 3D block,
- lazy 3D runtime status view with pending, ready and shared-load state
  (`?case=lazy-runtime`).

The 3D transformed glass pane fallback already exists as a lab card.

## Dead code and reserved modules

- `web/components/showcase/animated-background.tsx` has zero importers across
  `web/`, `src/` and docs. The only non-self reference is a CSS selector string
  `.animated-background__snake` inside `web/scripts/verify-responsive-pages.mjs`.
  It is a safe removal candidate for Phase 4.
- `src/scene/scene-3d-plan.ts` and `src/scene/scene-3d-pass.ts` have no
  production importers; only their unit tests import them. They stay because
  Plan 12 reserves them as multi-plane planner inputs.
- No other component in `web/components/` is currently unreferenced.

## Report-only bundle and workload baseline

Confirmed with:

```text
node scripts/measure-lazy-split.mjs --out <tmp>/split-baseline.json
node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle-baseline.json
```

| Measure | Value |
| --- | --- |
| Dist ESM gzip | 229637 |
| Consumer gzip (LiquidGlass + LiquidGlassScene + ScrollEdge) | 223229 |
| `liquid-glass-eager` reachable gzip | 16109 |
| `scene-2d-eager` reachable gzip | 156392 with 0 3D modules |
| `container-2d-eager` reachable gzip | 164955 with 0 3D modules |
| `scene-3d-module` reachable gzip | 20168 with 7 3D modules |

These values are report-only. No threshold or gate is attached.

## Gaps and decisions for later phases

| Area | Current evidence | Missing evidence | Decision |
| --- | --- | --- | --- |
| Repeatable browser runner | Temporary WebKit runner outside repo; Chromium via agent-browser CLI | Repo-owned Playwright runner for Chromium and WebKit with matrix CLI | Plan 10 Phase 1 adds root dev-only `playwright` and shared runner |
| WebKit managed scene | Stops at `Legacy blur changes rendered pixels: 0`; zero console errors | Root cause of zero blur pixel delta | Plan 10 Phase 2 reproduces, fixes engine or probe if clear, otherwise records limitation |
| Firefox parity | Launch fails with `Could not find profile folder` | Launchable profile path or documented platform block | Plan 10 Phase 2 tries explicit profile setup and minimal page |
| Real device proof | Headless Chromium and WebKit only | Real iPhone Safari sharpness, glass quality, scroll, interaction, focus, reduced motion and thermal behavior | Plan 10 Phase 2 adds manual checklist marked unverified until hardware run |
| CI | No `.github/workflows` | Root, web and browser workflows | Plan 10 Phase 3 adds local-validated workflows with no publish or deploy |
| Lab coverage | Older fixtures plus some 3D cards | Plan 08 and Plan 09 fixtures listed above | Plan 10 Phase 4 adds deterministic fixtures and lazy status view |
| Dead code | `animated-background.tsx` unused | Removal after reference check | Plan 10 Phase 4 removes component only; keeps Plan 12 reserved modules |
