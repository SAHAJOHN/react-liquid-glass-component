# Plan 13 3D projected glass pane gate decision

Date: 2026-12-30
Status: gate evaluated and rejected; native fallback retained; uncommitted and unreleased

## Decision

Reject projected 3D transformed managed glass panes at the proof gate. Keep the
current native DOM fallback and the exact existing fallback issue
`Rotated, skewed, mirrored or perspective transforms require native HTML
rendering` for glass panes with 3D transforms, including nested preserve-3d
parents, opacity and clips.

## Why the gate rejected

- The current glass shader samples the scene framebuffer in viewport space using
  a pane rect, radius, displacement vector and backdrop options. It has no
  homography or local plane transform input, so projecting an upright offscreen
  pane target would refract from the wrong source alignment and would not match
  the styled pane edges, clips, masks, opacity or Studio uniforms.
- Making refraction follow a projected plane requires either duplicating the
  glass and Studio shader math inside the projected-plane shader or rendering
  each pane into an offscreen target through a second scene sample pass. Both
  violate the Plan 13 constraint to avoid duplicate shader math and add
  unbounded per-pane targets before alignment and interaction proof exists.
- Native hit testing, focus order, keyboard activation and accessibility remain
  correct only because the pane stays native. The projection path would need a
  full interaction proof before any visual support; the shader and target
  gaps fail the proof contract before that stage.
- The offscreen target budget and lifecycle would add per-pane framebuffers and
  textures while the refraction alignment proof is already negative.

## Implemented gate work

- Added a deterministic nested 3D glass pane probe with a striped gradient
  backdrop, perspective parent, preserve-3d context, clip-path and opacity. It
  asserts the exact transform fallback issue and zero projected items.
- Existing 3D glass pane fallback probe remains green.
- Added report-only notes in `decisions/phase-0-proof-contract.md` and
  `decisions/phase-1-gate.md`.

## Not implemented

- No offscreen pane target, renderer, `LiquidGlassScene` or public API change
  was made.
- No target or frame cost was added because no target is allocated.

## Verification

- 3D coverage probe passes 135 checks in Chromium, WebKit and Firefox.
- Root suite, typecheck, lint, build and dist contract remain green.
- No commit, push, publish, deploy or version bump occurred.
