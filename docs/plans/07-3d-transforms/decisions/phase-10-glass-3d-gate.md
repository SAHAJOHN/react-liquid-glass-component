# Phase 10 3D transformed glass panes gate

Decision: **reject projected managed glass panes for this release**.

A 3D transformed managed pane still needs its glass refraction source, pane
offscreen target, clip and mask coverage, hit testing, focus and accessibility
behavior aligned in one proof. The compiler keeps the existing native fallback
issue for transformed panes (`Rotate... or perspective transforms require native
HTML rendering`) and does not emit a partial projected pane.

Evidence:

- The managed compile probe in `web/scripts/verify-3d-coverage.mjs` confirms a
  `perspective(500px) rotateY(14deg)` pane keeps the documented transform
  fallback issue.
- The lab fixture `?case=3d-coverage` contains the 3D glass pane case for visual
  fallback review.
- No refraction alignment, budget, hit-test or accessibility proof was produced
  for projected panes, so the gate is rejected honestly rather than shipping a
  partial pane path.

Remaining fallback boundary: 3D transformed glass panes stay native/CSS until a
later plan proves offscreen pane rendering plus projected compositing with
refraction alignment and interaction parity. Real iPhone Safari remains
unverified without hardware. No commit, push, publish or deploy was performed.
