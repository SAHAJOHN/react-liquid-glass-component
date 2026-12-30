'use client'

import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react'
import { useSearchParams } from 'next/navigation'
import styled from 'styled-components'
import { ArrowUpDown, Eye, Play } from 'lucide-react'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlass,
  LiquidGlassScene,
  SegmentedControl,
  TabBar,
  type SegmentedControlItem,
  type TabBarItem,
} from '@/components/liquid-glass-client'

const LabStyled = styled.main`
  min-height: 100dvh;
  padding: 32px 24px;
  background: #101c2b;
  color: #fff;
  font-family: system-ui, sans-serif;

  .lab__title {
    margin: 0 0 8px;
    font-size: 1.5rem;
    font-weight: 700;
  }

  .lab__hint {
    margin: 0 0 28px;
    color: rgba(255, 255, 255, 0.65);
    font-size: 0.875rem;
  }

  .lab__controls {
    display: flex;
    flex-direction: column;
    gap: 28px;
    align-items: flex-start;
  }

  .lab__section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .lab__section-title {
    margin: 0;
    font-size: 0.85rem;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.75);
  }

  .lab__output {
    font-family: monospace;
    font-size: 0.8rem;
    color: rgba(255, 255, 255, 0.6);
  }

  .lab__button {
    min-height: 32px;
    padding: 6px 12px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .lab__tokens {
    padding: 16px;
    border: 1px dashed rgba(255, 255, 255, 0.2);
    border-radius: 12px;
  }

  .lab__scene {
    min-height: 100dvh;
  }

  .lab__scene-content {
    position: relative;
    max-width: 720px;
    margin: 0 auto;
    padding: 96px 24px;
  }

  .lab__scene-canvas {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 16px;
  }

  .lab__scene-title {
    margin: 24px 0 8px;
    font-size: 1.4rem;
    font-weight: 700;
  }

  .lab__scene-text {
    margin: 0;
    color: rgba(255, 255, 255, 0.7);
    font-size: 0.9rem;
  }

  .lab__scene-pane {
    position: absolute;
    top: 150px;
    left: 50%;
    width: 280px;
    height: 120px;
    margin-left: -140px;
  }

  .lab__media {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    gap: 12px;
    align-items: flex-start;
  }

  .lab__media-stage {
    position: relative;
    width: 320px;
    height: 200px;
    overflow: hidden;
    border-radius: 18px;
  }

  .lab__media-source {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .lab__media-pane {
    position: absolute;
    top: 48px;
    left: 72px;
    width: 176px;
    height: 104px;
  }

  .lab__media-stack {
    display: flex;
    flex-direction: column;
    gap: 28px;
  }

  .lab__container-backdrop {
    position: relative;
    overflow: hidden;
    box-sizing: border-box;
    border: 1px solid rgba(255, 255, 255, 0.45);
    border-radius: 18px;
    background-color: #1e293b;
    background-image: linear-gradient(135deg, #0ea5e9 0%, #7c3aed 48%, #f59e0b 100%);
  }

  .lab__container-backdrop::before {
    content: '';
    position: absolute;
    inset: auto -20px -34px auto;
    width: 150px;
    height: 74px;
    overflow: hidden;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.18);
    pointer-events: none;
  }

  .lab__container-backdrop--solid {
    background-image: none;
    background-color: #be123c;
  }

  .lab__container-badge {
    position: absolute;
    top: 56px;
    left: 82px;
    padding: 4px 8px;
    border-radius: 8px;
    background: rgba(15, 23, 42, 0.38);
    color: #fff;
    font: 700 12px/1.2 system-ui, sans-serif;
    letter-spacing: 0.04em;
  }

  .lab__container-swatch {
    position: absolute;
    right: 100px;
    top: 60px;
    width: 52px;
    height: 48px;
    border-radius: 12px;
    box-shadow: 0 8px 18px rgba(15, 23, 42, 0.35);
  }

  .lab__container-icon {
    position: absolute;
    left: 92px;
    bottom: 58px;
    width: 38px;
    height: 38px;
  }

  .lab__container-live {
    position: absolute;
    right: 96px;
    bottom: 56px;
    width: 74px;
    height: 42px;
    border-radius: 8px;
  }

  .lab__css-coverage-source {
    position: relative;
    overflow: hidden;
    box-sizing: border-box;
    border: 1px solid rgba(255, 255, 255, 0.45);
    border-radius: 18px;
    background: conic-gradient(
      from 0deg,
      #0ea5e9 0deg 90deg,
      #7c3aed 90deg 180deg,
      #f59e0b 180deg 270deg,
      #e11d48 270deg 360deg
    );
  }

  .lab__css-coverage-text {
    position: absolute;
    top: 44px;
    left: 76px;
    font: 700 34px/1 system-ui, sans-serif;
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-image: linear-gradient(90deg, #f8fafc, #facc15);
    -webkit-text-stroke: 1px #0f172a;
    text-shadow: 2px 2px 0 rgba(15, 23, 42, 0.8);
  }

  .lab__css-coverage-pill {
    position: absolute;
    right: 46px;
    top: 104px;
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: #22c55e;
  }

  .lab__css-coverage-fixtures {
    display: flex;
    flex-direction: column;
    gap: 20px;
    width: 100%;
    max-width: 320px;
    margin-top: 28px;
  }

  .lab__css-coverage-caption {
    margin: 0 0 8px;
    font-size: 0.85rem;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.78);
  }

  .lab__css-coverage-fixture {
    position: relative;
    width: 100%;
    height: 120px;
    box-sizing: border-box;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.35);
    border-radius: 12px;
  }

  .lab__css-coverage-mask-layers {
    background: #e11d48;
    -webkit-mask-image:
      linear-gradient(90deg, #000 0 65%, transparent 65%),
      linear-gradient(180deg, #000 0 65%, transparent 65%);
    mask-image:
      linear-gradient(90deg, #000 0 65%, transparent 65%),
      linear-gradient(180deg, #000 0 65%, transparent 65%);
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-size: 100% 100%, 100% 100%;
    mask-size: 100% 100%, 100% 100%;
    -webkit-mask-composite: source-in;
    mask-composite: intersect;
  }

  .lab__css-coverage-clip-path {
    background: #f59e0b;
    clip-path: path('M 28 104 L 120 16 L 232 104 Z');
  }

  .lab__css-coverage-border-image {
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 0;
    background: #0f172a;
    color: #f8fafc;
    font: 700 16px/1 system-ui, sans-serif;
  }

  .lab__css-coverage-border-styles {
    display: flex;
    align-items: center;
    justify-content: center;
    border-top: 6px dashed #f43f5e;
    border-right: 10px dotted #0ea5e9;
    border-bottom: 8px double #facc15;
    border-left: 4px solid #22c55e;
    border-radius: 16px 6px 20px 8px;
    background: #1e293b;
    color: #f8fafc;
    font: 700 16px/1 system-ui, sans-serif;
  }

  .lab__css-coverage-text-decoration {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    background: #0f172a;
  }

  .lab__css-coverage-decorated {
    color: #f8fafc;
    font: 700 28px/1.2 system-ui, sans-serif;
    text-decoration-line: underline overline line-through;
    text-decoration-color: #f472b6;
    text-decoration-style: wavy;
    text-decoration-thickness: 3px;
    text-underline-offset: 6px;
  }

  .lab__css-coverage-decorated-dotted {
    color: #f8fafc;
    font: 600 15px/1.2 system-ui, sans-serif;
    text-decoration-line: underline;
    text-decoration-color: #22c55e;
    text-decoration-style: dotted;
    text-decoration-thickness: 3px;
    text-underline-offset: 5px;
  }

  .lab__css-coverage-pseudo-content {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0f172a;
    color: #f8fafc;
    font: 700 22px/1.2 system-ui, sans-serif;
  }

  .lab__css-coverage-pseudo-content::before {
    content: 'Before ';
    color: #facc15;
  }

  .lab__css-coverage-pseudo-content::after {
    content: ' After';
    color: #38bdf8;
  }

  .lab__css-coverage-pseudo-strings {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0f172a;
  }

  .lab__css-coverage-pseudo-strings::before {
    content: 'A' 'B\\43 ';
    position: absolute;
    left: 24px;
    top: 20px;
    width: 80px;
    height: 80px;
    font: 700 28px sans-serif;
    color: #f8fafc;
  }

  .lab__css-coverage-pseudo-decoration {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0f172a;
  }

  .lab__css-coverage-pseudo-decoration::before {
    content: 'M';
    position: absolute;
    left: 24px;
    top: 20px;
    width: 80px;
    height: 80px;
    font: 700 32px sans-serif;
    color: #f8fafc;
    text-decoration-line: underline;
    text-decoration-style: wavy;
    text-decoration-skip-ink: none;
    text-decoration-thickness: 2px;
    text-underline-offset: 6px;
    text-decoration-color: #22c55e;
  }

  .lab__css-coverage-pseudo-background {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0f172a;
  }

  .lab__css-coverage-pseudo-background::before {
    content: '';
    position: absolute;
    left: 24px;
    top: 20px;
    width: 80px;
    height: 80px;
    background-color: #0000ff;
    background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2216%22%20height%3D%2216%22%3E%3Crect%20width%3D%2216%22%20height%3D%2216%22%20fill%3D%22%23f43f5e%22%2F%3E%3C%2Fsvg%3E");
    background-size: 16px 16px;
    background-position: 64px 64px;
    background-repeat: no-repeat;
  }

  .lab__css-coverage-extended-markers {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
    margin: 0;
    padding: 14px 12px 0 48px;
    background: #0f172a;
    color: #f8fafc;
    font: 600 14px/1.5 system-ui, sans-serif;
  }

  .lab__css-coverage-extended-markers ol {
    margin: 0;
    padding: 0;
  }

  .lab__css-coverage-list-marker {
    margin: 0;
    padding: 20px 0 0 40px;
    background: #0f172a;
    color: #f8fafc;
    font: 600 16px/1.6 system-ui, sans-serif;
    list-style-type: disc;
    list-style-position: outside;
  }

  .lab__css-coverage-list-marker li::marker {
    content: '◆ ';
    color: #f43f5e;
  }

  .lab__css-coverage-leaf-filter {
    background: #0f172a;
  }

  .lab__css-coverage-leaf-filter-leaf {
    position: absolute;
    left: 64px;
    top: 24px;
    width: 192px;
    height: 72px;
    border-radius: 10px;
    background: #2563eb;
    filter: hue-rotate(135deg) saturate(1.7) contrast(1.15);
  }

  .lab__css-coverage-leaf-transform {
    background: #0f172a;
  }

  .lab__css-coverage-leaf-transform-leaf {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 144px;
    height: 64px;
    margin: -32px 0 0 -72px;
    border-radius: 8px;
    background: #f59e0b;
    transform: translate(14px, 4px) rotate(-14deg) scale(1.06);
    transform-origin: center;
  }

  .lab__css-coverage-group-filter {
    background: #0f172a;
  }

  .lab__css-coverage-group-filter-child {
    position: absolute;
    left: 48px;
    top: 24px;
    width: 224px;
    height: 72px;
    background: #2563eb;
    filter: grayscale(1) contrast(0.5);
  }

  .lab__css-coverage-group-filter-inner {
    position: absolute;
    left: 24px;
    top: 16px;
    width: 96px;
    height: 40px;
    background: #e11d48;
  }

  .lab__css-coverage-group-blur-filter {
    background: #0f172a;
  }

  .lab__css-coverage-group-blur-filter-child {
    position: absolute;
    left: 48px;
    top: 24px;
    width: 224px;
    height: 72px;
    background: #2563eb;
    filter: blur(2px) grayscale(1);
  }

  .lab__css-coverage-group-blur-filter-inner {
    position: absolute;
    left: 24px;
    top: 16px;
    width: 96px;
    height: 40px;
    background: #e11d48;
  }

  .lab__css-coverage-isolated-blend {
    isolation: isolate;
    background: linear-gradient(90deg, #38bdf8 0 50%, #facc15 50% 100%);
  }

  .lab__css-coverage-isolated-blend-leaf {
    position: absolute;
    left: 104px;
    top: 24px;
    width: 112px;
    height: 72px;
    border-radius: 10px;
    background: #e11d48;
    mix-blend-mode: multiply;
  }

  .lab__css-coverage-blend-unisolated {
    background: linear-gradient(90deg, #38bdf8 0 50%, #facc15 50% 100%);
  }

  .lab__css-coverage-blend-unisolated-leaf {
    position: absolute;
    left: 104px;
    top: 24px;
    width: 112px;
    height: 72px;
    border-radius: 10px;
    background: #e11d48;
    mix-blend-mode: multiply;
  }

  .lab__css-coverage-blend-card {
    background: #0f172a;
  }

  .lab__css-coverage-blend-card-body {
    position: absolute;
    left: 32px;
    top: 16px;
    width: 256px;
    height: 88px;
    isolation: isolate;
    border-radius: 10px;
    background: #2563eb;
  }

  .lab__css-coverage-blend-card-child {
    position: absolute;
    left: 24px;
    top: 16px;
    width: 208px;
    height: 56px;
    background: #facc15;
    mix-blend-mode: screen;
  }

  .lab__css-coverage-group-transform {
    background: #0f172a;
  }

  .lab__css-coverage-group-transform-child {
    position: absolute;
    left: 60px;
    top: 24px;
    width: 200px;
    height: 72px;
    background: #22c55e;
    transform: rotate(-8deg);
    transform-origin: center;
  }

  .lab__css-coverage-group-transform-inner {
    position: absolute;
    left: 20px;
    top: 16px;
    width: 72px;
    height: 40px;
    background: #e11d48;
  }

  .lab__css-coverage-group-perspective {
    background: #0f172a;
  }

  .lab__css-coverage-group-perspective-child {
    position: absolute;
    left: 60px;
    top: 24px;
    width: 200px;
    height: 72px;
    background: #22c55e;
    perspective: 400px;
    transform: rotateY(14deg);
  }

  .lab__css-coverage-group-perspective-inner {
    position: absolute;
    left: 20px;
    top: 16px;
    width: 72px;
    height: 40px;
    background: #e11d48;
  }

  .lab__css-coverage-container-overflow {
    background: linear-gradient(90deg, #0ea5e9 0%, #7c3aed 100%);
  }

  .lab__css-coverage-overflow-escaping {
    position: absolute;
    left: -28px;
    top: -22px;
    width: 96px;
    height: 64px;
    background: #22c55e;
  }

  .lab__css-coverage-overflow-clipped {
    position: absolute;
    left: 216px;
    top: 64px;
    width: 160px;
    height: 96px;
    background: #e11d48;
  }

  .lab__css-coverage-mix-blend {
    background: linear-gradient(90deg, #38bdf8 0 50%, #facc15 50% 100%);
  }

  .lab__css-coverage-mix-blend-leaf {
    position: absolute;
    left: 104px;
    top: 24px;
    width: 112px;
    height: 72px;
    border-radius: 10px;
    background: #e11d48;
    mix-blend-mode: multiply;
  }

  .lab__css-coverage-backdrop-chain {
    background: linear-gradient(135deg, #0ea5e9 0%, #7c3aed 55%, #f59e0b 100%);
  }

  .lab__css-coverage-backdrop-pane {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 176px;
    height: 72px;
    margin: -36px 0 0 -88px;
    box-sizing: border-box;
    padding: 8px 10px;
    border: 1px solid rgba(255, 255, 255, 0.45);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
    font: 700 12px/1 system-ui, sans-serif;
    -webkit-backdrop-filter: blur(2px) brightness(1.3) saturate(1.7);
    backdrop-filter: blur(2px) brightness(1.3) saturate(1.7);
  }

  .lab__css-coverage-shadow-dom {
    background: #1e293b;
  }

  .lab__css-coverage-stacking {
    isolation: isolate;
    background: linear-gradient(90deg, #0ea5e9 0%, #7c3aed 100%);
  }

  .lab__css-coverage-stacking-negative {
    position: absolute;
    left: 16px;
    top: 64px;
    width: 88px;
    height: 44px;
    border-radius: 8px;
    background: #22c55e;
    z-index: -1;
  }

  .lab__css-coverage-stacking-back {
    position: absolute;
    left: 40px;
    top: 20px;
    width: 110px;
    height: 72px;
    border-radius: 8px;
    background: #2563eb;
    z-index: 1;
  }

  .lab__css-coverage-stacking-front {
    position: absolute;
    left: 104px;
    top: 36px;
    width: 110px;
    height: 72px;
    border-radius: 8px;
    background: #e11d48;
    z-index: 3;
  }

  .lab__css-coverage-stacking-middle {
    position: absolute;
    left: 168px;
    top: 24px;
    width: 96px;
    height: 72px;
    border-radius: 8px;
    background: #facc15;
    z-index: 2;
  }

  .lab__three-d-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 20px;
    max-width: 1120px;
    margin-top: 24px;
  }

  .lab__three-d-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .lab__three-d-caption {
    margin: 0;
    font-size: 0.82rem;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.78);
  }

  .lab__three-d-stage {
    position: relative;
    width: 180px;
    height: 150px;
    box-sizing: border-box;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.28);
    border-radius: 12px;
    background: #1e293b;
  }

  .lab__three-d-perspective {
    perspective: 400px;
  }

  .lab__three-d-perspective-origin {
    perspective: 400px;
    perspective-origin: 0px 0px;
  }

  .lab__three-d-preserve-stage {
    perspective: 600px;
  }

  .lab__three-d-box,
  .lab__three-d-image,
  .lab__three-d-icon-wrap,
  .lab__three-d-group,
  .lab__three-d-blur-group,
  .lab__three-d-blend-group,
  .lab__three-d-clipped-group,
  .lab__three-d-mask-group,
  .lab__three-d-backface,
  .lab__three-d-origin-box {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #2563eb;
  }

  .lab__three-d-leaf-rotate-y {
    transform: rotateY(24deg);
  }

  .lab__three-d-leaf-matrix3d {
    transform: matrix3d(1, 0, 0, 0, 0, 0.94, 0.342, 0, 0, -0.342, 0.94, 0, 0, 0, 24, 1);
  }
  .lab__three-d-leaf-image {
    object-fit: fill;
    transform: rotateY(22deg);
  }

  .lab__three-d-icon-wrap {
    display: flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    color: #22c55e;
    transform: rotateY(22deg);
  }

  .lab__three-d-pseudo-host {
    position: absolute;
    inset: 0;
    perspective: 400px;
  }

  .lab__three-d-pseudo-host::before {
    content: '';
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #2563eb;
    transform: rotateY(30deg);
  }

  .lab__three-d-group {
    transform: rotateY(24deg);
  }

  .lab__three-d-group-child {
    position: absolute;
    left: 20px;
    top: 20px;
    width: 40px;
    height: 40px;
    background: #22c55e;
  }

  .lab__three-d-blur-group {
    filter: blur(3px);
    transform: rotateY(22deg);
  }

  .lab__three-d-blend-stage {
    background: #ff0000;
    isolation: isolate;
  }

  .lab__three-d-blend-group {
    background: #0000ff;
    mix-blend-mode: multiply;
    transform: rotateY(22deg);
  }

  .lab__three-d-clip-host {
    position: absolute;
    left: 26px;
    top: 18px;
    width: 128px;
    height: 112px;
    overflow: hidden;
    border-radius: 16px;
  }

  .lab__three-d-clipped-group {
    left: 44px;
    top: 18px;
    transform: rotateY(24deg) translateZ(20px);
  }

  .lab__three-d-mask-group {
    background: #2563eb;
    transform: rotateY(22deg);
    -webkit-mask-image: linear-gradient(90deg, #000 0 55%, transparent 55%);
    mask-image: linear-gradient(90deg, #000 0 55%, transparent 55%);
  }
  .lab__three-d-preserve {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
  }

  .lab__three-d-plane {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
  }

  .lab__three-d-plane-near {
    background: #22c55e;
    transform: translateZ(40px) rotateY(16deg);
  }

  .lab__three-d-plane-far {
    background: #ef4444;
    transform: translateZ(-40px) rotateY(-16deg);
  }

  .lab__three-d-backface-visible {
    left: 22px;
    background: #22c55e;
    transform: rotateY(0deg);
  }

  .lab__three-d-backface-hidden {
    left: 78px;
    background: #2563eb;
    transform: rotateY(180deg);
    backface-visibility: hidden;
  }

  .lab__three-d-origin-box {
    transform: translateZ(60px) rotateY(18deg);
  }
  .lab__three-d-singular {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #2563eb;
    transform: scale3d(0, 0, 1);
  }

  .lab__three-d-overbudget {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #2563eb;
    transform: scale3d(80, 80, 1);
  }

  .lab__three-d-near {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #2563eb;
    transform: translateZ(150px) rotateY(24deg);
  }

  .lab__three-d-near-stage {
    perspective: 150px;
  }

  .lab__three-d-glass-scene {
    width: 180px;
    height: 150px;
    min-height: 0;
    overflow: hidden;
    border-radius: 12px;
  }

  .lab__three-d-glass-scene .liquid-glass-scene__content {
    height: 100%;
  }

  .lab__three-d-glass-content {
    position: absolute;
    inset: 0;
    background: linear-gradient(120deg, #f59e0b 0%, #7c3aed 55%, #0ea5e9 100%);
  }

  .lab__three-d-glass-pane {
    transform: perspective(500px) rotateY(14deg);
  }

  .lab__three-d-near-clip-box {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #2563eb;
    transform: perspective(20px) rotateY(60deg);
  }

  .lab__three-d-cross-a {
    background: #2563eb;
    transform: rotateY(45deg);
  }

  .lab__three-d-cross-b {
    background: #22c55e;
    transform: rotateX(45deg);
  }

  .lab__three-d-nested-outer {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
    transform: rotateY(18deg);
  }

  .lab__three-d-nested-inner {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
    transform: translateZ(24px) rotateX(16deg);
  }

  .lab__three-d-nested-plane {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #2563eb;
    transform: translateZ(20px);
  }

  .lab__three-d-fixed-stage {
    perspective: 400px;
  }

  .lab__three-d-fixed-group {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #2563eb;
    transform: rotateY(20deg);
  }

  .lab__three-d-fixed-child {
    position: fixed;
    left: 20px;
    top: 20px;
    width: 40px;
    height: 40px;
    background: #22c55e;
  }

  .lab__three-d-fixed-block {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #2563eb;
    transform: rotateY(20deg);
  }

  .lab__three-d-fixed-inner {
    position: absolute;
    left: 0;
    top: 0;
    width: 80px;
    height: 80px;
    transform: translateZ(10px);
  }

  .lab__three-d-painted-preserve {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
    background: linear-gradient(90deg, #2563eb, #a855f7);
    border: 4px solid #22c55e;
    border-radius: 14px;
    transform: rotateY(14deg);
  }

  .lab__three-d-border-image-preserve {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
    background: #1e293b;
    border: 10px solid transparent;
    border-image: linear-gradient(90deg, #22c55e, #38bdf8) 10;
    transform: rotateY(14deg);
  }

  .lab__three-d-painted-front {
    position: absolute;
    left: 40px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #facc15;
    transform: translateZ(34px) rotateY(-12deg);
  }

  .lab__three-d-painted-behind {
    position: absolute;
    left: 40px;
    top: 35px;
    width: 80px;
    height: 80px;
    background: #ef4444;
    transform: translateZ(-34px) rotateY(12deg);
  }

  .lab__three-d-inner-anchor {
    position: absolute;
    inset: 0;
    perspective: 400px;
  }

  .lab__three-d-inner-anchor-child {
    position: fixed;
    left: 18px;
    top: 18px;
    width: 44px;
    height: 44px;
    background: #22c55e;
  }

  .lab__three-d-slice-stage {
    perspective: 600px;
  }

  .lab__three-d-slice-plane {
    position: absolute;
    left: 50px;
    top: 35px;
    width: 80px;
    height: 80px;
  }

  .lab__three-d-slice-blue {
    background: #2563eb;
    transform: rotateY(45deg);
  }

  .lab__three-d-slice-green {
    background: #22c55e;
    transform: rotateY(-45deg);
  }

  .lab__three-d-slice-yellow {
    background: #facc15;
    transform: rotateY(12deg);
  }

  .lab__three-d-slice-cross {
    background: #22c55e;
    transform: rotateX(45deg);
  }

  .lab__three-d-slice-coplanar {
    background: #22c55e;
    transform: rotateY(20deg);
  }

  .lab__three-d-slice-coplanar-base {
    background: #2563eb;
    transform: rotateY(20deg);
  }

  .lab__lazy-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 20px;
    max-width: 960px;
    margin: 20px 0 24px;
  }

  .lab__lazy-card {
    display: grid;
    gap: 8px;
  }

  .lab__lazy-scene {
    position: relative;
    height: 160px;
    min-height: 0;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.28);
    border-radius: 12px;
    background: #0f172a;
  }

  .lab__lazy-scene .liquid-glass-scene__content {
    height: 100%;
  }

  .lab__lazy-2d-content {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #f59e0b 0%, #7c3aed 55%, #0ea5e9 100%);
    color: #fff;
    font-weight: 700;
  }

  .lab__lazy-3d-stage {
    position: absolute;
    inset: 0;
    perspective: 400px;
  }

  .lab__lazy-3d-box {
    position: absolute;
    left: 60px;
    top: 40px;
    width: 80px;
    height: 80px;
    background: #2563eb;
    transform: rotateY(24deg);
  }

  .lab__lazy-status {
    margin: 0;
    font-family: monospace;
    font-size: 0.82rem;
    color: rgba(255, 255, 255, 0.8);
  }

  .lab__lazy-events,
  .lab__lazy-resources {
    margin: 0;
    padding-left: 20px;
    display: grid;
    gap: 6px;
    max-width: 960px;
    font-family: monospace;
    font-size: 0.8rem;
    color: rgba(255, 255, 255, 0.78);
    overflow-wrap: anywhere;
  }

  .lab__lazy-section {
    display: grid;
    gap: 10px;
    margin-top: 24px;
    max-width: 960px;
  }

  .lab__actions {
    display: flex;
    gap: 8px;
  }

  .lab__compare-grid {
    display: grid;
    gap: 24px;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    max-width: 960px;
  }

  .lab__compare-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .lab__compare-caption {
    margin: 0;
    font-size: 0.9rem;
    font-weight: 600;
  }

  .lab__compare-note {
    margin: 0;
    color: rgba(255, 255, 255, 0.58);
    font-size: 0.78rem;
    line-height: 1.45;
  }

  .lab__compare-stage {
    position: relative;
    width: 100%;
    height: 240px;
    overflow: hidden;
    border-radius: 18px;
    background: #0f172a;
  }

  .lab__compare-scene {
    width: 100%;
    height: 240px;
    min-height: 0;
    border-radius: 18px;
    overflow: hidden;
  }

  .lab__compare-stage-content {
    position: relative;
    width: 100%;
    height: 240px;
  }

  .lab__compare-source {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .lab__compare-pane {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 176px;
    height: 104px;
    margin-top: -52px;
    margin-left: -88px;
  }

  .lab__compare-pane .liquid-glass__content {
    color: #fff;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.65);
  }
`

