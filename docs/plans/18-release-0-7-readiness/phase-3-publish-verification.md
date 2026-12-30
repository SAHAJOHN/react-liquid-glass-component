# Phase 3: publish and post-publish verification

[Back to overview](overview.md)

## Goal

Publish the verified `0.7.0` artifact only after explicit publish order and
prove the registry package works in a fresh consumer.

## Changes

- Before publish, confirm readiness, artifact smoke tests and CI evidence are
  current and the working tree has no untracked release noise.
- After explicit npm publish order, publish the verified package version. Do
  not bundle publish with commit, push, deploy or tag actions.
- Run `npm view` for version, dist-tags and tarball metadata; verify the
  published version matches the built artifact.
- Install the published registry package into a fresh temp consumer fixture
  and run export, SSR/CSR and style smoke checks against the registry copy.
- Verify the published tarball file list matches the inspected local artifact.
- Record registry evidence, tarball checksum and consumer results in
  `decisions/phase-3-publish.md`.
- If publish fails before release, record the error and retry only with user
  awareness. If a bad version publishes, document the issue and propose a patch
  release or deprecation instead of unpublishing silently.

## Data structures

- `PublishArtifact { version; registry; tarball; checksum; consumerResult }`.
- `PublishDecision { orderReference; timestamp; result; followUp }`.

## Verification

Run registry metadata checks and fresh consumer smoke tests after publish.
Record exact commands and outcomes. No deploy occurs in this phase without a
separate explicit order.

## Dependencies and owner

Wave 3 after Phase 2. Owned by `@comprehensive-script` and `@codereview`.
Requires explicit npm publish order.
