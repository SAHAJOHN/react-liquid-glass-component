# Phase 2 release artifacts: 0.7.0

Date: 2026-12-30T15:01:56Z
Order: user requested "commit, push, deploy bump version เลย"
Decision: bump root package version from `0.6.0` to `0.7.0` (no runtime
dependencies, peer ranges unchanged). Published registry version remains
`0.6.0`; npm publish was not ordered and the npm token currently returns 401.

## Verification

- `npm run typecheck`: pass
- `npm run lint`: pass
- `npm test`: pass, 194 files and 2,900 tests
- `npm run build`: pass
- `node scripts/check-dist.mjs`: pass, 4 entries expose "use client" and
  expected exports
- `npm pack --dry-run`: pass, 34 files, zero runtime dependencies
- Web lint and webpack build with the restored published `0.6.0` demo
  dependency: pass with the existing `<img>` warning in `web/app/lab/page.tsx`

## Local tarball

Path (session temp outside repo):
`/private/var/folders/nd/w8y2d9px6ng4ztssf38ml5bw0000gn/T/opencode/release-0.7.0/react-liquid-glass-component-0.7.0.tgz`

- Size: 506,096 bytes
- SHA-256: `c7e59bd62294971868ce2b0202c74eadfde27625e43c5b9f22a9f6d5e898a91a`
- Files: `dist/` ESM and CJS entries, declarations, styles and lazy chunks,
  `README.md`, `AGENT-GUIDE.md`, `THIRD_PARTY_NOTICES.md`, `LICENSE`,
  `package.json`
- Clean temp consumer smoke test against the tarball: `version 0.7.0`, 7
  required exports present, SSR renders `LiquidGlass` and
  `LiquidGlassScene` with pending scene attribute, CJS exports load,
  `styles.css` present, runtime dependencies empty

## Gate status

- Commit, push, version bump and demo deploy: ordered.
- npm publish and tag push: not ordered; left open.
- Demo deploy uses the repository's existing Vercel flow. `web/package.json`
  remains pinned to the published `0.6.0` dependency until `0.7.0` is
  published.
