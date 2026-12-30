# Phase 4 demo alignment and release: 0.7.0

Date: 2026-12-30T15:26Z
Orders: user requested commit, push, deploy, version bump and npm publish.

## Demo alignment

- `web/package.json` dependency: `react-liquid-glass-component` `0.6.0` -> `0.7.0`.
- `web/yarn.lock` resolved tarball:
  `https://registry.yarnpkg.com/react-liquid-glass-component/-/react-liquid-glass-component-0.7.0.tgz#0c0cbd6ddfc5f16acdd9b46fed28981257a7314b`.
- `yarn install` updated the lockfile; `yarn install --frozen-lockfile` passed.
- Web lint passed with the existing `<img>` warning in `web/app/lab/page.tsx`.
- Webpack build passed and the built homepage contains
  `data-liquid-glass-scene-pending="true"` on the SSR scene root.

## Deploy and production verification

- Commit `1b8575c` pushed to `main`; Vercel GitHub status `success`.
- Hosted CI passed: https://github.com/SAHAJOHN/react-liquid-glass-component/actions/runs/52780615551
- Production routes return 200:
  `/`, `/device-checklist`, `/demo`, `/lab`, `/lab?case=css-coverage`,
  `/lab?case=3d-coverage`, `/scroll-edge`.
- Production homepage HTML contains the `0.7.0` SSR pending attribute.
- Production `/device-checklist` WebKit iPhone emulation completed with homepage
  managed scene pass (458 ms, 11 panes), demo managed scene pass (0 ms, 5 panes),
  20-second scroll workload pass (1,999 frames, p50 10 ms, p95 10 ms, max 20 ms,
  zero long frames >34 ms), and zero page errors.

## Registry verification

- `npm view react-liquid-glass-component version dist-tags --json` returns
  version `0.7.0` and `latest` `0.7.0`.
- Fresh registry consumer smoke test passed version, exports, SSR/CJS and
  stylesheet checks.
- Tag push and manual physical-device checklist items remain open; Safari on a
  physical iPhone remains unverified.
