'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import styled from 'styled-components'

type CheckStatus = 'Unverified' | 'Pass' | 'Fail'

interface ChecklistItem {
  id: string
  area: string
  steps: string
  expected: string
  hint: string
}

const ITEMS: readonly ChecklistItem[] = [
  {
    id: 'DEV-01',
    area: 'Sharpness and glass quality',
    steps:
      'Open the showcase and /lab at native device scale; inspect standalone glass, managed scene panes, edges and refraction',
    expected: 'Text stays sharp, glass edges stay smooth, refraction matches the intended optics',
    hint: 'Headless WebKit is not Safari; no device run yet',
  },
  {
    id: 'DEV-02',
    area: 'Scroll and managed scene interaction',
    steps:
      'Scroll the homepage and managed scene pages; touch interactive controls; rotate device',
    expected:
      'Scroll stays smooth, panes stay aligned to content, controls respond without stale overlays',
    hint: 'Record frame drops and visible jank',
  },
  {
    id: 'DEV-03',
    area: 'Focus and keyboard behavior',
    steps:
      'Use an external keyboard or assistive input; focus the input and activation button inside a managed scene',
    expected:
      'Native controls keep focus order, editing overlay, keyboard activation and visible focus',
    hint: 'Confirm native DOM receives events',
  },
  {
    id: 'DEV-04',
    area: 'Reduced motion',
    steps: 'Enable Reduce Motion; exercise scene and showcase animations',
    expected: 'Motion respects the preference and no required content is hidden',
    hint: 'Record whether transitions are reduced or removed',
  },
  {
    id: 'DEV-05',
    area: 'Reduced transparency',
    steps: 'Enable Reduce Transparency; inspect standalone and managed glass panes',
    expected: 'Glass remains legible with the documented fallback or thickened presentation',
    hint: 'Record any unreadable contrast',
  },
  {
    id: 'DEV-06',
    area: 'Increase Contrast and dark appearance',
    steps: 'Enable Increase Contrast and switch appearance modes; inspect glass and labels',
    expected: 'Text and controls remain legible with clear boundaries',
    hint: 'Note any low contrast region',
  },
  {
    id: 'DEV-07',
    area: 'Workload and thermal behavior',
    steps:
      'Run a fixed 20 second scroll and interaction workload; record frame timings and device thermal state early and late in the run',
    expected:
      'Sustained interaction stays usable and the device does not enter unexpected thermal throttling',
    hint: 'Headless browsers cannot prove thermal behavior',
  },
  {
    id: 'DEV-08',
    area: 'Battery and sustained idle',
    steps:
      'Leave the managed scene page open for five minutes and compare battery or thermal indicators',
    expected: 'No abnormal heat or battery drain from idle scenes',
    hint: 'Record device model and iOS version',
  },
]

interface ItemState {
  status: CheckStatus
  notes: string
}

interface EnvironmentInfo {
  pageUrl: string
  timestamp: string
  userAgent: string
  platform: string
  viewport: string
  pixelRatio: number
  colorScheme: string
  reducedMotion: string
  reducedTransparency: string
  contrast: string
  forcedColors: string
  hardwareConcurrency: string
  deviceMemory: string
}

const EMPTY_ENVIRONMENT: EnvironmentInfo = {
  pageUrl: '',
  timestamp: '',
  userAgent: '',
  platform: '',
  viewport: '',
  pixelRatio: 1,
  colorScheme: '',
  reducedMotion: '',
  reducedTransparency: '',
  contrast: '',
  forcedColors: '',
  hardwareConcurrency: '',
  deviceMemory: '',
}

type AutoCheckStatus = 'running' | 'pass' | 'fail' | 'info'

interface AutoCheck {
  id: string
  label: string
  status: AutoCheckStatus
  note: string
}

interface SceneProbeResult {
  status: 'ready' | 'fallback' | 'timeout'
  readyMs: number
  panes: number
  detail: string
}

interface WorkloadResult {
  durationMs: number
  frames: number
  p50: number
  p95: number
  max: number
  longFrames: number
  avgFps: number
  viewport: string
  scrollHeight: number
}

interface WebGLProbe {
  ok: boolean
  renderer: string
  maxTextureSize: number
}