const edgeItems: SegmentedControlItem[] = [
  { value: 'light', label: 'Light' },
  { value: 'bold', label: 'Bold' },
  { value: 'max', label: 'Max' },
]

const tabItems: TabBarItem[] = [
  { value: 'showcase', label: 'Showcase', icon: <Eye size={26} strokeWidth={2} /> },
  { value: 'demo', label: 'Demo', icon: <Play size={26} strokeWidth={2} /> },
  {
    value: 'scroll-edge',
    label: 'ScrollEdge',
    icon: <ArrowUpDown size={26} strokeWidth={2} />,
  },
]

const IMAGE_SOURCE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#1d4ed8"/>
          <stop offset="0.55" stop-color="#0ea5e9"/>
          <stop offset="1" stop-color="#f59e0b"/>
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#g)"/>
      <circle cx="140" cy="120" r="78" fill="#fde68a" fill-opacity="0.75"/>
      <circle cx="470" cy="260" r="110" fill="#34d399" fill-opacity="0.55"/>
      <path d="M0 320 C 160 240 300 380 640 280 L 640 400 L 0 400 Z" fill="#0f172a" fill-opacity="0.55"/>
      <g fill="#ffffff" font-family="sans-serif" font-weight="700">
        <text x="34" y="352" font-size="46">Marked image backdrop</text>
        <text x="36" y="384" font-size="18" fill-opacity="0.75">data-liquid-glass-backdrop</text>
      </g>
    </svg>`
  )

const BORDER_IMAGE_SOURCE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 60 60">
      <rect width="60" height="60" fill="#7c3aed"/>
      <rect x="0" y="0" width="20" height="20" fill="#ef4444"/>
      <rect x="40" y="0" width="20" height="20" fill="#0ea5e9"/>
      <rect x="40" y="40" width="20" height="20" fill="#22c55e"/>
      <rect x="0" y="40" width="20" height="20" fill="#facc15"/>
      <rect x="20" y="0" width="20" height="20" fill="#f8fafc"/>
      <rect x="0" y="20" width="20" height="20" fill="#f8fafc"/>
      <rect x="40" y="20" width="20" height="20" fill="#f8fafc"/>
      <rect x="20" y="40" width="20" height="20" fill="#f8fafc"/>
      <rect x="20" y="20" width="20" height="20" fill="#111827"/>
    </svg>`
  )

