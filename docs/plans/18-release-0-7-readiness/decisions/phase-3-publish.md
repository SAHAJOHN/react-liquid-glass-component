# Phase 3 publish: 0.7.0

Date: 2026-12-30T15:20:00Z (approx; npm propagation completed before 15:25:40Z)
Order: user requested "เอาขึ้น npm ด้วย ใช้ computer use เลย"
Result: published `react-liquid-glass-component@0.7.0`

## Publish path

- `~/.npmrc` token returned 401; authenticated with `npm login --auth-type=web`
  in Terminal via computer use and approved the npm security-key passkey flow
  in Chrome as `sahajohn`.
- Ran `npm publish` in Terminal via computer use, approved the publish security
  key challenge in Chrome, and npm reported
  `+ react-liquid-glass-component@0.7.0`.
- Registry propagation completed after a few minutes.

## Registry verification

- `npm view react-liquid-glass-component version dist-tags --json`:
  version `0.7.0`, `latest` `0.7.0`
- `npm view react-liquid-glass-component@0.7.0 dist.tarball dist.shasum dist.integrity --json`:
  - tarball https://registry.npmjs.org/react-liquid-glass-component/-/react-liquid-glass-component-0.7.0.tgz
  - shasum `0c0cbd6ddfc5f16acdd9b46fed28981257a7314b`
  - integrity `sha512-vDreNphkhNhqSRODv5v7gZb10ChuuPPu89DDF6nofee71X9r/VXsF+Qo2JB5n1a9yWuuo0Y15aXwk2p2jSfTBA==`
- Local tarball hashes and integrity match the registry values exactly.
- Fresh temp consumer installed `react-liquid-glass-component@0.7.0` from the
  registry and passed exports, SSR (`LiquidGlass` and `LiquidGlassScene`
  pending attribute), CJS, package metadata, and stylesheet smoke checks.
- Tag push was not ordered and was not performed.
