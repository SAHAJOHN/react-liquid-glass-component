# Phase 4 budgets and fallback order

Date: 2026-12-29

## Budgets

`CONTAINER_SNAPSHOT_BUDGET` in `src/container-snapshot.ts` limits a container snapshot to:

- maximum width 2048 CSS px;
- maximum height 2048 CSS px;
- maximum area 1,500,000 CSS px;
- maximum node count 600 including the container root.

Containers over a limit skip compilation and return `unsupported`, which lets the capture seam
fall back without producing a partial bitmap.

## Fallback order

1. Snapshot route when the marked container has visual descendants and passes budgets.
2. Own CSS background painter when the snapshot route returns `unsupported`.
3. CSS frost and rim when both routes are unsupported.

Snapshot issues are reported as `loading` only when every compiler issue mentions loading.
Otherwise the route becomes unsupported, cached snapshot pixels are cleared and the capture
wrapper remembers the fallback until the snapshot store notifies a later mutation, asset change
or resize. Simple background containers never call the compiler.

## Verification

- `container-capture.test.ts` verifies CSS fast path does not acquire a snapshot, unsupported
  snapshot falls back to CSS background, fallback retries after invalidation and dual failure
  returns `unsupported`.
- `container-snapshot.test.ts` verifies pixel and node budgets skip compilation, renderer failure
  clears state and reset recovers.
- Chromium container script verifies filtered child content falls back to CSS background and
  radial background plus unsupported child reports unsupported.
- WebKit lab script verifies unsupported pane loses the WebGL class while retaining the media
  fallback class and no console errors.
