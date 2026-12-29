# Plan 05 final decision summary

Date: 2026-12-29
Status: published as `0.6.0` on 2026-12-29. Chromium and Playwright WebKit verified; Firefox unverified.

This record closes plan 05 at the local level. It summarizes plans 03, 04 and 05 coverage. It
does not record a release. No commit, push, publish or deploy was made under this plan.

## Landed coverage

| Area | Supported subset |
| --- | --- |
| Gradient masks | Multi-layer linear, radial, conic and repeating gradient masks with size, position, repeat, alpha or luminance mode and add, subtract, intersect and exclude composites. Compact one-pixel and intersecting-pair paths keep prior behavior. |
| Clip paths | `path()`, `rect()`, `xywh()`, `calc()`, `min()`, `max()` and `clamp()` lengths, per-corner `inset(... round ...)` radii, inset, circle, ellipse and polygon shapes, and legacy rectangular `clip`. Clip and mask on one element combine instead of dropping either effect. |
| Borders | Simple border-image slices from a gradient or loaded source with bounded repeat handling. Dashed, dotted and double borders on straight and rounded boxes. Unequal rounded border widths. |
| List markers | Static disc, circle, square and decimal markers for proven outside LTR lists. Decimal value comes from an explicit `value` or a proven sibling count. |
| Text decorations | Solid, non-skipping underline, line-through and overline combined with shadow, stroke and gradient fill in the bounded effect bitmap. Plain solid decorations paint on proven single text leaves. |
| Pseudo content | Simple quoted generated text and single URL backgrounds in proven absolute pseudo boxes. Transformed pseudo boxes paint through the leaf sprite path. |
| Leaf filters | Bounded leaf color filter chains for proven leaf boxes, inline SVG leaves and single text leaves. Paint uses Canvas 2D only when a cached pixel-change capability probe proves the filter changes pixels. |
| Backgrounds | Four-value edge-offset background positions. `space` and `round` repeats for gradients and URL images. Bounded `calc()` gradient stop lengths. |
| Static media | Static canvas and video `object-fit: none` and `scale-down`. Pixel, keyword and edge-offset `object-position` through the shared parser. |
| Leaf transforms | Static 2D rotation, scale, skew, matrix and transform-origin for proven leaf boxes and pseudo boxes through bounded sprites. Existing quarter-turn image, affine image wrapper and affine icon paths keep their proofs. |
| Container bounds | Bounded paint-union bounds from descendant boxes, transforms, scroll offsets and shadow or outline extents. Per-axis ancestor clipping. Region-aware snapshot sampling. Border-box compile stays for unproven paint. |
| Backdrop filters | One leading blur plus up to eight ordered color operations in the WebGL shader. Order follows the written chain. Legacy saturate-then-brightness output stays unchanged. |
| Shadow DOM | Open composed traversal for proven paintable hosts. Slots use assigned nodes without flattening. Unassigned light children stay hidden. |
| Stacking order | Proven direct-child paint order inside a proven stacking context. Negative, flow, zero and positive layers follow stacking rules. Existing fixed hoist stays unchanged. |

## Remaining fallback boundaries

- Group color filter chains on non-leaf elements.
- `mix-blend-mode` at every non-normal value.
- Group transforms. Text-leaf transforms without an existing dedicated proof. Animated keyframe transforms beyond the existing translate and opacity rules.
- 3D perspective and preserve-3d. Singular and non-finite transform matrices.
- Escaping nonzero stacking beyond the existing fixed hoist.
- Cross-shadow and cross-boundary stacking participants.
- Closed Shadow DOM. Unreadable slot assignment. Protected or native markers inside a shadow tree.
- URL masks and complex masks the safe-gradient gate cannot prove.
- Border-image `round` and `space` repeats. Complex or unloadable border-image sources.
- Custom list markers, marker content and counters that cannot be proven. Inside and RTL marker cases without proof.
- Rich inline text. Wavy and dotted decorations, skip-ink forms, text emphasis and decorations the inspector rejects.
- Live video and canvas `object-fit: none` and `scale-down`. Live length `object-position` values.
- Active editing controls, caret, selection, IME composition and password values.
- Iframes, object and embed content.
- Full CSS specification conformance, external SVG filters and native widgets.
- Snapshot budgets past 2048 CSS px per side, 1,500,000 CSS px area or 600 nodes including the root.

Fallback stays honest. An unproven case reports a compiler issue. It keeps native HTML or the CSS
background painter. It never keeps a partial snapshot.

## Verification record

Root suite verified after Phase 11: 170 test files and 2123 tests pass. Typecheck,
lint, build and `node scripts/check-dist.mjs` pass. Web lint and the webpack build pass. The CSS
coverage script `web/scripts/verify-css-coverage.mjs` passes 92 checks in Chromium and 90 checks
in Playwright WebKit. WebKit takes the documented image and leaf filter fallback branches because
Canvas 2D `filter` is accepted without changing pixels there. The container verification passes
32 checks in Chromium and Playwright WebKit. Responsive layout passes 33 route/viewport
combinations in Chromium, managed scene passes 82 assertions, and viewport assets passes 95 checks.

Bundle measurement run for this record:

```text
node scripts/perf-gate.mjs bundle --baseline 0.5.0 --out <tmp>/rlh-plan05-bundle.json
```

Output observed on 2026-12-29:

```text
baseline 0.5.0 ESM gzip total 149724
current          ESM gzip total 189467
dist delta 26.54% (reported, not gated)
consumer LiquidGlass+LiquidGlassScene+ScrollEdge gzip baseline=147476 current=187037 delta=26.83% (reported)
```

Exit code was 0. The JSON file at the output path carries the same totals. Bundle and performance
results stay report-only. No threshold blocks this plan.

## Browser matrix status

Chromium and Playwright WebKit verification was completed on 2026-12-29. The CSS coverage script
passes 92 checks in Chromium and 90 checks in Playwright WebKit with no console errors. WebKit
takes the documented image and leaf filter fallback branches because its Canvas 2D `filter`
property is accepted without changing pixels. The container verification passes 32 checks in both
engines. WebKit lab checks for `?case=css-coverage` and `?case=container` keep media WebGL output
with no console errors, and the WebKit container flow reports idle rAF 0 before and after live
content. Responsive layout (33 route/viewport combinations), managed scene (82 assertions) and
viewport assets (95 checks) were verified in Chromium. Firefox remains unverified because cached
Firefox 162 fails headless launch with `Could not find profile folder`. Headless results do not
prove real iPhone thermal behavior.

## Measurement policy

Bundle deltas and browser workload numbers are informational only. Thresholds were removed by
user order on 2026-12-29. No gate rule was added or restored.


## Release 0.6.0

- Published `react-liquid-glass-component@0.6.0` on 2026-12-29 via npm web login and passkey
  authentication.
- Registry shasum `2e6767641c6a97146defd890246b00967a78acc5`, 17 tarball files, zero runtime
  dependencies, `AGENT-GUIDE.md` included.
- Pre-publish checks: 170 test files and 2123 tests, typecheck, lint, build, dist contract and
  `npm pack --dry-run` passed.
- `web/package.json` updated from `0.5.0` to `0.6.0`, `web/yarn.lock` refreshed, `yarn lint` and
  `yarn build --webpack` passed.
- No deploy was performed.
