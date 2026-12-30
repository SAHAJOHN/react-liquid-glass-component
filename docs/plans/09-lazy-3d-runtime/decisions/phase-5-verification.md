# Plan 09 phase 5 verification

Date: 2026-12-30
Status: verified locally; uncommitted and unreleased

## Static checks

| Check | Result |
| --- | --- |
| `npm test` | 192 files, 2761 tests passed |
| `npm run typecheck` | passed |
| `npm run lint` | passed |
| `npm run build` | passed |
| `node scripts/check-dist.mjs` | passed |
| `cd web && yarn lint` | passed with the existing `<img>` warning in `web/app/lab/page.tsx` |
| `cd web && LIQUID_GLASS_DIST_DIR=.next-preview-plan09 yarn build --webpack` | passed |

## Browser probes

| Probe | Chromium | Playwright WebKit |
| --- | --- | --- |
| `web/scripts/verify-lazy-3d.mjs` | 47 checks, zero console errors | 47 checks, zero console errors |
| `web/scripts/verify-3d-coverage.mjs` | 72 checks | 72 checks |
| `web/scripts/verify-css-coverage.mjs` | 131 checks | 129 checks |
| `web/scripts/verify-container-backdrop.mjs` | 32 checks | 32 checks |
| `web/scripts/verify-managed-scene.mjs` | 82 assertions, 473 refracted text pixels, 8 invalidations | stops at `Legacy blur changes rendered pixels: 0` |

The lazy probe covers 2D and 3D managed scenes, 2D and 3D container snapshots,
shared loads for two concurrent scenes and two concurrent containers, and a
forced loader failure with a successful retry through the real compiler and
loader host contract. It also records pixel probes for the container center,
edge and outside region. Raw outputs are under the session temp directory:
`lazy-3d-chromium-final.json`, `lazy-3d-webkit-final.json` and
`plan09-webkit-regression.json`.

## Report-only bundle measurements

Perf-gate against published `0.6.0`:

| Metric | 0.6.0 | Plan 09 | Delta |
| --- | ---: | ---: | ---: |
| Raw ESM dist gzip | 189467 | 229637 | +21.2% |
| Consumer metric gzip | 187026 | 223229 | +19.36% |

Splitting-aware source measurement:

| Measurement | Before | After | Delta | 3D modules before | 3D modules after |
| --- | ---: | ---: | ---: | ---: | ---: |
| `scene-2d-eager` reachable gzip | 165429 | 156392 | -9037 (-5.46%) | 7 | 0 |
| `container-2d-eager` reachable gzip | 172635 | 164955 | -7680 (-4.45%) | 7 | 0 |
| `liquid-glass-eager` reachable gzip | 16109 | 16109 | 0 | 0 | 0 |
| `scene-3d-module` reachable gzip | 20166 | 20168 | +2 | 7 | 7 |

The dist 3D runtime chunk measures 12692 gzip bytes. Paired dist-based
`LiquidGlass`-only eager gzip moved from 49812 bytes at commit `27796da` to
50408 bytes here (+596 bytes, +1.2%) through the shared 3D runtime loader entry
inside the already eager loader module. No 3D module enters eager reachability.
All bundle values are report-only with no threshold or gate.

## Report-only workload measurements

Local split-fixture server at 1280x900, report only:

| Scenario | Chromium ready ms | WebKit ready ms | Chromium frame p50/p95 ms | WebKit frame p50/p95 ms |
| --- | ---: | ---: | ---: | ---: |
| `scene-2d` | 191.2 | 210 | 16.7 / 16.8 | 10 / 12 |
| `scene-3d` | 172.8 | 178 | 16.7 / 16.7 | 10 / 11 |
| `scene-shared` | 182.4 | 190 | 16.7 / 16.8 | 10 / 11 |
| `container-2d` | 9.8 | 12 | 16.7 / 16.7 | 10 / 11 |
| `container-3d` | 24.9 | 28 | 16.7 / 16.8 | 10 / 11 |
| `container-shared` | 26.7 | 30 | 16.7 / 16.8 | 10 / 11 |

Ready time includes local chunk fetch. Frame intervals in headless Chromium and
WebKit do not establish real device thermal behavior.

## Unverified boundaries

Firefox launch failed with `Could not find profile folder` on the cached
Firefox build. Real iPhone Safari sharpness, glass quality, scroll, interaction
and thermal behavior remain unverified without hardware. The WebKit managed
scene probe failure at `Legacy blur changes rendered pixels: 0` remains a known
probe limitation and is not counted as a pass.

## Commands

```bash
npm test
npm run typecheck
npm run lint
npm run build
node scripts/check-dist.mjs
node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/plan09-final-bundle.json
node scripts/measure-lazy-split.mjs --out <tmp>/plan09-final-split.json
cd web
node scripts/verify-lazy-3d.mjs
PLAYWRIGHT_CORE_PATH=<path> node scripts/verify-lazy-3d.mjs --engine webkit
node scripts/verify-3d-coverage.mjs
node scripts/verify-css-coverage.mjs
node scripts/verify-container-backdrop.mjs
node scripts/verify-managed-scene.mjs
yarn lint
LIQUID_GLASS_DIST_DIR=.next-preview-plan09 yarn build --webpack
```
