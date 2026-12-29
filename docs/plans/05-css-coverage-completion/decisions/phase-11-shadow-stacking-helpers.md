# Phase 11 decision: pure shadow traversal and stacking order helpers

Date: 2026-12-29
Status: helpers land first. Compiler integration has not started.

## Context

Phase 11 needs two proofs before the scene compiler may paint differently.
Open shadow content must be reachable in composed order within the existing
element budget. Negative and escaping stacking participants must have an
order the compiler can represent without silently moving paint. The current
compiler keeps native fallback for shadow roots and for escaping stacking
order it cannot prove. These helpers keep that contract. They produce plans
only. They do not emit scene items and they do not edit the compiler walk.

## Shadow traversal helper

`src/scene/shadow-tree.ts` exports:

- `DEFAULT_SHADOW_TRAVERSAL_MAX_NODES` with value 600.
- `ShadowStyleScope`, `ShadowRectLike` and `ShadowTraversalInput`.
- `ShadowComposedNode` for one element in composed order.
- `ShadowHostPlan` with `root`, `host`, `styleScope: 'shadow'`, `status`,
  `order` and a proven host `rect`.
- `ShadowTraversalPlan`, a discriminated `ready` or `unsupported` union.
- `ShadowTraversalUnsupportedReason` for the unsupported variant.
- `planShadowTraversal(input)` and the `isShadowTraversalReady` guard.

`planShadowTraversal` takes an object with `root`, an optional `maxNodes`,
an optional `readStyle`, an optional `readRect` and an optional `shouldSkip`.
The budget counts element nodes in the composed tree, including the root.
A ready plan returns entries in composed order. Each entry records style
scope, nearest composed host, composed parent, depth, rect, open shadow
root, slot assignment and slot name. Hosts are returned separately in the
same order. An unsupported plan always returns empty entries and hosts.
Callers must not paint part of an unsupported tree.

Slots follow composed tree rules. A slot uses its assigned element nodes
when assignment exists. It uses fallback children only when nothing is
assigned. Assigned nodes keep the style scope of the tree that contains
the host. They report the slot as composed parent and set `viaSlot`.
Light children of a host are never walked directly. Browsers do not render
light children that no slot assigns, so walking them would invent paint.

The traversal reads paint styles and geometry only. It calls the style
reader with the element only. It never requests pseudo element styles. It
never reads form values or text content. A password input test installs a
counting value getter and proves the traversal never invokes it.

Unsupported reasons are `invalid-input`, `node-budget-exceeded`,
`closed-shadow-root-unprovable`, `custom-element-unproven`,
`slot-assignment-unprovable`, `duplicate-composed-node`,
`host-geometry-unprovable` and `style-unavailable`. A hyphenated element
or an element with an `is` attribute and no open shadow root is unproven.
A closed root cannot be distinguished from an undefined custom element
from outside, so both stay on native fallback. A host needs finite
geometry and must not be `display: contents`. A slot inside a shadow tree
needs finite geometry and readable assignment. One element assigned
through two slot positions fails closed. Nested slot assignment also
fails closed. Text nodes are not entries. The
budget is an element budget, matching the existing snapshot node count.

## Stacking order helper

`src/scene/stacking-order.ts` exports:

- `DEFAULT_STACKING_ORDER_MAX_NODES` with value 600.
- `StackingOrderLayer` and `StackingOrderUnsupportedReason`.
- `OrderedPaint` for one participant of a stacking context.
- `StackingOrderInput` and the discriminated `StackingOrderPlan` union.
- `planStackingOrder(input)`.
- `compareOrderedPaint`, `isStackingOrderProven` and
  `stackingOrderElements` as assistant helpers.

The proven variant has `proven: true`, the context and ordered `items`.
The unproven variant has `proven: false`, a machine readable `code`, a
human readable `reason` and empty `items`. The input requires the context
element and the compiler stacking context predicate. Style reads go
through the supplied reader or computed styles. `shouldSkip` and
`maxNodes` follow the shadow helper contract.

