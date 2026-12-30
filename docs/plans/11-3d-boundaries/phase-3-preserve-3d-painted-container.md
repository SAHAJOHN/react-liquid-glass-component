# Phase 3: preserve-3d painted container

[Back to overview](overview.md)

## Goal

Support a preserve-3d container that has its own simple box paint by projecting
the container's own box as a plane and composing child planes with the existing
preserve-3d parent matrix.

## Changes

- Add a box-only capture option for the isolated compiler that captures the
  container's own background, border, radius and shadow paint without children.
- In the geometry path, when a preserve-3d container has box paint:
  - plan the container's own box plane with the existing 3D transform plan,
  - emit one projected item for the container box using the shared isolated
    capture and projected-plane pass,
  - keep passing the composed `preserve3dChildrenMatrix` to children as today.
- Include the container box item in the same depth-sorted preserve-3d list as
  child items. Keep coplanar order stable by DOM order.
- Support simple backgrounds (solid and linear/radial gradients already proven
  by box paint), borders, border radius and supported shadows. Keep masks,
  filters, backdrop filters, clip paths outside current mask proof, rich text
  and complex paints on explicit fallback.
- Keep intersect detection active; if the container plane or child planes
  intersect, keep the existing `Intersecting 3D planes require native HTML
  rendering` fallback until Plan 12 lands.
- Add targeted compiler tests and a browser fixture for painted container,
  child transform, nested preserve-3d and fallback cases.

## Data structures

- `BoxOnlyCaptureOptions { ignoreChildren: true }` or a narrow option inside
  `IsolatedRootOptions` if shared capture settings already carry flags.
- `Preserve3DBoxPlane { element; plan3d; layout; layoutScene; initial; clipRect; sourceItem }`.

## Verification

Run targeted compiler tests, full Vitest, typecheck, lint, build, dist contract
and Chromium/WebKit 3D coverage. Add pixel probes for the container background,
child foreground, depth order and negative complex-paint fallback. Confirm no
2D compiler chunk gains 3D imports.

## Dependencies and owner

Wave 3 after Phase 1. Owned by `@javascript` and `@frontend-architect-nextjs`.
Shared `dom-scene.ts` and projected-plane files stay serialized.
