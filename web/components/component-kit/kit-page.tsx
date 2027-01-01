'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Code,
  Compass,
  Copy,
  Eye,
  LayoutGrid,
  MousePointerClick,
  RotateCw,
  Search,
  Shapes,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { Highlight, type PrismTheme } from 'prism-react-renderer'
import styled from 'styled-components'
import { useNavbarShell } from '@/components/app-shell'
import { ScrollEdge } from '@/components/scroll-edge-client'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlass,
} from '@/components/liquid-glass-client'
import { colors, fontWeight } from '@/lib/responsive'
import {
  getKitControlDefaults,
  renderKitCode,
  type KitControlValue,
  type KitControlValues,
} from './controls'
import KitCustomize from './customize'
import { LIVE_EXAMPLES } from './examples'
import KitStage from './kit-stage'
import { KIT_CATEGORIES, KIT_ENTRIES, type KitCategoryId, type KitSlug } from './registry'

type KitView = 'preview' | 'code'

type KitCategoryFilter = KitCategoryId | 'all'

const CATEGORY_FILTERS: {
  id: KitCategoryFilter
  label: string
  Icon: typeof LayoutGrid
}[] = [
  { id: 'all', label: 'All components', Icon: LayoutGrid },
  { id: 'surface', label: 'Surface', Icon: Shapes },
  { id: 'actions', label: 'Actions', Icon: MousePointerClick },
  { id: 'controls', label: 'Controls', Icon: SlidersHorizontal },
  { id: 'navigation', label: 'Navigation', Icon: Compass },
]

const KIT_CODE_THEME: PrismTheme = {
  plain: {
    color: '#e4e4e7',
    backgroundColor: 'transparent',
  },
  styles: [
    {
      types: ['comment', 'prolog', 'doctype', 'cdata'],
      style: { color: '#7d7d85', fontStyle: 'italic' },
    },
    {
      types: ['punctuation', 'operator'],
      style: { color: '#919196' },
    },
    {
      types: [
        'keyword',
        'boolean',
        'atrule',
        'rule',
        'important',
        'tag',
        'selector',
        'deleted',
      ],
      style: { color: '#c084fc' },
    },
    {
      types: ['string', 'char', 'attr-value', 'regex', 'inserted'],
      style: { color: '#bcaed5' },
    },
    {
      types: [
        'attr-name',
        'property',
        'class-name',
        'maybe-class-name',
        'function',
        'builtin',
      ],
      style: { color: '#d8b4fe', fontStyle: 'italic' },
    },
    {
      types: ['number', 'symbol', 'constant'],
      style: { color: '#d6bcfa' },
    },
    {
      types: ['variable', 'parameter'],
      style: { color: '#e4e4e7' },
    },
  ],
}

