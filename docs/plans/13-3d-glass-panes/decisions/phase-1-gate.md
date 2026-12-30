# Phase 1 gate decision

## Evidence

- `src/scene/dom-scene.ts` returns no projected style plan for glass elements
  and reports the existing transform fallback issue.
- The glass shader uniforms sample the scene framebuffer through a viewport
  pane rect and displacement options, with no local polygon or homography
  transform. The projected-plane pass has a homography but no glass lens input.
- A straightforward offscreen pane target would either sample backdrop pixels
  in the wrong coordinate space or duplicate the glass and Studio shader in the
  projected-plane pass, both excluded by the plan constraints.
- Probe evidence: nested preserve-3d, clip-path, opacity and gradient backdrop
  glass pane compiles with the exact transform issue and zero projected items in
  Chromium, WebKit and Firefox. Existing 3D glass pane fallback check stays
  green.

## Decision

Reject projected 3D glass panes. Keep native fallback unchanged and skip Phase
2-3 integration. No target, texture or frame budget was added.
