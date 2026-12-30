# Phase 2: WebKit and Firefox gap closure, device checklist

[Back to overview](overview.md)

## Goal

Resolve or precisely document the remaining engine proof gaps and add an
explicit real-device checklist without pretending headless evidence proves
device behavior.

## Changes

- Investigate `Legacy blur changes rendered pixels: 0` in the managed-scene
  probe:
  - Reproduce in WebKit and Chromium with the same map options.
  - Determine whether `blur` is not reaching the WebGL/glass shader, is
    quantized to zero, or the probe compares the wrong region or render path.
  - Fix the engine or probe if the root cause is clear, keeping existing glass
    optics behavior in Chromium unchanged. If it is a WebKit runtime limitation,
    record exact evidence and keep the probe assertion explicit instead of
    weakening it silently.
- Investigate Firefox launch failure `Could not find profile folder`:
  - Try explicit profile directory setup, browser executable path check,
    Playwright version and cache compatibility, and a minimal empty page.
  - If launch succeeds, run the existing browser matrix in Firefox and record
    parity results. If it remains blocked by the local binary or environment,
    record the exact error and keep Firefox labeled unverified.
- Add a checked-in manual device checklist, for example
  `docs/knowledge/device-checklist.md`, covering:
  - real iPhone Safari sharpness and glass quality
  - scroll and interaction with managed scenes
  - focus and keyboard behavior with native controls
  - reduced motion, reduced transparency and contrast modes
  - early versus late 20 second workload and thermal observations
- Record device status honestly as unverified until an actual device run is
  performed. Never claim thermal behavior from headless browsers.

## Data structures

- `EngineGapDecision { engine; symptom; reproduction; rootCause; status: 'fixed' | 'engine-limitation' | 'probe-bug' | 'unverified'; evidence }`.
- `DeviceChecklistItem { id; area; device; browser; steps; expected; status; notes }`.

## Verification

- Run the affected probes in Chromium and WebKit after any fix.
- Run targeted unit tests for any engine/probe code changed.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`,
  `node scripts/check-dist.mjs`, `cd web && yarn lint`, `cd web && yarn build --webpack`.
- Save raw logs outside the repository and close all browser sessions.

## Dependencies and owner

Wave 2 after Phase 1. Owned by `@debugging`, `@research` and `@javascript`.
Source edits are limited to a proven bug; docs and probe changes otherwise.
