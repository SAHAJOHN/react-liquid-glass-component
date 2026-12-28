# Phase 10: Demo migration and visual parity

[Back to overview](overview.md)

## Goal

Make the demo use the packaged controls and delete the duplicated demo implementations, preserving the current look and interaction.

## Changes

- `web/components/navbar.tsx`: replace the `BottomTabBar` body with the packaged `<TabBar>`. Keep the navbar shell, the search button, the scroll-driven minimized state passed to the prop, and demo styling through className. Delete the local `useSpring`, pointer handlers, rubber-band math and tint window markup that the package now owns. Map demo tabs to `TabBarItem` with existing lucide icons.
- `web/components/showcase/canvas-showcase.tsx`: replace the inline segmented control with `<SegmentedControl>`. Keep the `EDGE_THICKNESS` mapping and edge state. Delete segmented pointer, keyboard and tint markup and its dead styled-components CSS. The local `useSpring` stays for the switch, copy and motion controls, since those are outside this phase.
- Capture before screenshots before editing, then after screenshots at 390x844 DPR 3 and 1920x1200 after editing.

## Data structures

- Demo tab items to `TabBarItem[]` mapping.
- Edge options to `SegmentedControlItem[]` mapping.

## Verification

Static: `npm test`, `npm run typecheck`, `npm run lint`, `cd web && yarn lint && yarn build --webpack`.

Runtime: temporarily point `web` to `file:..`. Exercise click, drag, keyboard and scroll-minimize on the bottom bar and the segmented pill. Save before and after screenshots in the session temp directory and compare them. Record `measure-parity` deltas against `baseline.json`. Close agent-browser after use. Restore the published pin before finishing.

## Dependencies and owner

Depends on phases 8 and 9. Suggested owner: @frontend-nextjs. Runs in wave 6.
