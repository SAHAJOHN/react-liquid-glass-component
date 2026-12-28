# Testing and verification contract

[Back to overview](overview.md)

## Static commands

- Targeted tests: `npx vitest run src/__tests__/<file>.test.tsx`
- Full suite: `npm test`
- Types: `npm run typecheck`
- Lint: `npm run lint`
- Build: `npm run build`
- Dist contract: `node scripts/check-dist.mjs` (added in phase 1)
- Demo: `cd web && yarn lint && yarn build --webpack`

## Performance commands

- Bundle baseline: `node scripts/perf-gate.mjs bundle --out <tmp>/bundle.json`
- Browser run: `node scripts/perf-gate.mjs browser --label <label> --runs 3 --out <tmp>/browser.json`
- Compare: `node scripts/perf-gate.mjs compare --bundle <tmp>/bundle.json --baseline <tmp>/baseline-bundle.json --current <tmp>/browser.json` (use the exact flags printed by the script usage, lines 397-401)
- Parity sample: `node scripts/measure-parity.mjs` (phase 0)
- Record deltas against `docs/plans/01-parity-push/baseline.json`.

## Unreleased package in the demo

The demo pins the published npm release. To exercise unreleased code, temporarily change the dependency in `web/package.json` to `"react-liquid-glass-component": "file:.."`, run `yarn install` inside `web`, and run the demo. Restore the published version and reinstall before any push or deploy (`AGENTS.md`).

## Browser verification

- Use the control-ui skill and the repo's agent-browser workflow.
- Close every agent-browser session after use. Never leave one open.
- Viewports: mobile 390x844 DPR 3 and desktop 1920x1200.
- Chrome headless is required for every runtime phase.
- WebKit or Safari: use Playwright WebKit if installed, or ask the user to test on iPhone. If unavailable, mark the claim unverified in the phase report.
- Headless Chrome cannot prove iPhone thermal behavior. Keep that caveat in every performance claim.
- Save screenshots and raw measurements in the session temp directory (for example `/private/var/folders/.../opencode/study/`), not in the repository. Never commit `web/public/__review__/`.

## Per-phase gate

- Static commands pass.
- New behavior has tests written before or with the implementation. Pure phases record that runtime proof lands in the consumer phase listed in the phase file.
- Interactive phases (8, 9, 10, 12, 13, 14, 16, 17) exercise the real surface and capture evidence.
- `measure-parity` or `perf-gate` values are compared with baseline and regressions are explained.
- Every claim in the phase report cites a file or command output the implementer actually ran.

## Release checks (only when the user orders a publish)

- Follow the `AGENTS.md` release flow: bump the package version, run `npm run build`, `npm test`, `npm run typecheck`, `npm run lint`, `npm pack --dry-run` and confirm `AGENT-GUIDE.md` is in the file list.
- Publish through the interactive Terminal npm flow with the browser passkey OTP, then verify the registry JSON and download the tarball.
- Bump `web/package.json` to the published version, reinstall inside `web`, push, and verify the production URL responds and the deploy is Ready.
