# Phase 6 verification, measurements and documentation

Date: 2026-12-30
Status: completed locally; uncommitted and unreleased

## Verification evidence

- Root suite: 194 files, 2,900 tests passed.
- `npm run typecheck`, `npm run lint`, `npm run build` and
  `node scripts/check-dist.mjs` passed.
- Web `yarn lint` passed with the existing `<img>` warning in
  `web/app/lab/page.tsx`. `LIQUID_GLASS_DIST_DIR=.next-plan19 yarn build --webpack`
  passed; `.next-plan19` was removed and `web/tsconfig.json` restored.
- Browser matrix raw JSON is outside the repository at
  `/private/var/folders/nd/w8y2d9px6ng4ztssf38ml5bw0000gn/T/opencode/plan19-final/`.
  All engines passed with zero errors:

| Probe | Chromium | WebKit | Firefox |
| --- | ---: | ---: | ---: |
| 3D coverage | 141 | 141 | 141 |
| CSS coverage | 202 | 202 | 200 |
| Container backdrop | 32 | 32 | 32 |
| Managed scene | 82 | 82 | 82 |
| Contained scroll | 12 | 12 | 12 |
| Media optics sharing | 5 | 14 | 14 |
| Lazy 3D runtime | 57 | 58 | 58 |

Baseline Phase 0 counts were 3D 135 each and CSS 157 Chromium / 155 WebKit /
157 Firefox. Existing counts did not drop and the new positive and negative
fixtures contributed the additional coverage checks.

## Report-only measurements

Measured with `scripts/perf-gate.mjs bundle --baseline 0.6.0` and
`scripts/measure-lazy-split.mjs`:

| Measurement | Before Plan 19 (Plan 17) | After Plan 19 |
| --- | ---: | ---: |
| Raw ESM gzip vs 0.6.0 baseline 189,467 | 238,082 | 238,813 |
| Consumer gzip vs 0.6.0 baseline 187,026 | 230,882 | 231,609 |
| `liquid-glass-eager` reachable gzip | 10,720 | 10,721 |
| `scene-2d-eager` reachable gzip | 159,627 | 160,482 |
| `container-2d-eager` reachable gzip | 168,190 | 169,044 |
| Standalone optics runtime | 5,822 | 5,822 |
| 3D module | 21,846 | 21,846 |

No threshold or gate was added.

## Documentation

Updated `README.md`, `AGENT-GUIDE.md`,
`docs/knowledge/api.md`, `docs/knowledge/architecture.md`,
`docs/knowledge/performance.md`, `docs/knowledge/setup.md`,
`docs/knowledge/canvas-showcase.md` and the lab fixtures for the new marker,
pseudo and preserve-3d box border-image support and remaining fallback
boundaries.

## Remaining

- Custom counters, external marker images, `list-style-position: inside`,
  unsupported pseudo content functions, newline or unsupported escapes,
  unavailable images, over-budget tiling, unsupported decorations, complex paint
  on preserve-3d containers and 3D glass panes remain explicit native fallback.
- Real iPhone behavior remains unverified without hardware; headless runs
  cannot prove real Safari or thermal behavior.
- No commit, push, publish, deploy or version bump occurred.
