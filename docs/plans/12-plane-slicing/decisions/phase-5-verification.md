# Phase 5 verification, measurements and docs

## Probe and engine matrix

`web/scripts/verify-3d-coverage.mjs` grew from 105 to 133 checks. Engine
results: Chromium 133 3D, 131 CSS, 32 container, 82 managed scene, 12 contained
scroll, 47 lazy runtime; WebKit 133 3D, 129 CSS, 32 container, 82 managed scene,
12 contained scroll, 47 lazy runtime; Firefox 133 3D, 32 container, 82 managed
scene, 12 contained scroll, 47 lazy runtime with CSS coverage still stopped at
`List marker paints the disc pixel`. All passing probes reported zero errors.

## Root and web checks

- `npm test`: 193 files, 2,793 tests passed.
- `npm run typecheck`, `npm run lint`, `npm run build` and
  `node scripts/check-dist.mjs` passed.
- `cd web && yarn lint` passed with the existing image warning.

## Report-only measurements

Against baseline 0.6.0: raw ESM gzip 189,467 -> 236,269 bytes (+24.7%);
consumer gzip 187,026 -> 229,633 bytes (+22.78%); managed scene 2D reachable
158,389 bytes; container 2D reachable 166,955 bytes; 3D runtime module 21,846
bytes. Both 2D reachable sets contain zero 3D modules. No threshold or gate was
added.

No commit, push, publish, deploy or version bump occurred.
