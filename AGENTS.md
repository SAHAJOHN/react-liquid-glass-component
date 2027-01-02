# AGENTS.md — react-liquid-glass-component

## Repo layout

- **Root**: npm library package `react-liquid-glass-component`.
- **`web/`**: Next.js 16 App Router demo site deployed to Vercel at `https://react-liquid-glass-component.vercel.app`.
- **`docs/knowledge/`**: agent knowledge docs; excluded from the npm tarball. Start with `docs/knowledge/agent-guide.md` for usage and performance rules before changing scene-related code.
- The old `examples/` Vite playground was removed and replaced by `web/`.

## Mandatory scene scroll invariants

Read the **Scene canvas scroll containment invariants** section in `AGENT-GUIDE.md`
before changing `src/scene/use-scene.ts`, projected 3D compiler paths, scene CSS
or embedded scene fixtures.

- A small static `presentation="scene"` host must use a host-local absolute
  canvas sized to the host padding box inside borders; never leave it on the
  fixed viewport clip canvas path.
- Keep projected 3D items in document space with `liveGeometry === false` when
  their geometry is scroll-stable. Do not mark nested captures live unless
  their geometry truly changes on scroll.
- Contained canvas geometry and local frame origin use the host padding box,
  never the border box. WebKit counts border-box canvas overflow as internal
  host scroll and flips back to the fixed canvas.
- Embedded lab scene fixtures must set `min-height: 0` to override the base
  scene stylesheet `min-height: 100vh`.
- Before claiming scene scroll work is done, run
  `npx vitest run src/__tests__/scene-contained-canvas.test.tsx`,
  `cd web && node scripts/verify-browser-matrix.mjs --engine chromium --only 3d-coverage,contained-scroll`,
  `cd web && node scripts/verify-browser-matrix.mjs --engine webkit --only 3d-coverage,contained-scroll`,
  and `cd web && node scripts/verify-contained-scroll.mjs`. Both engines must
  pass the contained scroll probe and the 3D coverage check
  `Managed leaf rotateY keeps scroll-stable document geometry`.

## Library package

- Entrypoint: `src/index.ts` exports `LiquidGlass`, `LiquidGlassScene`, Studio controls, and `ScrollEdge` with their public types.
- Styles live in `src/styles/*.css`; components render them automatically, and `react-liquid-glass-component/styles.css` is available for explicit imports.
- Peer deps: `react >=18`, `react-dom >=18`.
- `width`/`height` default to `'auto'`; when `'auto'` no inline size is set, so sizing is controlled by CSS / `className` / `style`.

## Root commands (npm)

- `npm run dev` — tsup watch build.
- `npm run build` — production build to `dist/` (ESM + CJS + `.d.ts`, minified).
- `npm test` / `npm run test:watch` — Vitest with jsdom and `@testing-library/jest-dom`.
- `npm run typecheck` — `tsc --noEmit`.
- `npm run lint` — ESLint on `src/`.
- `npm run format` — Prettier on `src/**/*.{ts,tsx,json,md}`.

## Library modules

- Main entry (`src/index.ts`): exports `LiquidGlass`, `LiquidGlassScene`, Studio constants/types, and `ScrollEdge`.
- Subpath entry (`src/scroll-edge.ts`): `react-liquid-glass-component/scroll-edge` for tree-shaken imports and ScrollEdge union types.
- Parent-target `ScrollEdge` uses transparent CSS masks for scroll-aware content fades, with optional gradual blur layers at any edge (`top`, `bottom`, `left`, `right`). Page-target mode retains fixed colored compatibility overlays.
- The `ScrollEdge` root element wraps the actual `.scroll-edge__scrollable` viewport. Edge masks and blur layers stay attached to the viewport while content scrolls.

## Release flow

1. In root: bump the package version, run `npm run build`, run the release checks, then `npm publish`.
2. Version `0.3.0` adds `LiquidGlassScene`, Studio exports, and `ScrollEdge` that are absent from npm `0.2.1`.
3. `web/package.json` uses the published npm release. For local testing it may temporarily use `file:..`; restore the published version and reinstall inside `web/` before deploying.
4. `web/vercel.json` runs `yarn install && yarn build --webpack`; the Vercel project root is `web/`.

## Demo site (`web/`)

- Switch UI must use the packaged `Switch` from `@/components/liquid-glass-client`; do not inline a custom switch.
- `/components` Customize toggles use `<Switch size="sm">` inside a contained `LiquidGlassScene` with a card-matched background, `minPixelRatio={4}`, `maxPixelRatio={4}`, `shadowFactor: 0`, `refFresnelFactor: 0` and `glareFactor: 0` so no white rim appears on the compact knob. Keep the 40px control card height.
- Switch defaults `refFresnelFactor: 0` and `glareFactor: 0` so the knob never shows a white rim; Switch kit controls use the same zero defaults.
- Preserve homepage Switch motion parity: opaque track colors, knob lift `scale(1.5, 1.64)`, knob tint fade `0.92 → 0.18`, and `12px` drag rubber band for `size="md"`. Do not replace managed refraction with standalone SVG displacement on compact controls.
- `Switch size="sm"` scales size-dependent optical defaults by `0.7` (thickness, Fresnel/glare range, shadow spread/position, lift deltas); explicit `glassProps` overrides remain as authored.
- Shader coverage antialiasing must keep a pixel-based minimum (`max(0.001 * viewport.y, 0.75 / pixelRatio)`) so contained small scenes do not render stair-stepped glass edges.
- When changing Switch visuals, compare rest and mid-drag screenshots against the homepage reference and inspect the images before claiming parity.

- Package manager is **yarn** (`web/yarn.lock`). Run all commands from inside `web/`.
- Commands: `yarn dev`, `yarn build --webpack`, `yarn start`, `yarn lint`.
- Next.js 16 + styled-components + Tailwind v4. Styled-components SSR works via `app/registry.tsx` and `compiler.styledComponents: true` in `next.config.ts`.
- Do not import `LiquidGlass` directly from `react-liquid-glass-component` in server pages; import from `@/components/liquid-glass-client`, which re-exports it behind `'use client'`.
- Design tokens live in `@/lib/responsive.ts` (not `app/lib/responsive.ts`).
- Mobile hamburger menu breakpoint is `max-width: 420px`.
- `next.config.ts` sets `turbopack.root` to the repo root (`..`). This matters when running with `--turbopack`.

## README image assets

- README references images via `raw.githubusercontent.com/.../main/web/public/images/`.
- The images live in `web/public/images/` and must be committed and pushed to `main` before those URLs resolve.

## Style / lint

- Root Prettier: single quotes, no semicolons, print width 100, trailing comma `es5`.
- Root ESLint uses `.eslintrc.cjs` and ESLint 8. `web/` uses `eslint.config.mjs` and ESLint 9 with `eslint-config-next`.
