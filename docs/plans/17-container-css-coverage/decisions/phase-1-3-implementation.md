# Phase 1 to 3 pure plans, compiler and probes

- `list-markers.ts`: added `alphabetic` and `roman` marker kinds, bounded
  alphabetic/Roman conversion, text-size marker rects and geometry validation;
  added 6 marker plan tests (40 total in file).
- `paint-content.ts` and `text-effects.ts`: added dotted, dashed and wavy
  decoration styles with deterministic dash/dot/wave painting, wavy bounds reach
  and validation; updated text effect tests and compiler decoration tests.
- `border-image.ts`: removed the round/space rejection, added exact-count round
  tile sizing, distributed-gap space tiling, single-tile space stretch fallback
  and existing tile budget enforcement; added 4 border-image tests.
- CSS coverage probe grows from 140/138/140 to 157/155/157 checks with dotted,
  dashed, wavy, border-image space/round, upper-roman and lower-alpha fixtures.
