# Phase 6 decision record: compiler integration for masks, clipping and borders

Date: 2026-12-29

## What changed

- `src/scene/dom-scene.ts` now parses every clip with `parseClipPathPlan`. Uniform inset, circle, rect and xywh shapes keep the existing geometry clip path through `parseBasicClip`. Ellipse, polygon, path and per-corner rounded rects paint through `paintClipPathPlan` into the existing group mask slot. A clip and a mask on the same element combine with `destination-in` instead of dropping either effect. The mask issue is deleted only when the clip proof and the mask proof both hold, and is added back explicitly when either side stays unproven.
- `boundedMaskedSubtree` accepts a mask when `canPaintSubtreeMask` and either `parseMaskLayers` or the two-layer intersect contract hold, and accepts a clip when `parseClipPathPlan` is ready. The overflow, position, transform, filter, opacity and descendant safeguards are unchanged. `inspectUnsupported` uses the same plan checks, so supported path clips and ready mask layers no longer add the mask issue at inspection time.
- `src/scene/subtree-mask.ts` keeps the compact one-pixel orthogonal linear masks and the intersecting pair path byte for byte. The generic single layer path and a new shared fallback delegate to `paintMaskLayers`. The shared fallback requires a ready `parseMaskLayers` plan, the backdrop safe-gradient check, non-decreasing explicit stop positions, and achromatic stops on linear layers. Clamped or context-dependent gradients stay on the native fallback.
- `src/scene/backdrop-mask.ts` keeps its strict single-layer safeguards and delegates the actual paint to `paintMaskLayersFromStyle`. The safe-gradient check is exported as `isSafeMaskGradient` for the shared subtree gate.
- Border images resolve through the existing asset cache. A ready gradient or loaded URL source paints with `createBorderImageCanvas` as a separate sprite, including outset expansion, while the box sprite switches to the background part so solid border colour does not show through image gaps. The border image issue is deleted only when that canvas exists. Unsupported repeats and unloadable sources keep the issue and skip the box paint.
- List markers paint only for proven static cases. The gate requires an outside LTR marker, no marker box decoration, a measurable first text line, and a serializable disc, circle, square or decimal counter. Decimal values come from an explicit `value` or from counting visible preceding siblings from the list start. Marker geometry uses the computed marker box width and the first line centre, measured against Chromium rendering for the default fonts. Everything else keeps the native marker issue.

## Remaining fallback boundaries

- URL masks, conflicting or unsupported mask lists, and gradients the shared safe gate cannot prove.
- Masked elements with non-unit scale, transforms, filters, opacity groups, fixed descendants, or a glass pane owner.
- Clip paths the unified parser rejects, including URL references and complex expressions, and any clip on a scaled subtree.
- Border images with round or space repeats, complex sources, or sources that fail to load. Backdrop masks stay single-layer alpha only.
- Inside or RTL list markers, styled marker boxes, custom marker content, external marker images, unsupported list styles, and decimal counters whose value cannot be proven.

## Verification

- Targeted suites for mask layers, clip shapes, border images, border styles, list markers, subtree and backdrop masks, masked subtree culling and backdrop integration pass.
- New compiler integration tests in `src/__tests__/scene-compiler-mask-borders.test.ts` cover path and per-corner clips, xywh regression, two-layer masks, URL mask fallback, gradient border images, unsupported border repeats, disc markers and unsupported marker styles.
- `cd web && node scripts/verify-css-coverage.mjs` passes with 66 checks. The multi-layer mask, path clip, border image, dashed border and list marker probes now assert snapshot routes and pixels. Shadow DOM, mix-blend, leaf transform, pseudo content and extended backdrop chain probes stay on fallback for later phases. A URL mask fallback probe was added.
- The rounded border test now expects the supported paint path for thicker, dashed, unequal-radius, percentage-radius, background-image and alternate-clip cases. The second-border case keeps the fallback because its empty border style cannot be proven.
