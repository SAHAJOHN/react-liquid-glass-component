# Phase 0 baseline record

Date: 2026-12-29
Scope: coverage script scaffold and baseline fallback probes only. The lab fixture cases in `web/app/lab/page.tsx` are owned by a concurrent agent and were not edited here.

## Current count and command output

- Pre-existing checks in `web/scripts/verify-css-coverage.mjs`: 42.
- Added in this phase: 9 fallback probes, 2 checks each, 18 checks.
- Current count: 60 checks.
- Syntax check: `node --check scripts/verify-css-coverage.mjs` passed (run from `web/`).
- Runtime command, run from `web/`:

```text
$ node scripts/verify-css-coverage.mjs
PASS CSS coverage: {"checks":60}
```

Exit code was 0. All 42 pre-existing checks passed in the same run, together with the 18 new fallback checks.

The full unit suite, typecheck, lint and production builds were not run in this phase because helper agents were editing source files concurrently. No unit test count is claimed here. The script bundles the current working-tree `src/container-capture.ts` in memory with esbuild at run time, so no production build id exists for this baseline. Bundle and browser workload numbers were not rerun, so any future comparison against this record is unpaired until a fresh rebuild and rerun exists.

## Browser engine

- Runner: `agent-browser` 0.45.0, default session (the script passes no engine flag).
- Engine observed for this record: HeadlessChrome 158.0.0.0.
  `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36`
- Viewport set by the script: 1280x900. Page: `about:blank` with the in-memory bundle evaluated directly.
- Session handling: the script closes its session in `finally`. A separate user-agent probe session was opened and closed explicitly for the engine line above. `agent-browser session list` afterwards reported `No active sessions`.
- WebKit and Firefox were not run for this record and stay unverified here.

## Expected fallback checks

Every new probe makes two assertions through one shared helper. The first assertion requires the capture route to not be `snapshot`, so no partial snapshot can replace the CSS background. The failure message carries the full result object (status and route) for diagnosis. The second assertion requires the sampled pixel to stay at the container CSS background, red `[255, 0, 0]` within the script tolerance. The expected fallback route is the `css-background` painter. Future phases flip a probe to a positive snapshot assertion when its feature lands.

| Case label | Fixture gist | Sample point | Expected result |
| --- | --- | --- | --- |
| Unsupported multi-layer mask | Three mask layers (linear, 90deg linear, radial), outside the one-layer and two-orthogonal-linear-intersect set | Center | Not snapshot. Red background kept. |
| Unsupported border-image | `border-image: linear-gradient(...) 16` on a 16px solid border | Top border strip | Not snapshot. Red background kept. |
| Non-solid dashed border | 12px dashed border | Top border strip | Not snapshot. Red background kept. |
| Open shadow DOM | Open shadow root on a blue host, green inner div | Center | Not snapshot. Red background kept. |
| Mix blend mode | Blue leaf with `mix-blend-mode: multiply` | Center | Not snapshot. Red background kept. |
| Leaf transform | Blue leaf with `transform: rotate(45deg)` | Center | Not snapshot. Red background kept. |
| Generated pseudo-element content | `::before` with text content on a blue leaf | Center | Not snapshot. Red background kept. |
| List marker | `li` leaf with default disc marker | Center | Not snapshot. Red background kept. |
| Extended backdrop filter chain | Blur, saturate, brightness, contrast and hue-rotate chain on a blue leaf | Center | Not snapshot. Red background kept. |

The pre-existing path clip probe (`Unsupported path clip-path falls back instead of partial clip` and `Clip fallback keeps the CSS background`) is unchanged and still passes. Border probes sample the border strip because a partial snapshot would paint the border color there, while the CSS background painter paints red across the border box.

## Pre-existing supported cases kept green

The 42 pre-existing checks still pass in the same run. They cover conic and repeating gradients, sized gradient layers, background blend mode, inset, circle, ellipse and polygon clip paths, the path clip fallback, combined text stroke and shadow, gradient-clipped text, image color filters, a single radial mask gradient and multiple text shadows.

## Report-only measurement policy

Bundle and performance measurements stay report-only. Thresholds were removed by user order on 2026-12-29, per `testing.md` and the plan overview. This phase adds no gate, threshold or pass/fail rule based on bundle size, browser workload or check count beyond the assertions already inside the probes. The commands in `testing.md` remain informational and must not block a phase.