const KitPageStyled = styled.div`
  --kit-bg: #0b0b0c;
  --kit-panel: #151517;
  --kit-elevated: #1b1b1e;
  --kit-hover: #252528;
  --kit-line: rgba(255, 255, 255, 0.07);
  --kit-line-soft: rgba(255, 255, 255, 0.05);
  --kit-line-strong: rgba(255, 255, 255, 0.12);
  --kit-text: #fafafa;
  --kit-muted: #a4a4ab;
  --kit-dim: #a1a1aa;
  --kit-faint: #7d7d85;
  --kit-ease: cubic-bezier(0.23, 1, 0.32, 1);
  --kit-font-mono: var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, monospace;
  --kit-content-width: 1108px;
  --kit-sidebar-width: 256px;
  --kit-content-gap: 32px;
  --kit-gutter: 28px;
  --kit-font-code: var(--font-google-sans-code), var(--kit-font-mono);

  position: relative;
  min-height: 100dvh;
  color-scheme: dark;
  color: #fafafa;
  background-color: var(--kit-bg);
  font-family: var(--font-geist-sans), sans-serif;
  -webkit-font-smoothing: antialiased;

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  .kit-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  .kit-skip {
    position: fixed;
    left: 12px;
    top: -48px;
    z-index: 200;
    padding: 8px 12px;
    border-radius: 8px;
    background: #fafafa;
    color: #0b0b0c;
    font-size: 13px;
    font-weight: 500;
    line-height: 1.4;
    text-decoration: none;
    transition: top 0.15s var(--kit-ease);
  }

  .kit-skip:focus {
    top: 12px;
  }

  @media (max-width: 900px) {
    .kit-demo-navbar .navbar__inner {
      padding-left: 12px;
      padding-right: 12px;
    }
  }

  .kit-top-nav-edge {
    display: none;
    position: fixed;
    inset: 0;
    z-index: 90;
    pointer-events: none;
    transition: opacity 0.25s ease-out;
  }

  .kit-top-nav-edge .scroll-edge__overlay--shadow .scroll-edge__shadow {
    background: linear-gradient(
      to bottom,
      #0b0b0c 0px,
      #0b0b0c 84px,
      rgba(11, 11, 12, 0.9) 102px,
      rgba(11, 11, 12, 0.6) 120px,
      rgba(11, 11, 12, 0.24) 138px,
      rgba(11, 11, 12, 0) 156px
    ) !important;
  }

  .kit-bottom-nav-edge {
    display: none;
    position: fixed;
    inset: 0;
    z-index: 90;
    pointer-events: none;
    transition: opacity 0.25s ease-out;
  }

  .kit-bottom-nav-edge .scroll-edge__overlay--shadow .scroll-edge__shadow {
    background: linear-gradient(
      to top,
      rgba(11, 11, 12, 0.98) 0px,
      rgba(11, 11, 12, 0.95) 82px,
      rgba(11, 11, 12, 0.84) 102px,
      rgba(11, 11, 12, 0.5) 122px,
      rgba(11, 11, 12, 0.18) 140px,
      rgba(11, 11, 12, 0) 158px
    ) !important;
  }

  .kit-shell {
    width: 100%;
    max-width: calc(var(--kit-content-width) + var(--kit-gutter) * 2);
    margin-inline: auto;
    padding: 110px var(--kit-gutter) 96px
      calc(var(--kit-gutter) + var(--kit-sidebar-width) + var(--kit-content-gap));
  }

  /* ---------- Sidebar ---------- */

  .kit-sidebar {
    position: fixed;
    top: 110px;
    left: max(var(--kit-gutter), calc((100% - var(--kit-content-width)) / 2));
    z-index: 110;
    display: flex;
    flex-direction: column;
    width: var(--kit-sidebar-width);
    height: calc(100dvh - 134px);
    min-height: 320px;
    padding: 10px 0 0;
    border-radius: 22px;
    background: #151517;
    overflow: hidden;
  }

  .kit-sidebar__brand {
    margin: 0 10px 6px;
    height: 40px;
    padding: 0 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: 12px;
    background: #0b0b0c;
    color: #fafafa;
    font-size: 13px;
    font-weight: 500;
    line-height: 1.5;
    letter-spacing: -0.1px;
    text-decoration: none;
    white-space: nowrap;
    transition:
      background-color 0.16s var(--kit-ease),
      color 0.16s var(--kit-ease),
      transform 0.16s var(--kit-ease);
  }

  .kit-sidebar__brand svg {
    flex: none;
    color: #a1a1aa;
  }

  .kit-sidebar__brand:hover {
    background: #111113;
  }

  .kit-sidebar__brand:active {
    transform: scale(0.98);
  }

  .kit-sidebar__picker {
    position: relative;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 2px;
    margin: 0 10px 6px;
    padding: 4px;
    height: 40px;
    box-sizing: border-box;
    border-radius: 12px;
    background: #0b0b0c;
  }

  .kit-sidebar__picker-pill {
    position: absolute;
    top: 4px;
    left: 4px;
    width: calc((100% - 8px - 8px) / 5);
    height: 32px;
    border-radius: 8px;
    background: #1b1b1e;
    pointer-events: none;
    transition: transform 0.24s var(--kit-ease);
  }

  .kit-sidebar__picker-item {
    position: relative;
    z-index: 1;
    height: 32px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: #a1a1aa;
    cursor: pointer;
    transition:
      color 0.16s var(--kit-ease),
      transform 0.16s var(--kit-ease);
  }

  .kit-sidebar__picker-item:hover {
    color: #fafafa;
  }

  .kit-sidebar__picker-item:active {
    transform: scale(0.94);
  }

  .kit-sidebar__picker-item--active {
    color: #fafafa;
  }

  .kit-sidebar__filter {
    margin: 0 10px 14px;
    height: 38px;
    padding: 0 10px;
    display: flex;
    align-items: center;
    gap: 7px;
    border-radius: 12px;
    background: #0b0b0c;
    border: 1px solid transparent;
    color: #a1a1aa;
    transition: border-color 0.15s var(--kit-ease);
  }

  .kit-sidebar__filter svg {
    flex: none;
    color: #a1a1aa;
  }

  .kit-sidebar__filter:focus-within {
    border-color: rgba(255, 255, 255, 0.14);
    background: #0b0b0c;
  }

  .kit-sidebar__filter-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: 0;
    color: #fafafa;
    font: inherit;
    font-size: 12px;
    line-height: 18px;
    padding: 0;
  }

  .kit-sidebar__filter-input::placeholder {
    color: #a1a1aa;
  }

  .kit-sidebar__scroll {
    flex: 1;
    min-height: 0;
  }

  .kit-sidebar__scroll .scroll-edge__mask-vertical,
  .kit-sidebar__scroll .scroll-edge__mask-horizontal {
    width: 100%;
    height: 100%;
  }

  .kit-sidebar__scroll .scroll-edge__scrollable {
    height: 100%;
    padding: 0 10px 24px;
    overscroll-behavior: contain;
    scrollbar-width: thin;
  }

  .kit-sidebar__scroll .scroll-edge__scrollable::-webkit-scrollbar {
    width: 8px;
  }

  .kit-sidebar__scroll .scroll-edge__scrollable::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
  }

  .kit-sidebar__scroll .scroll-edge__scrollable::-webkit-scrollbar-track {
    background: transparent;
  }

  .kit-sidebar__list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .kit-sidebar__item {
    display: flex;
    align-items: center;
    height: 34px;
    padding: 6px 11px;
    border-radius: 10px;
    color: #f5f5f5;
    font-size: 13.5px;
    font-weight: 500;
    letter-spacing: -0.01em;
    line-height: 1.4;
    text-decoration: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    background: transparent;
    transition:
      background-color 0.15s var(--kit-ease),
      color 0.15s var(--kit-ease);
  }

  .kit-sidebar__item:hover {
    background: rgba(255, 255, 255, 0.045);
  }

  .kit-sidebar__item--active {
    background: #0b0b0c;
    color: #fafafa;
  }

  .kit-sidebar__empty {
    padding: 12px 11px;
    margin: 0;
    font-size: 12.5px;
    color: #a1a1aa;
  }

  /* ---------- Detail ---------- */

  .kit-detail {
    width: 100%;
    max-width: 820px;
    min-width: 0;
    padding-top: 4px;
    scroll-margin-top: 96px;
  }

  .kit-detail__head {
    margin: 0 0 24px;
  }

  .kit-detail__title {
    margin: 0 0 8px;
    font-size: clamp(2rem, 4.8vw, 2.875rem);
    font-weight: 500;
    line-height: 1.1;
    letter-spacing: -0.042em;
    color: #fafafa;
    text-wrap: balance;
  }

  .kit-detail__subtitle {
    margin: 0;
    font-size: 14px;
    font-weight: 400;
    line-height: 1.5;
    letter-spacing: -0.01em;
    color: #a4a4ab;
    text-wrap: pretty;
  }

  .kit-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 0;
  }

  .kit-menu-backdrop {
    position: fixed;
    inset: 0;
    z-index: 120;
    padding: 0;
    border: 0;
    background: rgba(0, 0, 0, 0.5);
    cursor: pointer;
  }

  .kit-menu-panel {
    position: fixed;
    inset: auto 16px max(16px, env(safe-area-inset-bottom));
    z-index: 121;
    display: flex;
    flex-direction: column;
    max-height: 85dvh;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 20px;
    background: rgba(11, 11, 12, 0.95);
    backdrop-filter: blur(32px) saturate(1.3);
    -webkit-backdrop-filter: blur(32px) saturate(1.3);
    animation: kit-menu-in-bottom 0.28s cubic-bezier(0.32, 0.72, 0, 1);
  }

  @keyframes kit-menu-in-bottom {
    from {
      opacity: 0;
      transform: translateY(32px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes kit-menu-in-right {
    from {
      opacity: 0;
      transform: translateX(24px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }

  .kit-menu__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex: none;
    height: 56px;
    padding: 0 14px 0 20px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  }

  .kit-menu__title {
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.04em;
    color: #fafafa;
  }

  .kit-menu__close-pane {
    width: 36px;
    height: 36px;
    flex: none;
    padding: 0;
    border-radius: 50%;
  }

  .kit-menu__close-pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .kit-menu__close {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 1px solid rgba(147, 197, 253, 0.45);
    border-radius: 50%;
    background: linear-gradient(
      160deg,
      rgba(255, 255, 255, 0.22) 0%,
      rgba(92, 170, 255, 0.28) 45%,
      rgba(30, 100, 220, 0.35) 100%
    );
    backdrop-filter: blur(8px) saturate(1.4);
    -webkit-backdrop-filter: blur(8px) saturate(1.4);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.35),
      inset 0 -8px 16px rgba(37, 99, 235, 0.25),
      0 6px 16px rgba(0, 0, 0, 0.35);
    color: #fafafa;
    cursor: pointer;
    transition: transform 0.15s var(--kit-ease);
    -webkit-tap-highlight-color: transparent;
  }

  .kit-menu__close:active {
    transform: scale(0.96);
  }

  .kit-menu__scroll {
    flex: 1;
    min-height: 0;
  }

  .kit-menu__scroll .scroll-edge__mask-vertical,
  .kit-menu__scroll .scroll-edge__mask-horizontal {
    width: 100%;
    height: 100%;
  }

  .kit-menu__scroll .scroll-edge__scrollable {
    height: 100%;
    padding: 16px 20px 28px;
    overscroll-behavior: contain;
    scrollbar-width: thin;
  }

  .kit-menu__scroll .scroll-edge__scrollable::-webkit-scrollbar {
    width: 8px;
  }

  .kit-menu__scroll .scroll-edge__scrollable::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
  }

  .kit-menu__scroll .scroll-edge__scrollable::-webkit-scrollbar-track {
    background: transparent;
  }

  .kit-menu__filter {
    height: 38px;
    padding: 0 10px;
    margin-bottom: 18px;
    display: flex;
    align-items: center;
    gap: 7px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(255, 255, 255, 0.04);
    color: #a1a1aa;
  }

  .kit-menu__filter svg {
    flex: none;
  }

  .kit-menu__filter-input {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: #fafafa;
    font: inherit;
    font-size: 13px;
  }

  .kit-menu__filter-input::placeholder {
    color: #a1a1aa;
  }

  .kit-menu__section {
    margin-top: 18px;
  }

  .kit-menu__section:first-of-type {
    margin-top: 0;
  }

  .kit-menu__label {
    display: block;
    padding: 0 2px;
    margin-bottom: 6px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.055em;
    color: #8e8e96;
  }

  .kit-menu__group {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .kit-menu__item {
    display: flex;
    align-items: center;
    min-height: 34px;
    padding: 7px 10px;
    border-radius: 8px;
    color: #a4a4ab;
    font-size: 13px;
    font-weight: 500;
    line-height: 1.4;
    text-decoration: none;
    transition:
      background-color 0.15s var(--kit-ease),
      color 0.15s var(--kit-ease);
  }

  .kit-menu__item:hover {
    background: rgba(255, 255, 255, 0.045);
    color: #fafafa;
  }

  .kit-menu__item--active {
    background: rgba(255, 255, 255, 0.08);
    color: #fafafa;
  }

  .kit-menu__empty {
    margin: 0;
    padding: 12px 2px;
    font-size: 13px;
    color: #a1a1aa;
  }

  .kit-tabs {
    position: relative;
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.043);
  }

  .kit-tabs__pill {
    position: absolute;
    top: 3px;
    bottom: 3px;
    left: 0;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.1);
    pointer-events: none;
    transition:
      transform 0.2s var(--kit-ease),
      width 0.2s var(--kit-ease),
      opacity 0.12s linear;
    z-index: 0;
  }

  .kit-tab {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: #a4a4ab;
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    letter-spacing: -0.01em;
    line-height: 14px;
    cursor: pointer;
    transition: color 0.15s var(--kit-ease);
  }

  .kit-tab:hover {
    color: #fafafa;
  }

  .kit-tab--active {
    color: #fafafa;
  }

  .kit-copy {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 36px;
    padding: 0 14px;
    border: 1px solid transparent;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.043);
    color: #fafafa;
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    letter-spacing: -0.008em;
    line-height: 1.3;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color 0.15s var(--kit-ease),
      transform 0.16s var(--kit-ease);
  }

  .kit-copy:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  .kit-copy:active {
    transform: scale(0.96);
  }

  .kit-copy--icon {
    width: 36px;
    height: 36px;
    min-height: 36px;
    padding: 6.4px;
    gap: 0;
    border-radius: 11px;
    background: #0b0b0c;
    color: #a4a4ab;
    transition:
      background-color 0.2s var(--kit-ease),
      color 0.2s var(--kit-ease),
      transform 0.16s var(--kit-ease);
  }

  .kit-copy--icon:hover {
    background: #1b1b1e;
    color: #fafafa;
  }

  /* ---------- Panels ---------- */

  .kit-panel {
    margin-top: 16px;
    padding: 6px;
    border-radius: 22px;
    background: #151517;
  }

  .kit-preview {
    position: relative;
    height: 600px;
    border-radius: 16px;
    overflow: hidden;
    border: 0;
    background: #0b0b0c;
  }

  .kit-preview__reset {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 5;
    width: 36px;
    height: 36px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 10px;
    background: rgba(38, 38, 41, 0.84);
    color: rgba(244, 244, 245, 0.58);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color 0.15s var(--kit-ease),
      color 0.15s var(--kit-ease),
      transform 0.16s var(--kit-ease);
  }

  .kit-preview__reset:hover {
    background: rgba(38, 38, 41, 0.96);
    color: #f4f4f5;
  }

  .kit-preview__reset:active {
    transform: scale(0.94);
  }

  /* ---------- Customize controls ---------- */

  .kit-customize {
    margin-top: 6px;
    padding: 4px 12px 12px;
    border-radius: 16px;
    background: #0b0b0c;
  }

  .kit-customize__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 40px;
    padding: 4px 2px 4px 4px;
  }

  .kit-customize__title {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    line-height: 1.5;
    letter-spacing: -0.02em;
    color: #f4f4f5;
  }

  .kit-customize__reset {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 32px;
    padding: 0 10px;
    border: 0;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.06);
    color: #fafafa;
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.4;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color 0.15s var(--kit-ease),
      opacity 0.15s var(--kit-ease),
      transform 0.16s var(--kit-ease);
  }

  .kit-customize__reset:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  .kit-customize__reset::before {
    content: '';
    position: absolute;
    inset: -4px -2px;
  }

  .kit-customize__reset:active {
    transform: scale(0.96);
  }

  .kit-customize__reset:focus-visible {
    box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.55);
  }

  .kit-customize__reset:disabled {
    opacity: 0;
    pointer-events: none;
  }

  .kit-customize__grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 8px;
  }

  .kit-control {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    min-width: 0;
    min-height: 40px;
    margin: 0;
    padding: 0 14px;
    border: 0;
    border-radius: 10px;
    background: #1b1b1e;
    color: #f4f4f5;
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    letter-spacing: -0.01em;
    line-height: 1.35;
    text-align: left;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color 0.15s var(--kit-ease),
      box-shadow 0.15s var(--kit-ease),
      opacity 0.15s var(--kit-ease);
  }

  .kit-control:hover {
    background: #202024;
  }

  .kit-control:focus-visible,
  .kit-control--text:focus-within,
  .kit-control--color:focus-within {
    box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.55);
  }

  .kit-control--disabled {
    opacity: 0.42;
    pointer-events: none;
  }

  .kit-control__label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: #a9a9b0;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kit-control__value {
    flex: none;
    color: #fafafa;
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
    line-height: 1.4;
    white-space: nowrap;
  }

  .kit-control--slider {
    overflow: hidden;
    cursor: ew-resize;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }

  .kit-control--slider[data-dragging='true'] {
    background: #232327;
  }

  .kit-scrubber__fill,
  .kit-scrubber__ticks {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .kit-scrubber__fill {
    right: auto;
    background: rgba(255, 255, 255, 0.07);
  }

  .kit-scrubber__ticks {
    z-index: 1;
  }

  .kit-scrubber__tick {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: rgba(255, 255, 255, 0.05);
  }

  .kit-control--slider .kit-control__label,
  .kit-control--slider .kit-control__value {
    position: relative;
    z-index: 2;
  }

  .kit-control--toggle {
    -webkit-appearance: none;
    appearance: none;
    cursor: pointer;
  }

  .kit-control--toggle:active .kit-toggle {
    transform: scale(0.97);
  }

  .kit-toggle {
    position: relative;
    flex: none;
    width: 34px;
    height: 20px;
    border-radius: 9999px;
    background: rgba(255, 255, 255, 0.16);
    transition:
      background-color 0.2s var(--kit-ease),
      transform 0.16s var(--kit-ease);
  }

  .kit-toggle__thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fafafa;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.32);
    transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .kit-control--toggle[aria-checked='true'] .kit-toggle {
    background: #30d158;
  }

  .kit-control--toggle[aria-checked='true'] .kit-toggle__thumb {
    transform: translateX(14px);
  }

  .kit-control--select,
  .kit-control--text,
  .kit-control--color {
    cursor: pointer;
  }

  .kit-control--select[aria-expanded='true'] {
    background: #202024;
  }

  .kit-select {
    position: relative;
    min-width: 0;
  }

  .kit-control__select-wrap {
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 4px;
    min-width: 0;
    max-width: 62%;
    color: #fafafa;
    font-size: 12.5px;
    font-weight: 500;
  }

  .kit-control__select-value {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kit-control__select-wrap svg {
    flex: none;
    color: #8e8e96;
    transition: transform 0.16s var(--kit-ease);
  }

  .kit-control--select[aria-expanded='true'] .kit-control__select-wrap svg {
    transform: rotate(180deg);
  }

  .kit-select__menu {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% + 6px);
    z-index: 30;
    margin: 0;
    padding: 4px;
    list-style: none;
    border-radius: 12px;
    background: #202024;
    box-shadow:
      0 14px 36px rgba(0, 0, 0, 0.48),
      inset 0 0 0 1px rgba(255, 255, 255, 0.08);
    transform-origin: top center;
    animation: kit-select-in 0.14s var(--kit-ease);
  }

  .kit-select__menu--top {
    top: auto;
    bottom: calc(100% + 6px);
    transform-origin: bottom center;
    animation-name: kit-select-in-top;
  }

  @keyframes kit-select-in {
    from {
      opacity: 0;
      transform: translateY(-4px) scale(0.98);
    }

    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @keyframes kit-select-in-top {
    from {
      opacity: 0;
      transform: translateY(4px) scale(0.98);
    }

    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .kit-select__option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 40px;
    padding: 0 10px;
    border-radius: 8px;
    color: #c7c7cc;
    font-size: 13px;
    font-weight: 500;
    line-height: 1.35;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
    transition:
      background-color 0.12s var(--kit-ease),
      color 0.12s var(--kit-ease);
  }

  .kit-select__option[data-active='true'] {
    background: rgba(255, 255, 255, 0.07);
    color: #fafafa;
  }

  .kit-select__option[aria-selected='true'] {
    color: #fafafa;
  }

  .kit-select__option svg {
    flex: none;
    color: #fafafa;
  }

  .kit-control__text-input {
    flex: 0 1 128px;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.06);
    color: #fafafa;
    font: inherit;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.4;
    text-align: right;
  }

  .kit-control__color-wrap {
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 8px;
  }

  .kit-control__color-hex {
    color: #8e8e96;
    font-family: var(--kit-font-mono);
    font-size: 11px;
    font-weight: 500;
    line-height: 1.4;
    text-transform: lowercase;
  }

  .kit-control__color-input {
    flex: none;
    width: 26px;
    height: 26px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
  }

  .kit-control__color-input::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  .kit-control__color-input::-webkit-color-swatch {
    border: 0;
    border-radius: 8px;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22);
  }

  .kit-control__color-input::-moz-color-swatch {
    border: 0;
    border-radius: 8px;
  }

  .kit-control__color-input:disabled {
    cursor: default;
  }

  .kit-code {
    border-radius: 16px;
    overflow: hidden;
    border: 0;
    background: #0b0b0c;
  }

  .kit-code__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 0.35rem 0.55rem 0.45rem 0.75rem;
    background: transparent;
  }

  .kit-code__title {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    line-height: 1.5;
    letter-spacing: -0.02em;
    color: #f4f4f5;
  }

  .kit-code__head--css {
    margin-top: 22px;
  }

  .kit-code__edge {
    max-height: 320px;
  }

  .kit-code__edge .scroll-edge__mask-vertical,
  .kit-code__edge .scroll-edge__mask-horizontal {
    width: 100%;
    height: auto;
  }

  .kit-code__edge .scroll-edge__scrollable {
    width: 100%;
    height: auto;
    max-height: 320px;
    overflow: auto;
    overscroll-behavior: auto;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.18) transparent;
  }

  .kit-code__edge .scroll-edge__scrollable::-webkit-scrollbar {
    width: 10px;
    height: 10px;
  }

  .kit-code__edge .scroll-edge__scrollable::-webkit-scrollbar-thumb {
    border: 2px solid transparent;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.18);
    background-clip: padding-box;
  }

  .kit-code__pre {
    margin: 0;
    padding: 16px 14px;
    color: #e4e4e7;
    font-family: var(--kit-font-code);
    font-size: 14px;
    line-height: 21.7px;
    tab-size: 2;
  }

  .kit-code__line {
    display: flex;
    align-items: flex-start;
    min-height: 21.7px;
  }

  .kit-code__line-number {
    flex: none;
    width: 22px;
    margin-right: 10px;
    text-align: right;
    color: rgba(161, 161, 170, 0.72);
    font-variant-numeric: tabular-nums;
    user-select: none;
    -webkit-user-select: none;
  }

  .kit-props {
    margin-top: 32px;
  }

  .kit-props__inner {
    border-radius: 16px;
    overflow: hidden;
    background: #0b0b0c;
  }

  .kit-props__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 14px 14px;
  }

  .kit-props__title {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    line-height: 1.5;
    letter-spacing: -0.02em;
    color: #f4f4f5;
  }

  .kit-props__count {
    font-size: 12px;
    font-weight: 500;
    line-height: 1.5;
    color: #a1a1aa;
    white-space: nowrap;
  }

  .kit-props__scroll .scroll-edge__mask-vertical,
  .kit-props__scroll .scroll-edge__mask-horizontal {
    width: 100%;
    height: auto;
  }

  .kit-props__scroll .scroll-edge__scrollable {
    width: 100%;
    height: auto;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
  }

  .kit-props__table {
    width: 100%;
    min-width: 640px;
    border-collapse: collapse;
    font-size: 13px;
    line-height: 1.5;
    background: #0b0b0c;
  }

  .kit-props__table thead th {
    padding: 0.8rem 16px;
    text-align: left;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.5;
    letter-spacing: 0.01em;
    color: #a1a1aa;
    white-space: nowrap;
    background: #0b0b0c;
  }

  .kit-props__table tbody td {
    padding: 0.9rem 16px;
    border-top: 1px solid rgba(255, 255, 255, 0.043);
    vertical-align: top;
    text-align: left;
    color: #a4a4ab;
    font-size: 13px;
    line-height: 1.5;
  }

  .kit-props__name {
    font-family: var(--kit-font-mono);
    font-size: 12px;
    font-weight: 500;
    line-height: 1.5;
    color: #d6d6dc;
  }

  .kit-props__table tbody td:nth-child(2) {
    color: #ababaf;
    font-family: var(--kit-font-mono);
    font-size: 12px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .kit-props__default {
    display: inline-block;
    padding: 0.2rem 0.45rem;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.055);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.043);
    color: #e4e4e7;
    font-family: var(--kit-font-mono);
    font-size: 12px;
    font-weight: 500;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .kit-related {
    margin-top: 48px;
  }

  .kit-related__head {
    padding: 10px 14px 14px;
  }

  .kit-related__title {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    line-height: 1.5;
    letter-spacing: -0.02em;
    color: #f4f4f5;
  }

  .kit-related__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
  }

  .kit-related__card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 52px;
    padding: 12px 16px;
    border-radius: 16px;
    background: #0b0b0c;
    color: #a4a4ab;
    font-size: 15px;
    font-weight: 500;
    line-height: 1.5;
    text-decoration: none;
    transition:
      background-color 0.15s var(--kit-ease),
      color 0.15s var(--kit-ease);
  }

  .kit-related__card:hover {
    background: #111113;
    color: #fafafa;
  }

  .kit-related__card svg {
    flex: none;
  }

  .kit-pager {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    margin-top: 48px;
    padding: 6px;
    border-radius: 22px;
    background: #151517;
  }

  .kit-pager__link {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 68px;
    padding: 12px 16px;
    border: 0;
    border-radius: 16px;
    background: #0b0b0c;
    text-decoration: none;
    color: #a4a4ab;
    transition:
      background-color 0.2s var(--kit-ease),
      color 0.2s var(--kit-ease),
      transform 0.16s var(--kit-ease);
  }

  .kit-pager__link:hover {
    background: #111113;
  }

  .kit-pager__link:active {
    transform: scale(0.99);
  }

  .kit-pager__link--next {
    justify-content: flex-end;
  }

  .kit-pager__link--next .kit-pager__text {
    align-items: flex-end;
    text-align: right;
  }

  .kit-pager__text {
    display: flex;
    flex-direction: column;
  }

  .kit-pager__label {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    line-height: 1.5;
    font-weight: 500;
    color: #a1a1aa;
  }

  .kit-pager__name {
    font-size: 15px;
    line-height: 1.5;
    font-weight: 500;
    color: #a4a4ab;
    transition: color 0.2s var(--kit-ease);
  }

  .kit-pager__link:hover .kit-pager__name {
    color: #fafafa;
  }

  /* ---------- Preview stages (contained LiquidGlassScene hosts) ---------- */

  .kit-stage {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    min-height: 0 !important;
    border: 0;
    border-radius: 0;
    background: #071426;
    overflow: hidden;
    box-sizing: border-box;
  }

  .kit-stage > .liquid-glass-scene__content {
    position: relative;
    width: 100%;
    height: 100%;
  }

  .kit-stage__backdrop {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    background: linear-gradient(155deg, #0c1b31 0%, #071322 55%, #0a162c 100%);
  }

  .kit-stage__grid {
    position: absolute;
    inset: -44px;
    pointer-events: none;
    background-image:
      linear-gradient(rgba(210, 231, 242, 0.14) 2px, transparent 2px),
      linear-gradient(90deg, rgba(210, 231, 242, 0.14) 2px, transparent 2px);
    background-size: 44px 44px;
    animation: kit-grid-drift 7s linear infinite;
  }

  .kit-stage__shade {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(
      closest-side at 50% 50%,
      rgba(7, 19, 34, 0) 55%,
      rgba(4, 9, 18, 0.5) 100%
    );
  }

  @keyframes kit-grid-drift {
    from {
      transform: translate(0px, 0px);
    }

    to {
      transform: translate(-44px, -44px);
    }
  }

  .kit-stage__content {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    padding: 24px;
  }

  /* ---------- Homepage component demos ---------- */

  .kit-demo-panel {
    width: min(430px, 100%);
    padding: 24px 32px;
  }

  .kit-demo-panel > .liquid-glass__content {
    display: block;
    text-align: center;
  }

  .kit-demo-panel__title {
    margin: 0;
    color: #fff;
    font-size: 1.34rem;
    font-weight: ${fontWeight.bold};
    letter-spacing: -0.02em;
    line-height: 1.2;
  }

  .kit-demo-copy__pane {
    padding: 0;
  }

  .kit-demo-copy__pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .kit-demo-copy__hit {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    min-height: 48px;
    padding: 12px 28px;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: ${colors.foreground};
    font-family: inherit;
    font-size: 0.8rem;
    font-weight: ${fontWeight.semibold};
    line-height: 1.4;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

  }

  .kit-demo-copy__highlight,
  .kit-demo-icon__highlight {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(
      circle at var(--press-x, 50%) var(--press-y, 50%),
      rgba(255, 255, 255, 0.45),
      transparent 65%
    );
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.06s linear;
  }

  .kit-demo-copy__hit:active .kit-demo-copy__highlight,
  .kit-demo-icon__button:active .kit-demo-icon__highlight {
    opacity: 1;
    transition-duration: 0.15s;
  }

  .kit-demo-copy__label {
    display: inline-flex;
  }

  .kit-demo-icon__pane {
    width: 40px;
    height: 40px;
    padding: 0;
    border-radius: 50%;
  }

  .kit-demo-icon__pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .kit-demo-icon__button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: ${colors.foreground};
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

  }

  .kit-demo-icon__glyph {
    display: inline-flex;
  }

  .kit-demo-switch {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 12px;
    min-height: 44px;
  }

  .kit-demo-switch__wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }

  .kit-demo-switch__pane {
    width: 63px;
    height: 28px;
    padding: 0;
  }

  .kit-demo-switch__track {
    position: absolute;
    inset: 0;
    border-radius: 9999px;
    background: #5a5a5e;
    transition: background-color 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .kit-demo-switch__wrap--on .kit-demo-switch__track {
    background: #30d158;
    transition-duration: 0.68s;
  }

  .kit-demo-switch__pane > .liquid-glass__content {
    position: relative;
    display: block;
    height: 100%;
  }

  .kit-demo-switch__hit {
    position: absolute;
    inset: -8px 0;
    width: 100%;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    cursor: pointer;
    touch-action: none;
    -webkit-tap-highlight-color: transparent;

  }

  .kit-demo-switch__off-dot {
    position: absolute;
    right: 8.5px;
    top: 50%;
    width: 9px;
    height: 9px;
    border: 1.5px solid rgba(255, 255, 255, 0.55);
    border-radius: 50%;
    transform: translateY(-50%);
    transition: opacity 0.2s ease;
  }

  .kit-demo-switch__wrap--on .kit-demo-switch__off-dot {
    opacity: 0;
  }

  .kit-demo-switch__on-dash {
    position: absolute;
    left: 13px;
    top: 50%;
    width: 3px;
    height: 13px;
    border-radius: 9999px;
    background: rgba(255, 255, 255, 0.9);
    transform: translate(-50%, -50%);
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  .kit-demo-switch__wrap--on .kit-demo-switch__on-dash {
    opacity: 1;
  }

  .kit-demo-switch__knob-pane {
    position: absolute;
    left: 2px;
    top: 10px;
    width: 37px;
    height: 24px;
    padding: 0;
    transform: translateX(22px);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  }

  .kit-demo-switch__knob-pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .kit-demo-switch__wrap:has(.kit-demo-switch__hit:active) .kit-demo-switch__knob-pane {
    box-shadow: 0 7px 6px rgba(0, 0, 0, 0.18);
  }

  .kit-demo-segmented__control {
    width: 180px;
    max-width: 100%;
  }

  .kit-demo-navbar {
    display: flex;
    justify-content: center;
    width: 100%;
    max-width: 640px;
    min-width: 0;
  }

  .kit-demo-tabbar {
    display: flex;
    justify-content: center;
    width: 100%;
    min-width: 0;
  }

  .kit-demo-tabbar__bar {
    width: min(274px, 100%);
  }

  .kit-demo-tabbar__bar[data-minimized] {
    width: 62px;
  }

  @media (prefers-reduced-motion: reduce) {
    .kit-sidebar__item,
    .kit-sidebar__picker-item,
    .kit-sidebar__picker-pill,
    .kit-sidebar__brand,
    .kit-tab,
    .kit-tabs__pill,
    .kit-copy,
    .kit-customize__reset,
    .kit-control,
    .kit-control__select-wrap svg,
    .kit-select__option,
    .kit-toggle,
    .kit-toggle__thumb,
    .kit-pager__link,
    .kit-preview__reset,
    .kit-related__card,
    .kit-skip,
    .kit-top-nav-edge,
    .kit-bottom-nav-edge,
    .kit-menu__item,
    .kit-demo-switch__track {
      transition: none;
    }

    .kit-stage__grid,
    .kit-menu-panel,
    .kit-select__menu {
      animation: none;
    }
  }

  @media (min-width: 701px) {
    .kit-top-nav-edge {
      display: block;
    }
  }

  @media (max-width: 1100px) {
    .kit-preview {
      height: 540px;
    }
  }

  @media (max-width: 900px) {
    .kit-shell {
      padding: 110px var(--kit-gutter) 96px;
    }

    .kit-sidebar {
      display: none;
    }

    .kit-detail {
      max-width: none;
      padding-top: 0;
    }

    .kit-preview {
      height: 480px;
    }
  }

  @media (min-width: 701px) and (max-width: 900px) {
    .kit-menu-backdrop {
      top: 94px;
    }

    .kit-menu-panel {
      inset: auto 0 0 auto;
      top: 94px;
      width: 340px;
      max-height: none;
      border-top: 0;
      border-right: 0;
      border-bottom: 0;
      border-left: 1px solid rgba(255, 255, 255, 0.06);
      border-radius: 0;
      animation-name: kit-menu-in-right;
    }

    .kit-menu__head {
      display: none;
    }
  }

  @media (max-width: 700px) {
    .kit-shell {
      padding: 28px 16px calc(112px + env(safe-area-inset-bottom));
    }

    .kit-bottom-nav-edge {
      display: block;
    }

    .kit-preview {
      height: 400px;
    }

    .kit-related__grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 560px) {
    .kit-preview {
      height: 320px;
    }

    .kit-stage__content {
      padding: 16px;
    }

    .kit-demo-panel {
      padding: 20px;
    }

    .kit-demo-panel__title {
      font-size: 1.16rem;
    }

    .kit-code__edge,
    .kit-code__edge .scroll-edge__scrollable {
      max-height: 260px;
    }

    .kit-code__pre {
      font-size: 12px;
      line-height: 1.55;
    }

    .kit-copy:not(.kit-copy--icon) {
      min-height: 40px;
    }

    .kit-tab {
      height: 34px;
    }

    .kit-props__head {
      padding: 12px;
    }
  }
`

