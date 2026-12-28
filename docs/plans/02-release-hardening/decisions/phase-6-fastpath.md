# Phase 6 fast path coverage

Date: 2026-12-28

## Coverage matrix

| Case | Fast pane | Fast clip | Fallback behavior |
| --- | --- | --- | --- |
| Regular scene, owner present, translation-only transform | Patches rectangle, radius, optics and studio fields | Patches clip rectangles and radii for multiple owners, nested opacity groups and document scroll offsets | None when patch succeeds |
| Inline style attribute inside fast pane or fast clip subtree | Ignored by scene mutation observer | Ignored by scene mutation observer | No compile |
| Other attributes such as `aria-expanded` | Not ignored by mutation observer | Not ignored | One dirty compile |
| `scene.refresh` with both fast pane and fast clip markers | Patches glass item and clips in one scene update and one renderer setScene | Same update | No compile |
| Missing owner in compiled scene | Not patched | Not patched | Controller invalidates and next frame compiles |
| Missing fast pane marker | Not patched | Normal compile handles clips | Controller invalidates and next frame compiles |
| `glass-only` presentation | Refresh returns false | Same | Controller invalidates and next frame compiles |
| Region-rendered or scroll-certified scene | `patchFastPaneScene` returns null | Same | Normal dirty compile |
| Layered foreground | Uses regular scene presentation; not extended or asserted in this pass | Same | Existing scene path unchanged |

## Tests

- `src/__tests__/scene-fast-path-integration.test.tsx`: 5 controller-level tests using mocked
  compiler and renderer around real `LiquidGlassScene` and `LiquidGlass`. Covers ignored style
  mutations, combined refresh of glass and clip rectangles with radius update, aria compile,
  missing owner fallback, missing marker fallback and glass-only fallback.
- `src/__tests__/scene-fast-pane.test.ts`: existing pane tests plus multi-owner clips, nested
  opacity group clip, document-space scroll offset and empty-element patch null result.
- Runtime drag behavior was not re-measured after this test-only pass because no production fast
  path code changed; the parity push recorded 2 to 3 scene generations across 90 drag frames.
