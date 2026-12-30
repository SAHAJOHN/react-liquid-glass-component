# Release 0.7.0 decisions

Date: 2026-12-30
Status: committed, pushed, published to npm and deployed to production.

## Evidence

- Version bump and release artifact: `decisions/phase-2-artifacts.md`
- npm publish and registry consumer verification: `decisions/phase-3-publish.md`
- Demo alignment, Vercel deploy and production checks: `decisions/phase-4-release.md`
- Root checks: typecheck, lint, 194 test files / 2,900 tests, build, dist
  contract, `npm pack --dry-run`, local tarball hash match and clean consumer
  smoke tests all passed.
- Git commits on `main`: `1e80af9` release preparation and `1b8575c` publish and
  demo alignment.
- Hosted CI passed and Vercel production deployment status is `success`.

## Residual open gates

- Git tag push was not ordered and was not performed.
- Physical iPhone manual checklist items remain Unverified; the recorded
  automatic run covered iPhone Chrome iOS, not Safari.