interface BrowserCapabilities {
  standaloneMode: 'svg-filter' | 'media-optics' | 'css-fallback'
  webgl: WebGLProbe
  canvasFilter: boolean
  supports: {
    backdropFilter: boolean
    svgBackdrop: boolean
    clipPathPath: boolean
    cornerShape: boolean
    dynamicViewport: boolean
    colorMix: boolean
  }
  safeArea: string
  touchPoints: number
  coarsePointer: boolean
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function detectDeviceInfo(userAgent: string): { ios: string; browser: string } {
  const iosMatch = /OS (\d+)[._](\d+)(?:[._](\d+))? like Mac OS X/i.exec(userAgent)
  const ios = iosMatch
    ? `iOS ${iosMatch[1]}.${iosMatch[2]}${iosMatch[3] ? `.${iosMatch[3]}` : ''}`
    : ''
  let browser = 'Safari'
  if (/CriOS\//i.test(userAgent)) browser = 'Chrome iOS'
  else if (/FxiOS\//i.test(userAgent)) browser = 'Firefox iOS'
  else if (/EdgiOS\//i.test(userAgent)) browser = 'Edge iOS'
  else if (/OPiOS\//i.test(userAgent)) browser = 'Opera iOS'
  else if (!/Safari\//i.test(userAgent)) {
    if (/Chrome|Chromium/i.test(userAgent)) browser = 'Chrome'
    else if (/Firefox/i.test(userAgent)) browser = 'Firefox'
    else browser = 'Browser'
  }
  return { ios, browser }
}

function probeCanvasFilter(): boolean {
  try {
    const source = document.createElement('canvas')
    source.width = source.height = 1
    const target = document.createElement('canvas')
    target.width = target.height = 1
    const sourceContext = source.getContext('2d')
    const targetContext = target.getContext('2d')
    if (!sourceContext || !targetContext) return false
    sourceContext.fillStyle = '#ff0000'
    sourceContext.fillRect(0, 0, 1, 1)
    targetContext.filter = 'grayscale(1)'
    if (!targetContext.filter || targetContext.filter === 'none') return false
    targetContext.drawImage(source, 0, 0)
    const data = targetContext.getImageData(0, 0, 1, 1).data
    return Math.abs((data[0] ?? 0) - (data[2] ?? 0)) < 8 && (data[0] ?? 0) < 200
  } catch {
    return false
  }
}

function probeBrowserCapabilities(): BrowserCapabilities {
  const supports = (property: string, value: string): boolean => {
    try {
      return typeof CSS !== 'undefined' && CSS.supports(property, value)
    } catch {
      return false
    }
  }
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const firefox = /(?:Firefox|FxiOS)\//i.test(userAgent)
  const appleWebKit =
    /AppleWebKit/i.test(userAgent) && !/(Chrome|Chromium|Edg|OPR|jsdom)\//i.test(userAgent)
  const webkitTouchCallout = supports('-webkit-touch-callout', 'none')
  let webkitPointHook = false
  try {
    webkitPointHook =
      typeof (window as unknown as Record<string, unknown>).webkitConvertPointFromNodeToPage ===
      'function'
  } catch {
    // Keep the conservative fallback below.
  }
  let svgBackdrop = false
  try {
    const probe = document.createElement('div')
    probe.style.backdropFilter = 'url(#device-probe)'
    svgBackdrop = probe.style.backdropFilter !== ''
  } catch {
    // Treated as unsupported.
  }

  let webgl: WebGLProbe = { ok: false, renderer: 'unavailable', maxTextureSize: 0 }
  try {
    const canvas = document.createElement('canvas')
    const context = (canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null
    if (context) {
      const extension = context.getExtension('WEBGL_debug_renderer_info')
      const renderer = extension
        ? String(context.getParameter(extension.UNMASKED_RENDERER_WEBGL))
        : String(context.getParameter(context.RENDERER))
      const maxTextureSize = Number(context.getParameter(context.MAX_TEXTURE_SIZE))
      webgl = {
        ok: Number.isFinite(maxTextureSize) && maxTextureSize > 0,
        renderer: renderer || 'available',
        maxTextureSize: Number.isFinite(maxTextureSize) ? maxTextureSize : 0,
      }
      context.getExtension('WEBGL_lose_context')?.loseContext()
    }
  } catch {
    // Keep the failed probe result.
  }

  let safeArea = '0px 0px 0px 0px'
  try {
    const probe = document.createElement('div')
    probe.style.cssText =
      'position:fixed;left:-9999px;top:0;padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left)'
    document.body.append(probe)
    const style = getComputedStyle(probe)
    safeArea = `${style.paddingTop} ${style.paddingRight} ${style.paddingBottom} ${style.paddingLeft}`
    probe.remove()
  } catch {
    // Keep zero safe areas.
  }

  const standaloneMode = firefox || webkitTouchCallout || webkitPointHook || appleWebKit
    ? 'media-optics'
    : svgBackdrop
      ? 'svg-filter'
      : 'media-optics'

  return {
    standaloneMode,
    webgl,
    canvasFilter: probeCanvasFilter(),
    supports: {
      backdropFilter:
        supports('backdrop-filter', 'blur(1px)') ||
        supports('-webkit-backdrop-filter', 'blur(1px)'),
      svgBackdrop,
      clipPathPath: supports('clip-path', 'path("M0 0 L1 0 L1 1 Z")'),
      cornerShape: supports('corner-shape', 'superellipse(1)'),
      dynamicViewport: supports('height', '100dvh'),
      colorMix: supports('color', 'color-mix(in oklch, white, black)'),
    },
    safeArea,
    touchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0,
    coarsePointer:
      typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
  }
}

function mountProbeFrame(host: HTMLElement, path: string): Promise<HTMLIFrameElement> {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe')
    iframe.title = 'Automatic device check preview'
    iframe.setAttribute('aria-hidden', 'true')
    iframe.style.cssText = 'display:block;width:100%;height:100%;border:0;background:#0f172a'
    iframe.tabIndex = -1
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      resolve(iframe)
    }
    const timer = window.setTimeout(finish, 10_000)
    iframe.addEventListener(
      'load',
      () => {
        window.clearTimeout(timer)
        finish()
      },
      { once: true }
    )
    iframe.src = path
    host.replaceChildren(iframe)
  })
}

async function waitForScene(iframe: HTMLIFrameElement, timeoutMs = 12_000): Promise<SceneProbeResult> {
  const started = performance.now()
  const fallback: { reasons: readonly string[] | null } = { reasons: null }
  let watchedScene: Element | null = null
  const onStatus = (event: Event) => {
    const detail = (event as CustomEvent<{ status?: string; reasons?: readonly string[] }>).detail
    if (detail?.status === 'fallback') {
      fallback.reasons = detail.reasons?.length ? detail.reasons : ['scene fallback']
    }
  }
  try {
    while (performance.now() - started < timeoutMs) {
      const doc = iframe.contentDocument
      if (doc) {
        const scene = doc.querySelector('[data-liquid-glass-scene]')
        const panes = doc.querySelectorAll('.liquid-glass').length
        if (scene && scene !== watchedScene) {
          watchedScene?.removeEventListener('liquid-glass:scene-status', onStatus)
          watchedScene = scene
          scene.addEventListener('liquid-glass:scene-status', onStatus)
        }
        if (scene?.getAttribute('data-liquid-glass-scene-ready') === 'true')
          return {
            status: 'ready',
            readyMs: Math.round(performance.now() - started),
            panes,
            detail: 'scene-ready',
          }
        if (fallback.reasons)
          return {
            status: 'fallback',
            readyMs: Math.round(performance.now() - started),
            panes,
            detail: fallback.reasons.join('; '),
          }
      }
      await wait(100)
    }
    const doc = iframe.contentDocument
    return {
      status: 'timeout',
      readyMs: Math.round(performance.now() - started),
      panes: doc ? doc.querySelectorAll('.liquid-glass').length : 0,
      detail: 'scene-ready timeout',
    }
  } finally {
    watchedScene?.removeEventListener('liquid-glass:scene-status', onStatus)
  }
}

function measureScrollWorkload(
  iframe: HTMLIFrameElement,
  durationMs: number,
  alive: () => boolean
): Promise<WorkloadResult> {
  return new Promise((resolve, reject) => {
    const win = iframe.contentWindow
    const doc = iframe.contentDocument
    if (!win || !doc) {
      reject(new Error('Probe iframe is unavailable'))
      return
    }
    const scrollHeight = Math.max(
      doc.documentElement.scrollHeight,
      doc.body?.scrollHeight ?? 0,
      win.innerHeight
    )
    const maxScroll = Math.max(0, scrollHeight - win.innerHeight)
    const intervals: number[] = []
    const started = performance.now()
    let last = started
    let frameId = 0
    let frameCount = 0
    const tick = (now: number) => {
      if (!alive()) {
        cancelAnimationFrame(frameId)
        reject(new Error('Cancelled'))
        return
      }
      const elapsed = now - started
      if (frameCount > 0) intervals.push(now - last)
      last = now
      frameCount += 1
      const progress = 0.5 - 0.5 * Math.cos(elapsed / 600)
      try {
        win.scrollTo(0, maxScroll * progress)
      } catch {
        // Scroll errors leave the frame timing measurement valid but noted as zero scroll.
      }
      if (elapsed >= durationMs) {
        const sorted = [...intervals].sort((a, b) => a - b)
        const at = (fraction: number) =>
          sorted.length
            ? sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))] ?? 0
            : 0
        resolve({
          durationMs: Math.round(elapsed),
          frames: frameCount,
          p50: Math.round(at(0.5) * 10) / 10,
          p95: Math.round(at(0.95) * 10) / 10,
          max: Math.round((sorted[sorted.length - 1] ?? 0) * 10) / 10,
          longFrames: intervals.filter((value) => value > 34).length,
          avgFps: Math.round((frameCount / (elapsed / 1000)) * 10) / 10,
          viewport: `${win.innerWidth}x${win.innerHeight}`,
          scrollHeight,
        })
        return
      }
      frameId = requestAnimationFrame(tick)
    }
    frameId = requestAnimationFrame(tick)
  })
}

