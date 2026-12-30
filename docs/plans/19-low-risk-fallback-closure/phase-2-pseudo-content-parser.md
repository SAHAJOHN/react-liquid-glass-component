# Phase 2: pseudo generated text content parser

[Back to overview](overview.md)

## Goal

Extend generated pseudo text content parsing to adjacent quoted strings and
bounded simple CSS escapes without changing single-line paint behavior.

## Changes

- Update `parsePseudoTextContent` in `src/scene/paint-pseudo.ts` to accept
  multiple adjacent quoted strings and reject unsupported content functions
  such as counter, attr, quote and url with the existing fallback reasons.
- Support bounded simple CSS escapes for quotes, backslash, slash and bounded
  hex code points, rejecting newline escapes that would create unsupported line
  breaks.
- Enforce a deterministic text length bound and fail closed for unterminated
  strings or unsupported escapes.
- Keep the existing pseudo box measurement and generated text rasterizer
  behavior for single strings unchanged.
- Add pure parser tests for adjacent strings, escapes, bounds, invalid tokens
  and non-mutation.

## Data structures

- `PseudoTextContent` continues to return text, empty or unsupported states.
- `PseudoTextParseLimits { maxTextLength; maxEscapes }`.

## Verification

Run targeted pseudo tests, full root checks and CSS coverage probes for accepted
and rejected generated pseudo content fixtures in three engines.

## Dependencies and owner

Wave 2 after Phase 0. Owned by `@javascript` and `@typescript`.
