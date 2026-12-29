# Phase 11 decision: compiler integration for shadow traversal and stacking order

Date: 2026-12-29
Status: proven subset integrated. Remaining boundaries below keep native fallback.

## Context

The helper phase landed `planShadowTraversal` and `planStackingOrder` as pure
plans. This phase wires both into `src/scene/dom-scene.ts` without editing the
helpers. The compiler still paints through the existing `walk`, geometry,
pseudo, SVG, media and control handling. Only child enumeration, the shadow
issue and direct-child ordering change, and only behind the gates below.

## Open Shadow DOM integration

The walk computes one composed plan per compile, lazily, when it first reaches
an element with a shadow root during its paint section. It passes the compiler
style reader, cached rect reader and capture-skip predicate, with the helper
default budget of 600 element nodes including the root.

When the plan is ready and no shadow entry carries a protected or native
foreground marker, the walk enumerates composed children:

- A paintable host enumerates `shadowRoot.childNodes`. Light children paint
  only through slot assignment, so unassigned light content stays hidden
  exactly as browsers render it.
- A slot inside a shadow tree enumerates `assignedNodes({ flatten: false })`
  when assignment exists, otherwise its fallback `childNodes`. Assigned nodes
  inherit geometry from the slot walk, which follows the composed path.
- Every other element keeps `childNodes` enumeration, so text nodes, pseudo
  elements, SVG leaves, media and native controls inside shadow trees reuse
  the existing branches unchanged.

The `Shadow DOM content requires native HTML rendering` issue is suppressed
only for a proven host that the walk can actually traverse: a ready plan host
that is an `HTMLElement` other than image, video, canvas, input, textarea or
select leaves. SVG roots and leaf hosts keep the issue. Every other
per-element issue on the host or its shadow descendants still surfaces, so any
descendant that cannot paint without another issue falls the whole compile
back to native rendering with no partial snapshot kept.

Fallback is kept, with the same shadow issue, for: an unsupported plan
(custom element or customized built-in without an open root, closed root that
cannot be distinguished, unreadable, nested or duplicated slot assignment,
host `display: contents` or unprovable host or slot geometry, node budget, or
style failure), a slot assignment read that throws during paint, and any
protected or native foreground marker inside a shadow tree. Trees without
shadow roots never compute a plan and keep legacy traversal exactly.
Blurred-group, subtree-mask and focus-bound proofs still reject shadow
descendants, and the scroll-translation certificate still rejects any shadow
root, so those paths stay on their existing conservative fallback.

## Proven stacking order integration

The walk keeps its `z` child sort and every existing guard. It additionally
orders the direct element children of one container by a helper plan only
when all of these hold:

- the container creates a stacking context under the real compiler predicate,
  and `planStackingOrder` proves that context with no escaping participant;
- every child paint is an element node, so containers with text, pseudo or
  ellipsis paints keep the existing sort;
- the container does not cross a shadow boundary, no direct child is hoisted
  by the existing stacking hoist, and every direct child appears in the plan.

Plans are cached per compile. A throw, an unproven plan or any failed gate
silently keeps the existing `z` sort. The hoist is untouched: deferred fixed
contexts still flush in hoist order, and the existing
`inspectStackingOrder` guards still issue for escaping negatives and for
escaping positives whose overlap proof fails. A new guard adds the escaping
issue for a nonzero-level participant whose composed parent crosses a shadow
or slot boundary and is neither the compile root nor a stacking context. The
browser probe proves the subset: in one isolated context a negative child
paints above the root background but below flow content, flow paints below a
zero-layer child even when the zero child precedes flow in the DOM, and a
positive child wins the overlap.

## Remaining fallback boundaries

- Escaping nonzero stacking participants through non-context ancestors keep
  native fallback, except fixed positive contexts the existing hoist already
  defers safely. No new deferral moves unrelated subtrees.
- Level-zero escaping (zero and positioned-auto contexts below flow wrappers)
  keeps the pre-existing DOM-order atomic approximation. The order gate
  excludes any context with an escaping participant, and the overlap guard
  ignores level zero, as before.
- Containers mixing text, pseudo or ellipsis paints with element children,
  shadow-crossed containers, unproven contexts and contexts over the helper
  node budget keep the existing `z` sort and guards.
- Cross-shadow stacking participants have no composed stacking plan. Direct
  shadow children keep the `z` sort inside their shadow container, and
  nonzero escaping across a boundary falls back through the guard above.
- Relevance expansion and sampling watches still walk light DOM, so backdrop
  and media culling across a shadow boundary keeps its existing omit-and-watch
  behavior.

## Verification recorded for this phase

- New compiler tests: `npx vitest run
  src/__tests__/scene-shadow-stacking-compiler.test.ts` passes with 8 tests.
  Cases cover shadow paint order and shadow text, slot assignment with
  unassigned light children excluded, unproven custom element fallback,
  unreadable slot fallback, a shadow descendant blend issue still falling
  back, proven direct negative/flow/zero/positive ordering, the same fixture
  keeping DOM order without a proven context, and the retained escaping
  negative guard.
- Related suites pass together with the new file pattern: shadow tree,
  stacking order, stacking hoist, stacking integration, box-shadow
  integration and scroll translation pass with 96 tests.
- `npm test` passes with 170 files and 2123 tests. `npm run typecheck` and
  `npm run lint` are clean. `npm run build` succeeds and
  `node scripts/check-dist.mjs` reports `OK 4 entries expose "use client" and
  expected exports`.
- `node scripts/verify-css-coverage.mjs` from `web/` passes with 92 checks.
  The shadow probe now asserts the snapshot route and green shadow pixels
  over the blue host. The stacking probe asserts snapshot paint order for a
  negative participant above the root background, flow above negative, zero
  above flow against DOM order, and positive winning the overlap. The
  mix-blend fallback probe is unchanged. No browser session is left open.