async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof window !== 'undefined' && window.isSecureContext && navigator.clipboard) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the selection-based fallback below.
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    textarea.remove()
    return copied
  } catch {
    return false
  }
}

function CopyCodeButton({
  code,
  title,
  variant = 'pill',
}: {
  code: string
  title: string
  variant?: 'pill' | 'icon'
}) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  const onCopy = useCallback(async () => {
    if (!(await copyText(code))) return
    setCopied(true)
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setCopied(false), 2000)
  }, [code])

  if (variant === 'icon') {
    return (
      <>
        <button
          type="button"
          className="kit-copy kit-copy--icon"
          onClick={onCopy}
          aria-label="Copy code to clipboard"
          title="Copy to clipboard"
        >
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
        </button>
        <span className="kit-sr-only" role="status" aria-live="polite">
          {copied ? 'Code copied to clipboard' : ''}
        </span>
      </>
    )
  }

  return (
    <>
      <button
        type="button"
        className="kit-copy"
        onClick={onCopy}
        aria-label={'Copy ' + title + ' code'}
      >
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        {copied ? 'Copied' : 'Copy code'}
      </button>
      <span className="kit-sr-only" role="status" aria-live="polite">
        {copied ? 'Code copied to clipboard' : ''}
      </span>
    </>
  )
}