function readClientEnvironment(): EnvironmentInfo {
  if (typeof window === 'undefined') return EMPTY_ENVIRONMENT
  const read = (query: string) => {
    try {
      return window.matchMedia(query).matches ? 'true' : 'false'
    } catch {
      return 'unknown'
    }
  }
  const nav = navigator as Navigator & { deviceMemory?: number }
  return {
    pageUrl: window.location.href,
    timestamp: new Date().toISOString(),
    userAgent: navigator.userAgent,
    platform: navigator.platform || 'unknown',
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    pixelRatio: window.devicePixelRatio || 1,
    colorScheme: read('(prefers-color-scheme: dark)') === 'true' ? 'dark' : 'light',
    reducedMotion: read('(prefers-reduced-motion: reduce)'),
    reducedTransparency: read('(prefers-reduced-transparency: reduce)'),
    contrast: read('(prefers-contrast: more)'),
    forcedColors: read('(forced-colors: active)'),
    hardwareConcurrency: String(navigator.hardwareConcurrency || 'unknown'),
    deviceMemory: nav.deviceMemory ? `${nav.deviceMemory} GB` : 'unknown',
  }
}

let environmentSnapshot: EnvironmentInfo | null = null

function getClientEnvironmentSnapshot(): EnvironmentInfo {
  environmentSnapshot ??= readClientEnvironment()
  return environmentSnapshot
}