function drawSceneCanvas(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) return
  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, '#123456')
  gradient.addColorStop(0.55, '#1f6f8b')
  gradient.addColorStop(1, '#e0a458')
  context.fillStyle = gradient
  context.fillRect(0, 0, canvas.width, canvas.height)
  for (let index = 0; index < 12; index += 1) {
    context.beginPath()
    context.arc(
      60 + ((index * 137) % (canvas.width - 120)),
      70 + ((index * 71) % (canvas.height - 140)),
      18 + (index % 4) * 12,
      0,
      Math.PI * 2
    )
    context.fillStyle = ['#fde68a', '#93c5fd', '#fca5a5', '#86efac'][index % 4] ?? '#fff'
    context.globalAlpha = 0.45
    context.fill()
  }
  context.globalAlpha = 1
  context.fillStyle = '#ffffff'
  context.font = '700 34px sans-serif'
  context.fillText('Static scene canvas', 32, 64)
  context.font = '500 18px sans-serif'
  context.fillText('Painted once into the scene snapshot', 32, 94)
}

function useDisplayFps() {
  const [fps, setFps] = useState(0)
  useEffect(() => {
    let frame = 0
    let frames = 0
    let started = performance.now()
    const tick = (now: number) => {
      frames += 1
      const elapsed = now - started
      if (elapsed >= 500) {
        setFps(Math.round((frames * 1000) / elapsed))
        frames = 0
        started = now
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  return fps
}

function useVideoFps(videoRef: RefObject<HTMLVideoElement | null>) {
  const [fps, setFps] = useState(0)
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    let cancelled = false
    let frames = 0
    let started = performance.now()
    let handle: number | undefined
    let usingVideoCallback = typeof video.requestVideoFrameCallback === 'function'
    const cancel = () => {
      if (handle === undefined) return
      if (usingVideoCallback) video.cancelVideoFrameCallback?.(handle)
      else cancelAnimationFrame(handle)
      handle = undefined
    }
    const tick = () => {
      if (cancelled) return
      frames += 1
      const now = performance.now()
      if (now - started >= 500) {
        setFps(Math.round((frames * 1000) / (now - started)))
        frames = 0
        started = now
      }
      schedule()
    }
    const schedule = () => {
      if (cancelled) return
      if (usingVideoCallback) {
        handle = video.requestVideoFrameCallback(tick)
      } else {
        handle = requestAnimationFrame(tick)
      }
    }
    usingVideoCallback =
      typeof video.requestVideoFrameCallback === 'function'
    schedule()
    return () => {
      cancelled = true
      cancel()
    }
  }, [videoRef])
  return fps
}

function SceneLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas) drawSceneCanvas(canvas)
  }, [])
  return (
    <LabStyled>
      <LiquidGlassScene background="#101c2b" className="lab__scene">
        <div className="lab__scene-content">
          <canvas
            ref={canvasRef}
            width={640}
            height={360}
            data-liquid-glass-static=""
            className="lab__scene-canvas"
          />
          <h1 className="lab__scene-title">Static canvas scene</h1>
          <p className="lab__scene-text">
            Idle frames and mutations should stay at zero once the scene settles.
          </p>
        </div>
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__scene-pane"
        >
          Static scene pane
        </LiquidGlass>
      </LiquidGlassScene>
    </LabStyled>
  )
}