function CodeBlock({
  code,
  language,
  label,
  dependencies,
}: {
  code: string
  language: 'tsx' | 'css'
  label: string
  dependencies: unknown[]
}) {
  return (
    <div className="kit-code">
      <ScrollEdge
        className="kit-code__edge"
        edges={['top', 'bottom', 'left', 'right']}
        shadowSize={28}
        dependencies={dependencies}
      >
        <Highlight code={code} language={language} theme={KIT_CODE_THEME}>
          {({ className, style, tokens, getLineProps, getTokenProps }) => (
            <pre
              className={'kit-code__pre ' + className}
              style={{ ...style, background: 'transparent' }}
              tabIndex={0}
              role="region"
              aria-label={label}
            >
              {tokens.map((line, index) => (
                <div key={index} {...getLineProps({ line, className: 'kit-code__line' })}>
                  <span className="kit-code__line-number" aria-hidden="true">
                    {index + 1}
                  </span>
                  {line.map((token, key) => (
                    <span key={key} {...getTokenProps({ token })} />
                  ))}
                </div>
              ))}
            </pre>
          )}
        </Highlight>
      </ScrollEdge>
    </div>
  )
}

export default function ComponentKitPage() {
  const { menuOpen, setMenuOpen } = useNavbarShell()
  const [selected, setSelected] = useState<KitSlug>('liquid-glass')
  const [controlState, setControlState] = useState<{
    slug: KitSlug
    values: KitControlValues
  }>(() => ({
    slug: 'liquid-glass',
    values: getKitControlDefaults(KIT_ENTRIES[0].controls),
  }))
  const [view, setView] = useState<KitView>('preview')
  const [category, setCategory] = useState<KitCategoryFilter>('all')
  const [query, setQuery] = useState('')
  const [resetKey, setResetKey] = useState(0)
  const [navScrolled, setNavScrolled] = useState(false)
  const [tabPill, setTabPill] = useState<{ left: number; width: number } | null>(null)
  const previewTabRef = useRef<HTMLButtonElement | null>(null)
  const codeTabRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      setNavScrolled(window.scrollY > 4)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [selected, view])

  useEffect(() => {
    if (!menuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen, setMenuOpen])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)')
    const onChange = () => {
      if (desktop.matches) setMenuOpen(false)
    }
    desktop.addEventListener('change', onChange)
    return () => desktop.removeEventListener('change', onChange)
  }, [setMenuOpen])

  useEffect(() => {
    const syncFromHash = () => {
      const slug = window.location.hash.slice(1)
      if (KIT_ENTRIES.some((entry) => entry.slug === slug)) {
        setSelected(slug as KitSlug)
      }
    }
    syncFromHash()
    window.addEventListener('hashchange', syncFromHash)
    window.addEventListener('popstate', syncFromHash)
    return () => {
      window.removeEventListener('hashchange', syncFromHash)
      window.removeEventListener('popstate', syncFromHash)
    }
  }, [])

  useEffect(() => {
    let alive = true
    const measure = () => {
      if (!alive) return
      const el = view === 'code' ? codeTabRef.current : previewTabRef.current
      if (!el) return
      const left = el.offsetLeft
      const width = el.offsetWidth
      setTabPill((prev) =>
        prev && prev.left === left && prev.width === width ? prev : { left, width }
      )
    }
    measure()
    const frame = requestAnimationFrame(measure)
    document.fonts?.ready.then(measure).catch(() => {})
    window.addEventListener('resize', measure)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', measure)
    }
  }, [view])

  const selectComponent = useCallback((slug: KitSlug) => {
    setSelected(slug)
    setView('preview')
    if (window.location.hash !== '#' + slug) {
      window.history.pushState(null, '', '#' + slug)
    }
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const normalizedQuery = query.trim().toLowerCase()
  const visibleEntries = KIT_ENTRIES.filter(
    (entry) =>
      (category === 'all' || entry.category === category) &&
      (normalizedQuery === '' || entry.name.toLowerCase().includes(normalizedQuery))
  )
  const pickerActiveIndex = CATEGORY_FILTERS.findIndex((filter) => filter.id === category)

  const selectedEntry =
    KIT_ENTRIES.find((entry) => entry.slug === selected) ?? KIT_ENTRIES[0]
  const controlValues =
    controlState.slug === selectedEntry.slug
      ? controlState.values
      : getKitControlDefaults(selectedEntry.controls)
  if (controlState.slug !== selectedEntry.slug) {
    setControlState({ slug: selectedEntry.slug, values: controlValues })
  }
  const changeControl = (id: string, value: KitControlValue) => {
    setControlState((current) => ({
      slug: selectedEntry.slug,
      values: {
        ...(current.slug === selectedEntry.slug
          ? current.values
          : getKitControlDefaults(selectedEntry.controls)),
        [id]: value,
      },
    }))
  }
  const resetControls = () => {
    setControlState({
      slug: selectedEntry.slug,
      values: getKitControlDefaults(selectedEntry.controls),
    })
  }
  const renderedCode = renderKitCode(selectedEntry.code, selectedEntry.controls, controlValues)
  const LiveExample = LIVE_EXAMPLES[selectedEntry.slug]
  const selectedIndex = KIT_ENTRIES.findIndex((entry) => entry.slug === selectedEntry.slug)
  const entryCount = KIT_ENTRIES.length
  const prevEntry = KIT_ENTRIES[(selectedIndex - 1 + entryCount) % entryCount]
  const nextEntry = KIT_ENTRIES[(selectedIndex + 1) % entryCount]
  const relatedEntries = [1, 2, 3].map(
    (offset) => KIT_ENTRIES[(selectedIndex + offset) % entryCount]
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '[' && event.key !== ']') return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      event.preventDefault()
      selectComponent(event.key === '[' ? prevEntry.slug : nextEntry.slug)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [prevEntry.slug, nextEntry.slug, selectComponent])

  const onTabsKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const order: KitView[] = ['preview', 'code']
    const currentIndex = order.indexOf(view)
    let nextView: KitView | null = null
    if (event.key === 'ArrowRight') {
      nextView = order[(currentIndex + 1) % order.length]
    } else if (event.key === 'ArrowLeft') {
      nextView = order[(currentIndex - 1 + order.length) % order.length]
    } else if (event.key === 'Home') {
      nextView = 'preview'
    } else if (event.key === 'End') {
      nextView = 'code'
    } else {
      return
    }
    event.preventDefault()
    setView(nextView)
    const target = nextView === 'code' ? codeTabRef.current : previewTabRef.current
    target?.focus()
  }

  return (
    <KitPageStyled>
      <a className="kit-skip" href="#kit-detail">
        Skip to component
      </a>
      <ScrollEdge
        className="kit-top-nav-edge"
        target="page"
        edges={['top']}
        shadowSize={160}
        shadowColor="#0b0b0c"
        zIndex={90}
        includeStyles={false}
        style={{ opacity: navScrolled ? 1 : 0 }}
        aria-hidden="true"
      />
      <ScrollEdge
        className="kit-bottom-nav-edge"
        target="page"
        edges={['bottom']}
        shadowSize={160}
        shadowColor="rgba(11, 11, 12, 0.97)"
        zIndex={90}
        includeStyles={false}
        aria-hidden="true"
      />
      <div className="kit-shell">
        <nav className="kit-sidebar" aria-label="Component index">
          <Link href="/components" className="kit-sidebar__brand">
            <LayoutGrid size={13} aria-hidden="true" />
            Component kit
          </Link>
          <div className="kit-sidebar__picker" role="group" aria-label="Filter by category">
            <span
              className="kit-sidebar__picker-pill"
              aria-hidden="true"
              style={{
                transform: `translateX(calc(${pickerActiveIndex} * (100% + 2px)))`,
              }}
            />
            {CATEGORY_FILTERS.map(({ id, label, Icon }) => {
              const active = category === id
              return (
                <button
                  key={id}
                  type="button"
                  className={
                    'kit-sidebar__picker-item' + (active ? ' kit-sidebar__picker-item--active' : '')
                  }
                  aria-pressed={active}
                  aria-label={label}
                  title={label}
                  onClick={() => setCategory(id)}
                >
                  <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
                </button>
              )
            })}
          </div>
          <label className="kit-sidebar__filter">
            <Search size={14} aria-hidden="true" />
            <input
              className="kit-sidebar__filter-input"
              type="text"
              placeholder={`Filter ${KIT_ENTRIES.length} components…`}
              aria-label="Filter components"
              autoComplete="off"
              spellCheck={false}
              suppressHydrationWarning
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <ScrollEdge
            className="kit-sidebar__scroll"
            edges={['top', 'bottom']}
            shadowSize={20}
            dependencies={[category, normalizedQuery, visibleEntries.length]}
          >
            {visibleEntries.length > 0 ? (
              <div className="kit-sidebar__list">
                {visibleEntries.map((entry) => {
                  const isSelected = entry.slug === selectedEntry.slug
                  return (
                    <a
                      key={entry.slug}
                      className={
                        'kit-sidebar__item' + (isSelected ? ' kit-sidebar__item--active' : '')
                      }
                      href={'#' + entry.slug}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={(event) => {
                        event.preventDefault()
                        selectComponent(entry.slug)
                      }}
                    >
                      {entry.name}
                    </a>
                  )
                })}
              </div>
            ) : (
              <p className="kit-sidebar__empty">No matching components.</p>
            )}
          </ScrollEdge>
        </nav>

        <main className="kit-detail" id="kit-detail">
          <header className="kit-detail__head">
            <h1 className="kit-detail__title">{selectedEntry.name}</h1>
            <p className="kit-detail__subtitle">{selectedEntry.description}</p>
          </header>

          <div className="kit-toolbar">
            <div
              className="kit-tabs"
              role="tablist"
              aria-label="View"
              onKeyDown={onTabsKeyDown}
            >
              <span
                className="kit-tabs__pill"
                aria-hidden="true"
                style={{
                  width: tabPill ? tabPill.width : 0,
                  transform: `translateX(${tabPill ? tabPill.left : 0}px)`,
                  opacity: tabPill ? 1 : 0,
                }}
              />
              <button
                ref={previewTabRef}
                type="button"
                id="kit-tab-preview"
                className={'kit-tab' + (view === 'preview' ? ' kit-tab--active' : '')}
                role="tab"
                aria-selected={view === 'preview'}
                aria-controls="kit-panel-preview"
                tabIndex={view === 'preview' ? 0 : -1}
                onClick={() => setView('preview')}
              >
                <Eye size={16} strokeWidth={1.6} aria-hidden="true" />
                Preview
              </button>
              <button
                ref={codeTabRef}
                type="button"
                id="kit-tab-code"
                className={'kit-tab' + (view === 'code' ? ' kit-tab--active' : '')}
                role="tab"
                aria-selected={view === 'code'}
                aria-controls="kit-panel-code"
                tabIndex={view === 'code' ? 0 : -1}
                onClick={() => setView('code')}
              >
                <Code size={16} strokeWidth={1.6} aria-hidden="true" />
                Code
              </button>
            </div>
            <CopyCodeButton code={renderedCode} title={selectedEntry.name} />
          </div>

          {menuOpen ? (
            <>
              <button
                type="button"
                className="kit-menu-backdrop"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
              />
              <div className="kit-menu-panel" id="kit-menu-panel" role="dialog" aria-label="Component menu">
                <div className="kit-menu__head">
                  <span className="kit-menu__title">Components</span>
                  <LiquidGlass
                    {...GLASS_STUDIO_DEFAULTS}
                    tint={{ r: 92, g: 170, b: 255, a: 0.85 }}
                    shapeRadius={100}
                    shapeRoundness={2}
                    glareAngleMode="interactive"
                    className="kit-menu__close-pane"
                  >
                    <button
                      type="button"
                      className="kit-menu__close"
                      aria-label="Close menu"
                      onClick={() => setMenuOpen(false)}
                    >
                      <X size={16} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </LiquidGlass>
                </div>
                <ScrollEdge
                  className="kit-menu__scroll"
                  edges={['top', 'bottom']}
                  shadowSize={24}
                  shadowColor="#0b0b0c"
                  dependencies={[normalizedQuery, visibleEntries.length]}
                >
                  <label className="kit-menu__filter">
                    <Search size={14} aria-hidden="true" />
                    <input
                      className="kit-menu__filter-input"
                      type="text"
                      placeholder={`Filter ${KIT_ENTRIES.length} components...`}
                      aria-label="Filter navigation"
                      autoComplete="off"
                      spellCheck={false}
                      suppressHydrationWarning
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </label>
                  {visibleEntries.length > 0 ? (
                    KIT_CATEGORIES.map((category) => {
                      const items = visibleEntries.filter((entry) => entry.category === category.id)
                      if (items.length === 0) return null
                      return (
                        <div className="kit-menu__section" key={category.id}>
                          <span className="kit-menu__label">{category.label}</span>
                          <div className="kit-menu__group">
                            {items.map((entry) => {
                              const isSelected = entry.slug === selectedEntry.slug
                              return (
                                <a
                                  key={entry.slug}
                                  className={
                                    'kit-menu__item' + (isSelected ? ' kit-menu__item--active' : '')
                                  }
                                  href={'#' + entry.slug}
                                  aria-current={isSelected ? 'true' : undefined}
                                  onClick={(event) => {
                                    event.preventDefault()
                                    selectComponent(entry.slug)
                                    setMenuOpen(false)
                                  }}
                                >
                                  {entry.name}
                                </a>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })
                  ) : (
                    <p className="kit-menu__empty">No components match your filter.</p>
                  )}
                  <div className="kit-menu__section">
                    <span className="kit-menu__label">More</span>
                    <div className="kit-menu__group">
                      <a
                        className="kit-menu__item"
                        href="https://github.com/SAHAJOHN/react-liquid-glass-component"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        GitHub
                      </a>
                    </div>
                  </div>
                </ScrollEdge>
              </div>
            </>
          ) : null}

          {view === 'preview' ? (
            <section
              className="kit-panel kit-panel--preview"
              id="kit-panel-preview"
              role="tabpanel"
              aria-labelledby="kit-tab-preview"
            >
              <div className="kit-preview">
                <KitStage
                  key={selectedEntry.slug + '-' + resetKey}
                  label={'Live preview: ' + selectedEntry.name}
                >
                  <LiveExample values={controlValues} onChange={changeControl} />
                </KitStage>
                <button
                  type="button"
                  className="kit-preview__reset"
                  aria-label={'Reset ' + selectedEntry.name + ' preview'}
                  title="Reset preview"
                  onClick={() => {
                    setResetKey((value) => value + 1)
                    resetControls()
                  }}
                >
                  <RotateCw size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
              <KitCustomize
                controls={selectedEntry.controls}
                values={controlValues}
                onChange={changeControl}
                onReset={resetControls}
              />
            </section>
          ) : (
            <section
              className="kit-panel kit-panel--code"
              id="kit-panel-code"
              role="tabpanel"
              aria-labelledby="kit-tab-code"
            >
              <header className="kit-code__head">
                <h2 className="kit-code__title">Usage</h2>
                <CopyCodeButton code={renderedCode} title={selectedEntry.name} variant="icon" />
              </header>
              <CodeBlock
                code={renderedCode}
                language="tsx"
                label={selectedEntry.name + ' usage code'}
                dependencies={[selectedEntry.slug]}
              />
              {selectedEntry.css ? (
                <>
                  <header className="kit-code__head kit-code__head--css">
                    <h2 className="kit-code__title">Component.css</h2>
                    <CopyCodeButton
                      code={selectedEntry.css}
                      title={selectedEntry.name + ' styles'}
                      variant="icon"
                    />
                  </header>
                  <CodeBlock
                    code={selectedEntry.css}
                    language="css"
                    label={selectedEntry.name + ' styles'}
                    dependencies={[selectedEntry.slug]}
                  />
                </>
              ) : null}
            </section>
          )}

          <section className="kit-panel kit-panel--props kit-props" aria-labelledby="kit-props-title">
            <div className="kit-props__inner">
              <div className="kit-props__head">
                <h2 className="kit-props__title" id="kit-props-title">
                  Props
                </h2>
                <span className="kit-props__count">{selectedEntry.props.length} properties</span>
              </div>
              <ScrollEdge
                className="kit-props__scroll"
                edges={['left', 'right']}
                shadowSize={24}
                dependencies={[selectedEntry.slug]}
              >
                <table className="kit-props__table">
                  <caption className="kit-sr-only">{selectedEntry.name} props</caption>
                  <colgroup>
                    <col style={{ width: '20%' }} />
                    <col style={{ width: '21%' }} />
                    <col style={{ width: '22%' }} />
                    <col style={{ width: '37%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">Prop</th>
                      <th scope="col">Type</th>
                      <th scope="col">Default</th>
                      <th scope="col">Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedEntry.props.map((row) => (
                      <tr key={row.name}>
                        <td>
                          <code className="kit-props__name">{row.name}</code>
                        </td>
                        <td>{row.type}</td>
                        <td>
                          <code className="kit-props__default">{row.defaultValue ?? '-'}</code>
                        </td>
                        <td>{row.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollEdge>
            </div>
          </section>

          <section className="kit-panel kit-related" aria-labelledby="kit-related-title">
            <div className="kit-related__head">
              <h2 className="kit-related__title" id="kit-related-title">
                Related components
              </h2>
            </div>
            <div className="kit-related__grid">
              {relatedEntries.map((entry) => (
                <a
                  key={entry.slug}
                  className="kit-related__card"
                  href={'#' + entry.slug}
                  onClick={(event) => {
                    event.preventDefault()
                    selectComponent(entry.slug)
                  }}
                >
                  <span>{entry.name}</span>
                  <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                </a>
              ))}
            </div>
          </section>

          <nav className="kit-pager" aria-label="Component navigation">
            <a
              className="kit-pager__link kit-pager__link--prev"
              href={'#' + prevEntry.slug}
              aria-keyshortcuts="["
              onClick={(event) => {
                event.preventDefault()
                selectComponent(prevEntry.slug)
              }}
            >
              <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" />
              <span className="kit-pager__text">
                <span className="kit-pager__label">Previous</span>
                <span className="kit-pager__name">{prevEntry.name}</span>
              </span>
            </a>
            <a
              className="kit-pager__link kit-pager__link--next"
              href={'#' + nextEntry.slug}
              aria-keyshortcuts="]"
              onClick={(event) => {
                event.preventDefault()
                selectComponent(nextEntry.slug)
              }}
            >
              <span className="kit-pager__text">
                <span className="kit-pager__label">Next</span>
                <span className="kit-pager__name">{nextEntry.name}</span>
              </span>
              <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
            </a>
          </nav>
        </main>
      </div>
    </KitPageStyled>
  )
}
