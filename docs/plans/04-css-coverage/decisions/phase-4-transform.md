# Phase 4 and 5 2D transforms

Date: 2026-12-29

## Status

Deferred by engineering scope and renderer architecture; no longer blocked by bundle thresholds.

No transform type, renderer matrix or compiler transform changes landed. Existing supported
axis scaling, simple translations and the narrow affine image/icon paths keep their current
behavior. General rotation, skew, transform-origin, individual rotate/scale and 3D perspective
remain compiler fallback. The transform core remains the next architectural phase once a new
release baseline has room for it.