function ImageLab() {
  return (
    <LabStyled>
      <h1 className="lab__title">Marked image backdrop</h1>
      <p className="lab__hint">Standalone glass above an image marked data-liquid-glass-backdrop.</p>
      <div className="lab__media-stage">
        {/* eslint-disable-next-line @next/next/no-img-element -- The SVG data URL is the marked standalone optics fixture. */}
        <img
          src={IMAGE_SOURCE}
          alt=""
          width={640}
          height={400}
          data-liquid-glass-backdrop=""
          className="lab__media-source"
        />
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__media-pane"
        >
          Image optics
        </LiquidGlass>
      </div>
    </LabStyled>
  )
}

function CanvasLab() {
  const [paused, setPaused] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const displayFps = useDisplayFps()
  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    let frame: number | undefined
    const draw = (time: number) => {
      const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height)
      gradient.addColorStop(0, '#0f172a')
      gradient.addColorStop(1, '#7c3aed')
      context.fillStyle = gradient
      context.fillRect(0, 0, canvas.width, canvas.height)
      const x = canvas.width / 2 + Math.cos(time / 700) * 140
      const y = canvas.height / 2 + Math.sin(time / 500) * 70
      context.beginPath()
      context.arc(x, y, 64, 0, Math.PI * 2)
      context.fillStyle = '#fbbf24'
      context.fill()
      context.beginPath()
      context.arc(canvas.width - x, canvas.height - y, 44, 0, Math.PI * 2)
      context.fillStyle = '#38bdf8'
      context.fill()
      frame = requestAnimationFrame(draw)
    }
    if (paused) draw(0)
    else frame = requestAnimationFrame(draw)
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
    }
  }, [paused])
  return (
    <LabStyled>
      <h1 className="lab__title">Marked animated canvas</h1>
      <p className="lab__hint">Live canvas sampling behind standalone glass.</p>
      <div className="lab__media-stage">
        <canvas
          ref={canvasRef}
          width={480}
          height={300}
          data-liquid-glass-backdrop=""
          className="lab__media-source"
        />
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__media-pane"
        >
          Canvas optics
        </LiquidGlass>
      </div>
      <div className="lab__actions">
        <button type="button" className="lab__button" onClick={() => setPaused((value) => !value)}>
          {paused ? 'Play canvas' : 'Pause canvas'}
        </button>
      </div>
      <output className="lab__output">
        {paused ? 'paused' : `optics cadence ≈ ${displayFps} fps`}
      </output>
    </LabStyled>
  )
}

