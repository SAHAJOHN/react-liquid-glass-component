# Plan 13 3D projected glass pane proof gate

Date: 2026-12-30
Status: planned; implementation awaits explicit user order

## Context

A transformed managed `LiquidGlass` pane inside a scene is still rejected with
the existing native fallback issue
`Rotated, skewed, mirrored or perspective transforms require native HTML rendering`.
Plan 07 Phase 10 explicitly rejected projected panes because refraction
alignment, offscreen pane target budgets, hit testing, focus and accessibility
were not proven together. Plan 08 and Plan 09 kept that boundary unchanged.

The current compiler handles glass panes as a separate scene item and samples
the scene framebuffer through the glass lens shader. A 3D projection would
need to render the pane's glass result into a bounded offscreen target, then
composite that target through the projected-plane pass with correct source
alignment, clips, masks, opacity, backface handling and native overlay
behavior. This is the highest-risk feature in the roadmap, so Plan 13 starts
with an explicit feasibility gate and allows a documented reject decision.

## Scope

Included:

- A deterministic proof-gate fixture and explicit pass or reject criteria for
  3D transformed managed glass panes.
- A bounded offscreen pane target prototype that reuses the existing glass,
  Studio and backdrop shaders instead of duplicating them.
- If the gate passes: projected pane compositing integrated with
  `LiquidGlassScene`, `use-scene.ts`, `renderer.ts`, scene types and diagnostics.
- If the gate fails: a recorded reject decision and unchanged native fallback
  with exact evidence and boundary documentation.
- Pixel, refraction alignment, opacity, clip, mask, backface, hit-testing,
  focus, keyboard and accessibility probes in Chromium and WebKit.
- Report-only target, frame, bundle and workload measurements.

Excluded:

- Changing the standalone `LiquidGlass` path.
- Plane slicing dependency unless Plan 12 has landed; Plan 13 starts after
  Plan 12 and may use its polygon plan support when available.
- Partial projection that ships for simple panes only without one complete
  proof. A narrow supported subset is allowed only if fallback remains exact
  for every excluded case and the subset is documented.
- Commit, push, publish, deploy, version bump or thresholds without explicit
  user order.

## Constraints

- Preserve native DOM ownership, hit testing, focus order, keyboard behavior
  and accessibility. The canvas projection must never steal events or hide
  interactive controls.
- Reuse existing glass/Studio/backdrop shader code and existing pixel budgets.
  Do not duplicate shader math.
- Keep the 3D runtime in its lazy chunk and preserve Plan 09 pending, failure
  and retry semantics.
- Never emit partial projected pane pixels. Failed refraction alignment,
  unsupported clips or masks, over-budget targets and unproven overlays fall
  back to the current native path with the exact existing issue.
- Respect `prefers-reduced-motion`, reduced transparency, contrast and forced
  colors behavior already used by managed panes.
- Fixed viewport, DPR and solid colors for pixel probes. Close every browser
  session. No comparison library references in any file.

## Alternatives

- **Chosen: offscreen pane glass target plus projected plane compositing under
  an explicit gate.** It reuses the existing glass shader and projected-plane
  pass and keeps the decision reversible with a measured reject path.
- **Rejected: refract directly in the projected-plane shader with a second
  scene sample.** It duplicates the lens pipeline and makes masks, clips,
  backdrop chains and Studio uniforms drift.
- **Rejected: keep the native pane and only transform the CSS overlay.**
  It looks distorted without changing the underlying pixels and violates the
  refraction contract.
- **Rejected: enable only axis-aligned 3D panes without a full proof.** Partial
  support would create an unexplained pixel and interaction boundary.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: proof contract and baseline fixture](phase-0-baseline-proof-contract.md) | lab fixture, probe assertions, decision note, no renderer edits | @research, @frontend-nextjs | Plan 10, Plan 12 |
| 1 | [Phase 1: offscreen pane target prototype](phase-1-offscreen-pane-prototype.md) | prototype code or branch, new prototype tests and measurement scripts, no public API changes | @javascript, @frontend-architect-nextjs | 0 |
| 2 | [Phase 2: gate decision and projection integration or reject](phase-2-projection-integration-or-gate.md) | decision note; only if gate passes: `LiquidGlassScene.tsx`, `use-scene.ts`, `renderer.ts`, `types.ts`, tests | @javascript, @typescript | 1 |
| 3 | [Phase 3: interaction, accessibility and budgets](phase-3-interaction-accessibility-budgets.md) | interaction/a11y probes, budget/lifecycle tests, diagnostics, docs only if gate passes | @javascript, @frontend-architect-nextjs, @codereview | 2 |
| 4 | [Phase 4: verification, measurements and docs](phase-4-verification-docs.md) | browser probes, decision notes, shipped docs, report-only measurements | @comprehensive-script, @documentation, @codereview | 0-3 |

## Definition of done

1. The proof-gate fixture produces deterministic evidence for refraction
   alignment, edges, opacity, clips, masks, backface, overlays, focus and
   accessibility in Chromium and WebKit.
2. Either projected 3D glass panes pass the full proof and all existing probe
   counts without regression, or a clear reject decision is recorded and the
   native fallback remains unchanged with its exact issue.
3. Offscreen target and renderer lifecycle have no leaked textures,
   framebuffers, animation frames or stale callbacks on unmount or context loss.
4. Report-only target, frame, bundle and workload values are recorded with no
   thresholds or gates.
5. Docs and decision notes are current. No commit, push, publish, deploy or
   version bump occurs without explicit user order.

## Applicable skills

- `poteto-mode` with **Boundary Discipline** for the accept or reject proof gate.
- **Foundational Thinking** for pane target, scene item and redraw lifecycle.
- **Exhaust the Design Space** for the target and compositing prototype.
- **Type System Discipline** for explicit gate and fallback result variants.
- **Build the Lever** for deterministic pixel and alignment probes.
- **Prove It Works** for real browser evidence before integration.
