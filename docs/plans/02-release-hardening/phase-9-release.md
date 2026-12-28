# Phase 9: Release 0.5.0

[Back to overview](overview.md)

## Goal

Publish the hardened package and restore the demo to a published dependency pin, only after the user explicitly orders the release.

## Changes

- Confirm the version with the user. Recommend `0.5.0` for the new controls, standalone optics, static canvas contract, Firefox behavior and documentation. Bump `package.json` only when the release order is given.
- Run the complete release checks before publish:
  - root typecheck, lint, test, build, `node scripts/check-dist.mjs`;
  - `npm pack --dry-run` shows `dist`, `AGENT-GUIDE.md`, `README.md`, license and notices with zero runtime dependencies;
  - `measure-parity` and `perf-gate` results match the phase 8 recorded results;
  - web lint and `yarn build --webpack`.
- Publish through the user's interactive Terminal and browser passkey OTP flow. Verify registry JSON, download the tarball, inspect exports and confirm `AGENT-GUIDE.md` content.
- Update `web/package.json` from `file:..` to the published version, regenerate `web/yarn.lock`, and restore `web/vercel.json` to the normal install and build commands once the published package resolves. Run web install and build, commit and push only when ordered.
- Verify the Vercel deployment status, production `/`, `/lab`, `/demo`, `/scroll-edge`, and that production HTML includes the new component classes and the guide is present in the npm tarball.
- Record the release in `docs/plans/02-release-hardening/decisions.md` with commit, npm version, tarball checks and deployment status.

## Data structures

- Release record: version, registry version, tarball file count, AGENT-GUIDE size, dependency list, web pin, deployment URL and verification timestamps.

## Verification

Static: full root and web commands listed above, pack list inspection, dist contract check.

Runtime: production URL checks, `npm install react-liquid-glass-component@0.5.0` in a temp directory, import and render smoke check if practical, and verify the installed guide contains the new sections.

## Dependencies and owner

Depends on phases 0 through 8 and on explicit user publish order. Suggested owner: @comprehensive-script with the user for OTP. Runs in wave 5.
