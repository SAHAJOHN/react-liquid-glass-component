# Plan 10 verification matrix decision summary

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased

## Implemented

- Phase 0: recorded baseline counts and engine gaps in
  `decisions/phase-0-baseline.md`. Confirmed Chromium standalone probes 72 3D,
  131 CSS, 32 container and 82 managed assertions; WebKit via external runner
  72 3D, 129 CSS, 32 container and the legacy blur stop; lazy runtime 47 both;
  root suite 192 files and 2761 tests. Inventoried all `web/scripts/*.mjs`,
  lab views, dead code candidates and reserve modules.
- Phase 1: added root dev-only `playwright` 1.66.0, installed Chromium and
  WebKit binaries locally, added `web/scripts/browser-probe-runner.mjs` and
  `verify-browser-matrix.mjs`, and moved `verify-lazy-3d.mjs` onto the shared
  Playwright launch helper for Chromium, WebKit and Firefox with `--json`
  support. Removed the `PLAYWRIGHT_CORE_PATH` requirement. `verify-managed-scene`
  now returns raw check messages. Standalone agent-browser Chromium scripts keep
  working. Added browser install and matrix commands to `docs/knowledge/setup.md`.
- Phase 2: fixed WebKit managed-scene blur by replacing CSS SVG-image blur with
  an SVG `<feGaussianBlur>` filter primitive; fixed Firefox isolated image color
  filters with an `HTMLImageElement` pseudo guard in `measurePseudoBox`; added
  the Firefox macOS 27 `CFFIXED_USER_HOME` launch path; added
  `docs/knowledge/device-checklist.md`. Detailed evidence is in
  `decisions/phase-2-engine-gaps.md`.
- Phase 3: added `.github/workflows/ci.yml` and
  `.github/workflows/browser-probes.yml`. Root and web jobs run on Node 22 with
  root dist artifact handoff into the web job. Browser workflow runs dispatch and
  weekly schedule for Chromium and WebKit with JSON artifact upload. Both parsed
  with `js-yaml`, local command sequences passed, `actionlint` was unavailable,
  no publish, deploy or secret steps exist, and no GitHub-hosted run was possible.
- Phase 4: added Plan 08 and Plan 09 lab fixtures for bounded near-plane clip,
  intersecting preserve-3d fallback, nested preserve-3d composition, fixed 3D
  descendant anchors and unproven containing-block fallback, and kept the 3D
  glass pane fallback card. Added `?case=lazy-runtime` showing 2D ready plus
  shared 3D pending and ready status events and loaded script resources. Removed
  the unimported `web/components/showcase/animated-background.tsx`; kept
  `scene-3d-plan.ts` and `scene-3d-pass.ts` for Plan 12. Chromium and WebKit lab
  views passed with zero console errors.
- Phase 5: ran root and web checks, all three browser matrices, standalone probe
  scripts, CI local validation, report-only bundle and workload measurements,
  and updated docs. Full evidence is in `decisions/phase-5-verification.md`.
- Follow-up: fixed the `?case=lazy-runtime` scroll follow-up by overriding the
  lab scene `min-height`, keeping projected 3D scenes on document-space
  scroll-stable geometry and sizing contained canvases to the host padding box
  inside borders so WebKit does not flip back to a fixed canvas, with a layout
  read for Chromium fixed-to-absolute transitions. Added one 3D coverage check,
  one contained-border unit test, a 12-check contained-scroll browser probe for
  Chromium, WebKit and Firefox, and raised 3D coverage to 73 checks per engine.
  Details are in `decisions/contained-3d-scroll-fix.md`.

## Architecture choices

| Choice | Rationale | Rejected alternative |
| --- | --- | --- |
| Root dev-only `playwright` dependency | Repo-owned reproducible Chromium, WebKit and Firefox launches for reviewers and CI | Keeping external temp runner and env path |
| Shared extracted verify runner | Reuses existing probe assertions across engines without rewriting each verify function | Copying probe code per engine |
| SVG `<feGaussianBlur>` filter primitive | Works in Chromium and WebKit while keeping Chromium map output within 2 of 255 per channel | Weakening or skipping the WebKit blur assertion |
| Firefox `CFFIXED_USER_HOME` temporary home | Launches Firefox on macOS 27 without changing app data or requiring manual permissions | Leaving Firefox unlaunchable |
| `HTMLImageElement` pseudo guard | Matches CSS replaced-element behavior and fixes Firefox image color filters | Special-casing Firefox detection in each image path |
| Retain standalone agent-browser probe scripts | Existing developer workflow keeps working while Playwright matrix covers alternate engines | Replacing every existing probe entrypoint |
| Keep Plan 12 reserved modules | Avoids deleting tested multi-plane planner and pass modules only tests import | Treating test-only imports as dead code |
| CI validated locally only | Honest status until GitHub-hosted run exists | Claiming CI green without a remote run |

## Verification summary

- Root suite: 193 files, 2766 tests passed. Typecheck, lint, build and dist
  contract passed.
- Web: lint passed with the existing image warning; `.next-ci` webpack build
  passed with synced local dist.
- Browser matrix Chromium: 73 3D, 131 CSS, 32 container, 82 managed scene,
  12 contained scroll, 47 lazy runtime, all pass with zero errors.
- Browser matrix WebKit: 73 3D, 129 CSS, 32 container, 82 managed scene,
  12 contained scroll, 47 lazy runtime, all pass with zero errors.
- Browser matrix Firefox: 73 3D, 32 container, 82 managed scene, 12
  contained scroll and 47 lazy runtime pass; CSS coverage stops at
  `List marker paints the disc pixel`.
- Standalone probes: glass edges, interior, thickness 135 assertions, iOS lens
  9 checks, viewport assets 95 checks, showcase renderer 97 assertions,
  responsive layout 33 combinations and interactions, scene shadow 10
  comparisons pass. Studio reference probe skipped because no reference path is
  configured.
- Lab views `?case=3d-coverage` and `?case=lazy-runtime` pass Chromium and
  WebKit with zero console errors; lazy view records pending then ready for both
  shared 3D scenes.
- Report-only bundle against 0.6.0: raw dist ESM gzip 189467 -> 229864
  (+21.32%), consumer metric 187026 -> 223492 (+19.5%). Splitting-aware
  `scene-2d-eager` 156392 -> 156466 (+74) with zero 3D modules and
  `container-2d-eager` 164955 -> 165029 (+74) with zero 3D modules. Dist 3D
  chunk 12692 -> 12767 gzip bytes. No threshold or gate added.
- CI workflows are locally validated only. Real iPhone checklist rows remain
  unverified. No commit, push, publish, deploy or version bump occurred.

## Applied principles

- **Foundational Thinking** set the runner, matrix and CI job boundaries before
  changing scripts, and kept lab status views on public `LiquidGlassScene` props.
- **Fix Root Causes** traced WebKit blur to SVG-image CSS filter rasterization and
  Firefox failures to macOS application-data protection and replaced-element
  pseudo reporting instead of weakening assertions.
- **Boundary Discipline** kept validation and error handling in the runner and
  probe boundary while engine helpers stayed pure and existing fallbacks stayed
  exact.
- **Sequence Verifiable Units** moved through baseline, runner, engine gaps, CI,
  lab fixtures and final verification with checks at each wave.
- **Build the Lever** added the repo-owned matrix runner, CI workflows and
  device checklist that future plans can rerun.
- **Prove It Works** verified with real browser matrices, standalone probes,
  lab views, workflow parser checks and report-only measurements.
- **Laziness Protocol** removed only the proven-unimported component and kept
  the Plan 12 reserved modules.
