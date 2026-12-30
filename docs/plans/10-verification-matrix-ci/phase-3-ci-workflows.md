# Phase 3: CI workflows

[Back to overview](overview.md)

## Goal

Add automated root, web and browser checks so Plan 09 and later plans cannot
regress silently.

## Changes

- Add `.github/workflows/ci.yml` for push and pull requests:
  - Root job on Node 22: `npm install`, `npm run typecheck`, `npm run lint`,
    `npm test`, `npm run build`, `node scripts/check-dist.mjs`.
  - Web job on Node 22 with Yarn: install `web/` dependencies with frozen lock,
    copy the freshly built root `dist/` into the installed package location,
    run `yarn lint` and `LIQUID_GLASS_DIST_DIR=.next-ci yarn build --webpack`.
    Upload or share the root dist only within the workflow; no publish or
    deploy step.
- Add `.github/workflows/browser-probes.yml` for workflow dispatch and a
  scheduled run:
  - Install Playwright browser binaries for Chromium and WebKit.
  - Run the repo-owned browser matrix in both engines.
  - Upload raw JSON output as a workflow artifact with a short retention.
  - Keep Firefox optional until Phase 2 records a launchable path.
- Keep secrets absent. Do not add npm publish, Vercel deploy, version bump or
  release automation.
- Document local equivalents and CI-only status in `docs/knowledge/setup.md`.

## Data structures

- `CIJob { name; triggers; steps; artifacts; required }`.
- `BrowserMatrixJob { engines; script; timeout; artifactPath }`.

## Verification

- Validate YAML syntax with a parser. Run `actionlint` if available.
- Run each local command in the same order as the workflow.
- A GitHub-hosted run is required before claiming CI green; if no remote run
  is possible yet, mark workflow as locally validated only.
- Confirm no publish/deploy credentials or commands are present.

## Dependencies and owner

Wave 3 after Phases 1 and 2. Owned by `@comprehensive-script` and
`@codereview`. No runtime source changes.
