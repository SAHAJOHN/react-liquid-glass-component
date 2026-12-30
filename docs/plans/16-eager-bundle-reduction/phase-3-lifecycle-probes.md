# Phase 3: lifecycle probes and fallback parity

[Back to overview](overview.md)

## Goal

Prove request, pixel, fallback, failure and lifecycle behavior of the lazy
standalone runtime in real browsers.

## Changes

- Add a deterministic browser probe for standalone splitting and register it
  with the repo-owned matrix:
  - Chromium standalone panes without marked media request zero new runtime
    chunks and keep SVG filter output.
  - Two WebKit or Firefox marked panes make one shared runtime chunk request.
  - Forced runtime import failure keeps CSS frost/rim fallback, reports no
    partial pixels and retries successfully.
  - Marked image, video, canvas, generic container, lazy snapshot and
    `data-liquid-glass-static` cases keep pixels and live/static behavior.
  - Unmount during loading releases pending state and leaves no frame work.
- Include resource request capture, console/page errors and fixed viewport/DPR
  pixel samples. Keep existing probe scripts and counts intact.
- Add targeted tests for context loss, source changes during load, duplicate
  pane mounts and cleanup.

## Data structures

- `StandaloneSplitResult { scenario; engine; resources; ready; pixels; errors }`.
- Reuse `StandaloneOpticsLoader` status values.

## Verification

Run the new probe in Chromium, WebKit and Firefox, the full three-engine matrix
and existing standalone probes. Save raw output outside the repository. Close
every browser session.

## Dependencies and owner

Wave 3 after Phase 2. Owned by `@javascript` and `@debugging`.
