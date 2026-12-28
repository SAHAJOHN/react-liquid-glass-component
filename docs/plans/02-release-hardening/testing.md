# Testing and verification contract

[Back to overview](overview.md)

## Static commands

- Targeted tests: `npx vitest run src/__tests__/<file>.test.ts`
- Full suite: `npm test`
- Types: `npm run typecheck`
- Lint: `npm run lint`
- Build: `npm run build`
- Dist contract: `node scripts/check-dist.mjs`
- Demo lint: `cd web && yarn lint`
- Demo build: `cd web && yarn build --webpack`
- Web verification scripts: run each `node web/scripts/verify-*.mjs` or the script listed in the phase.

## Performance commands

- Bundle baseline: `node scripts/perf-gate.mjs bundle --baseline <version> --out <tmp>/bundle.json`
- Browser run: `node scripts/perf-gate.mjs browser --label <label> --url <url> --runs 3 --out <tmp>/browser.json`
- Compare: `node scripts/perf-gate.mjs compare --bundle <tmp>/bundle.json --baseline <tmp>/baseline-browser.json --current <tmp>/current-browser.json`
- Parity sample: `node scripts/measure-parity.mjs --url <url> --out <file>`
- The current baseline artifact for the previous pass is `docs/plans/01-parity-push/baseline.json`. Phase 0 records the new baseline under `docs/plans/02-release-hardening/`.

## Browser verification

- Use the repo browser workflow. Close every agent-browser session after use.
- Required engines for this plan: Chromium headless, Playwright WebKit when available, and Firefox when available.
- Viewports: mobile 390x844 DPR 3 and desktop 1920x1200.
- Save screenshots and raw measurements under the session temp directory, never in the repository.
- Never commit `web/public/__review__/`.
- If Firefox or WebKit is unavailable, mark the claim unverified and state the exact fallback used.
- Headless Chrome cannot prove iPhone thermal behavior. Keep that caveat in every throughput claim.

## Per-phase gate

- Static commands pass.
- New behavior has tests written before or with the implementation.
- Browser visible phases exercise the real surface and capture evidence.
- Performance changes are compared against a recorded baseline with three runs and the stable measurement method chosen in phase 4.
- Every claim in a phase report cites a file or command output the implementer actually ran.

## Release checks (only when the user orders a publish)

- Bump the version, run `npm run build`, `npm test`, `npm run typecheck`, `npm run lint`, `node scripts/check-dist.mjs`, and `npm pack --dry-run`.
- Confirm `AGENT-GUIDE.md` is in the tarball file list and `dependencies` is empty.
- Publish through the interactive Terminal npm flow with the browser passkey OTP. Verify the registry JSON and download the tarball.
- Update `web/package.json` to the published version, regenerate `web/yarn.lock`, restore `web/vercel.json` to normal install and build commands when appropriate, run `cd web && yarn install && yarn build --webpack`, commit and push, and verify production `/`, `/lab` and the Vercel deployment status.
