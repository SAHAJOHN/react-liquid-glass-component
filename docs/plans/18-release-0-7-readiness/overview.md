# Plan 18 release 0.7.0 readiness and external proof

Date: 2026-12-30
Status: proposed plan; implementation awaits explicit user order

## Context

Plans 11 to 17 cover 3D boundaries, plane slicing, 3D glass pane proof, Firefox
CSS parity, shared standalone media-optics rendering, eager bundle reduction and
extended container CSS coverage. After those features land, the package still
needs external proof and a disciplined release. The current package version is
`0.6.0`; the demo pins published `0.6.0`; CI workflows are locally validated
only; the studio reference probe is skipped without a reference checkout; and
the manual iPhone checklist remains unverified without hardware.

This plan gates release work on explicit user orders. It does not authorize a
commit, push, version bump, npm publish or deployment by itself.

## Scope

Included:

- Release readiness audit across Plans 10 to 17, docs, package contract,
  browser matrices and unresolved engine or device gaps.
- Hosted CI verification after explicit push order, browser artifact retrieval,
  studio reference probe when a reference checkout is supplied, and recorded
  manual iPhone checklist execution when hardware is available.
- Version `0.7.0` bump, package build, dist contract, tarball inspection and
  local consumer smoke testing after explicit version-bump order.
- Demo dependency alignment, local web build and deploy verification after
  explicit deploy order.
- npm publish, tag, post-publish registry/consumer verification and release
  decision notes after explicit publish order.
- Rollback and recovery notes for failed publish or deploy.

Excluded:

- Feature implementation beyond fixing release-blocking defects with focused
  tests.
- Publishing a release without explicit user order.
- Adding performance thresholds, gates, secrets, npm tokens or automatic
  publish/deploy workflows.
- Claiming iPhone thermal or Safari behavior from headless browsers.
- Destructive git operations or force pushes.

## Constraints

- Every external action requires its own explicit user order: commit, push,
  version bump, npm publish, demo deploy and tag push. If an order is missing,
  stop before that action and record the gate.
- Keep zero runtime dependencies, React and React DOM peer ranges `>=18`,
  public exports, `use client` directives and fallback behavior unchanged.
- Do not add secrets to workflows or repository files. Do not commit
  `web/public/__review__/`, screenshots, tarballs or raw probe output.
- Keep report-only bundle and performance values without thresholds.
- Before release, restore `web/package.json` to a published dependency and
  reinstall inside `web/`; never deploy with a local `file:..` dependency.
- Record every unresolved platform gap honestly, including Firefox CSS parity,
  studio reference probe availability and real iPhone status.
- Close every browser session and leave review folders untracked.

## Alternatives

- **Chosen: staged release gates with explicit external orders and recorded
  evidence.** Each phase produces an auditable readiness row and stops before
  irreversible external actions.
- **Rejected: combine version bump, publish and deploy in one script.** It
  obscures which artifact was verified and makes rollback harder.
- **Rejected: skip real device and hosted CI proof for a minor release.** The
  package is consumed through npm and a hosted demo, so external proof matters.
- **Rejected: add automatic npm publish or Vercel deploy workflows.** The
  repository policy requires explicit user orders and no embedded credentials.

## Work distribution

| Wave | Phase | Write scope | Owner | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: readiness audit and proof gate](phase-0-readiness-audit.md) | decision note, report-only status, no version or source changes | @research, @comprehensive-script, @codereview | Plans 10-17 |
| 1 | [Phase 1: hosted CI, reference probe and device checklist](phase-1-hosted-ci-device.md) | CI run evidence, reference/device decision notes after explicit push order | @comprehensive-script, @research | 0 + explicit push order |
| 2 | [Phase 2: version bump and release artifacts](phase-2-version-artifacts.md) | root `package.json` version, release docs/notes, temp tarballs outside repo | @documentation, @comprehensive-script | 1 + explicit bump order |
| 3 | [Phase 3: publish and post-publish verification](phase-3-publish-verification.md) | npm publish action, registry and consumer smoke evidence | @comprehensive-script, @codereview | 2 + explicit publish order |
| 4 | [Phase 4: demo alignment, deploy gate and release docs](phase-4-demo-deploy-docs.md) | `web/package.json`, `web/yarn.lock`, docs, final decisions | @documentation, @frontend-nextjs, @comprehensive-script | 3 + explicit deploy order |

## Definition of done

1. The readiness audit records every Plan 10-17 outcome, exact test and browser
   counts, CI status, reference probe status and real iPhone checklist status.
2. Hosted CI and browser artifacts are green after explicit push order, or
   remaining failures are recorded and release is paused or explicitly scoped
   by the user.
3. Root package version is `0.7.0`, build/dist contract/`npm pack --dry-run`
   pass, runtime dependencies stay empty and tarball files match the contract.
4. Published `0.7.0` installs in a clean consumer fixture and passes export,
   SSR/CSR and style smoke checks.
5. Demo uses the published `0.7.0` dependency, frozen lock install, lint and
   webpack build pass, and deploy occurs only after explicit order.
6. Docs and decision notes are current. No extra external action happens
   without explicit user order.

## Applicable skills

- `poteto-mode` with **Prove It Works** for hosted CI, consumer and device
  evidence.
- **Sequence Verifiable Units** for readiness, artifact, publish and deploy
  phases.
- **Make Operations Idempotent** for retry-safe release scripts and checks.
- **Boundary Discipline** for release gates and explicit external order stops.
- **Encode Lessons in Structure** for release checklist and machine checks.
