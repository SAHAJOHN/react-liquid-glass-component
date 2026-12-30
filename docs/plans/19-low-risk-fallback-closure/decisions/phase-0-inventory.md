# Phase 0 fallback inventory and safe subset

Date: 2026-12-30
Status: completed; no engine source changed before this baseline

## Baseline evidence

Raw browser matrix output for CSS and 3D coverage was written outside the
repository at
`/private/var/folders/nd/w8y2d9px6ng4ztssf38ml5bw0000gn/T/opencode/plan19-baseline/`.

| Engine | 3D coverage | CSS coverage | Errors |
| --- | --- | --- | --- |
| Chromium | 135 | 157 | 0 |
| WebKit | 135 | 155 | 0 |
| Firefox | 135 | 157 | 0 |

## Candidate inventory

| Candidate | Current fallback | Files | Risk | Decision |
| --- | --- | --- | --- | --- |
| `decimal-leading-zero`, `lower-greek`, `lower-latin`, `upper-latin` markers | `Unsupported list style: ...` | `src/scene/list-markers.ts`, `src/scene/dom-scene.ts` | Low: pure bounded text conversion reuses marker geometry and painter | Keep in Phase 1 |
| Adjacent quoted pseudo text and bounded escapes | `Multiple or nested pseudo-element content strings require native HTML rendering`; `Complex pseudo-element content escapes require native HTML rendering` | `src/scene/paint-pseudo.ts` | Low: pure parser, no layout model changes | Keep in Phase 2 |
| Supported pseudo generated text decorations | `Decorated pseudo-element generated text requires native HTML rendering` | `src/scene/paint-pseudo.ts`, `src/scene/text-effects.ts`, `src/scene/paint-content.ts`, `src/scene/dom-scene.ts` | Low to medium: reuses the existing decoration plan and painter with explicit box clipping | Keep in Phase 3 |
| Pseudo single URL background size, position and repeat modes | `Pseudo-element background sizing`, `position` and `repeat` messages | `src/scene/paint-pseudo.ts`, `src/scene/dom-scene.ts` | Low: existing `paintBox` already supports the values and reports issues | Keep in Phase 4 |
| Painted preserve-3d container border-image | `CSS border images require native HTML rendering`; preserve-3d box plan rejects `borderImageSource` | `src/scene/dom-scene.ts` | Low to medium: existing box-only capture and border-image painter already handle ready plans | Keep in Phase 5 |
| 3D projected glass panes | Documented native fallback instead of a plane homography shader input | `src/scene/dom-scene.ts`, WebGL renderer | High: new shader interpolation model | Reject |
| Rich inline text inside transformed groups | Native fallback | `src/scene/dom-scene.ts` | High: line layout and glyph geometry in transformed groups | Reject for this plan |
| Complex/URL masks, filters, clip paths, overflow clips, direct text and pseudo content on preserve-3d containers | Native fallback | `src/scene/dom-scene.ts` | High: new group compositing and clipping proofs | Reject |
| Custom counters, `@counter-style`, external marker images, `list-style-position: inside` | Native fallback | `src/scene/list-markers.ts` | Medium to high: needs custom counter scoping or asset layout | Reject |
| `text-decoration-skip-ink: auto`, `text-decoration-thickness: auto`, `text-underline-position: from-font` | Native fallback | `src/scene/text-effects.ts`, `src/scene/paint-content.ts` | Medium: font metrics and glyph descender behavior differ across engines | Reject |
| Unsupported pseudo content functions (`counter()`, `attr()`, `quote`, `url()`) | `Complex pseudo-element content requires native HTML rendering` | `src/scene/paint-pseudo.ts` | Medium: needs layout or asset resolution beyond the bounded content model | Reject |
| Plane slicing near-plane clipping, mixed non-plane paint and cyclic or ambiguous order | Explicit 3D fallback issues | `src/scene/plane-slicing.ts` | High: geometry and depth-order risk | Reject |

## Selected scope

The plan keeps the five low-risk candidates above. Each succeeds only through
existing pure marker, text, pseudo or box-paint paths; every excluded or invalid
case keeps its existing fallback issue string and paints no partial output.
