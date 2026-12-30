# Plan 17 extended container snapshot CSS coverage

Date: 2026-12-30
Status: proposed plan; implementation awaits explicit user order

## Context

Container snapshots and managed scenes share the scene compiler. Plan 08 added
broad CSS coverage, but several bounded 2D paint gaps remain documented as
native fallback in `README.md` and `AGENT-GUIDE.md`: custom or alternative list
markers and counters, non-solid text decoration styles and border-image
`round`/`space` repeat modes. These cases are common in real pages and are
smaller and safer than 3D plane slicing or 3D glass panes.

The existing CSS coverage probe in `web/scripts/verify-css-coverage.mjs` and the
container probe in `web/scripts/verify-container-backdrop.mjs` record explicit
fallback branches for these cases. Plan 17 extends only a bounded, proven
subset with pure paint plans, deterministic budgets and exact fallback for
everything else. It does not duplicate 3D support from Plans 11 and 12.

## Scope

Included:

- Baseline inventory of container snapshot CSS fallbacks and a Phase 0 target
  subset decision. Initial candidates:
  - built-in static list marker styles such as alphabetic and Roman counters
    with bounded values,
  - text decoration styles dotted, dashed and wavy with bounded thickness and
    underline offset,
  - border-image `round` and `space` repeat modes for already supported simple
    border-image sources.
- Pure paint plans and parsers for the selected subset, including deterministic
  glyph, dash/wave and tile geometry and bounded pixel areas.
- Compiler integration for container snapshots and managed scenes with exact
  existing fallback strings for unsupported forms.
- New deterministic lab fixture, pixel probes in Chromium, WebKit and Firefox,
  budget and negative tests, report-only bundle and workload measurements and
  docs.

Excluded:

- 3D perspective/preserve-3d container paint; see Plans 11 and 12.
- 3D transformed glass panes; see Plan 13.
- Custom `@counter-style` rules, external marker images, rich inline text,
  transformed rich text, URL/complex masks, closed Shadow DOM, live media
  length positions, cross-shadow stacking, active editing controls, iframes,
  object and embed content.
- Changing existing supported CSS pixels, public API, runtime dependencies,
  bundle or performance thresholds.
- Commit, push, publish, deploy or version bump without explicit user order.

## Constraints

- Keep existing supported container snapshot output and existing fallback
  strings unchanged. New cases must be additive and fail closed.
- Keep parsers and paint plans pure, finite, non-mutating and free of DOM reads
  where possible. Compiler reads computed styles at the existing boundary.
- Respect container snapshot budgets and existing scene clip/text effect
  behavior. Reject oversized tiles, markers or decoration bounds without
  partial paint.
- Reuse existing canvas text, marker and border painting helpers rather than
  adding duplicate rasterizers.
- Keep browser probes fixed viewport, DPR and solid colors. Save raw output
  outside the repository and close every browser context and session.
- No comparison library references in any file.
- No commit, push, publish, deploy or version bump without explicit user order.

## Alternatives

- **Chosen: extend pure plans and painters for a bounded 2D subset, then wire
  into the shared scene compiler with explicit fallback.** It reuses existing
  texture, budget and probe infrastructure and avoids adding a parallel engine.
- **Rejected: extend arbitrary CSS coverage in one large pass.** It raises
  false-positive risk and makes rollback difficult.
- **Rejected: paint newly supported text shapes with a hidden DOM capture.**
  It bypasses the bounded compiler contract and returns to full-page capture
  costs.
- **Rejected: make container snapshots reject all decoration or marker styles.**
  It would regress existing supported coverage.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: baseline inventory and subset decision](phase-0-baseline-subset.md) | decision note, inventory output, no engine edits | @research, @frontend-architect-nextjs | Plan 10 |
| 1 | [Phase 1: pure paint plans and parsers](phase-1-pure-paint-plans.md) | `list-markers.ts`, `paint-text`/decoration helper, `border-image.ts`, new pure tests | @typescript, @javascript | 0 |
| 2 | [Phase 2: compiler integration and fallbacks](phase-2-compiler-integration.md) | `dom-scene.ts`, `container-bounds.ts` if needed, tests | @javascript, @frontend-nextjs | 1 |
| 3 | [Phase 3: budgets, negative cases and lab fixture](phase-3-budgets-fixtures.md) | budget/cycle tests, lab fixture, browser probe checks | @javascript, @codereview | 2 |
| 4 | [Phase 4: verification, measurements and docs](phase-4-verification-docs.md) | decision notes, AGENT-GUIDE, README, knowledge docs | @documentation, @comprehensive-script, @codereview | 0-3 |

## Definition of done

1. The Phase 0 selected 2D subset renders in container snapshots and managed
   scenes with correct pixels in Chromium, WebKit and Firefox.
2. Unsupported styles, custom counters, oversized values and complex sources
   keep exact existing fallback issues with zero partial pixels.
3. Existing CSS coverage, container backdrop, 3D coverage, managed scene,
   contained scroll and lazy runtime check counts do not drop.
4. Budgets are deterministic and tested at boundaries. Bundle and workload
   values are report-only with no new threshold.
5. Lab fixture and probes cover positive and negative cases; docs and decision
   notes are current.
6. No commit, push, publish, deploy or version bump occurs without explicit user
   order.

## Applicable skills

- `poteto-mode` with **Boundary Discipline** for pure paint plans versus DOM
  compiler integration.
- **Type System Discipline** for explicit supported and unsupported plan states.
- **Foundational Thinking** for shared marker, text decoration and border tile
  primitives.
- **Sequence Verifiable Units** for parser, compiler, budgets and browser proof.
- **Build the Lever** for deterministic CSS fixtures and pixel probes.
- **Prove It Works** for three-engine pixel evidence.