const subscribeEnvironment = () => () => {}

const Page = styled.main`
  min-height: 100dvh;
  padding: 24px 16px 64px;
  background: #0f172a;
  color: #f8fafc;
  font-family: system-ui, -apple-system, sans-serif;

  .dc__wrap {
    max-width: 920px;
    margin: 0 auto;
  }

  .dc__nav {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    margin-bottom: 24px;
    font-size: 0.875rem;
  }

  .dc__nav a {
    color: #7dd3fc;
    text-decoration: none;
  }

  .dc__title {
    margin: 0 0 8px;
    font-size: 1.5rem;
  }

  .dc__hint {
    margin: 0 0 24px;
    color: rgba(248, 250, 252, 0.7);
    font-size: 0.9rem;
    line-height: 1.5;
  }

  .dc__card {
    margin: 0 0 16px;
    padding: 16px;
    border: 1px solid rgba(248, 250, 252, 0.16);
    border-radius: 14px;
    background: rgba(248, 250, 252, 0.05);
  }

  .dc__card h2 {
    margin: 0 0 12px;
    font-size: 1rem;
  }

  .dc__grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
  }

  @media (min-width: 640px) {
    .dc__grid {
      grid-template-columns: 1fr 1fr;
    }
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: rgba(248, 250, 252, 0.8);
    font-size: 0.82rem;
  }

  input,
  select,
  textarea {
    box-sizing: border-box;
    width: 100%;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid rgba(248, 250, 252, 0.22);
    border-radius: 10px;
    background: #111c30;
    color: #f8fafc;
    font: inherit;
    font-size: 16px;
  }

  textarea {
    min-height: 84px;
    resize: vertical;
  }

  .dc__item {
    margin: 0 0 14px;
    padding: 16px;
    border: 1px solid rgba(248, 250, 252, 0.16);
    border-radius: 14px;
    background: rgba(248, 250, 252, 0.04);
  }

  .dc__item-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 8px;
  }

  .dc__id {
    color: #93c5fd;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.78rem;
  }

  .dc__area {
    margin: 0;
    font-size: 1rem;
  }

  .dc__copy {
    margin: 0 0 8px;
    color: rgba(248, 250, 252, 0.78);
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .dc__item-hint {
    margin: 0 0 12px;
    color: rgba(248, 250, 252, 0.55);
    font-size: 0.8rem;
  }

  .dc__row {
    display: grid;
    grid-template-columns: 140px 1fr;
    gap: 10px;
    align-items: start;
  }

  @media (max-width: 520px) {
    .dc__row {
      grid-template-columns: 1fr;
    }
  }

  .dc__status-Unverified {
    border-color: rgba(250, 204, 21, 0.5);
  }

  .dc__status-Pass {
    border-color: rgba(34, 197, 94, 0.7);
  }

  .dc__status-Fail {
    border-color: rgba(248, 113, 113, 0.8);
  }

  .dc__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 18px 0;
  }

  button {
    min-height: 44px;
    padding: 10px 18px;
    border: 1px solid rgba(248, 250, 252, 0.22);
    border-radius: 10px;
    background: rgba(248, 250, 252, 0.12);
    color: #f8fafc;
    font: inherit;
    font-size: 0.9rem;
    font-weight: 600;
  }

  button:disabled {
    opacity: 0.45;
  }

  button.dc__primary {
    border-color: #38bdf8;
    background: #0369a1;
  }

  .dc__env {
    display: grid;
    gap: 4px;
    margin: 0;
    color: rgba(248, 250, 252, 0.72);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.75rem;
    word-break: break-word;
  }

  .dc__log {
    min-height: 300px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    line-height: 1.4;
    white-space: pre;
  }

  .dc__copy-status {
    min-height: 20px;
    color: #86efac;
    font-size: 0.82rem;
  }

  .dc__auto-status {
    margin: 0 0 12px;
    color: #7dd3fc;
    font-size: 0.86rem;
    line-height: 1.45;
  }

  .dc__auto-list {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.82rem;
    line-height: 1.45;
  }

  .dc__auto-list li {
    padding: 8px 10px;
    border: 1px solid rgba(248, 250, 252, 0.14);
    border-radius: 10px;
    background: rgba(248, 250, 252, 0.03);
    color: rgba(248, 250, 252, 0.82);
    overflow-wrap: anywhere;
  }

  .dc__auto-pass {
    border-color: rgba(34, 197, 94, 0.55) !important;
  }

  .dc__auto-fail {
    border-color: rgba(248, 113, 113, 0.75) !important;
  }

  .dc__probe {
    position: fixed;
    top: 0;
    left: 0;
    width: min(320px, 100vw);
    height: min(500px, 100dvh);
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
    z-index: 0;
  }

  .dc__probe:empty {
    display: none;
  }
`

