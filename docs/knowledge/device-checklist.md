---
title: 'Device Checklist and Auto Check'
project: 'react-liquid-glass-component'
status: '⚠️ Partial'
last_updated: '2026-12-30'
ai_context: 'Real-device iPhone checklist with automatic browser checks on /device-checklist and manual items for behavior headless browsers cannot prove. Automatic checks recorded on iPhone Chrome iOS; manual items and Safari remain unverified.'
related:
  - 'performance'
  - 'setup'
tags:
  - 'device'
  - 'ios'
  - 'safari'
  - 'manual'
  - 'auto-check'
---

# Device Checklist and Auto Check

Headless Chromium and Playwright WebKit probes do not prove real iPhone Safari
behavior or thermal limits. The `/device-checklist` page opens and runs browser
and live-page checks automatically on a physical iPhone. The checklist rows
below stay `Unverified` until a person records the full observation for each
row. Automatic check results from a physical run are recorded below the table.

| ID | Area | Device | Browser | Steps | Expected | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DEV-01 | Sharpness and glass quality | Physical iPhone | Safari | Open the showcase and `/lab` at native device scale; inspect edges and refraction | Text stays sharp, glass edges stay smooth, refraction matches intended optics | Unverified | Page auto-checks DPR, WebGL and homepage scene readiness; iPhone Chrome iOS auto pass recorded below; visual inspection still required |
| DEV-02 | Scroll and managed scene interaction | Physical iPhone | Safari | Scroll the homepage and managed scene pages; touch interactive controls; rotate device | Scroll stays smooth, panes stay aligned to content, controls respond without stale overlays | Unverified | Page auto-runs a 20-second scroll workload on `/components` and reports frame timings without a threshold; iPhone Chrome iOS auto pass recorded below; touch drag and rotation remain manual |
| DEV-03 | Focus and keyboard behavior | Physical iPhone | Safari | Use an external keyboard or assistive input; focus the input and activation button inside a managed scene | Native controls keep focus order, editing overlay, keyboard activation and visible focus | Unverified | Not auto-checkable; remains manual |
| DEV-04 | Reduced motion | Physical iPhone | Safari | Enable Reduce Motion; exercise scene and showcase animations | Motion respects the preference and no required content is hidden | Unverified | Current preference is logged; toggling and visual inspection remain manual |
| DEV-05 | Reduced transparency | Physical iPhone | Safari | Enable Reduce Transparency; inspect standalone and managed glass panes | Glass remains legible with the documented fallback or thickened presentation | Unverified | Not auto-checkable; remains manual |
| DEV-06 | Increase Contrast and dark appearance | Physical iPhone | Safari | Enable Increase Contrast and switch appearance modes; inspect glass and labels | Text and controls remain legible with clear boundaries | Unverified | Current preference is logged; visual inspection remains manual |
| DEV-07 | Workload and thermal behavior | Physical iPhone | Safari | Run a fixed 20 second scroll and interaction workload; record frame timings and device thermal state early and late in the run | Scroll stays usable and device does not enter unexpected thermal throttling | Unverified | Page auto-measures frame timings; iPhone Chrome iOS auto pass recorded below; thermal state cannot be read by web APIs and must be observed manually |
| DEV-08 | Battery and sustained idle | Physical iPhone | Safari | Leave the managed scene page open for five minutes and observe battery or thermal state | No abnormal heat or battery drain from idle scenes | Unverified | Not auto-checkable on page open; remains manual |

## Automatic checks on `/device-checklist`

Opening `/device-checklist` on a physical iPhone starts the check run
immediately:

- browser environment: user agent, platform, viewport, pixel ratio, color
  scheme, reduced motion, reduced transparency, contrast, forced colors and
  hardware hints;
- WebGL context, renderer string and max texture size;
- Canvas 2D filter capability pixel probe;
- CSS capability probes for backdrop filters, SVG url backdrop filters,
  `clip-path: path()`, `corner-shape` and `100dvh`, plus standalone engine-path
  detection;
- homepage managed scene readiness (ready time and pane count) in an
  in-viewport probe frame;
- components managed scene readiness and a 20-second scroll workload in an
  in-viewport probe frame, with average frames per second, p50, p95, max frame
  interval and long-frame count. Frame timings are report-only with no pass/fail
  threshold. The probe frame stays inside the viewport but hidden because
  WebKit pauses animation frames for offscreen iframes;
- automatic results for `DEV-01`, `DEV-02` and `DEV-07` in the generated
  Markdown log. The remaining items stay `Unverified` with notes describing the
  manual step still required.

The run takes about 25 seconds because it includes the 20-second scroll
workload. The page writes results into the visible checklist and the generated
log. `Copy log` stays disabled while a run is in progress. Device model, iOS
version, build ID and manual observations can still be edited before tapping
`Copy log`.

The automatic scroll summary is a page-iframe workload, not a thermal sensor.
It cannot read device temperature, battery drain, external keyboard input or
subjective glass sharpness. Those remain manual observations.

## Recorded physical device run

Date: 2026-12-30T14:53:45.081Z
URL: `https://mac-mini--johnny.taile37d20.ts.net:8443/device-checklist`

Device: physical iPhone, model not recorded. OS: iOS 27.2.1. Browser: Chrome
iOS 159.0.8154.57 (CriOS, WebKit). Viewport: 430x751 at 3x. Color scheme: dark.
Reduced motion: false. Reduced transparency: false. Increase contrast: false.
Forced colors: false. CPU cores: 4. Device memory: unknown.

| Automatic check | Result |
| --- | --- |
| WebGL | pass, Apple GPU, max texture 16384px |
| Canvas 2D filter probe | info, Canvas filter unsupported, documented fallback active |
| CSS capabilities | pass, backdrop-filter yes, SVG url backdrop yes, clip-path path() yes, corner-shape no, 100dvh yes |
| Standalone engine path | info, media-optics, touch points 5, coarse pointer true, safe-area 0px |
| Homepage managed scene | pass, 177 ms, 11 panes ready |
| Demo managed scene | pass, 0 ms, 5 panes ready |
| 20-second scroll workload | pass, 1200 frames over 20000 ms, avg 60 fps, p50 17 ms, p95 18 ms, max 25 ms, long frames >34 ms 0, preview 320x500, scroll height 1272px |

The generated log marked `DEV-01`, `DEV-02` and `DEV-07` `Pass`. The checklist
rows above remain `Unverified` because visual sharpness, touch drag and
rotation, thermal state and the other manual items still need direct
observation. Device model and build ID were not filled in. This run covers
Chrome iOS on a physical iPhone, not Safari.

## Status rules

- The generated log marks `DEV-01`, `DEV-02` and `DEV-07` `Pass` or `Fail` from
  the automated URL check on physical hardware.
- The checklist table rows stay `Unverified` until a person records the full
  manual observation for that row: visual sharpness and refraction, touch drag
  and rotation, thermal state, keyboard focus, accessibility toggles or battery
  idle observation.
- `DEV-03` through `DEV-06` and `DEV-08` stay `Unverified` after an automatic
  run until a person performs the manual step on hardware and records notes.
- Real iPhone Safari remains `Unverified` until a Safari run or manual Safari
  observation is recorded.