Items are participants of the supplied context only. The context root is
first. Negative boundary participants follow. Flow participants, then
zero layer participants, then positive boundary participants follow.
Negative and positive layers sort by stacking level and then document
order. Other layers sort by document order. Elements that create a
stacking context are boundaries. Their descendants are excluded because
they belong to the inner context. A boundary participant reached through
non-context ancestors sets `escapesContext` and lists the intermediates
between the context and the participant.

Unproven reasons are `invalid-input`, `stacking-context-not-proven`,
`invalid-z-index`, `z-index-without-stacking-context`,
`escaping-through-clipped-ancestor`, `pseudo-stacking-unproven`,
`custom-element-unproven`, `shadow-content-unproven`,
`top-layer-content-unproven`, `order-modified-document-order-unproven`,
`node-budget-exceeded`, `style-unavailable` and `unsupported-element`.
Invalid z-index values are never coerced to zero. An escaping participant
through a clipped, masked or blended intermediate fails closed. Generated
content with a nonzero integer pseudo z-index on a non-boundary element
fails closed. Open dialogs and popover content fail closed. Flex and grid
items with a nonzero `order` fail closed because document order no longer
decides paint order. A context root with a shadow root fails closed here.
So does a shadow host with slotted light children.

## What compiler integration must still require

Integration owns every behavior beyond emitting these two plans.

- Pass the compiler style and rect caches into both helpers. Rects in
  shadow entries are viewport geometry. The compiler must convert space
  exactly as it does for its own walk before painting in document space.
- Pass the capture skip predicate as `shouldSkip`. The helpers must not
  paint scene canvases or nested scene wrappers the compiler excludes.
- Treat a ready shadow plan as a traversal source only. The existing walk
  must still handle text nodes, pseudo elements, SVG leaves, media and
  native controls for each entry. It must not walk light children of a
  host outside slot assignment.
- Treat an unsupported shadow plan as a compiler issue with no partial
  paint. Keep the current native fallback and fallback order.
- Supply the real compiler stacking context predicate to the stacking
  planner. A weaker predicate makes the proof unsound, not merely weaker.
- Paint boundary participants in proven item order. Escaping participants
  need deferral of the whole subtree, as the existing hoist plan does.
  Non-boundary flow and zero entries are ordering participants. They are
  not instructions to repaint nested content once per entry.
- Recurse into each boundary participant with its own context plan when
  its interior order matters. This plan deliberately excludes interiors.
- Keep every existing guard when the stacking plan is unproven. In
  particular, pseudo element paint, clipped paint bounds, fixed
  containing blocks and overlap checks in the compiler remain necessary.
  The planner checks only escaping pseudo z-index on element entries.
- Compose the helpers explicitly across a shadow boundary. The stacking
  planner walks light DOM children and fails closed for slotted shadow
  content. Cross-boundary stacking order needs composed parent chains
  built from shadow plan entries, or it stays on native fallback.
- Apply the snapshot pixel and node budgets in the compiler. Passing a
  smaller `maxNodes` composes these helpers with region limits. The
  defaults here do not replace container snapshot budgets.
- Prove the integrated paths in a real browser. Shadow text and stacking
  colors need Chromium and WebKit pixel probes. jsdom proves planning
  logic only. It does not prove layout, slot assignment in a rendering
  engine or paint order on screen.

## Verification recorded for this helper phase

- Targeted Vitest: `npx vitest run src/__tests__/scene-shadow-tree.test.ts
  src/__tests__/scene-stacking-order.test.ts` passes with 2 test files and
  24 tests. Cases cover composed order, slots, fallback slots, nested
  shadow roots, negative and escaping stacking levels, document order
  ties, budgets, closed and custom elements, unreadable slots, duplicate
  assignment, clipped intermediates, pseudo stacking, top layer content
  and order modified flex items.
- Typecheck, lint, the full test suite and the build were not run in this
  helper phase by assignment. Another agent owns the compiler edit in
  parallel, so the integrator owns the combined static gate.
- No browser run was made. Browser pixel evidence remains a Phase 11
  integration gate, not a helper result.