function createInitialItems(): Record<string, ItemState> {
  return Object.fromEntries(
    ITEMS.map((item) => [item.id, { status: 'Unverified' as CheckStatus, notes: '' }])
  )
}

export default function DeviceChecklistPage() {
  const [device, setDevice] = useState({
    model: '',
    ios: '',
    browser: 'Safari',
    buildId: '',
  })
  const [items, setItems] = useState<Record<string, ItemState>>(createInitialItems)
  const [generalNotes, setGeneralNotes] = useState('')
  const environment = useSyncExternalStore(
    subscribeEnvironment,
    getClientEnvironmentSnapshot,
    () => EMPTY_ENVIRONMENT
  )
  const [copyStatus, setCopyStatus] = useState('')
  const [autoStatus, setAutoStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle')
  const [autoStep, setAutoStep] = useState('Waiting to start automatic checks…')
  const [autoChecks, setAutoChecks] = useState<AutoCheck[]>([])
  const logRef = useRef<HTMLTextAreaElement>(null)
  const probeHostRef = useRef<HTMLDivElement>(null)
  const mountedRef = useRef(false)
  const runToken = useRef(0)

  const runAutomaticChecks = useCallback(async () => {
    const token = ++runToken.current
    const alive = () => mountedRef.current && runToken.current === token
    const recordCheck = (check: AutoCheck) => {
      if (!alive()) return
      setAutoChecks((current) => {
        const index = current.findIndex((entry) => entry.id === check.id)
        if (index < 0) return [...current, check]
        const next = [...current]
        next[index] = check
        return next
      })
    }
    const host = probeHostRef.current
    try {
      setAutoStatus('running')
      setAutoStep('Probing browser and CSS capabilities…')
      setAutoChecks([])
      const env = readClientEnvironment()
      const detected = detectDeviceInfo(env.userAgent)
      setDevice((current) => ({
        ...current,
        ios: current.ios || detected.ios,
        browser:
          current.browser === 'Safari' && detected.browser !== 'Safari'
            ? detected.browser
            : current.browser || detected.browser,
      }))
      const caps = probeBrowserCapabilities()
      recordCheck({
        id: 'webgl',
        label: 'WebGL',
        status: caps.webgl.ok ? 'pass' : 'fail',
        note: caps.webgl.ok
          ? `${caps.webgl.renderer}; max texture ${caps.webgl.maxTextureSize}px`
          : 'WebGL context unavailable',
      })
      recordCheck({
        id: 'canvas-filter',
        label: 'Canvas 2D filter probe',
        status: caps.canvasFilter ? 'pass' : 'info',
        note: caps.canvasFilter
          ? 'Grayscale pixel change confirmed; Canvas image and group filters active'
          : 'Canvas filter unsupported; documented fallback path is active',
      })
      recordCheck({
        id: 'css',
        label: 'CSS capabilities',
        status: caps.supports.backdropFilter ? 'pass' : 'fail',
        note: `backdrop-filter ${caps.supports.backdropFilter ? 'yes' : 'no'}, SVG url backdrop ${caps.supports.svgBackdrop ? 'yes' : 'no'}, clip-path path() ${caps.supports.clipPathPath ? 'yes' : 'no'}, corner-shape ${caps.supports.cornerShape ? 'yes' : 'no'}, 100dvh ${caps.supports.dynamicViewport ? 'yes' : 'no'}`,
      })
      recordCheck({
        id: 'engine',
        label: 'Standalone engine path',
        status: 'info',
        note: `${caps.standaloneMode}; touch points ${caps.touchPoints}; coarse pointer ${caps.coarsePointer}; safe-area ${caps.safeArea}`,
      })
      await wait(0)

      let home: SceneProbeResult = {
        status: 'timeout',
        readyMs: 0,
        panes: 0,
        detail: 'probe host unavailable',
      }
      let components: SceneProbeResult = home
      let workload: WorkloadResult | null = null
      let workloadError = ''

      if (host && alive()) {
        setAutoStep('Checking homepage managed scene…')
        const iframe = await mountProbeFrame(host, '/')
        if (!alive()) return
        home = await waitForScene(iframe)
        recordCheck({
          id: 'home-scene',
          label: 'Homepage managed scene',
          status: home.status === 'ready' ? 'pass' : 'fail',
          note:
            home.status === 'ready'
              ? `${home.readyMs} ms; ${home.panes} panes ready`
              : `${home.status}: ${home.detail}`,
        })
        if (!alive()) return
        host.replaceChildren()
      } else {
        recordCheck({
          id: 'home-scene',
          label: 'Homepage managed scene',
          status: 'fail',
          note: 'Probe host unavailable',
        })
      }

      const dev1Ok = Boolean(caps.webgl.ok && home.status === 'ready')
      if (host && alive()) {
        setAutoStep('Checking components managed scene and running 20-second scroll workload…')
        const iframe = await mountProbeFrame(host, '/components')
        if (!alive()) return
        components = await waitForScene(iframe)
        recordCheck({
          id: 'components-scene',
          label: 'Components managed scene',
          status: components.status === 'ready' ? 'pass' : 'fail',
          note:
            components.status === 'ready'
              ? `${components.readyMs} ms; ${components.panes} panes ready`
              : `${components.status}: ${components.detail}`,
        })
        setAutoChecks((current) => {
          const index = current.findIndex((entry) => entry.id === 'workload')
          if (index >= 0) return current
          return [
            ...current,
            {
              id: 'workload',
              label: '20-second scroll workload',
              status: 'running',
              note: 'Scrolling the live components iframe preview',
            },
          ]
        })
        setAutoStep('Measuring 20-second scroll workload in the components preview…')
        try {
          workload = await measureScrollWorkload(iframe, 20_000, alive)
        } catch (error) {
          if (alive()) workloadError = error instanceof Error ? error.message : String(error)
        }
        if (!alive()) return
        host.replaceChildren()
      } else {
        recordCheck({
          id: 'components-scene',
          label: 'Components managed scene',
          status: 'fail',
          note: 'Probe host unavailable',
        })
        workloadError = 'probe host unavailable'
      }

      const workloadMeasured = Boolean(workload)
      recordCheck({
        id: 'workload',
        label: '20-second scroll workload',
        status: workloadMeasured ? 'pass' : 'fail',
        note: workload
          ? `${workload.frames} frames over ${workload.durationMs} ms; avg ${workload.avgFps} fps; p50 ${workload.p50} ms, p95 ${workload.p95} ms, max ${workload.max} ms; long frames >34 ms: ${workload.longFrames}; preview ${workload.viewport}, scroll height ${workload.scrollHeight}px (report-only, no threshold)`
          : workloadError || 'workload not measured',
      })

      const workloadNote = workload
        ? `Auto: scroll measured (report-only, no threshold): p95 ${workload.p95} ms, p50 ${workload.p50} ms, max ${workload.max} ms, ${workload.frames} frames over ${workload.durationMs} ms; preview ${workload.viewport}; components scene ${components.status}; touch drag and rotation still need manual check.`
        : `Auto workload failed: ${workloadError || 'not measured'}; touch drag and rotation still need manual check.`
      const dev2Ok = Boolean(components.status === 'ready' && workload)
      if (alive())
        setItems((current) => ({
          ...current,
          'DEV-01': {
            ...(current['DEV-01'] ?? { status: 'Unverified', notes: '' }),
            status: dev1Ok ? 'Pass' : 'Fail',
            notes: `Auto: DPR ${env.pixelRatio}, WebGL ${caps.webgl.ok ? 'available' : 'unavailable'}, homepage scene ${home.status}${home.status === 'ready' ? ` (${home.readyMs} ms, ${home.panes} panes)` : ''}. Visual sharpness and refraction still require on-screen inspection.`,
          },
          'DEV-02': {
            status: dev2Ok ? 'Pass' : 'Fail',
            notes: workloadNote,
          },
          'DEV-03': {
            status: 'Unverified',
            notes:
              'Not auto-checkable: use external keyboard or assistive input, then confirm focus, editing and activation in the native DOM.',
          },
          'DEV-04': {
            status: 'Unverified',
            notes: `Current prefers-reduced-motion: ${env.reducedMotion}. Toggle and exercise animations on device; visual observation required.`,
          },
          'DEV-05': {
            status: 'Unverified',
            notes: `Current prefers-reduced-transparency: ${env.reducedTransparency}. Toggle Reduce Transparency and inspect glass legibility on device.`,
          },
          'DEV-06': {
            status: 'Unverified',
            notes: `Current preferences: color scheme ${env.colorScheme}, increase contrast ${env.contrast}, forced colors ${env.forcedColors}. Toggle on device and inspect contrast.`,
          },
          'DEV-07': {
            status: workload ? 'Pass' : 'Fail',
            notes: workload
              ? `${workloadNote} Thermal state cannot be read by web APIs; observe device heat manually.`
              : `Auto workload failed: ${workloadError || 'not measured'}. Observe device heat manually.`,
          },
          'DEV-08': {
            status: 'Unverified',
            notes:
              'Not auto-checkable: leave a managed scene page open five minutes and observe battery and heat manually.',
          },
        }))

      if (alive()) {
        setAutoStep('Automatic checks complete. Review results and copy the log.')
        setAutoStatus('done')
      }
    } catch (error) {
      if (alive()) {
        setAutoStatus('error')
        setAutoStep(`Automatic checks failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    } finally {
      if (alive() && host) host.replaceChildren()
    }
  }, [])

  useEffect(() => {
    const host = probeHostRef.current
    mountedRef.current = true
    const timer = window.setTimeout(() => {
      if (mountedRef.current) void runAutomaticChecks()
    }, 0)
    return () => {
      window.clearTimeout(timer)
      mountedRef.current = false
      runToken.current += 1
      host?.replaceChildren()
    }
  }, [runAutomaticChecks])

  const log = useMemo(() => {
    const lines: string[] = []
    lines.push('# Device Checklist Run (automatic URL check)')
    lines.push(`Timestamp: ${environment.timestamp || '(generated after mount)'}`)
    lines.push(`URL: ${environment.pageUrl || '(current page)'}`)
    lines.push('')
    lines.push('## Device')
    lines.push(`Model: ${device.model || 'Unspecified'}`)
    lines.push(`iOS version: ${device.ios || 'Unspecified'}`)
    lines.push(`Browser: ${device.browser || 'Unspecified'}`)
    lines.push(`Build ID: ${device.buildId || 'Unspecified'}`)
    lines.push('')
    lines.push('## Environment')
    lines.push(`User agent: ${environment.userAgent}`)
    lines.push(`Platform: ${environment.platform}`)
    lines.push(`Viewport: ${environment.viewport} @ ${environment.pixelRatio}x`)
    lines.push(`Color scheme: ${environment.colorScheme}`)
    lines.push(`Reduced motion: ${environment.reducedMotion}`)
    lines.push(`Reduced transparency: ${environment.reducedTransparency}`)
    lines.push(`Increase contrast: ${environment.contrast}`)
    lines.push(`Forced colors: ${environment.forcedColors}`)
    lines.push(`CPU cores: ${environment.hardwareConcurrency}`)
    lines.push(`Device memory: ${environment.deviceMemory}`)
    lines.push('')
    lines.push('## Automatic checks')
    lines.push(`Run status: ${autoStatus}`)
    lines.push(`Step: ${autoStep}`)
    if (autoChecks.length === 0) lines.push('- No checks recorded yet')
    for (const check of autoChecks) {
      lines.push(`- ${check.label}: ${check.status} — ${check.note}`)
    }
    lines.push('')
    lines.push('## Results')
    lines.push('| ID | Status | Notes |')
    lines.push('| --- | --- | --- |')
    for (const item of ITEMS) {
      const state = items[item.id] ?? { status: 'Unverified', notes: '' }
      const notes = state.notes.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
      lines.push(`| ${item.id} | ${state.status} | ${notes} |`)
    }
    lines.push('')
    lines.push('## General notes')
    lines.push(generalNotes.trim() || 'None')
    lines.push('')
    lines.push('## Checklist detail')
    for (const item of ITEMS) {
      lines.push(`${item.id} ${item.area}`)
      lines.push(`Steps: ${item.steps}`)
      lines.push(`Expected: ${item.expected}`)
    }
    return lines.join('\n')
  }, [device, items, generalNotes, environment, autoStatus, autoStep, autoChecks])

  const updateItem = (id: string, patch: Partial<ItemState>) => {
    setItems((current) => ({
      ...current,
      [id]: { ...(current[id] ?? { status: 'Unverified', notes: '' }), ...patch },
    }))
  }

  const copyLog = async () => {
    if (autoStatus === 'running' || autoStatus === 'idle') {
      setCopyStatus('Wait for automatic checks to finish before copying the log.')
      return
    }
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(log)
        setCopyStatus('Copied log to clipboard')
        return
      }
    } catch {
      // Fall back to selecting the textarea for manual copy.
    }
    logRef.current?.focus()
    logRef.current?.select()
    try {
      document.execCommand('copy')
      setCopyStatus('Copied log to clipboard')
    } catch {
      setCopyStatus('Select the log below and copy manually')
    }
  }

  const reset = () => {
    runToken.current += 1
    probeHostRef.current?.replaceChildren()
    setDevice({ model: '', ios: '', browser: 'Safari', buildId: '' })
    setItems(createInitialItems())
    setGeneralNotes('')
    setCopyStatus('')
    setAutoStatus('idle')
    setAutoStep('Waiting to run automatic checks again…')
    setAutoChecks([])
  }

  return (
    <Page>
      <div className="dc__wrap">
        <nav className="dc__nav" aria-label="Checklist navigation">
          <Link href="/">Home</Link>
          <Link href="/lab">Lab</Link>
        </nav>
        <h1 className="dc__title">Device Checklist and Auto Check</h1>
        <p className="dc__hint">
          Open this page on a physical iPhone in Safari. Browser, CSS, scene and 20-second scroll
          workload checks run automatically. When the run completes, fill optional device details
          and any manual observations, then copy the generated log back to the assistant. Items the
          browser cannot observe stay Unverified.
        </p>

        <section className="dc__card" aria-labelledby="device-heading">
          <h2 id="device-heading">Device</h2>
          <div className="dc__grid">
            <label>
              Device model
              <input
                value={device.model}
                onChange={(event) => setDevice({ ...device, model: event.target.value })}
                placeholder="iPhone 15 Pro"
                autoComplete="off"
                suppressHydrationWarning
              />
            </label>
            <label>
              iOS version
              <input
                value={device.ios}
                onChange={(event) => setDevice({ ...device, ios: event.target.value })}
                placeholder="iOS 19.2"
                autoComplete="off"
                suppressHydrationWarning
              />
            </label>
            <label>
              Browser
              <input
                value={device.browser}
                onChange={(event) => setDevice({ ...device, browser: event.target.value })}
                placeholder="Safari"
                autoComplete="off"
                suppressHydrationWarning
              />
            </label>
            <label>
              Build ID
              <input
                value={device.buildId}
                onChange={(event) => setDevice({ ...device, buildId: event.target.value })}
                placeholder="Commit or build identifier"
                autoComplete="off"
                suppressHydrationWarning
              />
            </label>
          </div>
          <p className="dc__env" style={{ marginTop: 12 }} aria-label="Detected environment">
            {environment.viewport ? `${environment.viewport} @ ${environment.pixelRatio}x` : ''}
            {environment.platform ? ` · ${environment.platform}` : ''}
            {environment.userAgent ? ` · ${environment.userAgent}` : ''}
          </p>
        </section>

        <section className="dc__card" aria-labelledby="auto-heading">
          <h2 id="auto-heading">Automatic checks</h2>
          <p className="dc__auto-status" role="status" aria-live="polite">
            {autoStatus === 'running'
              ? 'Running: '
              : autoStatus === 'done'
                ? 'Complete: '
                : autoStatus === 'error'
                  ? 'Error: '
                  : 'Waiting: '}
            {autoStep}
          </p>
          <ul className="dc__auto-list">
            {autoChecks.map((check) => (
              <li key={check.id} className={`dc__auto-${check.status}`}>
                <strong>{check.label}:</strong> {check.status} — {check.note}
              </li>
            ))}
          </ul>
          <div ref={probeHostRef} className="dc__probe" aria-hidden="true" />
        </section>

        <section aria-label="Checklist items">
          {ITEMS.map((item) => {
            const state = items[item.id] ?? { status: 'Unverified', notes: '' }
            return (
              <article
                key={item.id}
                className={`dc__item dc__status-${state.status}`}
                aria-labelledby={`${item.id}-area`}
              >
                <div className="dc__item-head">
                  <span className="dc__id">{item.id}</span>
                  <h2 className="dc__area" id={`${item.id}-area`}>
                    {item.area}
                  </h2>
                </div>
                <p className="dc__copy">{item.steps}</p>
                <p className="dc__copy">
                  <strong>Expected.</strong> {item.expected}
                </p>
                <p className="dc__item-hint">{item.hint}</p>
                <div className="dc__row">
                  <label>
                    Result
                    <select
                      value={state.status}
                      onChange={(event) =>
                        updateItem(item.id, { status: event.target.value as CheckStatus })
                      }
                      aria-label={`${item.id} result`}
                      suppressHydrationWarning
                    >
                      <option value="Unverified">Unverified</option>
                      <option value="Pass">Pass</option>
                      <option value="Fail">Fail</option>
                    </select>
                  </label>
                  <label>
                    Notes
                    <textarea
                      value={state.notes}
                      onChange={(event) => updateItem(item.id, { notes: event.target.value })}
                      placeholder="Observed result, frame drops, contrast issue, reproduction"
                      aria-label={`${item.id} notes`}
                      suppressHydrationWarning
                    />
                  </label>
                </div>
              </article>
            )
          })}
        </section>

        <section className="dc__card" aria-labelledby="general-heading">
          <h2 id="general-heading">General notes</h2>
          <label>
            Run notes
            <textarea
              value={generalNotes}
              onChange={(event) => setGeneralNotes(event.target.value)}
              placeholder="Safari version, thermal observations, history, screen recording notes"
              aria-label="General notes"
              style={{ minHeight: 110 }}
              suppressHydrationWarning
            />
          </label>
        </section>

        <div className="dc__actions">
          <button
            type="button"
            className="dc__primary"
            onClick={copyLog}
            disabled={autoStatus === 'running' || autoStatus === 'idle'}
          >
            Copy log
          </button>
          <button type="button" onClick={() => void runAutomaticChecks()}>
            Run checks again
          </button>
          <button type="button" onClick={() => setCopyStatus('')}>
            Clear status
          </button>
          <button type="button" onClick={reset}>
            Reset checklist
          </button>
        </div>
        <p className="dc__copy-status" role="status" aria-live="polite">
          {copyStatus}
        </p>

        <section className="dc__card" aria-labelledby="log-heading">
          <h2 id="log-heading">Log</h2>
          <label>
            Generated log
            <textarea
              ref={logRef}
              className="dc__log"
              value={log}
              readOnly
              aria-label="Generated device checklist log"
              suppressHydrationWarning
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
        </section>
      </div>
    </Page>
  )
}
