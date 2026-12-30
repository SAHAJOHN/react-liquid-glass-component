# Phase 3 and 4 Firefox matrix CI and verification

## Workflow

`.github/workflows/browser-probes.yml` installs Chromium, WebKit and Firefox and
runs all three matrix commands with JSON artifact upload. YAML parsed with a
local parser; the workflow contains no publish, deploy, secret or token steps.
No GitHub-hosted run has occurred.

## Verification

- Root suite: 193 files, 2,809 tests passed; typecheck, lint, build and dist
  contract passed.
- Chromium matrix: 135 3D, 140 CSS, 32 container, 82 managed scene, 12
  contained scroll, 47 lazy runtime, zero errors.
- WebKit matrix: 135 3D, 138 CSS, 32 container, 82 managed scene, 12 contained
  scroll, 47 lazy runtime, zero errors.
- Firefox matrix: 135 3D, 140 CSS, 32 container, 82 managed scene, 12
  contained scroll, 47 lazy runtime, zero errors.
- `cd web && yarn lint` passed with the existing image warning.

No commit, push, publish, deploy or version bump occurred.
