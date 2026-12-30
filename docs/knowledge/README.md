---
title: 'react-liquid-glass-component documentation'
project: 'react-liquid-glass-component'
type: 'hub'
status: '✅ Active'
last_updated: '2026-12-28'
ai_context: 'Entry point for the current API, controls, standalone media optics, architecture, setup, and performance notes.'
related:
  - 'agent-guide'
  - 'architecture'
  - 'api'
  - 'setup'
  - 'canvas-showcase'
tags:
  - 'react'
  - 'liquid-glass'
  - 'documentation'
---

# Documentation hub

This folder documents the current `0.7.0` package and the Next.js demo in `web/`.

## Start here

- [Agent guide](agent-guide.md): read this first. Minimal usage patterns plus the performance rules that keep managed scenes smooth on real phones.
- [API reference](api.md): imports, props, defaults, `SegmentedControl`, `TabBar`, `LiquidGlassScene`, `ScrollEdge` and CSS tokens.
- [Architecture](architecture.md): standalone rendering, managed scenes, capture, and fallback behavior.
- [Setup and workflow](setup.md): install, build, test, local demo work, and release checks.
- [Showcase and managed scene](canvas-showcase.md): scene limits, frame ownership, and browser verification.
- [iOS Liquid Glass optics](ios-liquid-glass.md): iOS optical model, Regular/Clear values, and measurements.

## Public entry points

```tsx
import {
  GLASS_STUDIO_DEFAULTS,
  GLASS_STUDIO_RANGES,
  LiquidGlass,
  LiquidGlassScene,
  ScrollEdge,
  SegmentedControl,
  TabBar,
} from 'react-liquid-glass-component'

import { ScrollEdge as ScrollEdgeSubpath } from 'react-liquid-glass-component/scroll-edge'
```

Built entries include the `"use client"` directive, so Next.js App Router files can import
them directly. Interactive children and callbacks still belong in Client Components. The
package has zero runtime dependencies. The `/scroll-edge` subpath also exports the
`ScrollEdgePosition`, `ScrollEdgeCurve`, and `ScrollEdgePreset` types.

## Current checks

The library uses TypeScript, tsup, Vitest, Testing Library, and jsdom. The demo uses Next.js,
Yarn, and styled-components; its production build uses webpack. Before a release, run the root typecheck,
lint, test, build, `node scripts/check-dist.mjs`, and pack checks, then run the demo lint and webpack build.
`scripts/measure-parity.mjs` records package, idle and drag metrics against
`docs/plans/01-parity-push/baseline.json`.

The responsive browser check covers 33 route and viewport combinations. It
also checks the mobile menu, native controls, ScrollEdge modes, portal alignment, and route
cleanup.
