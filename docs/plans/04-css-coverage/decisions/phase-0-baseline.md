# Phase 0 coverage baseline and fixture matrix

Date: 2026-12-29

## Baseline

The previous working tree supported common text, images, inline SVG, video, canvas, linear and
radial gradients, borders, box shadows, pseudo-elements, clipping and bounded filters. It
rejected conic and repeating gradients, combined text effects, non-default gradient layer
geometry, basic clip-path and mask expressions, general 2D transforms, full filter chains,
blend modes, list markers, border images and open Shadow DOM.

Consumer core gzip baseline `0.5.0` is 147,476 bytes. The container snapshot work already used
1,694 bytes of the +2% guard before this plan, leaving about 1.25 kB of raw headroom.

## Fixture and lever

- Added `?case=css-coverage` to `web/app/lab/page.tsx` with a conic background, combined
  gradient text with stroke and shadow, and a rounded child behind one standalone pane.
- Added `web/scripts/verify-css-coverage.mjs`. It bundles `createContainerCapture`, runs
  deterministic pixel and fallback checks in Chromium via agent-browser, and grew to 36 passing checks after coverage restoration.
- Existing container and scene verification levers remain in use.
