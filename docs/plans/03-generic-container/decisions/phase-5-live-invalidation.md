# Phase 5 live invalidation and static marker

Date: 2026-12-29

## Implementation

- `src/container-snapshot.ts` observes the container subtree with a mutation observer for child,
  character data and attribute changes, observes container and descendant sizes when
  `ResizeObserver` exists, and listens for compiler asset, font, image and video events.
- Video media inside a snapshot attaches play, playing, pause, ended, seeking, seeked and
  loadeddata listeners. Compiled media drives `isLive` for playing video and non-static canvas
  children. Active subtree animations from `getAnimations({ subtree: true })` are treated as live
  and recompile on each draw.
- `src/media-optics.ts` runs a bounded requestAnimationFrame element loop only while the capture
  reports live content, reuses hidden, offscreen, visibility and intersection pause rules, and
  stops the loop when a live source becomes static.
- `data-liquid-glass-static` on a marked generic container or an ancestor freezes live child
  canvas, video and animation sampling. Toggling it resamples once and resumes or stops the loop.
  Existing static canvas scene and standalone semantics remain unchanged.
- Shared snapshot entries keep one compiler and one snapshot canvas per container. Subscribers
  receive invalidation callbacks and dispose the entry when the last pane unsubscribes.

## Verification

- `container-snapshot.test.ts` covers mutation observations, static marker inheritance on the
  element and ancestor, live canvas rendering without recompilation, video play/pause events and
  active animations.
- `media-optics-container.test.tsx` covers element loop start, stop, resume and static idle
  behavior.
- WebKit lab script records 0 idle rAF before interactions, a changing optics canvas while the
  live child animates, 0 idle rAF after stopping the live child, and no console errors.
- Chromium container script verifies static marker freezes the sample and removing it resumes
  live pixels.
