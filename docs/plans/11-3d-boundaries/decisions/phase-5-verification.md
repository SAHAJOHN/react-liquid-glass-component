# Phase 5 verification, measurements and docs

## Browser probe

`web/scripts/verify-3d-coverage.mjs` grew from 73 to 105 checks. New checks
cover painted preserve-3d positive depth order, gradient border box paint,
transformed container, mask, filter and direct text fallbacks, inner fixed
anchor positive and negative fixtures, viewport-host fixed 3D root scroll
stability and the exact unanchored fallback issue.

## Engine matrix

| Engine | 3D coverage | CSS coverage | Container | Managed scene | Contained scroll | Lazy runtime |
| --- | --- | --- | --- | --- | --- | --- |
| Chromium | 105 | 131 | 32 | 82 | 12 | 47 |
| WebKit | 105 | 129 | 32 | 82 | 12 | 47 |
| Firefox | 105 | stopped at `List marker paints the disc pixel` | 32 | 82 | 12 | 47 |

All passing probes reported zero console errors. Raw JSON was written outside
the repository under the session temp directory.

## Root and web checks

- `npm test`: 194 files, 2,808 tests passed.
- `npm run typecheck`, `npm run lint`, `npm run build` and
  `node scripts/check-dist.mjs` passed.
- `cd web && yarn lint` passed with the existing `<img>` warning.
- `LIQUID_GLASS_DIST_DIR=.next-plan11 yarn build --webpack` passed; the build
  directory was removed and `web/tsconfig.json` restored.

## Report-only measurements

- Raw dist ESM gzip total 189,467 bytes at baseline 0.6.0, 232,756 bytes now.
- Consumer gzip 187,026 bytes at baseline, 226,063 bytes now.
- Lazy split: `LiquidGlass` eager reachable 16,189 bytes; managed scene 2D
  reachable 158,093 bytes; container 2D reachable 166,656 bytes; 3D runtime
  module 21,051 bytes across 7 3D modules. Both 2D reachable sets contain zero
  3D modules. No threshold or gate was added.

## Status

No commit, push, publish, deploy or version bump occurred. Real iPhone behavior
remains unverified without physical hardware.
