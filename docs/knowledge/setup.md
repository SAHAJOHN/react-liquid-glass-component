---
title: 'Setup & Workflow'
project: 'react-liquid-glass-component'
type: 'reference'
status: '✅ Active'
last_updated: '2026-12-30'
ai_context: 'Development setup, build pipeline, testing, dist contract checks, and npm publish workflow for react-liquid-glass-component.'
related:
  - 'architecture'
tags:
  - 'setup'
  - 'build'
  - 'test'
  - 'publish'
---

# Setup & Workflow

## Prerequisites

- Node.js 20.9+ for the demo (the library's tooling supports Node.js 18+)
- npm 9+
- Yarn for the Next.js demo in `web/`

---

## Install

```bash
npm install
```

The root package is the library. The demo has its own dependency install:

```bash
cd web
yarn install
```

The demo uses the published library version declared in `web/package.json`. For local
library development, temporarily replace that dependency with `file:..`; it is a local
package dependency, not a guaranteed symlink. After changing library source, build the
root package and sync the generated `dist/` into the installed copy before building the
demo:

```bash
# from the repository root
npm run build
rsync -a --delete dist/ web/node_modules/react-liquid-glass-component/dist/
```

If the installed copy is missing or stale, reinstall from `web/` with `yarn install` and
repeat the root build/sync step. The sync updates only `dist/`; if the library's
`package.json` exports or version change, reinstall the local dependency and verify the
installed `package.json` reflects those changes as well.

The package version in this release candidate is `0.7.0`. The latest published release is
`0.6.0` until the npm publish gate runs. Version `0.7.0` includes the managed scene, Studio material
exports, interactive glare, layered foreground experiments, the `maxCanvasPixels` scene budget,
`ScrollEdge`, packaged `SegmentedControl` and `TabBar`, standalone media optics for WebKit and
Firefox, bounded scene-compiler snapshots for marked generic containers, shared container
snapshot storage, live child invalidation, the container verification script, conic and
repeating gradients, layered gradient geometry, four-value background positions, `space` and
`round` repeats, `calc()` gradient stops, background blend modes, advanced clip-path and legacy
clip support, multi-layer gradient masks, combined text shadows/strokes/gradient fills and
solid, dotted, dashed and wavy text decorations, simple border-image slices including `round` and `space` repeats, dashed, dotted and double borders, unequal
rounded border widths, static list markers including decimal-leading-zero, Greek and lower/upper latin aliases, pseudo-element generated text with bounded strings, escapes and supported decorations and single URL backgrounds with supported size, position and repeat modes, leaf element color filters, static leaf transforms, extended backdrop-filter
chains, a proven open Shadow DOM subset, proven direct stacking order, bounded container
overflow paint bounds with region-aware sampling, and the CSS coverage fixture. Group color
filters, `mix-blend-mode`, group transforms, URL or complex masks, custom list markers, rich
inline text, closed Shadow DOM and cross-boundary stacking remain fallback boundaries. The package includes `AGENT-GUIDE.md` in its tarball.
Restore the published dependency and run `yarn install` inside `web/` before deploying the demo.
After building the root package, clear `web/.next` when the bundled local dependency changes so
Next does not reuse an old webpack chunk.

`maxCanvasPixels` defaults to 2,000,000 and is capped at 4096². Raising it can make a scene use
device DPR on high-density displays, but it also increases WebGL memory and render cost. Treat it
as an explicit device-tested setting rather than a universal quality switch.

Protected native controls use `data-liquid-glass-ignore` directly on an input or textarea with
`contain: paint`; the marker must exist from the first render. `allowViewportClip` is opt-in and
uses edge-clamped samples at the viewport edge. Both features are conservative and can report
native fallback when their bounds cannot be proven.

---

## Scripts

| Script       | Command                                        | Description                             |
| ------------ | ---------------------------------------------- | --------------------------------------- |
| `dev`        | `tsup --watch`                                 | Watch mode — rebuilds `src/` on changes |
| `build`      | `tsup`                                         | Production build → `dist/`              |
| `typecheck`  | `tsc --noEmit`                                 | TypeScript type checking                |
| `test`       | `vitest run`                                   | Run tests once                          |
| `test:watch` | `vitest`                                       | Watch mode for tests                    |
| `lint`       | `eslint src --ext .ts,.tsx`                    | ESLint check                            |
| `format`     | `prettier --write "src/**/*.{ts,tsx,json,md}"` | Auto-format code                        |

---

## Development Workflow

### 1. Watch component changes

```bash
npm run dev
```

Rebuilds `dist/` automatically when `src/` changes.

### 2. Demo site (`web/`)

```bash
cd web
yarn install
yarn dev
```

Opens at `http://localhost:3000`. The demo uses Next.js App Router. Its own UI still uses
`styled-components`, but the library no longer depends on it.
Interactive pages import the library through `@/components/liquid-glass-client`; do not
import the package directly from a server page. For a production-style local build use
the webpack builder:

```bash
LIQUID_GLASS_DIST_DIR=.next-preview-local yarn build --webpack
LIQUID_GLASS_DIST_DIR=.next-preview-local yarn start
```

The custom `LIQUID_GLASS_DIST_DIR` keeps a preview build separate from another running
Next process. The repository's current Next/font setup is verified with `--webpack`, and
`web/vercel.json` uses the same builder for the hosted demo.

### 3. Run tests

```bash
npm test
```

Tests use Vitest + jsdom + Testing Library. A `ResizeObserver` mock is provided in `src/setupTests.ts`.

### 4. TypeScript check

```bash
npm run typecheck
```

TypeScript strict mode is enabled. Check the library builds cleanly before publishing.

### 5. Lint

```bash
npm run lint
```

---

## Build Output

`npm run build` produces two library entry points:

| File                                               | Format                                                         | Size |
| -------------------------------------------------- | -------------------------------------------------------------- | ---- |
| `dist/index.js` / `dist/index.cjs`                 | Main ESM/CommonJS bundle; lazy scene, container and 3D chunks | —    |
| `dist/scroll-edge.js` / `dist/scroll-edge.cjs`     | `react-liquid-glass-component/scroll-edge` ESM/CommonJS bundle | —    |
| `dist/index.d.ts` / `dist/index.d.cts`             | Main TypeScript declarations                                   | —    |
| `dist/scroll-edge.d.ts` / `dist/scroll-edge.d.cts` | ScrollEdge declarations                                        | —    |

Bundles are tree-shaken and minified. Source maps are disabled. `react` and `react-dom` are
externalized by tsup and remain peer dependencies. The package has zero runtime dependencies.
ESM entries use browser-only dynamic imports for the container snapshot, scene
compiler/renderer and the shared 3D runtime chunk; the root entry stays small while CJS remains
single-file. Pure 2D managed scenes and containers request no 3D chunk. The CSS background fast
path stays synchronous. The build prepends `'use client';` to both ESM and CJS entry files; run
`node scripts/check-dist.mjs` to verify the directive prologue, public exports, empty runtime
dependency list and absence of html2canvas references. The library's component CSS is bundled
with the component output; `react-liquid-glass-component/styles.css` is also available when a
consumer wants to load the static rules explicitly. Each standalone `LiquidGlass` and each `ScrollEdge` renders its own
static `<style>` tag; managed panes inside one `LiquidGlassScene` share the scene's style tag. The
components still use dynamic `style` attributes, so this import does not suppress those tags or
satisfy a CSP that blocks inline style attributes. Set `includeStyles={false}` on each standalone
`LiquidGlass` or `ScrollEdge` when using the external stylesheet. Set it on `LiquidGlassScene` to
cover the scene and its managed panes.

---

## Publish to npm

```bash
# 1. Verify everything
npm run lint
npm run typecheck
npm run test
npm run build
npm pack --dry-run   # Check tarball contents

# 2. Bump version (patch/minor/major)
npm version patch --no-git-tag-version    # choose the next release version
# or: npm version minor --no-git-tag-version

# 3. Publish
npm publish

# 4. (Optional) After committing the version change, tag that commit
git tag vX.Y.Z
git push origin vX.Y.Z
```

### what gets published

`npm pack --dry-run` shows exactly which files will be in the tarball:

- `dist/` (main and ScrollEdge compiled output)
- `README.md`
- `AGENT-GUIDE.md`
- `THIRD_PARTY_NOTICES.md`
- `LICENSE`
- `package.json`

No source files, configs, or demos are included. Runtime `dependencies` stays empty.

---

## Verification Checklist (pre-publish)

- [ ] `npm run lint` — 0 errors, 0 warnings
- [ ] `npm run typecheck` — 0 errors
- [ ] `npm run test` — all tests pass
- [ ] `npm run build` — ESM + CJS + .d.ts generated
- [ ] `node scripts/check-dist.mjs` — entry and client directive contract passes
- [ ] `npm pack --dry-run` — includes `dist/`, `AGENT-GUIDE.md` and `THIRD_PARTY_NOTICES.md`, zero runtime dependencies
- [ ] `npm run build`, then sync `dist/` into `web/node_modules/react-liquid-glass-component/dist/` or reinstall the local dependency and clear `web/.next`
- [ ] `cd web && yarn lint` — demo lint passes
- [ ] `cd web && LIQUID_GLASS_DIST_DIR=.next-preview-check yarn build --webpack` — demo site builds
- [ ] `cd web && node scripts/verify-responsive-pages.mjs <url>` — responsive checks pass
- [ ] `node scripts/perf-gate.mjs bundle --baseline <published-version> --out <tmp>/bundle.json` — record bundle delta as informational

## Browser verification matrix

Browser probes use a root dev-only `playwright` dependency. Install browser binaries once:

```bash
npx playwright install chromium webkit
```

Install Firefox as well for the optional Firefox matrix run:

```bash
npx playwright install firefox
```

Run the shared runner from `web/`:

```bash
node scripts/verify-browser-matrix.mjs --engine chromium
node scripts/verify-browser-matrix.mjs --engine webkit
node scripts/verify-browser-matrix.mjs --engine chromium --only 3d-coverage,contained-scroll
```

Add `--only 3d-coverage,contained-scroll` for the scene scroll containment proof. The standalone
contained scroll script is `cd web && node scripts/verify-contained-scroll.mjs`. It renders 2D
and shared 3D managed scenes inside bordered 160px hosts and verifies absolute host-local canvases,
content-box alignment, zero scene-frame events during scroll and stability after a non-scroll
recompile. See the Scene canvas scroll containment invariants section in `AGENT-GUIDE.md` before
changing scene canvas or projected 3D code.

The runner writes structured JSON outside the repository with engine, probe name, checks, console
and page errors, resource requests and duration. Existing standalone Chromium scripts keep
working through agent-browser. `verify-lazy-3d.mjs` uses Playwright for Chromium and WebKit and
no longer needs `PLAYWRIGHT_CORE_PATH`.

Root checks are `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`,
`node scripts/check-dist.mjs`; web checks are `yarn lint` and `yarn build --webpack`. No commit,
push, publish or deploy happens without explicit order.

## CI workflows

`.github/workflows/ci.yml` runs root checks on Node 22 and a demo job that downloads the freshly
built root `dist/`, installs `web/` with `yarn install --frozen-lockfile`, syncs the dist into the
installed package location, runs `yarn lint` and `LIQUID_GLASS_DIST_DIR=.next-ci yarn build
--webpack`. The workflow contains no publish, deploy or secret steps.

Local equivalents are the commands in this guide. The workflow was validated locally with a
YAML parser, local command runs and a check for publish, deploy or secret steps. `actionlint` was
unavailable locally. A GitHub-hosted run is required before claiming CI is green; current status is
locally validated only.

Firefox launches on macOS 27 through the runner's temporary `CFFIXED_USER_HOME` workaround and
passes 3D coverage, CSS coverage, container backdrop, managed scene, contained scroll and lazy
runtime probes. Run the browser matrix locally with `node scripts/verify-browser-matrix.mjs --engine chromium|webkit|firefox`.

The manual real iPhone checklist is in `docs/knowledge/device-checklist.md`.
A physical iPhone Chrome iOS 27.2.1 automatic run on 2026-12-30 recorded all
automatic checks passing; manual checklist rows and Safari remain unverified.
Headless runs never prove thermal behavior.

## Plan 09 lazy 3D runtime checks

Run `cd web && node scripts/verify-lazy-3d.mjs` for Chromium and
`node scripts/verify-lazy-3d.mjs --engine webkit` for WebKit. The probe bundles local source with
code splitting and serves fixtures that prove 2D scenes and containers request no 3D chunk, 3D
scenes and containers share one 3D chunk request, and forced failure reports an explicit reason
with a working retry. Record report-only bundle splits with
`node scripts/measure-lazy-split.mjs --out <tmp>/split.json` and
`node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`.
No threshold or gate is attached.

## Plan 08 core engine checks

Plan 08 uses `npx vitest run src/__tests__/plane-intersection.test.ts
src/__tests__/projected-plane-plan.test.ts
src/__tests__/containing-block-3d.test.ts
src/__tests__/projected-plane-cache.test.ts
src/__tests__/scene-performance-diagnostics.test.ts` plus the full root and web
checks. The 3D coverage lever now contains 141 checks covering sliced crossing
preserve-3d planes, a three-plane fan, coplanar overlap, masked crossing planes,
near-plane and over-budget slicing fallback, bounded near-plane crossing, nested
preserve-3d projection, painted preserve-3d containers including border-image
positive and unavailable source fallback, inner perspective fixed anchors
(positive and negative), viewport-host fixed 3D roots with scroll stability,
proven fixed/absolute containing blocks (positive and negative), projected
plan/capture reuse counters and DOM mutation invalidation of a reused projected
capture.
The optional `?glassPerf=1` report exposes `cache.projectedPlanHits`,
`cache.projectedPlanMisses`, `cache.projectedCaptureReuses` and
`cache.projectedCaptureMisses` per session plus bounded `runtime3d.requests`,
`runtime3d.ready` and `runtime3d.failed` counters without thresholds or gates.
