# Phase 1 to 4 loader, browser and measurement evidence

- `standalone-optics-loader` unit tests pass 3 tests: shared in-flight promise,
  injected ready runtime, failure state and retry.
- Media optics test files inject a test runtime wrapper that delegates to the
  real modules while keeping spies and fake timers deterministic.
- Browser lazy-3d probe passes 57 checks in Chromium and 58 in WebKit and
  Firefox with zero console or page errors. `standalone-plain` requests zero
  standalone runtime chunks and creates zero WebGL contexts. On Chromium
  `standalone-media` resolves SVG mode with zero chunk requests and zero WebGL
  contexts. On WebKit and Firefox both marked panes resolve media mode with one
  shared runtime chunk request, one shared WebGL context and red/green pixels.
- Report-only measurements: `liquid-glass-eager` reachable gzip 10,721 bytes;
  standalone optics runtime chunk 5,822 bytes; raw dist ESM gzip 237,304 bytes;
  consumer gzip 230,008 bytes.

No commit, push, publish, deploy or version bump occurred.
