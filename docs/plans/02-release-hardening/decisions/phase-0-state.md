# Phase 0 state

Date: 2026-12-28

## Release state

- `main` commit: `65bd040 fix(demo): build the workspace package on Vercel`.
- npm latest: `0.4.25`. The new controls, standalone media optics, static canvas contract and updated `AGENT-GUIDE.md` are not published.
- Production URL `https://react-liquid-glass-component.vercel.app/` serves the demo. `/`, `/lab`, `/demo` and `/scroll-edge` return 200.
- `web/package.json` links the library with `file:..`.
- `web/vercel.json` builds the root package in `installCommand`, runs `yarn build --webpack`, and outputs `.next`.

## Working tree before phase 1

- Modified `src/scene/dom-scene.ts`: a canvas inherits the static marker through `closest('[data-liquid-glass-static]')`.
- Modified `src/__tests__/scene-static-media.test.ts`: container inheritance coverage.
- Modified `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/api.md`: document the container static marker.
- Untracked `docs/plans/02-release-hardening/` plan files.
- Untracked `web/public/__review__/` screenshot artifacts, never committed.

## Verification at phase 0

- `npx vitest run src/__tests__/scene-static-media.test.ts src/__tests__/media-optics-live.test.tsx src/__tests__/LiquidGlass.test.tsx`: 31 tests pass.
- `npm run typecheck`: pass.
- `npm run lint`: pass.
- Baseline recapture is recorded in `baseline.json` after the phase 0 measurement runs.
