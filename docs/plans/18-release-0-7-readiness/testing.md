# Plan 18 testing contract

## Readiness commands

- Full root checks:
  - `npm test`
  - `npm run typecheck`
  - `npm run lint`
  - `npm run build`
  - `node scripts/check-dist.mjs`
  - `npm pack --dry-run`
- Full web checks with local dist synced for pre-release validation:
  - `cd web && yarn lint`
  - `cd web && LIQUID_GLASS_DIST_DIR=.next-release yarn build --webpack`
- Browser matrices after generated dist:
  - `cd web && node scripts/verify-browser-matrix.mjs --engine chromium`
  - `cd web && node scripts/verify-browser-matrix.mjs --engine webkit`
  - `cd web && node scripts/verify-browser-matrix.mjs --engine firefox`
  - run the standalone contained scroll script and existing standalone probes.
- Report-only measurements:
  - `node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`
  - `node scripts/measure-lazy-split.mjs --out <tmp>/split.json`

## Release artifact commands

- All artifact outputs go outside the repository or into the session temp
  directory:
  - `npm pack --pack-destination <tmp>`
  - inspect tarball contents and `package.json` version, exports, peer ranges
    and empty runtime dependencies.
  - install the tarball in a clean temp consumer fixture and run SSR/CSR export
    and style smoke checks before publish.
- After publish, run `npm view` for version and dist-tags and install the
  registry package into a fresh temp consumer fixture.

## CI and external gates

- Workflow YAML parses locally; after explicit push order, GitHub-hosted root,
  web and browser workflows run and artifacts are downloaded and recorded.
- `verify-studio-renderer.mjs` runs only with a clean pinned reference checkout
  supplied through the documented argument or environment variable. Otherwise
  record skipped honestly.
- Manual iPhone checklist in `docs/knowledge/device-checklist.md` is executed by
  a person on physical hardware with model, iOS version, build ID, results and
  notes recorded. Never mark pass from headless evidence.

## Per-phase gate

- Phase 0 records all proof rows and stops before commit, push or version
  changes.
- Phase 1 requires explicit order before push and records hosted CI and device
  status; failed checks return to the owning plan.
- Phase 2 requires explicit version-bump order before editing package version.
- Phase 3 requires explicit publish order and records tarball and registry
  verification.
- Phase 4 requires explicit deploy order before any Vercel action and verifies
  the frozen lock and published dependency.
- No secrets, credentials or automatic publish/deploy workflows are added.