function ContainerLab() {
  const [variant, setVariant] = useState<'gradient' | 'solid'>('gradient')
  const [swatch, setSwatch] = useState('#e11d48')
  const [live, setLive] = useState(false)
  const liveCanvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!live) return
    const canvas = liveCanvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    let frame: number | undefined
    const draw = (time: number) => {
      context.fillStyle = '#0f172a'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.fillStyle = '#facc15'
      context.fillRect((time / 24) % canvas.width, 8, 22, 26)
      frame = requestAnimationFrame(draw)
    }
    draw(performance.now())
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
    }
  }, [live])
  return (
    <LabStyled>
      <h1 className="lab__title">Marked container backdrop</h1>
      <p className="lab__hint">
        Standalone glass samples marked container content on WebKit and Firefox. Gradients and
        simple backgrounds stay on the CSS painter; nested DOM content uses the bounded snapshot
        route.
      </p>
      <div className="lab__media-stage">
        <div
          className={`lab__media-source lab__container-backdrop ${
            variant === 'solid' ? 'lab__container-backdrop--solid' : ''
          }`}
          data-liquid-glass-backdrop=""
          data-testid="container-backdrop"
        >
          <span className="lab__container-badge">Card content</span>
          <span
            className="lab__container-swatch"
            data-testid="container-swatch"
            style={{ backgroundColor: swatch }}
          />
          <svg
            className="lab__container-icon"
            viewBox="0 0 38 38"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <circle cx="19" cy="19" r="16" fill="#22c55e" />
            <circle cx="19" cy="19" r="7" fill="#f8fafc" />
          </svg>
          {live ? (
            <canvas
              ref={liveCanvasRef}
              width={148}
              height={84}
              className="lab__container-live"
              data-testid="container-live"
              aria-hidden="true"
            />
          ) : null}
        </div>
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__media-pane"
        >
          Container optics
        </LiquidGlass>
      </div>
      <div className="lab__actions">
        <button
          type="button"
          className="lab__button"
          onClick={() =>
            setVariant((value) => (value === 'gradient' ? 'solid' : 'gradient'))
          }
        >
          {variant === 'gradient' ? 'Use solid background' : 'Use gradient background'}
        </button>
        <button
          type="button"
          className="lab__button"
          onClick={() =>
            setSwatch((value) => (value === '#e11d48' ? '#22c55e' : '#e11d48'))
          }
        >
          Change child color
        </button>
        <button type="button" className="lab__button" onClick={() => setLive((value) => !value)}>
          {live ? 'Stop live child' : 'Start live child'}
        </button>
      </div>
    </LabStyled>
  )
}

function CssCoverageShadowHost() {
  const hostRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = hostRef.current
    if (!host || host.shadowRoot) return
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const wrap = document.createElement('div')
    wrap.setAttribute(
      'style',
      'display:flex;align-items:center;gap:16px;width:100%;height:100%;' +
        'padding:0 24px;box-sizing:border-box'
    )
    const leaf = document.createElement('div')
    leaf.setAttribute(
      'style',
      'width:128px;height:64px;border-radius:10px;background:#22c55e;' +
        'color:#0f172a;font:700 14px/64px system-ui,sans-serif;text-align:center'
    )
    leaf.textContent = 'Shadow leaf'
    const dot = document.createElement('div')
    dot.setAttribute(
      'style',
      'width:48px;height:48px;border-radius:50%;background:#f59e0b;flex:none'
    )
    wrap.append(leaf, dot)
    shadowRoot.append(wrap)
  }, [])
  return (
    <div
      ref={hostRef}
      className="lab__css-coverage-fixture lab__css-coverage-shadow-dom"
      data-testid="css-coverage-shadow-dom"
    />
  )
}

function CssCoverageLab() {
  return (
    <LabStyled>
      <h1 className="lab__title">CSS coverage fixture</h1>
      <p className="lab__hint">
        Conic gradient background, gradient-stroked shadow text and a rounded green child behind
        one standalone glass pane.
      </p>
      <div className="lab__media-stage">
        <div
          className="lab__media-source lab__css-coverage-source"
          data-liquid-glass-backdrop=""
          data-testid="css-coverage-source"
        >
          <span className="lab__css-coverage-text">CSS</span>
          <span className="lab__css-coverage-pill" />
        </div>
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__media-pane"
        >
          CSS coverage
        </LiquidGlass>
      </div>
      <div className="lab__css-coverage-fixtures">
        <div>
          <p className="lab__css-coverage-caption">Multi-layer mask</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-mask-layers"
            data-testid="css-coverage-mask-layers"
          />
        </div>
        <div>
          <p className="lab__css-coverage-caption">Clip path</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-clip-path"
            data-testid="css-coverage-clip-path"
          />
        </div>
        <div>
          <p className="lab__css-coverage-caption">Border image</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-border-image"
            data-testid="css-coverage-border-image"
            style={{
              borderImageSource: `url("${BORDER_IMAGE_SOURCE}")`,
              borderImageSlice: '20',
              borderImageRepeat: 'stretch',
              borderImageWidth: '14px',
              borderWidth: '14px',
              borderStyle: 'solid',
              borderColor: '#0f172a',
            }}
          >
            Border image
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Border image repeat</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-border-image"
            data-testid="css-coverage-border-image-repeat"
            style={{
              borderImageSource: `url("${BORDER_IMAGE_SOURCE}")`,
              borderImageSlice: '20',
              borderImageRepeat: 'round space',
              borderImageWidth: '14px',
              borderWidth: '14px',
              borderStyle: 'solid',
              borderColor: '#0f172a',
            }}
          >
            Round space
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Border styles</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-border-styles"
            data-testid="css-coverage-border-styles"
          >
            Border styles
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Text decoration</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-text-decoration"
            data-testid="css-coverage-text-decoration"
          >
            <span className="lab__css-coverage-decorated">Coverage</span>
            <span className="lab__css-coverage-decorated-dotted">dotted underline</span>
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Pseudo content</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-pseudo-content"
            data-testid="css-coverage-pseudo-content"
          >
            pseudo
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Pseudo strings</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-pseudo-strings"
            data-testid="css-coverage-pseudo-strings"
          />
        </div>
        <div>
          <p className="lab__css-coverage-caption">Pseudo decoration</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-pseudo-decoration"
            data-testid="css-coverage-pseudo-decoration"
          />
        </div>
        <div>
          <p className="lab__css-coverage-caption">Pseudo background</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-pseudo-background"
            data-testid="css-coverage-pseudo-background"
          />
        </div>
        <div>
          <p className="lab__css-coverage-caption">Extended markers</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-extended-markers"
            data-testid="css-coverage-extended-markers"
          >
            <ol style={{ listStyleType: 'decimal-leading-zero' }}>
              <li value={3}>Leading</li>
            </ol>
            <ol style={{ listStyleType: 'lower-greek' }}>
              <li value={3}>Greek</li>
            </ol>
            <ol style={{ listStyleType: 'lower-latin' }}>
              <li value={3}>Latin</li>
            </ol>
            <ol style={{ listStyleType: 'upper-latin' }}>
              <li value={3}>Upper</li>
            </ol>
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">List marker</p>
          <ul
            className="lab__css-coverage-fixture lab__css-coverage-list-marker"
            data-testid="css-coverage-list-marker"
          >
            <li>Alpha</li>
            <li>Beta</li>
            <li>Gamma</li>
          </ul>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Ordered markers</p>
          <ol
            className="lab__css-coverage-fixture lab__css-coverage-list-marker"
            data-testid="css-coverage-ordered-markers"
            style={{ listStyleType: 'upper-roman' }}
          >
            <li value={4}>Delta</li>
            <li value={5}>Epsilon</li>
          </ol>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Leaf filter</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-leaf-filter"
            data-testid="css-coverage-leaf-filter"
          >
            <div className="lab__css-coverage-leaf-filter-leaf" />
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Leaf transform</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-leaf-transform"
            data-testid="css-coverage-leaf-transform"
          >
            <div className="lab__css-coverage-leaf-transform-leaf" />
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Group filter</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-group-filter"
            data-testid="css-coverage-group-filter"
          >
            <div className="lab__css-coverage-group-filter-child">
              <div className="lab__css-coverage-group-filter-inner" />
            </div>
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Blur plus color</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-group-blur-filter"
            data-testid="css-coverage-group-blur-filter"
          >
            <div className="lab__css-coverage-group-blur-filter-child">
              <div className="lab__css-coverage-group-blur-filter-inner" />
            </div>
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Isolated blend</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-isolated-blend"
            data-testid="css-coverage-isolated-blend"
          >
            <div className="lab__css-coverage-isolated-blend-leaf" />
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Unisolated blend</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-blend-unisolated"
            data-testid="css-coverage-blend-unisolated"
          >
            <div className="lab__css-coverage-blend-unisolated-leaf" />
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Blend card</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-blend-card"
            data-testid="css-coverage-blend-card"
          >
            <div className="lab__css-coverage-blend-card-body">
              <div className="lab__css-coverage-blend-card-child" />
            </div>
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Group transform</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-group-transform"
            data-testid="css-coverage-group-transform"
          >
            <div className="lab__css-coverage-group-transform-child">
              <div className="lab__css-coverage-group-transform-inner" />
            </div>
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Perspective group</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-group-perspective"
            data-testid="css-coverage-group-perspective"
          >
            <div className="lab__css-coverage-group-perspective-child">
              <div className="lab__css-coverage-group-perspective-inner" />
            </div>
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Container overflow</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-container-overflow"
            data-testid="css-coverage-container-overflow"
          >
            <div className="lab__css-coverage-overflow-escaping" />
            <div className="lab__css-coverage-overflow-clipped" />
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Mix blend</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-mix-blend"
            data-testid="css-coverage-mix-blend"
          >
            <div className="lab__css-coverage-mix-blend-leaf" />
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Backdrop chain</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-backdrop-chain"
            data-testid="css-coverage-backdrop-chain"
          >
            <div className="lab__css-coverage-backdrop-pane">Backdrop chain</div>
          </div>
        </div>
        <div>
          <p className="lab__css-coverage-caption">Shadow DOM</p>
          <CssCoverageShadowHost />
        </div>
        <div>
          <p className="lab__css-coverage-caption">Stacking</p>
          <div
            className="lab__css-coverage-fixture lab__css-coverage-stacking"
            data-testid="css-coverage-stacking"
          >
            <div className="lab__css-coverage-stacking-negative" />
            <div className="lab__css-coverage-stacking-back" />
            <div className="lab__css-coverage-stacking-front" />
            <div className="lab__css-coverage-stacking-middle" />
          </div>
        </div>
      </div>
    </LabStyled>
  )
}

