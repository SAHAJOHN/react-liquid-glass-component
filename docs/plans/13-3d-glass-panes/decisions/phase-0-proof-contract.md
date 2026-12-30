# Phase 0 proof contract and baseline

## Baseline

- A managed `LiquidGlass` pane with a 3D transform reports
  `Rotated, skewed, mirrored or perspective transforms require native HTML
  rendering` and emits no projected pixels.
- The existing lab `3D glass pane fallback` card and probe check cover a
  perspective-rotated pane. Added nested preserve-3d, gradient backdrop,
  clip-path and opacity fixture coverage in the 3D coverage probe.

## Proof contract rows

| Row | Requirement | Baseline result |
| --- | --- | --- |
| alignment | Interior, edge and corner refraction samples match the local projected source | Fail: shader has no plane homography input |
| edges | Transparent and opaque edges, clips and masks match native fallback | Fail without reshaping clip and mask sampling |
| opacity/backface | Opacity and backface visibility match projected pane output | Fail without target and blend proof |
| overlay | Native overlays above the pane keep focus and keyboard behavior | Unproven visual target separation |
| a11y | ARIA and focus order unchanged | Native fallback keeps current behavior |
| budget | Bounded target count, pixels and frame work | Unproven offscreen target lifecycle |
| fallback | Unsupported cases keep the exact existing issue | Pass on native fallback |

## Gate decision

Reject at Phase 1 before production integration. See `decisions/phase-1-gate.md`.
