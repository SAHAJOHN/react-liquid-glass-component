# Plan 10 phase 5 verification

Date: 2026-12-30
Status: verified locally; uncommitted and unreleased

## Static checks

| Command | Result |
| --- | --- |
| `npm test` | 193 files, 2766 tests passed |
| `npm run typecheck` | passed |
| `npm run lint` | passed |
| `npm run build` | passed |
| `node scripts/check-dist.mjs` | passed, 4 entries expose use client and expected exports |
| `cd web && yarn lint` | passed with the existing `<img>` warning in `web/app/lab/page.tsx` |
| `cd web && LIQUID_GLASS_DIST_DIR=.next-ci yarn build --webpack` | passed with synced local dist |

## Browser matrix

| Probe | Chromium | Playwright WebKit | Firefox 162.0 |
| --- | ---: | ---: | ---: |
| 3D coverage | 73 pass, 0 errors | 73 pass, 0 errors | 73 pass, 0 errors |
| CSS coverage | 131 pass, 0 errors | 129 pass, 0 errors | stops at `List marker paints the disc pixel` |
| Container backdrop | 32 pass, 0 errors | 32 pass, 0 errors | 32 pass, 0 errors |
| Managed scene | 82 pass, 0 errors | 82 pass, 0 errors | 82 pass, 0 errors |
| Contained scene scroll | 12 pass, 0 errors | 12 pass, 0 errors | 12 pass, 0 errors |
| Lazy 3D runtime | 47 pass, 0 errors | 47 pass, 0 errors | 47 pass, 0 errors |

Raw JSON outputs and logs are under the session temp directory `plan10/phase5`.
Chromium and WebKit full matrix both exited zero. Firefox exited nonzero only
for the documented CSS coverage list marker pixel assertion.

Managed scene matrix details:

- Chromium: 82 assertions, 474 refracted text pixels, 8 asset invalidations.
- WebKit: 82 assertions, 460 refracted text pixels, 8 asset invalidations.
- Firefox: 82 assertions, 566 refracted text pixels, 8 asset invalidations.

## Standalone probe scripts

| Script | Result |
| --- | --- |
| `verify-glass-edges.mjs` | pass, glass edge continuity |
| `verify-glass-interior.mjs` | pass, whole-pane refraction |
| `verify-glass-thickness.mjs` | pass, 135 assertions |
| `verify-ios-lens.mjs` | pass, 9 checks |
| `verify-viewport-assets.mjs` | pass, 95 checks |
| `verify-showcase-renderer.mjs` | pass, 97 assertions, 52 refracted text pixels, 20 GPU copies |
| `verify-responsive-pages.mjs http://127.0.0.1:3101` | pass, 33 route/viewport combinations and interactions |
| `verify-scene-shadow.mjs` | pass, 10 CSS/canvas shadow comparisons |
| `verify-studio-renderer.mjs` | skipped, `LIQUID_GLASS_REFERENCE` unset and no reference checkout passed |

The matrix covers `verify-3d-coverage.mjs`, `verify-css-coverage.mjs`,
`verify-container-backdrop.mjs`, `verify-managed-scene.mjs` and
`verify-lazy-3d.mjs` without changing their assertions. Standalone Chromium
probes through agent-browser keep working.

## Lab and cleanup verification

`?case=3d-coverage` and `?case=lazy-runtime` loaded in Chromium and Playwright
WebKit with zero console or page errors. The lazy runtime view emitted
`2D scene: ready`, then `3D scene A/B: pending (3D runtime is loading)` and
`3D scene A/B: ready`, and listed 13 loaded script resource names. The 3D
coverage lab has the intersecting preserve-3d, nested preserve-3d, bounded
near-plane clip, fixed descendant, unproven fixed containing-block and 3D glass
pane fallback fixtures.

`web/components/showcase/animated-background.tsx` was removed after a
repository-wide search found zero imports; the only remaining reference is a
dead CSS selector in `verify-responsive-pages.mjs`. `src/scene/scene-3d-plan.ts`
and `src/scene/scene-3d-pass.ts` stay reserved for Plan 12 and are imported only
by their tests. No other unimported component was found.

## CI validation

Both `.github/workflows/ci.yml` and `.github/workflows/browser-probes.yml`
parsed with `js-yaml`. Their local command sequences passed, the root artifact
handoff and dist sync were reproduced locally and the browser workflow matrix
commands pass for Chromium and WebKit. `actionlint` was unavailable locally.
A search found no publish, deploy, Vercel or secret references in workflow
files. No GitHub-hosted run was possible, so CI stays locally validated only.

## Report-only bundle measurements

Commands:

```text
node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle-final.json
node scripts/measure-lazy-split.mjs --out <tmp>/split-final.json
```

| Metric | 0.6.0 | Plan 10 | Delta |
| --- | ---: | ---: | ---: |
| Raw ESM dist gzip | 189467 | 229864 | +21.32% |
| Consumer metric gzip | 187026 | 223492 | +19.5% |

| Split measurement | Plan 09 | Plan 10 | Delta | 3D modules |
| --- | ---: | ---: | ---: | ---: |
| `liquid-glass-eager` reachable gzip | 16109 | 16190 | +81 | 0 |
| `scene-2d-eager` reachable gzip | 156392 | 156466 | +74 | 0 |
| `container-2d-eager` reachable gzip | 164955 | 165029 | +74 | 0 |
| `scene-3d-module` reachable gzip | 20168 | 20168 | 0 | 7 |

The dist 3D runtime chunk is 12,767 gzip bytes. All bundle values are report-only
with no threshold or gate added.

## Report-only workload measurements

Lazy probe local server at 1280x900:

| Scenario | Chromium ready ms | WebKit ready ms | Firefox ready ms |
| --- | ---: | ---: | ---: |
| `scene-2d` | 1101.9 | 203 | 187 |
| `scene-3d` | 1150.2 | 172 | 178 |
| `scene-shared` | 1631.9 | 188 | 209 |
| `container-2d` | 268.5 | 12 | 12 |
| `container-3d` | 338.9 | 28 | 26 |
| `container-shared` | 339.4 | 33 | 31 |

Chromium frame intervals stayed at 16.7 ms p50 and p95. WebKit and Firefox
stayed at 10 ms p50 and 10 to 12 ms p95. Playwright Chromium headless shell
timings are not directly comparable to the earlier agent-browser record.

## Unresolved proof items

| Item | Exact error or status | Impact | Decision |
| --- | --- | --- | --- |
| Firefox CSS coverage | `List marker paints the disc pixel` | Firefox CSS coverage parity unverified | Keep assertion explicit; Firefox excluded from scheduled workflow |
| Studio reference probe | `LIQUID_GLASS_REFERENCE` unset | External reference comparison not rerun | Recorded skipped; no reference checkout available |
| GitHub-hosted CI | No remote run | CI green not proven remotely | Locally validated only |
| Real iPhone device behavior | All checklist rows unverified | Thermal and Safari behavior unproven | Tracked in `docs/knowledge/device-checklist.md` |

No commit, push, publish, deploy or version bump occurred. `web/public/__review__/`
stays untracked and every browser session opened for verification was closed.