function ThreeDCoverageLab() {
  const imageSource =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="40" height="80" fill="#22c55e"/><rect x="40" width="40" height="80" fill="#2563eb"/></svg>'
    )
  return (
    <LabStyled>
      <h1 className="lab__title">3D coverage fixture</h1>
      <p className="lab__hint">
        Deterministic CSS 3D leaf, group, preserve-3d, backface, perspective-origin, glass and
        negative fixtures.
      </p>
      <div className="lab__three-d-grid">
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Leaf rotateY</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-leaf-rotate-y">
            <div className="lab__three-d-box lab__three-d-leaf-rotate-y" data-testid="3d-leaf-rotate-y" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Leaf matrix3d</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-leaf-matrix3d">
            <div className="lab__three-d-box lab__three-d-leaf-matrix3d" data-testid="3d-leaf-matrix3d" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Leaf image</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-leaf-image">
            <img alt="" className="lab__three-d-image lab__three-d-leaf-image" data-testid="3d-leaf-image" src={imageSource} />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Leaf icon</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-leaf-icon">
            <span className="lab__three-d-icon-wrap" data-testid="3d-leaf-icon">
              <Eye aria-hidden="true" className="lucide" width={64} height={64} />
            </span>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Pseudo box</p>
          <div className="lab__three-d-stage" data-testid="3d-stage-leaf-pseudo">
            <div className="lab__three-d-pseudo-host" data-testid="3d-leaf-pseudo" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Bounded group</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-group">
            <div className="lab__three-d-group" data-testid="3d-group">
              <div className="lab__three-d-group-child" />
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Group blur + 3D</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-group-blur">
            <div className="lab__three-d-blur-group" data-testid="3d-group-blur">
              <div className="lab__three-d-group-child" />
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Group blend + 3D</p>
          <div className="lab__three-d-stage lab__three-d-perspective lab__three-d-blend-stage" data-testid="3d-stage-group-blend">
            <div className="lab__three-d-blend-group" data-testid="3d-group-blend">
              <div className="lab__three-d-group-child" />
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Clipped group</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-group-clip">
            <div className="lab__three-d-clip-host">
              <div className="lab__three-d-group lab__three-d-clipped-group" data-testid="3d-group-clip">
                <div className="lab__three-d-group-child" />
              </div>
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Masked group</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-group-mask">
            <div className="lab__three-d-mask-group" data-testid="3d-group-mask" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Preserve-3d planes</p>
          <div className="lab__three-d-stage lab__three-d-preserve-stage" data-testid="3d-stage-preserve">
            <div className="lab__three-d-preserve" data-testid="3d-preserve">
              <div className="lab__three-d-plane lab__three-d-plane-near" data-testid="3d-preserve-near" />
              <div className="lab__three-d-plane lab__three-d-plane-far" data-testid="3d-preserve-far" />
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Intersecting preserve-3d planes</p>
          <div className="lab__three-d-stage lab__three-d-preserve-stage" data-testid="3d-stage-preserve-intersect">
            <div className="lab__three-d-preserve" data-testid="3d-preserve-intersect">
              <div className="lab__three-d-plane lab__three-d-cross-a" data-testid="3d-preserve-cross-a" />
              <div className="lab__three-d-plane lab__three-d-cross-b" data-testid="3d-preserve-cross-b" />
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Nested preserve-3d composition</p>
          <div className="lab__three-d-stage lab__three-d-preserve-stage" data-testid="3d-stage-nested-preserve">
            <div className="lab__three-d-nested-outer" data-testid="3d-nested-outer">
              <div className="lab__three-d-nested-inner" data-testid="3d-nested-inner">
                <div className="lab__three-d-nested-plane" data-testid="3d-nested-plane" />
              </div>
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Near-plane crossing + clip</p>
          <div className="lab__three-d-stage" data-testid="3d-stage-near-clip">
            <div className="lab__three-d-near-clip-box" data-testid="3d-near-clip-box" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Fixed descendant in 3D group</p>
          <div className="lab__three-d-stage lab__three-d-fixed-stage" data-testid="3d-stage-fixed-group">
            <div className="lab__three-d-fixed-group" data-testid="3d-fixed-group">
              <div className="lab__three-d-fixed-child" data-testid="3d-fixed-group-child" />
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Unproven fixed containing block</p>
          <div className="lab__three-d-stage lab__three-d-fixed-stage" data-testid="3d-stage-fixed-block">
            <div className="lab__three-d-fixed-block" data-testid="3d-fixed-block">
              <div className="lab__three-d-fixed-inner" data-testid="3d-fixed-inner">
                <div className="lab__three-d-fixed-child" data-testid="3d-fixed-block-child" />
              </div>
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Sliced preserve-3d planes</p>
          <div className="lab__three-d-stage lab__three-d-slice-stage" data-testid="3d-stage-sliced">
            <div className="lab__three-d-slice-plane lab__three-d-slice-blue" data-testid="3d-sliced-blue" />
            <div className="lab__three-d-slice-plane lab__three-d-slice-green" data-testid="3d-sliced-green" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Three-plane preserve-3d fan</p>
          <div className="lab__three-d-stage lab__three-d-slice-stage" data-testid="3d-stage-slice-fan">
            <div className="lab__three-d-slice-plane lab__three-d-slice-blue" data-testid="3d-slice-fan-blue" />
            <div className="lab__three-d-slice-plane lab__three-d-slice-green" data-testid="3d-slice-fan-green" />
            <div className="lab__three-d-slice-plane lab__three-d-slice-yellow" data-testid="3d-slice-fan-yellow" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Coplanar overlap</p>
          <div className="lab__three-d-stage lab__three-d-slice-stage" data-testid="3d-stage-coplanar">
            <div className="lab__three-d-slice-plane lab__three-d-slice-coplanar-base" data-testid="3d-coplanar-base" />
            <div className="lab__three-d-slice-plane lab__three-d-slice-coplanar" data-testid="3d-coplanar-top" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Painted preserve-3d container</p>
          <div className="lab__three-d-stage lab__three-d-preserve-stage" data-testid="3d-stage-painted-preserve">
            <div className="lab__three-d-painted-preserve" data-testid="3d-painted-preserve">
              <div className="lab__three-d-painted-behind" data-testid="3d-painted-behind" />
              <div className="lab__three-d-painted-front" data-testid="3d-painted-front" />
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Painted preserve-3d border-image</p>
          <div className="lab__three-d-stage lab__three-d-preserve-stage" data-testid="3d-stage-painted-preserve-border-image">
            <div className="lab__three-d-border-image-preserve" data-testid="3d-painted-preserve-border-image">
              <div className="lab__three-d-painted-front" data-testid="3d-border-image-front" />
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Inner fixed anchor</p>
          <div className="lab__three-d-stage lab__three-d-fixed-stage" data-testid="3d-stage-inner-fixed">
            <div className="lab__three-d-fixed-group" data-testid="3d-inner-fixed-group">
              <div className="lab__three-d-inner-anchor" data-testid="3d-inner-fixed-anchor">
                <div className="lab__three-d-inner-anchor-child" data-testid="3d-inner-fixed-child" />
              </div>
            </div>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Backface</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-backface">
            <div className="lab__three-d-backface lab__three-d-backface-visible" data-testid="3d-backface-visible" />
            <div className="lab__three-d-backface lab__three-d-backface-hidden" data-testid="3d-backface-hidden" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Perspective origin</p>
          <div className="lab__three-d-stage lab__three-d-perspective-origin" data-testid="3d-stage-origin">
            <div className="lab__three-d-origin-box" data-testid="3d-perspective-origin" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">3D glass pane fallback</p>
          <div data-testid="3d-glass">
            <LiquidGlassScene background="#0f172a" className="lab__three-d-glass-scene">
              <div className="lab__three-d-glass-content" />
              <LiquidGlass {...GLASS_STUDIO_DEFAULTS} shapeRadius={70} className="lab__three-d-glass-pane">
                3D glass
              </LiquidGlass>
            </LiquidGlassScene>
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Negative near plane</p>
          <div className="lab__three-d-stage lab__three-d-near-stage" data-testid="3d-stage-negative-near">
            <div className="lab__three-d-near" data-testid="3d-negative-near" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Negative singular</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-negative-singular">
            <div className="lab__three-d-singular" data-testid="3d-negative-singular" />
          </div>
        </div>
        <div className="lab__three-d-card">
          <p className="lab__three-d-caption">Negative overbudget</p>
          <div className="lab__three-d-stage lab__three-d-perspective" data-testid="3d-stage-negative-overbudget">
            <div className="lab__three-d-overbudget" data-testid="3d-negative-overbudget" />
          </div>
        </div>
      </div>
    </LabStyled>
  )
}

