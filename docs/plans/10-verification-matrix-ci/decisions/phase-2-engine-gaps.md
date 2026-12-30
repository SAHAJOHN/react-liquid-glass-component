# Phase 2 engine gaps and device checklist decisions

Date: 2026-12-30
Environment: macOS 27.2.1, Node v26.5.0, Playwright 1.66.0, Chromium 160.0.8195.19, WebKit 27.2, Firefox 162.0

## WebKit managed-scene blur assertion

| Field | Evidence |
| --- | --- |
| Symptom | `Legacy blur changes rendered pixels: 0` stopped the managed-scene probe before reaching the remaining checks |
| Reproduction | Same fixture and map options in Chromium and Playwright WebKit; Chromium baseline blur delta was 1386 changed pixels in the legacy loop |
| Root cause | WebKit's 2D canvas rasterizer ignores CSS `filter: blur(...)` inside a data URL SVG image. The displacement map generated for the legacy map option used `style="filter:blur(...)"`, so the blur map bitmap was identical at blur 0 and blur 11 in WebKit |
| Probe evidence | Direct rasterization of the map SVG changed 32042 channels in Chromium and 0 channels in WebKit. SVG `mix-blend-mode` worked in both engines (21161 Chromium, 21092 WebKit). An SVG `<feGaussianBlur>` primitive changed 32220 channels in WebKit with max delta 58 |
| Fix | `createDisplacementMapSvg` now emits an SVG `<filter>` definition with `<feGaussianBlur>` for positive blur and omits the filter for zero blur. The filter uses a wide region and keeps existing options and shapes unchanged |
| Chromium parity | The Chromium map bitmap differs from the old CSS filter output by at most 2 out of 255 per channel, with no channel above 2. Managed scene Chromium still passes all 82 assertions; legacy pixel counts shift slightly (`blur` 1386 to 1370, `borderWidth` 3771 to 3830, `brightness` 3880 to 3916, `opacity` 3890 to 3904, `mixBlendMode` 890 to 910, `xChannel` 3052 to 3106, `yChannel` 4335 to 4316, `reversedChannels` 36 to 42, `changedTextPixels` 473 to 474, `bodyChanges` 1766 to 1781) while staying well above assertion thresholds |
| WebKit result | Managed scene now passes 82 assertions with zero console errors and real blur pixel change |
| Regression test | Added `displacement-map.test.ts` coverage for positive blur primitive, zero blur omission and negative blur clamping |

## Firefox launch and parity

| Field | Evidence |
| --- | --- |
| Baseline launch error | `Could not find profile folder.` from Firefox 162.0 with an explicit existing profile folder and with `TMPDIR` moved to the session temp directory |
| Root cause | macOS 27.2.1 protects the real `~/Library/Application Support/Firefox` application data directory from direct command-line launch. Firefox exits before using the explicit profile argument |
| Launch path | Setting `CFFIXED_USER_HOME` to a temporary directory makes headless Firefox 162.0 launch and render a page. `MOZ_APP_DATA` also works; `MOZ_LOCAL_APP_DATA` alone does not |
| Runner fix | `web/scripts/browser-probe-runner.mjs` launches Firefox with a per-process temporary `CFFIXED_USER_HOME` on `darwin` and removes it after disconnect. Other platforms keep the plain launch path |
| Parity after fixes | 3D coverage 72 checks pass, container backdrop 32 pass, managed scene 82 pass, lazy runtime 47 pass in Firefox 162.0 |
| Remaining Firefox gap | CSS coverage stops at `List marker paints the disc pixel`. Firefox computes a 15.3667px `::marker` width and 16px line box for the fixture while Chromium computes 7px and 18px, so the synthetic marker disc lands at a different pixel than the Chromium-calibrated probe expects. The probe assertion stays explicit and Firefox remains unverified for CSS coverage |

## Image color filter parity fix

Firefox also reports an empty string computed `content` for `img::before` instead of `none`. That made `measurePseudoBox` treat the replaced image as having an unsupported pseudo-element, so `isolatedImageFilter` rejected CSS color filters on images and the container snapshot fell back. `measurePseudoBox` now returns `{ status: 'none' }` immediately for `HTMLImageElement`, matching the CSS rule that replaced images cannot generate pseudo-elements. This made the Firefox CSS coverage image color filter case pass and reach the later list-marker assertion. Added regression coverage in `displacement-map.test.ts`.

## Engine decisions

| Engine | Symptom | Reproduction | Root cause | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| WebKit | Legacy blur changes rendered pixels 0 | Same map options, mapped glass pane | SVG-image CSS filter blur ignored by WebKit canvas raster | fixed | Map blur delta 0 to 32220 channels; managed scene 82 assertions |
| Chromium | none | Baseline probes rerun | Displacement map filter primitive differs by at most 2 out of 255 per channel from CSS filter | fixed/unchanged semantics | Full matrix 72 / 131 / 32 / 82 / 47 checks pass |
| Firefox | Launch error `Could not find profile folder.` | Minimal launch and direct binary | macOS application-data protection for direct launch | fixed | CFFIXED_USER_HOME launch works; 72 / 32 / 82 / 47 checks pass |
| Firefox | CSS coverage stops at `List marker paints the disc pixel` | CSS coverage fixture | Marker box metrics differ between Firefox and Chromium | engine-limitation/unverified | Exact assertion recorded; assertion kept unchanged |

## Device proof status

Real iPhone Safari sharpness, glass quality, scroll, interaction, focus, reduced motion, transparency, contrast and thermal behavior remain unverified without hardware. Headless Chromium and Playwright WebKit logs cannot prove real iPhone Safari parity or thermal behavior. The manual checklist is in `docs/knowledge/device-checklist.md`.

## Verification summary

- Root suite: 193 files, 2765 tests passed. Typecheck, lint, build and `node scripts/check-dist.mjs` passed.
- Web: lint passed with the existing image warning; webpack build passed with the synced local dist.
- Playwright matrix Chromium: 3D 72, CSS 131, container 32, managed scene 82, lazy runtime 47, zero console or page errors.
- Playwright matrix WebKit: 3D 72, CSS 129, container 32, managed scene 82, lazy runtime 47, zero console or page errors.
- Playwright matrix Firefox: 3D 72, container 32, managed scene 82, lazy runtime 47 pass; CSS coverage stops at the list marker pixel assertion.
- Standalone Chromium probes still pass through agent-browser: managed scene 82 assertions, glass edges, glass interior, glass thickness 135 assertions, iOS lens 9 checks, lazy runtime 47 checks for Chromium and WebKit.
