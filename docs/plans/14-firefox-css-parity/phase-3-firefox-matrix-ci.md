# Phase 3: Firefox scheduled matrix and CI

[Back to overview](overview.md)

## Goal

Add Firefox to the scheduled browser workflow when the full Firefox matrix is
green, and keep the workflow honest if any gap remains.

## Changes

- Run the full Chromium, WebKit and Firefox matrix after Phase 2.
- If Firefox passes every probe, update `.github/workflows/browser-probes.yml`
  to install Firefox and run
  `node scripts/verify-browser-matrix.mjs --engine firefox --out "$RUNNER_TEMP/browser-matrix-firefox.json"`.
- Keep artifact upload for all engine JSON files with short retention.
- If Firefox still has a remaining failing probe, do not add a failing job.
  Record the exact assertion and keep Firefox optional and unverified.
- Confirm workflow YAML parses, local commands match the workflow order, and
  no publish, deploy, secret or credential references exist.
- Update CI notes in `docs/knowledge/setup.md` with Firefox matrix status.

## Data structures

- `BrowserMatrixJob { engines; script; timeout; artifactPath }` extended with
  optional `firefox`.
- `EngineParityDecision { engine; status: 'green' | 'documented-gap'; evidence }`.

## Verification

Parse both workflow files with `js-yaml` or `actionlint` if available. Run the
full three-engine matrix locally and confirm zero console and page errors for
all green engines. A GitHub-hosted run is required before claiming CI green;
otherwise mark workflows locally validated only.

## Dependencies and owner

Wave 3 after Phase 2. Owned by `@comprehensive-script` and `@codereview`.
