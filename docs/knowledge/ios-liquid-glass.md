# iOS Liquid Glass optics

How the `lensProfile="ios"` material maps iOS 26 Liquid Glass behavior to the
managed scene shaders. Apple publishes behavior, not numeric constants; the
numbers below are our tuned values backed by the verification script, not Apple
specifications.

## What Apple specifies

- Liquid Glass is a dynamic lens, not a blur material: it bends, shapes, and
  concentrates light from the content behind it. Materializing animates the
  lensing instead of fading opacity.
  ([WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/))
- It has two variants. **Regular** blurs and adjusts background luminosity,
  adapts tint and dynamic range for legibility, and flips small elements between
  light and dark. **Clear** is permanently more transparent and has no adaptive
  behavior; over bright content Apple recommends a dark dimming layer around
  35% opacity.
  ([HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials),
  [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/))
- Specular highlights respond to geometry and motion; pressing illuminates the
  glass from the touch point.
  ([WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/))
- The default shape is a capsule: corner radius equals half the height.
  Concentric corners use parent radius minus the corner inset.
  ([WWDC25 356](https://developer.apple.com/videos/play/wwdc2025/356/))
- Apple does not publish blur radius, displacement, rim width, shadow, tint
  matrix, press scale, or spring values.

## Optical model in the shaders

The iOS branch in `src/scene/studio-shader.ts` and
`src/scene/webgpu-studio-shader.ts` implements this stack back to front:

1. **Frost and vibrancy.** Regular adds a size-scaled blur baseline computed by
   `effectiveStudioBlurRadius`: kernel radius `clamp(round(minSide * 0.07), 3, 10)`.
   Clear keeps the authored blur radius. Regular boosts saturation slightly and
   applies a small luminance-driven white/dark wash; Clear skips the wash and
   applies a 32% dark dim proportional to bright background luminance.
2. **Lens refraction.** The edge band uses `rimT²` displacement, capped at
   0.47× the bezel so the sample mapping stays monotonic (no fold). Displacement
   is expressed in CSS pixels, independent of device pixel ratio. Chromatic
   dispersion splits red and blue symmetrically by `refDispersion * 0.012` plus radial body chroma `refDispersion * 0.0014` of
   the sample offset and is skipped when displacement or dispersion is zero.
3. **Directional specular rim.** A single light direction derives from
   `glareAngle` (default top-left) and moves with `glareAngleMode="interactive"`.
   The rim has a crisp hairline at 0.8 px inset, a soft bloom across the bezel,
   a secondary reflection line near 2.4 px, and a dark trough plus inner shade
   on the shadow side. The highlight remains visible when `refThickness` is 0.
4. **Shadow.** Regular uses a two-layer soft/contact falloff instead of the
   studio `abs(distance)` halo, with the same `shadowFactor`, `shadowExpand`,
   and `shadowPosition` controls.

| Behavior         | Implementation                                                                    | Default                  |
| ---------------- | --------------------------------------------------------------------------------- | ------------------------ |
| Fold-free lens   | `edgeFactor = rimT²`, peak `min(band * 0.42 * strength * sizeScale, band * 0.47)` | 7–9 px at 20 px bezel    |
| Light direction  | `vec2(cos(PI + angle), sin(PI + angle))`                                          | angle −45° → top-left    |
| Spec hairline    | `exp(-abs(inset - 0.8) / 0.55)`                                                   | 0.55 px decay            |
| Spec bloom       | `exp(-inset / clamp(band * 0.3, 1.5, 7.0))`                                       | 6 px at 20 px bezel      |
| Inner reflection | `exp(-abs(inset - 2.4) / 0.9)`                                                    | 2.4 px                   |
| Tint mask        | `mix(1.0, 0.3, rimT)` edge-aware                                                  | 30% at rim, 100% plateau |
| Clear dimming    | `32%` over bright backdrop                                                        | starts at luma 0.45      |
| Regular frost    | `clamp(round(minSide * 0.07), 3, 10)` kernel radius                               | 3–10                     |
| Capsule recipe   | `shapeRadius={100} shapeRoundness={2}`                                            | matches r = h/2          |

## Performance

- `iosSurface` computes the signed distance and analytic outward normal in one
  evaluation. The previous path evaluated the SDF five times per pixel through
  `normalAt`; the studio branch also now computes its normal only inside the
  refracting band.
- `iosRefract` samples the blurred target once when sharp mixing is not needed
  and skips channel splitting when dispersion or displacement is zero. The old
  path always fetched sharp and blurred samples for all three channels.
- The studio LCH glare pass (Lab/LCH conversions with multiple `pow` calls) is
  skipped for the iOS profile; the iOS rim uses only exponentials and standard
  math.
- Rim work is limited to `max(band * 2.2, 6px)` instead of the previous fixed
  64 px range.
- All GLSL and WGSL shader strings are compacted at build time by the tsup
  plugin, cutting shipped shader text and GPU compile time. The ESM bundle gate
  measured 139,217 bytes gzip, +1.80% against 0.4.18 (guard: +2%).
- `web/scripts/verify-ios-lens.mjs` checks DPR-stable displacement, the fold
  cap, directional specular flipping, zero-thickness rim visibility, shadow
  bounds, and Regular/Clear differences.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
node scripts/perf-gate.mjs bundle --baseline 0.4.18 --out perf-bundle.json
cd web && node scripts/verify-ios-lens.mjs
```

## Community references

- [kube.io liquid glass CSS/SVG](https://kube.io/blog/liquid-glass-css-svg/)
  (convex squircle height profile and Snell sampling).
- [LeonardSEO liquid-glass theory](https://raw.githubusercontent.com/LeonardSEO/liquid-glass-react/HEAD/skills/liquid-glass/references/theory.md)
  (1.2 px edge line, directional lobe, tint mask).
- [Meniscus liquid glass CSS](https://meniscus.site/liquid-glass/css)
  (fold limits, rim/glow insets, press/materialize behavior).
- [UIGlass backdrop-filter performance](https://uiglass.com/backdrop-filter-performance)
  (blur budgets and cost model).
