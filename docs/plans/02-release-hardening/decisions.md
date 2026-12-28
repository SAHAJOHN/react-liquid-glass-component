# Release hardening decisions

Date: 2026-12-28
Status: implementation complete locally; npm publish and deploy await explicit user order

## Summary

| Phase | Outcome | Decision record |
| --- | --- | --- |
| 0 Baseline | Two baseline runs recorded, container static change reconciled | [phase-0-baseline.md](decisions/phase-0-baseline.md), [phase-0-state.md](decisions/phase-0-state.md) |
| 1 Firefox detection | Pure engine helper with Chromium, WebKit and Firefox contract tests; Firefox runtime launch unverified on this host | [phase-1-firefox.md](decisions/phase-1-firefox.md) |
| 2 Container decision | Chosen CSS background sampling for marked generic containers; rejected DOM mirror, offline scene compiler and scene-only delegation | [phase-2-container.md](decisions/phase-2-container.md) |
| 3 Container optics | Container CSS optics, standalone static ancestor inheritance, lab case, unit and WebKit checks | [phase-3-container.md](decisions/phase-3-container.md) |
| 4 Performance method | Baseline 0.4.25, median heap sampling, consumer core bundle guard with raw dist informational | [phase-4-perf.md](decisions/phase-4-perf.md) |
| 5 Performance changes | No speculative production change; gate verdict remains FAIL | [phase-5-perf-results.md](decisions/phase-5-perf-results.md) |
| 6 Fast path coverage | Controller integration tests, multi-owner clips and fallback matrix | [phase-6-fastpath.md](decisions/phase-6-fastpath.md) |
| 7 Quality debt | Verification script root causes fixed, lint warnings removed | [phase-7-quality.md](decisions/phase-7-quality.md) |
| 8 Docs and parity | Guide, README and knowledge docs updated | [phase-8-docs.md](decisions/phase-8-docs.md) |
| 9 Release | Not started; gated on explicit publish order | [phase-9-release.md](phase-9-release.md) |

## Final measurements

### Parity sample baseline (phase 0)

Two runs at commit `65bd040` on `http://127.0.0.1:3100/`, 390x844 DPR 3 and 1920x1200 DPR 1:
idle mutations 0, idle rAF 897 to 900 per 5 s (live demo background canvas), heap 6.302 to 9.015 MB
across runs and viewports, segmented drag mutations 897 to 918, bottom tab mobile drag mutations
913 to 925, zero long tasks, zero to one slow frame. Package: JS gzip 145978, CSS gzip 3030,
tarball 312770, 17 files, zero runtime dependencies.

### Bundle gate

Baseline 0.4.25 consumer core gzip 136998, current 146790, delta +7.15% against the +2% guard.
Raw dist ESM gzip baseline 139217, current 148848, delta +6.92% reported as information. Verdict
FAIL for the bundle guard.

### Browser gate

Current build `WC8qumRcLSUTNWGXpMW6j`, three runs, 1920x1200 headless Chrome: frameWorkP95 median
5.3 ms (runs 5.2, 5.3, 5.3), rafP95 median 16.7 ms, heapUsedMB median 7.54 with final sample
spread 1.136 to 2.608 MB, fallbackFrames 0. Baseline browser build was not rebuilt and rerun in
this pass, so comparison verdict remains FAIL without a fresh baseline pairing.

## Browser and quality evidence

- WebKit: marked image, container, canvas and video use media optics with visible WebGL canvas;
  container toggle changed canvas output; idle container optics recorded 0 rAF over 1.5 s;
  managed scene ready; no console errors.
- Chromium: standalone lab cases use SVG filter path; managed scene ready; no console errors.
- Firefox: Playwright Firefox 162 installed but headless launch failed with `Could not find
  profile folder`; runtime behavior is unverified. Engine detection is unit tested for Firefox
  desktop, Android, iOS and CSSOM accepting URL syntax.
- Root: 148 test files, 1665 tests pass; typecheck, lint, build, dist contract pass.
- Web: lint 0 warnings, webpack build pass, all demo verification scripts pass except
  `verify-studio-renderer.mjs`, which requires an external reference checkout argument.

## Open items before release

1. Publish `0.5.0` only on explicit user order through the interactive npm OTP/passkey flow.
2. Restore `web/package.json` from `file:..` to the published version after publish, refresh
   install and verify production `/` and `/lab`.
3. Re-run a fresh 0.4.25 baseline browser pairing on hardware where Firefox can launch if a
   complete runtime gate pairing is required; current gate verdict is honestly FAIL.
4. Do not commit `web/public/__review__/` or screenshot artifacts.

## Release 0.5.0

- Published: 2026-12-28 via npm web login and passkey authentication.
- Git commit: `b255cb4 feat: harden standalone optics and scene rendering` pushed to `origin/main`.
- Registry: `react-liquid-glass-component@0.5.0`, shasum `2b1678478725bc177f1beaea3c78bbb5f77b2048`, tarball 17 files, zero runtime dependencies.
- Tarball check: `AGENT-GUIDE.md` included with 26.0 kB; root exports include `LiquidGlass`, `LiquidGlassScene`, `ScrollEdge`, `SegmentedControl` and `TabBar`; subpath exports for `./scroll-edge` and `./styles.css` preserved.
- Pre-publish checks: typecheck, lint, 149 test files / 1669 tests, build, dist contract, web lint and webpack build passed.
- Web pin updated from `file:..` to `0.5.0`; `web/yarn.lock` refreshed; `web/vercel.json` install command restored to `yarn install`.
