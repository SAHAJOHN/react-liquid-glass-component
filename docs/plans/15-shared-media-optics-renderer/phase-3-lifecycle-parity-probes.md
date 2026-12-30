# Phase 3: lifecycle parity and browser probes

[Back to overview](overview.md)

## Goal

Prove shared renderer lifecycle, live updates, fallback behavior and context
counts in real browsers.

## Changes

- Add browser probe checks for pane lifecycle and rendering:
  - multiple marked panes share the expected number of WebGL contexts,
  - pixel colors at fixed regions match per-pane baseline behavior,
  - live video/canvas pans update, paused/static/static-marker panes stop,
  - hidden and offscreen panes stop scheduling frames,
  - reduced motion paints a static frame and stops loops,
  - context loss clears affected panes to fallback and restores on recovery,
  - unmount removes canvas work and releases the shared context when the last
    pane leaves.
- Add deterministic lab/probe fixtures for marked image, video, canvas and
  generic container panes in Chromium, WebKit and Firefox.
- Extend or add `web/scripts/verify-media-optics-sharing.mjs` and register it
  in the repo-owned matrix if it fits the existing runner. Keep existing probe
  scripts and count assertions intact.
- Record exact context counts, failures and console/page errors.

## Data structures

- `MediaOpticsSharingCheck { engine; scenario; contexts; pixels; frames; errors }`.
- Reuse `OpticsContextStats` and `StandaloneContextSample`.

## Verification

Run the new probe in Chromium, WebKit and Firefox through the matrix, the
existing full matrix and standalone Chromium scripts. Fix any lifecycle or
fallback mismatch before Phase 4. Close every browser context and page.

## Dependencies and owner

Wave 3 after Phase 2. Owned by `@javascript` and `@debugging`.
