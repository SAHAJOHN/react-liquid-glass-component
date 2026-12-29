# Phase 6 shared snapshots and measured bundle

Date: 2026-12-29

## Implementation

- `src/container-snapshot.ts` stores snapshot entries in a module WeakMap keyed by the marked
  container element. Multiple panes acquire leases on the same entry.
- One compile and one snapshot render per container revision feeds all subscribed panes. Each
  pane copies the cached container bitmap into its own sample region, preserving independent
  pane bounds and optics renderers.
- The entry watches one mutation observer, one static marker observer and one resize observer
  set. The last lease disposal disposes the compiler, observers, video listeners and snapshot
  canvas.
- Tests verify two leases share one compile and one render until compiler invalidation, then
  recompile and rerender once for both. Disposal keeps the entry alive until the last lease is
  released.

## Performance measurement

- Bundle command:
  `node scripts/perf-gate.mjs bundle --baseline 0.5.0 --out <tmp>/rlh-container-bundle.json`.
- Consumer core gzip baseline 147,476 bytes, current 149,170 bytes, delta +1.15% against the
  +2% guard. PASS.
- Raw dist ESM gzip baseline 149,724 bytes, current 151,491 bytes, delta +1.18%, informational.
- Browser performance and parity measurements are recorded in phase 8. No perf gate threshold was
  changed.