function VideoLab() {
  const [paused, setPaused] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const sourceRef = useRef<HTMLCanvasElement>(null)
  const displayFps = useDisplayFps()
  const videoFps = useVideoFps(videoRef)
  useEffect(() => {
    const video = videoRef.current
    const canvas = sourceRef.current
    const context = canvas?.getContext('2d')
    if (!video || !canvas || !context) return
    let frame: number | undefined
    const draw = (time: number) => {
      context.fillStyle = '#0e2a47'
      context.fillRect(0, 0, canvas.width, canvas.height)
      const x = canvas.width / 2 + Math.cos(time / 650) * 70
      const y = canvas.height / 2 + Math.sin(time / 520) * 34
      context.beginPath()
      context.arc(x, y, 32, 0, Math.PI * 2)
      context.fillStyle = '#f472b6'
      context.fill()
      context.beginPath()
      context.arc(canvas.width - x, canvas.height - y, 22, 0, Math.PI * 2)
      context.fillStyle = '#facc15'
      context.fill()
      frame = requestAnimationFrame(draw)
    }
    if (paused) {
      video.pause()
      return
    }
    draw(performance.now())
    let stream: MediaStream | undefined
    if (typeof canvas.captureStream === 'function') {
      stream = canvas.captureStream(60)
      video.srcObject = stream
      video.muted = true
      video.loop = true
      void video.play().catch(() => {})
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      video.pause()
      stream?.getTracks().forEach((track) => track.stop())
      if (video.srcObject === stream) video.srcObject = null
    }
  }, [paused])
  return (
    <LabStyled>
      <h1 className="lab__title">Marked video</h1>
      <p className="lab__hint">
        60fps captureStream source; optics updates on each new video frame callback.
      </p>
      <div className="lab__media-stage">
        <video
          ref={videoRef}
          data-liquid-glass-backdrop=""
          muted
          playsInline
          loop
          className="lab__media-source"
        />
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__media-pane"
        >
          Video optics
        </LiquidGlass>
      </div>
      <canvas ref={sourceRef} width={160} height={90} aria-hidden="true" style={{ display: 'none' }} />
      <div className="lab__actions">
        <button type="button" className="lab__button" onClick={() => setPaused((value) => !value)}>
          {paused ? 'Play video' : 'Pause video'}
        </button>
      </div>
      <output className="lab__output">
        display rAF ≈ {displayFps} fps · video frames ≈ {paused ? 0 : videoFps} fps
      </output>
    </LabStyled>
  )
}

function ControlsLab() {
  const [edge, setEdge] = useState('bold')
  const [tab, setTab] = useState('showcase')
  const [minimized, setMinimized] = useState(false)
  const tokenStyle = {
    '--liquid-glass-accent': '#ff8a5c',
    '--liquid-glass-lens-tint': 'rgba(255, 196, 84, 0.5)',
    '--liquid-glass-radius': '16px',
  } as CSSProperties
  return (
    <LabStyled>
      <h1 className="lab__title">Packaged controls</h1>
      <p className="lab__hint">Exercise click, drag, keyboard and minimized state.</p>
      <div className="lab__controls">
        <section className="lab__section">
          <h2 className="lab__section-title">SegmentedControl</h2>
          <SegmentedControl
            items={edgeItems}
            value={edge}
            onValueChange={setEdge}
            aria-label="Edge thickness"
          />
          <output className="lab__output">edge={edge}</output>
        </section>
        <section className="lab__section">
          <h2 className="lab__section-title">TabBar</h2>
          <TabBar
            items={tabItems}
            value={tab}
            onValueChange={setTab}
            minimized={minimized}
            aria-label="Main sections"
          />
          <div className="lab__actions">
            <button
              type="button"
              className="lab__button"
              onClick={() => setMinimized((value) => !value)}
            >
              {minimized ? 'Expand' : 'Minimize'}
            </button>
          </div>
          <output className="lab__output">tab={tab}</output>
        </section>
        <section className="lab__section">
          <h2 className="lab__section-title">Theme tokens</h2>
          <div className="lab__tokens" style={tokenStyle}>
            <SegmentedControl items={edgeItems} defaultValue="bold" aria-label="Themed edge" />
          </div>
        </section>
      </div>
    </LabStyled>
  )
}

