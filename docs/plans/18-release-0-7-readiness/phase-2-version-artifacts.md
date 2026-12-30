# Phase 2: version bump and release artifacts

[Back to overview](overview.md)

## Goal

Prepare the `0.7.0` package artifact and verify it in a clean consumer fixture
before any publish action.

## Changes

- After explicit version-bump order, update root `package.json` version from
  `0.6.0` to `0.7.0`; do not add runtime dependencies or change exports and
  peer ranges.
- Update release/version references in docs that describe the current
  published version; keep historical performance and plan records intact.
- Run `npm run build`, `node scripts/check-dist.mjs` and `npm pack --dry-run`.
- Produce a local tarball into the session temp directory and inspect its file
  list, package metadata, ESM/CJS/d.ts entries and stylesheet.
- Install the local tarball into a clean temp consumer fixture and smoke test
  SSR/CSR exports, `LiquidGlass`, `LiquidGlassScene`, `ScrollEdge` and style
  injection.
- Record tarball size, file list, checksum and report-only bundle values in
  `decisions/phase-2-artifacts.md`.
- Leave `web/package.json` pinned to the published dependency until Phase 4.

## Data structures

- `ReleaseArtifact { version; tarball; tarballBytes; files; checksum; smokeResult }`.
- `VersionBumpDecision { from; to; orderReference; timestamp }`.

## Verification

Run full root checks, dist contract, `npm pack --dry-run`, local tarball
inspection and temp consumer smoke checks. No npm publish occurs in this phase.

## Dependencies and owner

Wave 2 after Phase 1. Owned by `@documentation` and `@comprehensive-script`.
Requires explicit version-bump order.
