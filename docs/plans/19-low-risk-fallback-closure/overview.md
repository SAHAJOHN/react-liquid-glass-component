# Plan 19 low-risk fallback closure

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased

## Context

Plans 11 to 17 closed most common 2D and bounded 3D fallback cases. The remaining
fallback boundaries include several small pure parser and shared painter gaps
that can be closed without new geometry engines or risky browser-specific
behavior. This plan selects only bounded, deterministic 2D parser and painter
extensions that reuse existing compilers, budgets and probe infrastructure.

The selected candidates are built-in list marker aliases and counters,
concatenated and escaped pseudo-element generated text strings, supported text
decorations on generated pseudo text, pseudo background sizing and repeat modes
that the existing box painter already supports, and supported border-image
paint inside a painted preserve-3d container. High-risk or unbounded boundaries
stay explicit fallback.

## Scope

Included:

- List marker styles `decimal-leading-zero`, `lower-greek`, `lower-latin` and
  `upper-latin` with bounded values and deterministic conversion.
- Pseudo-element generated text parser support for adjacent quoted strings and
  bounded simple escapes, while keeping custom functions, quotes, counters,
  attr() and line breaks on fallback.
- Supported decoration plans on single-line generated pseudo text, using the
  existing solid, dotted, dashed and wavy decoration model and shared painter.
- Pseudo-element single URL background sizing, position and repeat modes that
  the existing box painter can already paint, with paint issues failing closed.
- Supported border-image paint on painted preserve-3d containers through the
  existing box-only capture path.
- Unit tests, CSS coverage probes, 3D coverage probes, lab fixtures, report-only
  measurements and docs.

Excluded:

- 3D transformed glass panes, rich inline text inside transformed groups,
  scaled or transformed ancestors, blur or blend with group transforms.
- URL/complex masks, live media length positions, closed Shadow DOM,
  cross-shadow stacking, iframes, object and embed content, active editing
  controls and protected controls.
- Custom `@counter-style`, external marker images, `list-style-position: inside`,
  `text-decoration-skip-ink: auto`, `text-decoration-thickness: auto` and
  `text-underline-position: from-font`.
- Plane slicing budgets, near-plane fragment clipping, preserve-3d complex
  masks/filters/clip paths/overflow clips/direct text/pseudo content.
- Public API changes, runtime dependencies, thresholds or gates.
- Commit, push, publish, deploy or version bump without explicit user order.

## Constraints

- Keep zero runtime dependencies, React and React DOM peer `>=18`, public
  exports, fallback classes, DOM behavior and accessibility unchanged.
- Keep existing supported pixels and fallback issue strings unchanged. New
  support must be additive and fail closed on any invalid input or budget.
- Keep pure parsers and geometry helpers total, deterministic, non-mutating and
  free of DOM reads at the module boundary where possible.
- Reuse existing marker, decoration, pseudo and box paint helpers rather than
  adding parallel rasterizers. Keep existing marker and scene budgets.
- No browser user-agent branches or engine-specific geometry.
- Browser probes use fixed viewport, fixed DPR and solid colors. Raw output
  stays outside the repository and every browser context or session closes.
- No comparison library references in any file.
- No commit, push, publish, deploy or version bump without explicit user order.

## Alternatives

- **Chosen: small pure parser and shared painter extensions with exact
  fallback.** Each candidate reuses existing compilers and pixel probes and
  cannot partially paint.
- **Rejected: raise global budgets or lower proof strictness.** That trades
  correctness and memory risk for a small fallback reduction.
- **Rejected: support pseudo text line-height and skip-ink auto by
  approximation.** Font metric and glyph descender differences would be
  engine-dependent and risk silent pixel drift.
- **Rejected: support arbitrary pseudo content functions or URL masks.** They
  require layout or asset models outside the bounded compiler contract.
- **Rejected: attempt 3D glass panes or rich inline text in this plan.** They
  need separate proof gates and higher-risk renderer work.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: baseline inventory and safe subset decision](phase-0-baseline-inventory.md) | decision note, fixture inventory, no engine edits | @research, @codereview | Plan 17 |
| 1 | [Phase 1: additional built-in list markers](phase-1-list-marker-builtins.md) | `list-markers.ts`, `dom-scene.ts` marker text branch, tests | @typescript, @javascript | 0 |
| 2 | [Phase 2: pseudo generated text content parser](phase-2-pseudo-content-parser.md) | `paint-pseudo.ts`, pure parser tests | @javascript, @typescript | 0 |
| 3 | [Phase 3: decorated pseudo generated text](phase-3-pseudo-decorations.md) | `paint-pseudo.ts`, shared decoration painter export if needed, tests | @javascript, @typescript | 2 |
| 4 | [Phase 4: pseudo background paint expansion](phase-4-pseudo-background-paint.md) | `paint-pseudo.ts`, tests, probes | @javascript, @frontend-nextjs | 2 |
| 5 | [Phase 5: painted preserve-3d container border image](phase-5-preserve3d-border-image.md) | `dom-scene.ts`, tests, 3D probes | @javascript, @typescript | 0 |
| 6 | [Phase 6: verification, measurements and docs](phase-6-verification-docs.md) | probe scripts, decision notes, README and knowledge docs | @documentation, @comprehensive-script, @codereview | 0-5 |

## Verification

- Targeted Vitest for marker, pseudo, compiler and 3D boundary tests.
- Full `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` and
  `node scripts/check-dist.mjs`.
- `cd web && yarn lint` and `cd web && yarn build --webpack` with any temporary
  build directory removed and `web/tsconfig.json` restored.
- Browser matrix for Chromium, WebKit and Firefox with existing counts not
  dropping and new positive and negative fixtures passing.
- Report-only bundle and lazy-split measurements with no thresholds.

## Implementation guidance

- Apply the **how** skill over `paint-pseudo.ts`, `paint-content.ts` and the
  marker compiler path before editing.
- Use the **redesign-from-first-principles** principle skill for shared
  decoration and marker text helpers rather than duplicating paint code.
- Use the **exhaust-the-design-space** principle skill only if pseudo
  background paint support requires a new helper boundary.
- Run `/deslop` over each diff before any later commit and **unslop** over docs.
- Keep a **show-me-your-work** decision trail for each phase with exact probe
  counts and browser evidence.
- Use **babysit** only after a PR is opened with explicit user order.

## Definition of done

1. Every selected positive case renders with correct deterministic pixels in
   Chromium, WebKit and Firefox in container snapshot and managed scene paths.
2. Every excluded or invalid case keeps its exact existing fallback issue and
   emits no partial pixels.
3. Existing probe counts do not drop and existing supported pixels remain
   unchanged.
4. Pure parser and geometry tests cover boundaries, invalid input,
   non-mutation and deterministic output.
5. Report-only measurements are recorded with no new threshold or gate.
6. Docs and decision notes are current. No commit, push, publish, deploy or
   version bump occurs without explicit user order.