function drawCompareScene(canvas: HTMLCanvasElement, seconds: number) {
  const context = canvas.getContext('2d')
  if (!context) return
  const width = canvas.width
  const height = canvas.height
  context.globalAlpha = 1
  context.fillStyle = '#0b1220'
  context.fillRect(0, 0, width, height)
  const offset = (seconds * 90) % 64
  for (let x = -64 + offset; x < width + 64; x += 64) {
    context.fillStyle = '#facc15'
    context.fillRect(x, 0, 32, height)
    context.fillStyle = '#1d4ed8'
    context.fillRect(x + 32, 0, 32, height)
  }
  context.strokeStyle = 'rgba(255, 255, 255, 0.28)'
  context.lineWidth = 1
  context.beginPath()
  for (let x = 0; x <= width; x += 24) {
    context.moveTo(x, 0)
    context.lineTo(x, height)
  }
  for (let y = 0; y <= height; y += 24) {
    context.moveTo(0, y)
    context.lineTo(width, y)
  }
  context.stroke()
  const radius = Math.min(width, height) * 0.25
  context.globalAlpha = 0.85
  context.beginPath()
  context.arc(
    width * 0.5 + Math.sin(seconds * 0.9) * width * 0.28,
    height * 0.5 + Math.sin(seconds * 1.15) * height * 0.18,
    radius,
    0,
    Math.PI * 2
  )
  context.fillStyle = '#22d3ee'
  context.fill()
  context.globalAlpha = 0.75
  context.beginPath()
  context.arc(
    width * 0.5 + Math.cos(seconds * 0.75) * width * 0.3,
    height * 0.5 + Math.cos(seconds * 0.95) * height * 0.2,
    radius * 1.15,
    0,
    Math.PI * 2
  )
  context.fillStyle = '#f472b6'
  context.fill()
  context.globalAlpha = 1
}

function CompareLab() {
  const [paused, setPaused] = useState(false)
  const sceneCanvasRef = useRef<HTMLCanvasElement>(null)
  const standaloneCanvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvases = [sceneCanvasRef.current, standaloneCanvasRef.current].filter(
      (canvas): canvas is HTMLCanvasElement => canvas !== null
    )
    if (!canvases.length) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (paused || reducedMotion) {
      const now = performance.now()
      for (const canvas of canvases) drawCompareScene(canvas, now / 1000)
      return
    }
    let frame = 0
    const started = performance.now()
    const draw = (now: number) => {
      const seconds = (now - started) / 1000
      for (const canvas of canvases) drawCompareScene(canvas, seconds)
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [paused])

  const glassProps = {
    ...GLASS_STUDIO_DEFAULTS,
    refThickness: 26,
    refDistance: 0.05,
    shapeRadius: 100,
    shapeRoundness: 2,
    borderRadius: 52,
  }
  return (
    <LabStyled>
      <h1 className="lab__title">Scene vs standalone 2D</h1>
      <p className="lab__hint">
        Same animated canvas and pane bounds. Scene captures DOM into the managed lens renderer.
        Standalone samples the marked canvas through the 2D edge refraction path on WebKit and
        Firefox, or the SVG backdrop filter on Chromium.
      </p>
      <div className="lab__compare-grid">
        <div className="lab__compare-card">
          <p className="lab__compare-caption">Scene 3D · LiquidGlassScene</p>
          <LiquidGlassScene background="#0f172a" className="lab__compare-scene">
            <div className="lab__compare-stage-content">
              <canvas
                ref={sceneCanvasRef}
                width={640}
                height={400}
                className="lab__compare-source"
              />
              <LiquidGlass {...glassProps} className="lab__compare-pane">
                Scene 3D
              </LiquidGlass>
            </div>
          </LiquidGlassScene>
          <p className="lab__compare-note">
            Managed scene compiler plus Studio lens optics. The live canvas behind the pane is
            captured and rendered through the full lens shader.
          </p>
        </div>
        <div className="lab__compare-card">
          <p className="lab__compare-caption">Standalone 2D · LiquidGlass</p>
          <div className="lab__compare-stage">
            <canvas
              ref={standaloneCanvasRef}
              width={640}
              height={400}
              data-liquid-glass-backdrop=""
              className="lab__compare-source"
            />
            <LiquidGlass {...glassProps} className="lab__compare-pane">
              2D standalone
            </LiquidGlass>
          </div>
          <p className="lab__compare-note">
            Standalone media optics bends near the rim with the 2D screen-space shader. On
            Chromium this pane uses the SVG backdrop filter instead.
          </p>
        </div>
      </div>
      <div className="lab__actions" style={{ marginTop: 20 }}>
        <button
          type="button"
          className="lab__button"
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? 'Play motion' : 'Pause motion'}
        </button>
      </div>
    </LabStyled>
  )
}

function LazyRuntimeLab() {
  const [events, setEvents] = useState<Array<{ scene: string; status: string; reasons: string[] }>>([])
  const [resources, setResources] = useState<string[]>([])
  const record = (scene: string, state: { status: string; reasons?: readonly string[] }) => {
    const reasons = state.reasons ? [...state.reasons] : []
    setEvents((current) => {
      const last = current[current.length - 1]
      if (
        last?.scene === scene &&
        last.status === state.status &&
        last.reasons.join('|') === reasons.join('|')
      )
        return current
      return [...current, { scene, status: state.status, reasons }]
    })
  }
  useEffect(() => {
    const refresh = () => {
      const names = performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((name) => name.endsWith('.js'))
        .map((name) => {
          try {
            return new URL(name).pathname.split('/').pop() ?? name
          } catch {
            return name
          }
        })
      setResources((current) => {
        const next = Array.from(new Set(names))
        return current.length === next.length && current.every((name, index) => name === next[index])
          ? current
          : next
      })
    }
    const timer = window.setTimeout(refresh, 80)
    return () => window.clearTimeout(timer)
  }, [events.length])
  const statusOf = (scene: string) => {
    for (let index = events.length - 1; index >= 0; index -= 1) {
      const event = events[index]
      if (event?.scene === scene) return event.status
    }
    return 'waiting'
  }
  const render3dScene = (label: string, testId: string) => (
    <div className="lab__lazy-card">
      <p className="lab__three-d-caption">{label}</p>
      <LiquidGlassScene
        background="#0f172a"
        className="lab__lazy-scene"
        onStatusChange={(state) => record(label, state)}
      >
        <div className="lab__lazy-3d-stage">
          <div className="lab__lazy-3d-box" />
        </div>
      </LiquidGlassScene>
      <p className="lab__lazy-status" data-testid={testId}>
        Status: {statusOf(label)}
      </p>
    </div>
  )
  return (
    <LabStyled>
      <h1 className="lab__title">Lazy 3D runtime status</h1>
      <p className="lab__hint">
        Scene status events and loaded script resources while a 2D scene stays eager and two 3D
        scenes share one runtime load.
      </p>
      <div className="lab__lazy-grid">
        <div className="lab__lazy-card">
          <p className="lab__three-d-caption">2D scene</p>
          <LiquidGlassScene
            background="#0f172a"
            className="lab__lazy-scene"
            onStatusChange={(state) => record('2D scene', state)}
          >
            <div className="lab__lazy-2d-content">2D content</div>
          </LiquidGlassScene>
          <p className="lab__lazy-status" data-testid="lazy-runtime-status-2d">
            Status: {statusOf('2D scene')}
          </p>
        </div>
        {render3dScene('3D scene A', 'lazy-runtime-status-3d-a')}
        {render3dScene('3D scene B', 'lazy-runtime-status-3d-b')}
      </div>
      <div className="lab__lazy-section">
        <p className="lab__section-title">Scene status events</p>
        <ol className="lab__lazy-events" data-testid="lazy-runtime-events">
          {events.length === 0 ? (
            <li>Waiting for scene status events.</li>
          ) : (
            events.map((event, index) => (
              <li key={`${index}-${event.scene}-${event.status}`} data-status={event.status}>
                {event.scene}: {event.status}
                {event.reasons.length > 0 ? ` (${event.reasons.join('; ')})` : ''}
              </li>
            ))
          )}
        </ol>
      </div>
      <div className="lab__lazy-section">
        <p className="lab__section-title">Loaded script resources ({resources.length})</p>
        <ul className="lab__lazy-resources" data-testid="lazy-runtime-resources">
          {resources.length === 0 ? (
            <li>Collecting script resources</li>
          ) : (
            resources.map((name) => <li key={name}>{name}</li>)
          )}
        </ul>
      </div>
    </LabStyled>
  )
}

function LabContent() {
  const params = useSearchParams()
  const view = params.get('case') ?? 'controls'
  if (view === 'scene') return <SceneLab />
  if (view === 'image') return <ImageLab />
  if (view === 'canvas') return <CanvasLab />
  if (view === 'container') return <ContainerLab />
  if (view === 'css-coverage') return <CssCoverageLab />
  if (view === '3d-coverage') return <ThreeDCoverageLab />
  if (view === 'lazy-runtime') return <LazyRuntimeLab />
  if (view === 'video') return <VideoLab />
  if (view === 'compare') return <CompareLab />
  return <ControlsLab />
}

export default function LabPage() {
  return (
    <Suspense fallback={null}>
      <LabContent />
    </Suspense>
  )
}
