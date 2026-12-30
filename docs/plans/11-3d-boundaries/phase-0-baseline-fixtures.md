# Phase 0: baseline fixtures and decision matrix

[Back to overview](overview.md)

## Goal

Turn the three remaining fallback boundaries into reproducible fixtures and
choose the smallest safe support subset before touching compiler geometry.

## Changes

- Add lab fixtures for:
  - a preserve-3d container with its own solid background and border plus
    transformed children,
  - a fixed descendant inside an inner transformed or filtered containing block
    inside a perspective root,
  - a fixed 3D root with and without a capture containing block.
- Add failing or fallback expectations to targeted tests so each current issue
  string is recorded.
- Add a decision note listing for each boundary:
  - current issue string and exact code path,
  - browser behavior in Chromium and WebKit,
  - proposed supported class and explicit unsupported class,
  - budget and accessibility constraints,
  - expected probe count.
- Decide whether each boundary is implemented in Plan 11 or explicitly kept
  as documented native fallback for risk reasons.

## Data structures

- `BoundaryFixture { name; html; expectedCurrentIssue; targetPlan; status }`.
- `BoundaryDecision { boundary; supportSubset; fallbackClass; risk; owner }`.

## Verification

Run the new lab fixtures in Chromium and WebKit and record console errors and
current fallback behavior. Confirm existing test suite and probe counts are
unchanged. No geometry changes in this phase.

## Dependencies and owner

Wave 0, after Plan 10 Phase 1 provides the repeatable browser matrix. Owned by
`@research` and `@frontend-nextjs`.
