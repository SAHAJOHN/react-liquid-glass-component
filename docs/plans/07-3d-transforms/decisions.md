# Plan 07 decision summary

Implemented CSS 3D transforms and 3D scene compositing on top of the shared
Plan 06 group renderer.

## What shipped

- Pure 4x4 matrix and CSS 3D parser (`matrix4`, `transform3d`) with row-major
  matrices, CSS column-major conversion, transform-origin in 3D, individual
  transform properties, perspective, perspective-origin, transform-style and
  backface-visibility.
- Projected plane planner, inverse-homography WebGL1 pass, preserve-3d plan and
  multi-plane pass modules with unit tests and browser probes.
- Compiler and renderer integration for HTML leaf boxes/groups, leaf images,
  lucide icons, pseudo boxes, perspective ancestors, perspective-origin, 3D
  transforms, backface hiding, depth-sorted preserve-3d planes, ancestor
  rounded clips, local masks, blur plus 3D, filter chains, blend plus 3D and
  opacity.
- Container capture now attempts snapshots for transformed containers, and
  compiled scenes for 3D leaves/groups no longer report blanket perspective
  fallback issues.

## Explicit fallback boundaries

Near-plane crossing planes that exceed projected AABB budgets, singular or
non-finite matrices, over-budget projections, active controls, live media,
glass panes, URL/complex masks, rich inline text, closed shadow roots,
transformed/scaled ancestors that cannot be composed within budget, fixed
descendants inside projected groups, escaping stacking and intersecting or
ambiguous preserve-3d planes are outside the supported proof; the current
painter sort does not detect or slice actual intersections. 3D managed glass panes
were rejected by the Phase 10 gate and keep native fallback.

## Verification summary

- Chromium 3D coverage: 50 checks. Playwright WebKit 3D coverage: 50 checks,
  zero console errors.
- CSS coverage regression: 131 checks Chromium, 129 checks Playwright WebKit.
- Container backdrop: 32 checks both engines. Managed scene: 82 assertions.
- Root tests: 188 files, 2,472 tests. Typecheck, lint, build, dist check, web
  lint and web build pass.
- Firefox launch unverified (`Could not find profile folder`). Real iPhone Safari
  unverified without hardware; headless evidence does not prove thermal
  behavior.
- Report-only bundle: raw ESM gzip 189,467 -> 220,559 bytes (+16.41%); perf-gate
  consumer 187,026 -> 214,400 bytes (+14.64%); splitting-aware LiquidGlass-only
  eager gzip 49,493 -> 49,495 bytes (+2 bytes). No threshold added.
- Lazy gap recorded: 3D helpers live inside existing lazy scene/container chunks;
  standalone eager reachability is unchanged, but a pure 2D managed scene does
  not yet split 3D code into a separate chunk.

No commit, push, publish, deploy or version bump was performed.
`web/public/__review__/` remains uncommitted and every agent-browser session was
closed.
