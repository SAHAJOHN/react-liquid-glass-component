# Phase 7 structural DOM coverage

Date: 2026-12-29

## Status

Deferred by engineering complexity; no longer blocked by bundle thresholds.

Open Shadow DOM traversal, bounded painted overflow outside a marked container box, expanded
pseudo-element generated content and additional negative/escaping stacking cases did not land.
The current native fallback remains in place. Open Shadow DOM needs traversal and style-scope
changes across the compiler and proof helpers; those changes belong in a follow-up with a fresh
bundle baseline.
