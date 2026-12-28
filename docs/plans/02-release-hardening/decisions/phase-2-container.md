# Phase 2 standalone container backdrop decision

Date: 2026-12-28

## Candidates

| Mode | Scope | Result |
| --- | --- | --- |
| A CSS background sampling | Paint the marked container's own solid color, linear gradients and URL background images into the portable media optics sample canvas | Chosen. Dependency-free, bounded, and uses the existing WebGL refraction path. |
| B Mirrored filtered DOM layer | Duplicate container DOM under a clipped SVG/CSS filter | Rejected. Duplicate IDs, accessibility exposure, scroll synchronization, cross-origin and capture cost. |
| C Offscreen scene compiler region | Reuse the scene compiler for one marked region without a scene wrapper | Rejected. Duplicates the scene compiler lifecycle, retains DOM walk cost and complicates fallback ownership. |
| D Scene delegation only | Keep containers on CSS fallback and document `LiquidGlassScene` only | Rejected as the only answer. It leaves simple marked backgrounds unrefracted on WebKit and Firefox, while mode A closes that bounded gap. |

## Chosen contract

- `data-liquid-glass-backdrop` on a generic container samples its own CSS background layers:
  solid `background-color`, `linear-gradient(...)` and `url(...)` images with supported
  background size, position and repeat.
- Descendants, borders, shadows, radial and conic gradients, `space` and `round` repeat modes and
  unsupported position syntax are not sampled. The CSS frost and rim fallback stays active.
- Arbitrary DOM refraction still belongs to `LiquidGlassScene`.
- Refresh triggers: image load and error, URL style or class change on the container, resize,
  scroll, document visibility and pane intersection. An element source never starts an rAF loop.

## Evidence

- WebKit lab case `?case=container` uses `liquid-glass--fallback liquid-glass--media
  liquid-glass--webgl` with a 176x104 visible optics canvas.
- Toggling the container class from gradient to solid changed the WebGL canvas output
  (`toDataURL` changed from 25990 to 914 characters of uniform-color data) with no console errors.
- Idle WebKit container page recorded 0 `requestAnimationFrame` requests over 1.5 seconds after
  settling.
- Chromium keeps the SVG path, as intended.
