# Testing and verification contract

[Back to overview](overview.md)

## Static commands

- Targeted tests: `npx vitest run src/__tests__/<file>.test.ts` or the matching `.tsx` file.
- Full suite: `npm test`.
- Types: `npm run typecheck`.
- Lint: `npm run lint`.
- Build: `npm run build`.
- Dist contract: `node scripts/check-dist.mjs`.
- Demo lint: `cd web && yarn lint`.
- Demo build: `cd web && yarn build --webpack`.
- Container browser check: `cd web && node scripts/verify-container-backdrop.mjs`.
- Other web scripts: run each `node web/scripts/verify-*.mjs` or the script named in the
  phase file.

## Performance commands

- Bundle baseline against `0.5.0`:
  `node scripts/perf-gate.mjs bundle --baseline 0.5.0 --out <tmp>/bundle.json`.
- Browser run:
  `node scripts/perf-gate.mjs browser --label <label> --url <url> --runs 3 --out <tmp>/browser.json`.
- Compare:
  `node scripts/perf-gate.mjs compare --bundle <tmp>/bundle.json --baseline <tmp>/baseline-browser.json --current <tmp>/current-browser.json`.
- Parity sample: `node scripts/measure-parity.mjs --url <url> --out <file>`.
- Record the baseline and current build ids, engines, viewports and engine settings.
  A performance claim without a fresh baseline pairing remains unverified.

## Browser verification

- Use the repository agent-browser workflow or the control-ui skill. Close every
  agent-browser session after use.
- Required engines are Chromium headless and Playwright WebKit. Check Firefox when a
  launchable browser is available. If Firefox is unavailable, mark the claim unverified
  and state the exact fallback used.
- Viewports are mobile 390x844 DPR 3 and desktop 1920x1200.
- Save screenshots and raw measurements under the session temp directory, never in the
  repository. Never commit `web/public/__review__/`.
- Headless Chromium and WebKit measurements do not prove iPhone thermal behavior. Keep
  that caveat in every performance claim.
- A container browser check must record at least:
  - the glass mode classes on WebKit and Firefox versus the SVG class on Chromium;
  - the visible optics canvas size and a changing `toDataURL` sample when child DOM,
    background or live content changes;
  - the route used for a simple CSS background, a complex DOM container, an unsupported
    container and an oversized container;
  - zero console errors and zero idle `requestAnimationFrame` requests for a static
    container over at least 1.5 seconds after settling;
  - paused, hidden and offscreen stopping rules for live children, and resumption after
    visibility, intersection or play events.

## Per-phase gate

- Static commands pass.
- New behavior has unit or integration tests written before or with the implementation.
- Every runtime-visible phase exercises the real surface and saves evidence outside the
  repository.
- Every phase records its decision note under
  `docs/plans/03-generic-container/decisions/`.
- Every claim in a phase report cites a file or command output the implementer actually
  ran.
- No commit, push, publish or deploy happens without explicit user order.

## Release checks when the user orders a release

- Follow `AGENTS.md` release flow. Bump the package version only when ordered.
- Run `npm run build`, `npm test`, `npm run typecheck`, `npm run lint`,
  `node scripts/check-dist.mjs` and `npm pack --dry-run`.
- Confirm `AGENT-GUIDE.md` is in the tarball file list and `dependencies` is empty.
- Publish through the interactive npm flow and verify registry metadata and tarball
  contents.
- Pin the demo to the published version, refresh `web/yarn.lock`, run the web build, and
  verify production routes only after the user orders the deploy.
