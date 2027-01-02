import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react'
import type { LiquidGlassSceneProps, LiquidGlassSceneStatus } from '../LiquidGlassScene'
import {
  canExpandElasticScene,
  externalSiblingsAvoidRegion,
  glassSamplingRegion,
  glassSamplingRegions,
  getOverscroll,
  hasFlatElasticBackground,
  isPendingAssets,
  PENDING_FRAME_MS,
  type ElasticGeometry,
  type Overscroll,
  type SamplingPane,
} from './continuity'
import {
  getGlassOnlyClip,
  glassOnlyClipPath,
  type GlassOnlyClip,
  type GlassOnlyPane,
} from './glass-only-clip'
import { accelerateScene } from './accelerated-scene'
import { createSceneRuntimeLoader, type SceneRuntime } from './scene-runtime-loader'
import {
  FAILED_3D_RUNTIME_ISSUE,
  PENDING_3D_RUNTIME_ISSUE,
  type Scene3DHost,
} from './scene-3d-host'
import { createFrameCadence } from './frame-cadence'
import { patchFastClipScene, patchFastPaneScene } from './fast-pane'
import { samplingBoundaryChanged, validSamplingRegion } from './sampling-boundary'
import { isSupportedIndividualTranslate } from './translate'
import { createAnimationMeasurements, hasRelevantAnimations } from './animation-relevance'
import { createPerformanceDiagnostics } from './performance-diagnostics'
import {
  enclosingRegion,
  hasPlayingSceneMedia,
  projectScrollCapture,
  readScrollGeometry,
  readStationaryAnimationEpoch,
  readScrollStyleEpoch,
  scrollCaptureMargin,
  scrollCaptureRegions,
  shiftedCaptureRegions,
  viewportRect,
  type ScrollCapture,
} from './scroll-reuse'
import type {
  CompiledScene,
  GlassOptions,
  SceneCacheCounters,
  SceneCompiler,
  SceneFrame,
  SceneItem,
  SceneRect,
  SceneRenderer,
} from './types'

interface Options {
  root: RefObject<HTMLDivElement>
  content: RefObject<HTMLDivElement>
  canvas: RefObject<HTMLCanvasElement>
  glasses: MutableRefObject<Map<HTMLElement, GlassOptions>>
  invalidate: MutableRefObject<() => void>
  repaint: MutableRefObject<() => void>
  refresh?: MutableRefObject<(element: HTMLElement) => boolean>
  background: string | undefined
  minPixelRatio?: number | undefined
  maxPixelRatio: number
  maxCanvasPixels: number
  presentation: 'scene' | 'glass-only'
  allowViewportClip: boolean
  canvasContainer: HTMLElement | null
  foreground: NonNullable<LiquidGlassSceneProps['foreground']>
  onStatusChange: ((state: LiquidGlassSceneStatus) => void) | undefined
}

type GlassOnlyGeometry =
  | {
      status: 'ready'
      panes: GlassOnlyPane[]
      visiblePanes: Array<{ element: HTMLElement; rect: SceneRect }>
      host: SceneRect
    }
  | { status: 'fallback'; reason: string }

function sceneUsesViewportSpace(items: readonly SceneItem[]): boolean {
  for (const item of items) {
    if (item.space === 'viewport') return true
    if (item.clip?.space === 'viewport') return true
    if (item.clips?.some((clip) => clip.space === 'viewport')) return true
    if ('items' in item && Array.isArray(item.items) && sceneUsesViewportSpace(item.items)) {
      return true
    }
  }
  return false
}

function containedFrameBounds(host: HTMLElement, bounds: SceneRect): SceneRect | null {
  const style = getComputedStyle(host)
  const left = Number.parseFloat(style.borderLeftWidth) || 0
  const top = Number.parseFloat(style.borderTopWidth) || 0
  const right = Number.parseFloat(style.borderRightWidth) || 0
  const bottom = Number.parseFloat(style.borderBottomWidth) || 0
  const width = bounds.width - left - right
  const height = bounds.height - top - bottom
  if (!(width > 0) || !(height > 0)) return null
  return { x: bounds.x + left, y: bounds.y + top, width, height }
}

function measureGlassOnlyGeometry(
  host: HTMLElement,
  glasses: ReadonlyMap<HTMLElement, GlassOptions>,
  readRect: typeof viewportRect
): GlassOnlyGeometry {
  const panes: GlassOnlyPane[] = []
  const visiblePanes: Array<{ element: HTMLElement; rect: SceneRect }> = []
  for (const [element, options] of glasses) {
    if (!element.isConnected) continue
    if (!host.contains(element)) {
      return { status: 'fallback', reason: 'Glass-only panes must be inside their scene.' }
    }
    let visible = true
    for (let ancestor: HTMLElement | null = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor)
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.visibility === 'collapse' ||
        (style.opacity !== '' && Number.parseFloat(style.opacity) <= 0)
      ) {
        visible = false
        break
      }
      if (style.transform && style.transform !== 'none') {
        const matrix = new DOMMatrixReadOnly(style.transform)
        if (
          !matrix.is2D ||
          matrix.a <= 0 ||
          matrix.d <= 0 ||
          Math.abs(matrix.b) > 0.00001 ||
          Math.abs(matrix.c) > 0.00001 ||
          ((!options.studio || options.legacyRadius) &&
            (Math.abs(matrix.a - 1) > 0.00001 || Math.abs(matrix.d - 1) > 0.00001))
        ) {
          return {
            status: 'fallback',
            reason: 'Glass-only panes require supported axis-aligned transforms.',
          }
        }
      }
      if (
        !isSupportedIndividualTranslate(style.translate) ||
        (style.rotate && style.rotate !== 'none') ||
        (style.scale && style.scale !== 'none')
      ) {
        return {
          status: 'fallback',
          reason: 'Glass-only panes require supported axis-aligned transforms.',
        }
      }
      if (ancestor === host) break
    }
    if (!visible) continue
    const rect = readRect(element)
    const half = Math.min(rect.width, rect.height) / 2
    const pane = {
      rect,
      radius: options.studio
        ? options.legacyRadius
          ? Math.max(0, Math.min(half, options.radius))
          : (half * options.studio.shapeRadius) / 100
        : Math.max(0, Math.min(half, options.radius)),
      roundness: options.studio?.shapeRoundness ?? 2,
      shadowFactor: options.studio?.shadowFactor ?? 0,
    }
    panes.push(pane)
    if (rect.width > 0 && rect.height > 0) visiblePanes.push({ element, rect })
  }
  return { status: 'ready', panes, visiblePanes, host: readRect(host) }
}

function measureGlassOnlyClip(
  geometry: GlassOnlyGeometry,
  viewport: { width: number; height: number },
  overscroll?: Overscroll,
  allowViewportClip = false
): GlassOnlyClip {
  if (geometry.status === 'fallback') return { status: 'fallback', reason: geometry.reason }
  const { panes, host: hostRect } = geometry
  if (!overscroll || !(overscroll.left || overscroll.right || overscroll.top || overscroll.bottom))
    return getGlassOnlyClip(panes, viewport, hostRect, allowViewportClip)

  // Only extend by the measured elastic excursion; pane positions and the
  // renderer's scroll coordinates stay in their real viewport positions.
  const { left, right, top, bottom } = overscroll
  if (!panes.length) return getGlassOnlyClip(panes, viewport, hostRect)
  const expandedHost = {
    x: hostRect.x,
    y: hostRect.y,
    width: hostRect.width + left + right,
    height: hostRect.height + top + bottom,
  }
  // A fixed pane can be partially outside the physical viewport while Safari
  // bounces. Only enlarge validation for the already-invisible portion.
  const invisibleLeft = Math.max(0, ...panes.map((pane) => -pane.rect.x))
  const invisibleRight = Math.max(
    0,
    ...panes.map((pane) => pane.rect.x + pane.rect.width - viewport.width)
  )
  const invisibleTop = Math.max(0, ...panes.map((pane) => -pane.rect.y))
  const invisibleBottom = Math.max(
    0,
    ...panes.map((pane) => pane.rect.y + pane.rect.height - viewport.height)
  )
  expandedHost.width += invisibleLeft + invisibleRight
  expandedHost.height += invisibleTop + invisibleBottom
  const shifted = panes.map((pane) => ({
    ...pane,
    rect: {
      ...pane.rect,
      x: pane.rect.x + left + invisibleLeft,
      y: pane.rect.y + top + invisibleTop,
    },
  }))
  const validated = getGlassOnlyClip(
    shifted,
    {
      width: viewport.width + left + right + invisibleLeft + invisibleRight,
      height: viewport.height + top + bottom + invisibleTop + invisibleBottom,
    },
    expandedHost
  )
  if (validated.status !== 'ready') return validated
  return { status: 'ready', clipPath: glassOnlyClipPath(panes, viewport) }
}

export function useScene(options: Options): void {
  const {
    root,
    content,
    canvas,
    glasses,
    invalidate,
    repaint,
    refresh,
    background,
    minPixelRatio = 1,
    maxPixelRatio,
    maxCanvasPixels,
    presentation,
    allowViewportClip,
    canvasContainer,
    foreground,
  } = options
  const callback = useRef(options.onStatusChange)
  useEffect(() => {
    callback.current = options.onStatusChange
  }, [options.onStatusChange])

  useEffect(() => {
    const host = root.current
    const source = content.current
    const output = canvas.current
    if (!host || !source || !output) return
    const diagnostics = createPerformanceDiagnostics()
    const cadence = createFrameCadence()
    let disposed = false
    let dirty = true
    let needsRepaint = false
    let frameRequest: number | undefined
    let compiled: CompiledScene | undefined
    let scrollCapture: ScrollCapture | undefined
    let deferredCapture: 'changed' | 'settling' | undefined
    let blockedCapture: SceneFrame | undefined
    let capturedEffects: string | null = null
    let deniedCertificate: { styles: string | null } | undefined
    let samplingWasUnavailable = false
    let previous: SceneFrame | undefined
    let previousTime = 0
    let bounds: SceneRect | undefined
    let hostFixed = false
    let generation = 0
    let lastCompileAt = 0
    let formValues = new Map<HTMLInputElement | HTMLTextAreaElement, string>()
    let statusKey = ''
    let redirected = false
    let wasAnimating = false
    let lost = false
    let scrollingUntil = 0
    let pointerActive = false
    let appliedGlassClip = ''
    let hasCompleteFrame = false
    let elasticBaseline: ElasticGeometry | undefined
    let pendingSince: number | undefined
    let pendingTimer: ReturnType<typeof setTimeout> | undefined
    let protectedDocumentContent = false
    let canvasContained = false
    const runtimeLoader = createSceneRuntimeLoader()
    let requesting3D = false
    const host3D: Scene3DHost = {
      current: runtimeLoader.current3D(),
      failureReason: null,
      request: () => {
        if (disposed || host3D.current || requesting3D) return
        requesting3D = true
        host3D.failureReason = null
        diagnostics?.runtime3D('request')
        runtimeLoader.load3D().then(
          (loaded) => {
            requesting3D = false
            if (disposed) return
            diagnostics?.runtime3D('ready')
            host3D.current = loaded
            markDirty()
          },
          () => {
            requesting3D = false
            if (disposed) return
            diagnostics?.runtime3D('failed')
            host3D.failureReason = FAILED_3D_RUNTIME_ISSUE
            fallback([FAILED_3D_RUNTIME_ISSUE])
          }
        )
      },
    }
    let runtime: SceneRuntime | null = null
    let renderer: SceneRenderer | null = null
    let compiler: SceneCompiler | null = null
    let viewportCompiler: SceneCompiler | null = null
    const setContainedCanvas = (contained: boolean, bounds?: SceneRect) => {
      if (!contained) {
        if (!canvasContained) return
        canvasContained = false
        output.style.removeProperty('position')
        output.style.removeProperty('inset')
        output.style.removeProperty('top')
        output.style.removeProperty('left')
        output.style.removeProperty('width')
        output.style.removeProperty('height')
        output.style.removeProperty('display')
        return
      }
      if (!bounds) return
      const width = `${bounds.width}px`
      const height = `${bounds.height}px`
      if (canvasContained && output.style.width === width && output.style.height === height) return
      canvasContained = true
      output.style.position = 'absolute'
      output.style.inset = '0px'
      output.style.top = '0px'
      output.style.left = '0px'
      // Chromium keeps the old fixed containing block for a transition from
      // fixed to absolute until a layout pass; size the canvas after that pass.
      void output.offsetWidth
      output.style.width = width
      output.style.height = height
      output.style.display = 'block'
      output.style.removeProperty('clip-path')
    }
    const maxPixels =
      Number.isFinite(maxCanvasPixels) && maxCanvasPixels >= 1
        ? Math.min(maxCanvasPixels, 4096 * 4096)
        : 2_000_000
    const maxRatio = Number.isFinite(maxPixelRatio) && maxPixelRatio > 0 ? maxPixelRatio : 2
    const minRatio =
      Number.isFinite(minPixelRatio) && minPixelRatio > 0 ? Math.min(minPixelRatio, maxRatio) : 1
    const resolvePixelRatio = (width: number, height: number) =>
      Math.min(
        Math.max(window.devicePixelRatio || 1, minRatio),
        maxRatio,
        Math.sqrt(maxPixels / Math.max(1, width * height)),
        4096 / Math.max(1, width),
        4096 / Math.max(1, height)
      )
    const ancestorMotionCounts = new Map<Element, number>()
    const attached = foreground === 'attached' && presentation === 'glass-only' && !canvasContainer
    const nativeForegroundRoot =
      foreground === 'native' && presentation === 'glass-only' ? canvasContainer : null
    // WebGL2 can upload just the visible part of a live canvas. Choose the
    // context on our own output without acquiring one on application canvases.
    const preferWebGL2 =
      presentation === 'glass-only' &&
      !!source.querySelector('canvas:not([data-liquid-glass-scene-canvas])')
    const makeRenderer = () => {
      if (!runtime) return null
      const get3D = () => host3D.current
      if (attached)
        return runtime.createSceneRenderer(output, preferWebGL2, 'panes', undefined, get3D)
      const gl = runtime.createSceneRenderer(output, preferWebGL2, undefined, undefined, get3D)
      // A page can mount its first live canvas after the WebGL context is fixed.
      if (!gl || !nativeForegroundRoot) return gl
      return accelerateScene(output, gl, () => {
        needsRepaint = true
        start()
      })
    }
    const markDirty = () => {
      dirty = true
      deniedCertificate = undefined
      start()
    }
    const isNativeForeground = (element: Element): boolean => {
      if (!nativeForegroundRoot || !nativeForegroundRoot.contains(element)) return false
      const marker = element.closest('[data-liquid-glass-foreground]')
      return !!(
        marker &&
        marker !== nativeForegroundRoot &&
        nativeForegroundRoot.contains(marker) &&
        ![...glasses.current.keys()].some((pane) => marker === pane || marker.contains(pane))
      )
    }
    const paneResize = presentation === 'glass-only' ? new ResizeObserver(markDirty) : undefined
    const observedPanes = new Set<HTMLElement>()
    const syncPaneObservers = () => {
      if (!paneResize) return
      for (const element of observedPanes) {
        if (glasses.current.has(element)) continue
        paneResize.unobserve(element)
        observedPanes.delete(element)
      }
      for (const element of glasses.current.keys()) {
        if (observedPanes.has(element)) continue
        observedPanes.add(element)
        paneResize.observe(element)
      }
    }
    invalidate.current = markDirty
    repaint.current = () => {
      needsRepaint = true
      start()
    }
    refresh?.current &&
      (refresh.current = (element: HTMLElement) => {
        if (!compiled || compiled.issues.length || !renderer) return false
        if (presentation !== 'scene') return false
        const options = glasses.current.get(element)
        if (!options || !element.hasAttribute('data-liquid-glass-fast-pane')) return false
        const frame = {
          scrollX: window.scrollX,
          scrollY: window.scrollY,
          pixelRatio: window.devicePixelRatio || 1,
        }
        let updated = patchFastPaneScene(compiled, element, options, frame)
        if (!updated) return false
        const clipElements = Array.from(
          host.querySelectorAll<HTMLElement>('[data-liquid-glass-fast-clip]')
        )
        if (clipElements.length) {
          const clipped = patchFastClipScene(updated, clipElements, frame)
          if (clipped) updated = clipped
        }
        compiled = updated
        renderer.setScene(updated.scene)
        needsRepaint = true
        start()
        return true
      })

    const report = (state: LiquidGlassSceneStatus) => {
      let showLayeredOutput =
        state.status === 'ready' &&
        foreground === 'layered' &&
        presentation === 'scene' &&
        !canvasContainer &&
        glasses.current.size > 0
      if (showLayeredOutput) {
        for (const pane of glasses.current.values()) {
          if (!pane.nativeLayer) {
            showLayeredOutput = false
            break
          }
        }
      }
      if (host.hasAttribute('data-liquid-glass-layered-visible') !== showLayeredOutput)
        host.toggleAttribute('data-liquid-glass-layered-visible', showLayeredOutput)
      const key = 'reasons' in state && state.reasons ? JSON.stringify(state) : state.status
      if (key === statusKey) return
      statusKey = key
      diagnostics?.status(state)
      host.toggleAttribute('data-liquid-glass-scene-ready', state.status === 'ready')
      if (state.status === 'ready') host.setAttribute('data-liquid-glass-scene-ready', 'true')
      if (state.status === 'pending') host.setAttribute('data-liquid-glass-scene-pending', 'true')
      else host.removeAttribute('data-liquid-glass-scene-pending')
      if (canvasContainer) {
        output.style.opacity = state.status === 'fallback' ? '0' : '1'
        if (renderer?.surface) renderer.surface.style.opacity = output.style.opacity
      }
      host.dispatchEvent(new CustomEvent('liquid-glass:scene-status', { detail: state }))
      callback.current?.(state)
    }
    const clearPending = () => {
      pendingSince = undefined
      if (pendingTimer !== undefined) clearTimeout(pendingTimer)
      pendingTimer = undefined
    }
    const fallback = (reasons: readonly string[], preserveElasticBaseline = false) => {
      diagnostics?.fallback()
      scrollCapture = undefined
      clearPending()
      if (!preserveElasticBaseline) {
        hasCompleteFrame = false
        elasticBaseline = undefined
      }
      report({ status: 'fallback', reasons })
    }
    const cancel = () => {
      if (frameRequest !== undefined) cancelAnimationFrame(frameRequest)
      frameRequest = undefined
    }
    const baseColor = () => {
      if (background) return background
      for (const element of [host, document.body, document.documentElement]) {
        const color = getComputedStyle(element).backgroundColor
        if (color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent') return color
      }
      return '#fff'
    }
    const frame = (timestamp: number) => {
      const requestedRepaint = needsRepaint
      needsRepaint = false
      const now = performance.now()
      frameRequest = undefined
      if (disposed || document.hidden || lost) return
      // The scene runtime loads lazily in the browser. Until it resolves there
      // is nothing to compile or report; the loader resolution re-dirties the
      // scene and schedules the first real frame.
      if (!compiler) return
      const frameCompiler = compiler
      diagnostics?.startFrame(now)
      const width = window.innerWidth
      const height = window.innerHeight
      if (canvasContainer) {
        const rect = canvasContainer.getBoundingClientRect()
        const styles = {
          left: `${-rect.left - canvasContainer.clientLeft}px`,
          top: `${-rect.top - canvasContainer.clientTop}px`,
          width: `${width}px`,
          height: `${height}px`,
        }
        for (const [key, value] of Object.entries(styles)) {
          if (output.style.getPropertyValue(key) !== value) output.style.setProperty(key, value)
        }
      }
      const pixelRatio = resolvePixelRatio(width, height)
      syncPaneObservers()
      const current: SceneFrame = {
        width,
        height,
        pixelRatio,
        devicePixelRatio: window.devicePixelRatio || 1,
        frameIntervalMs: cadence.observe(timestamp),
        scrollX: window.scrollX,
        scrollY: window.scrollY,
      }
      const currentProtectedDocumentContent =
        presentation === 'glass-only' && canvasContainer
          ? document.querySelector('[data-liquid-glass-ignore]') !== null
          : false
      if (currentProtectedDocumentContent !== protectedDocumentContent) {
        protectedDocumentContent = currentProtectedDocumentContent
        dirty = true
        scrollCapture = undefined
        capturedEffects = null
        blockedCapture = undefined
        deniedCertificate = undefined
      }
      // Share reads until a compiler may change layout. Geometry and animation
      // bounds never survive the current synchronous scheduler invocation.
      const rects = new Map<HTMLElement, SceneRect>()
      let glassOnlyGeometry: GlassOnlyGeometry | undefined
      let animationMeasurements: ReturnType<typeof createAnimationMeasurements> | undefined
      const readFrameRect = (element: HTMLElement) => {
        const cached = rects.get(element)
        if (cached) return cached
        const value = viewportRect(element)
        rects.set(element, value)
        return value
      }
      const resetFrameGeometry = () => {
        rects.clear()
        glassOnlyGeometry = undefined
        animationMeasurements = undefined
      }
      const currentGlassOnlyGeometry = () => {
        glassOnlyGeometry ??= measureGlassOnlyGeometry(host, glasses.current, readFrameRect)
        return glassOnlyGeometry
      }
      const scrolling = document.scrollingElement ?? document.documentElement
      const scrollX = getComputedStyle(scrolling).direction === 'rtl' ? 0 : current.scrollX
      const overscroll = getOverscroll(
        scrollX,
        current.scrollY,
        scrolling.scrollWidth - scrolling.clientWidth,
        scrolling.scrollHeight - scrolling.clientHeight
      )
      const bouncing = !!(
        overscroll.left ||
        overscroll.right ||
        overscroll.top ||
        overscroll.bottom
      )
      const elasticGeometry = (): ElasticGeometry | undefined => {
        const measured = currentGlassOnlyGeometry()
        if (measured.status !== 'ready') return undefined
        const panes = measured.visiblePanes
        if (!panes.length) return undefined
        const pane = panes.reduce((largest, current) =>
          current.rect.width * current.rect.height > largest.rect.width * largest.rect.height
            ? current
            : largest
        ).rect
        return {
          host: {
            x: measured.host.x + current.scrollX,
            y: measured.host.y + current.scrollY,
            width: measured.host.width,
            height: measured.host.height,
          },
          pane,
          panes,
          documentWidth: scrolling.scrollWidth,
          documentHeight: scrolling.scrollHeight,
          viewportWidth: width,
          viewportHeight: height,
          pixelRatio,
        }
      }
      const samplingAreas = () => {
        const panes: SamplingPane[] = []
        for (const [element, options] of glasses.current) {
          if (!element.isConnected || !host.contains(element)) continue
          const rect = readFrameRect(element)
          if (rect.width <= 0 || rect.height <= 0) continue
          // Only visible panes contribute to this frame. Do not let distant
          // cards expand the capture region to the full document.
          if (
            attached &&
            (rect.x >= width ||
              rect.y >= height ||
              rect.x + rect.width <= 0 ||
              rect.y + rect.height <= 0)
          )
            continue
          if (!options.studio) return { region: undefined, regions: undefined }
          panes.push({
            rect,
            studio: options.studio,
            magnification: options.magnification,
          })
        }
        const viewport = { width, height, pixelRatio }
        return {
          region: glassSamplingRegion(panes, viewport),
          regions: glassSamplingRegions(panes, viewport),
        }
      }
      // Controlled React fields can change their value property without a DOM mutation.
      for (const [field, value] of formValues) {
        // A field can become sensitive after it was last compiled. Never read
        // it again once its element or an ancestor is marked as ignored.
        if (field.closest('[data-liquid-glass-ignore]')) {
          formValues.delete(field)
          dirty = true
          continue
        }
        if (field.value !== value) {
          formValues.set(field, field.value)
          dirty = true
        }
      }
      const resized =
        !previous ||
        width !== previous.width ||
        height !== previous.height ||
        pixelRatio !== previous.pixelRatio
      const scrolled =
        !previous || current.scrollX !== previous.scrollX || current.scrollY !== previous.scrollY
      let ancestorAnimating = false
      let ancestorHasEffects = false
      const ancestorEffects: Animation[] = []
      for (let ancestor: Element | null = host; ancestor; ancestor = ancestor.parentElement) {
        if (typeof ancestor.getAnimations === 'function') {
          try {
            const effects = ancestor.getAnimations()
            for (const effect of effects) ancestorEffects.push(effect)
            if (
              effects.some(
                (animation) =>
                  animation.playState === 'running' || animation.timeline !== document.timeline
              )
            )
              ancestorHasEffects = true
            if (effects.some((animation) => animation.playState === 'running')) {
              ancestorAnimating = true
              break
            }
          } catch {
            // An unreadable ancestor animation cannot be assumed to be idle.
            ancestorAnimating = true
            ancestorHasEffects = true
            break
          }
        } else if ((ancestorMotionCounts.get(ancestor) ?? 0) > 0) {
          ancestorAnimating = true
          ancestorHasEffects = true
          break
        }
      }
      const rawAnimations =
        typeof source.getAnimations === 'function' ? source.getAnimations({ subtree: true }) : []
      const animations = nativeForegroundRoot
        ? rawAnimations.filter((animation) => {
            const effect = animation.effect
            return !(
              effect &&
              'target' in effect &&
              effect.target instanceof Element &&
              isNativeForeground(effect.target)
            )
          })
        : rawAnimations
      const sourceRunning = animations.some((animation) => animation.playState === 'running')
      const anyRunning = ancestorAnimating || sourceRunning
      if (sourceRunning) animationMeasurements = createAnimationMeasurements(source)
      const animating =
        ancestorAnimating ||
        (sourceRunning &&
          hasRelevantAnimations({
            source,
            animations,
            regions: compiled?.scene.renderRegions,
            measurements: animationMeasurements,
            panes: glasses.current.keys(),
          }))
      let sampledRegion: SceneRect | undefined
      let sampledRegions: readonly SceneRect[] | undefined
      let sampledRegionRead = false
      const currentSamplingRegion = () => {
        if (!sampledRegionRead) {
          const areas = samplingAreas()
          sampledRegion = areas.region
          sampledRegions = areas.regions
          sampledRegionRead = true
        }
        return sampledRegion
      }
      const currentSamplingRegions = () => {
        currentSamplingRegion()
        return sampledRegions
      }
      const viewportAnimations = canvasContainer
        ? animations.filter((animation) => {
            const effect = animation.effect
            return Boolean(
              effect &&
              'target' in effect &&
              effect.target instanceof Element &&
              canvasContainer.contains(effect.target)
            )
          })
        : []
      const documentAnimations = viewportAnimations.length
        ? animations.filter((animation) => !viewportAnimations.includes(animation))
        : animations
      const reuseAnimations = (regions: readonly SceneRect[] | undefined) => {
        const check = () =>
          ancestorHasEffects ||
          documentAnimations.some((animation) => animation.timeline !== document.timeline) ||
          hasRelevantAnimations({
            source,
            animations: documentAnimations,
            measurements: animationMeasurements,
            regions,
            panes: glasses.current.keys(),
            allowMovingClip: true,
          })
        return diagnostics ? diagnostics.measure('animationCheckMs', check) : check()
      }
      let styleEpochValue: string | null | undefined
      const styleEpoch = () => {
        if (styleEpochValue === undefined) {
          styleEpochValue = diagnostics
            ? diagnostics.measure('styleEpochMs', () =>
                readScrollStyleEpoch(protectedDocumentContent)
              )
            : readScrollStyleEpoch(protectedDocumentContent)
        }
        return styleEpochValue
      }
      let projected: CompiledScene | null = null
      let viewportChanged = false
      const unscaledViewport = !window.visualViewport || window.visualViewport.scale === 1
      const stationaryEffects =
        presentation === 'glass-only' &&
        canvasContainer &&
        unscaledViewport &&
        !bouncing &&
        !ancestorHasEffects
          ? readStationaryAnimationEpoch([...animations, ...ancestorEffects])
          : null
      if (
        scrollCapture &&
        !protectedDocumentContent &&
        !dirty &&
        !resized &&
        !bouncing &&
        unscaledViewport &&
        canvasContainer &&
        capturedEffects !== null &&
        capturedEffects === stationaryEffects &&
        !reuseAnimations(shiftedCaptureRegions(scrollCapture, current))
      ) {
        const regions = currentSamplingRegions()
        const geometry = readScrollGeometry(
          host,
          canvasContainer,
          glasses.current.keys(),
          current,
          readFrameRect
        )
        viewportChanged =
          viewportAnimations.some((animation) => animation.playState === 'running') ||
          geometry.panes.some((pane, index) => {
            const previousPane = scrollCapture?.geometry.panes[index]
            return (
              !previousPane ||
              ['x', 'y', 'width', 'height'].some(
                (key) =>
                  pane.rect[key as keyof SceneRect] !== previousPane.rect[key as keyof SceneRect]
              )
            )
          })
        if (regions) {
          const compileViewport = () =>
            viewportCompiler?.compile(
              canvasContainer,
              glasses.current,
              current,
              'transparent',
              currentSamplingRegion(),
              regions
            )
          let viewport: CompiledScene | undefined
          if (viewportChanged) {
            resetFrameGeometry()
            viewport = diagnostics
              ? diagnostics.measure('viewportCompileMs', compileViewport)
              : compileViewport()
          }
          projected = projectScrollCapture(
            scrollCapture,
            current,
            geometry,
            regions,
            scrolled || viewportChanged ? styleEpoch() : scrollCapture.styles,
            viewport
          )
          if (projected && viewport) {
            generation += 1
            scrollCapture = {
              ...scrollCapture,
              geometry: { ...scrollCapture.geometry, panes: geometry.panes },
              compiled: {
                ...scrollCapture.compiled,
                scene: { ...scrollCapture.compiled.scene, items: projected.scene.items },
                targets: projected.targets,
                media: projected.media,
              },
            }
          }
        }
      }
      const captureInvalidated = !!scrollCapture && !projected
      if (captureInvalidated) scrollCapture = undefined
      const idleThrottle =
        !scrolled && !pointerActive && !compiled?.issues.length && now - lastCompileAt < 34
      const regularRemeasure =
        dirty ||
        captureInvalidated ||
        resized ||
        ancestorAnimating ||
        animating !== wasAnimating ||
        ((scrolled || animating) && Boolean(compiled?.liveGeometry) && !idleThrottle) ||
        (!compiled?.issues.length &&
          ((animating && !idleThrottle) || (scrolled && presentation === 'glass-only' && bouncing)))
      const watches = compiled?.samplingWatches ?? []
      const checkSampling =
        !regularRemeasure &&
        presentation === 'glass-only' &&
        (scrolled || animating) &&
        (samplingWasUnavailable || watches.length > 0)
      let samplingChanged = false
      if (checkSampling) {
        try {
          samplingChanged = samplingWasUnavailable
            ? validSamplingRegion(currentSamplingRegion())
            : samplingBoundaryChanged(
                host,
                watches,
                currentSamplingRegion(),
                currentSamplingRegions()
              )
        } catch {
          // Retry within the render error boundary rather than leaking an
          // exception from a detached or otherwise unmeasurable pane.
          samplingChanged = true
        }
      }
      const mayCapture =
        presentation === 'glass-only' &&
        !!canvasContainer &&
        !protectedDocumentContent &&
        !bouncing &&
        unscaledViewport &&
        !ancestorHasEffects &&
        !!compiled &&
        (compiled.scrollTranslationSafe === true || deferredCapture !== undefined) &&
        !compiled.issues.length &&
        (!blockedCapture ||
          dirty ||
          resized ||
          Math.abs(current.scrollY - blockedCapture.scrollY) > scrollCaptureMargin(height))
      // A DOM update can trigger layout and canvas resizes on the next frame.
      // During a live scroll, compile the visible region immediately and let
      // one clean frame pass before paying for a speculative padded capture.
      // The retry must still certify the entire new capture before reuse.
      const deferCapture =
        mayCapture &&
        scrolled &&
        !resized &&
        !!previous &&
        (dirty || deferredCapture === 'changed') &&
        compiled?.media.some((source) => source instanceof HTMLCanvasElement) &&
        !viewportAnimations.some(
          (animation) => animation.pending || animation.playState === 'running'
        )
      deferredCapture = deferCapture ? (dirty ? 'changed' : 'settling') : undefined
      const dy = previous ? current.scrollY - previous.scrollY : 0
      let padded: readonly SceneRect[] | undefined
      if (!scrollCapture && mayCapture && !deferCapture && stationaryEffects !== null) {
        const regions = currentSamplingRegions() ?? []
        const fast =
          previousTime &&
          current.scrollX === previous?.scrollX &&
          Math.abs(dy) > Math.max(1, now - previousTime)
        // Distant animation need not prevent looking ahead. If it touches only
        // the extra strip, keep the shorter capture that is still safe to reuse.
        if (fast) {
          const ahead = scrollCaptureRegions(regions, height, Math.sign(dy))
          if (!reuseAnimations(ahead)) padded = ahead
        }
        if (!padded) {
          const nearby = scrollCaptureRegions(regions, height)
          if (!reuseAnimations(nearby)) padded = nearby
        }
      }
      const remeasure = !projected && (regularRemeasure || samplingChanged || !!padded)
      const mediaPlaying =
        scrollCapture && compiled
          ? hasPlayingSceneMedia(compiled.scene, current)
          : (compiled?.media.some(
              (media) => media instanceof HTMLCanvasElement || (!media.paused && !media.ended)
            ) ?? false)
      const viewportScrollOnly =
        canvasContained &&
        scrolled &&
        !requestedRepaint &&
        !remeasure &&
        !viewportChanged &&
        !mediaPlaying &&
        pendingSince === undefined
      if (
        !viewportScrollOnly &&
        (requestedRepaint ||
          remeasure ||
          scrolled ||
          viewportChanged ||
          mediaPlaying ||
          pendingSince !== undefined)
      ) {
        try {
          if (projected) {
            compiled = projected
            const setScene = () => renderer?.setScene(projected.scene)
            if (diagnostics) diagnostics.measure('setSceneMs', setScene)
            else setScene()
          }
          if (remeasure) {
            const rect = readFrameRect(host)
            const style = getComputedStyle(host)
            hostFixed = style.position === 'fixed'
            bounds = {
              x: rect.x + (hostFixed ? 0 : current.scrollX),
              y: rect.y + (hostFixed ? 0 : current.scrollY),
              width: rect.width,
              height: rect.height,
            }
            const region = presentation === 'glass-only' ? currentSamplingRegion() : undefined
            samplingWasUnavailable = presentation === 'glass-only' && !validSamplingRegion(region)
            const regions = presentation === 'glass-only' ? currentSamplingRegions() : undefined
            let captured: CompiledScene | null = null
            if (padded && canvasContainer && regions?.length) {
              const styles = styleEpoch()
              if (styles !== null) {
                const compileCandidate = () =>
                  frameCompiler.compile(
                    host,
                    glasses.current,
                    current,
                    baseColor(),
                    enclosingRegion(padded),
                    padded,
                    canvasContainer
                  )
                resetFrameGeometry()
                const candidate = diagnostics
                  ? diagnostics.measure('compileMs', compileCandidate)
                  : compileCandidate()
                if (
                  candidate.scrollTranslationSafe &&
                  !candidate.issues.length &&
                  !reuseAnimations(candidate.scene.renderRegions)
                ) {
                  const geometry = readScrollGeometry(
                    host,
                    canvasContainer,
                    glasses.current.keys(),
                    current,
                    readFrameRect
                  )
                  const capture: ScrollCapture = {
                    compiled: candidate,
                    frame: current,
                    regions: padded,
                    geometry,
                    styles,
                  }
                  captured = projectScrollCapture(capture, current, geometry, regions, styles)
                  if (captured) {
                    scrollCapture = capture
                    capturedEffects = stationaryEffects
                    blockedCapture = undefined
                  }
                }
              }
              if (!captured) blockedCapture = current
            }
            if (captured) compiled = captured
            else {
              const certify =
                !deferCapture &&
                presentation === 'glass-only' &&
                canvasContainer &&
                !protectedDocumentContent &&
                !bouncing &&
                unscaledViewport &&
                stationaryEffects !== null &&
                !reuseAnimations(regions) &&
                (!deniedCertificate ||
                  resized ||
                  animating !== wasAnimating ||
                  styleEpoch() !== deniedCertificate.styles)
              const compileScene = () =>
                frameCompiler.compile(
                  host,
                  glasses.current,
                  current,
                  baseColor(),
                  region,
                  regions,
                  certify ? canvasContainer : undefined
                )
              resetFrameGeometry()
              compiled = diagnostics
                ? diagnostics.measure('compileMs', compileScene)
                : compileScene()
              if (certify && !compiled.scrollTranslationSafe)
                deniedCertificate = { styles: styleEpoch() }
            }
            formValues = new Map()
            for (const { element } of compiled.targets) {
              if (
                ((element instanceof HTMLInputElement && element.type !== 'password') ||
                  element instanceof HTMLTextAreaElement) &&
                !element.closest('[data-liquid-glass-ignore]')
              )
                formValues.set(element, element.value)
            }
            // A transformed ancestor changes the fixed canvas's containing block.
            for (
              let ancestor: HTMLElement | null = host;
              ancestor;
              ancestor = ancestor.parentElement
            ) {
              const ancestorStyle = getComputedStyle(ancestor)
              if (
                (ancestorStyle.transform && ancestorStyle.transform !== 'none') ||
                (ancestorStyle.translate && ancestorStyle.translate !== 'none') ||
                (ancestorStyle.rotate && ancestorStyle.rotate !== 'none') ||
                (ancestorStyle.scale && ancestorStyle.scale !== 'none') ||
                (ancestorStyle.perspective && ancestorStyle.perspective !== 'none') ||
                (ancestorStyle.filter && ancestorStyle.filter !== 'none')
              ) {
                compiled.issues.push(
                  'LiquidGlassScene needs ancestors without transform, perspective or filter.'
                )
                break
              }
            }
            if (Number.parseFloat(style.opacity) < 1)
              compiled.issues.push(
                'Apply opacity to scene content rather than the LiquidGlassScene wrapper.'
              )
            if (canvasContainer) {
              const containerStyle = getComputedStyle(canvasContainer)
              const matrix =
                containerStyle.transform && containerStyle.transform !== 'none'
                  ? new DOMMatrixReadOnly(containerStyle.transform)
                  : undefined
              if (
                presentation !== 'glass-only' ||
                !source.contains(canvasContainer) ||
                containerStyle.position !== 'fixed' ||
                (matrix &&
                  (!matrix.is2D ||
                    matrix.a !== 1 ||
                    matrix.d !== 1 ||
                    matrix.b !== 0 ||
                    matrix.c !== 0)) ||
                !isSupportedIndividualTranslate(containerStyle.translate) ||
                Boolean(containerStyle.rotate && containerStyle.rotate !== 'none') ||
                Boolean(containerStyle.scale && containerStyle.scale !== 'none') ||
                [...glasses.current.keys()].some(
                  (pane) => pane.isConnected && !canvasContainer.contains(pane)
                )
              )
                compiled.issues.push(
                  'Canvas container must be an unscaled fixed ancestor of every glass-only pane inside the scene.'
                )
              for (
                let ancestor = canvasContainer.parentElement;
                ancestor && ancestor !== source;
                ancestor = ancestor.parentElement
              ) {
                const ancestorStyle = getComputedStyle(ancestor)
                if (
                  (ancestorStyle.transform && ancestorStyle.transform !== 'none') ||
                  (ancestorStyle.translate && ancestorStyle.translate !== 'none') ||
                  (ancestorStyle.rotate && ancestorStyle.rotate !== 'none') ||
                  (ancestorStyle.scale && ancestorStyle.scale !== 'none') ||
                  (ancestorStyle.perspective && ancestorStyle.perspective !== 'none') ||
                  (ancestorStyle.filter && ancestorStyle.filter !== 'none')
                ) {
                  compiled.issues.push(
                    'Canvas container needs ancestors without transform, perspective or filter.'
                  )
                  break
                }
              }
            }
            dirty = false
            generation += 1
            lastCompileAt = now
            if (!compiled.issues.length) {
              renderer ??= makeRenderer()
              const scene = compiled.scene
              const setScene = () => renderer?.setScene(scene)
              if (diagnostics) diagnostics.measure('setSceneMs', setScene)
              else setScene()
            }
          }
          const containedBounds = bounds ? containedFrameBounds(host, bounds) : null
          const contained =
            presentation === 'scene' &&
            foreground === 'canvas' &&
            !canvasContainer &&
            !hostFixed &&
            !!bounds &&
            !!containedBounds &&
            !!compiled &&
            compiled.issues.length === 0 &&
            !compiled.liveGeometry &&
            bounds.width > 0 &&
            bounds.height > 0 &&
            bounds.width <= width + 0.5 &&
            bounds.height <= height + 0.5 &&
            host.scrollHeight <= host.clientHeight + 1 &&
            host.scrollWidth <= host.clientWidth + 1 &&
            !sceneUsesViewportSpace(compiled.scene.items)
          setContainedCanvas(contained, containedBounds ?? undefined)
          const renderFrame: SceneFrame =
            contained && containedBounds
              ? {
                  ...current,
                  width: containedBounds.width,
                  height: containedBounds.height,
                  pixelRatio: resolvePixelRatio(containedBounds.width, containedBounds.height),
                  scrollX: containedBounds.x,
                  scrollY: containedBounds.y,
                }
              : current
          const canExpand =
            !attached &&
            presentation === 'glass-only' &&
            bouncing &&
            hasCompleteFrame &&
            canExpandElasticScene(elasticBaseline, elasticGeometry(), overscroll) &&
            (() => {
              const region = currentSamplingRegion()
              return !!region && externalSiblingsAvoidRegion(host, region)
            })() &&
            !!document.body &&
            (() => {
              const [hostStyle, bodyStyle, htmlStyle] = [
                host,
                document.body,
                document.documentElement,
              ].map((element) => getComputedStyle(element))
              if (!hostStyle || !bodyStyle || !htmlStyle) return false
              return hasFlatElasticBackground(
                { color: hostStyle.backgroundColor, image: hostStyle.backgroundImage },
                { color: bodyStyle.backgroundColor, image: bodyStyle.backgroundImage },
                { color: htmlStyle.backgroundColor, image: htmlStyle.backgroundImage }
              )
            })()
          // Attached layers are clipped locally by copyLayerSnapshot. The fixed
          // viewport canvas is a sampling surface and is never shown in this mode.
          const glassOnly =
            presentation === 'glass-only' && !attached
              ? measureGlassOnlyClip(
                  currentGlassOnlyGeometry(),
                  { width, height },
                  canExpand ? overscroll : undefined,
                  allowViewportClip &&
                    !bouncing &&
                    unscaledViewport &&
                    (!window.visualViewport ||
                      (Math.abs(window.visualViewport.width - width) < 0.01 &&
                        Math.abs(window.visualViewport.height - height) < 0.01 &&
                        Math.abs(window.visualViewport.offsetLeft) < 0.01 &&
                        Math.abs(window.visualViewport.offsetTop) < 0.01))
                )
              : undefined
          let glassClipSupported = true
          if (
            !compiled?.issues.length &&
            glassOnly?.status === 'ready' &&
            glassOnly.clipPath !== appliedGlassClip
          ) {
            output.style.clipPath = ''
            output.style.clipPath = glassOnly.clipPath
            glassClipSupported = Boolean(output.style.clipPath)
            if (glassClipSupported) appliedGlassClip = glassOnly.clipPath
            else appliedGlassClip = ''
          }
          if (compiled?.issues.length) {
            const waitingFor3D = compiled.issues.includes(PENDING_3D_RUNTIME_ISSUE)
            const mayHold =
              presentation === 'glass-only' &&
              hasCompleteFrame &&
              !resized &&
              (attached ||
                (glassOnly?.status === 'ready' && glassOnly.clipPath === appliedGlassClip)) &&
              isPendingAssets(compiled.issues)
            if (mayHold) {
              const now = performance.now()
              pendingSince ??= now
              const remaining = PENDING_FRAME_MS - (now - pendingSince)
              if (remaining > 0) {
                if (pendingTimer === undefined)
                  pendingTimer = setTimeout(() => {
                    pendingTimer = undefined
                    start()
                  }, remaining)
                report({ status: 'pending', reasons: compiled.issues })
              } else fallback(compiled.issues)
            } else if (waitingFor3D && isPendingAssets(compiled.issues)) {
              report({ status: 'pending', reasons: compiled.issues })
            } else fallback(compiled.issues)
          } else if (glassOnly?.status === 'fallback') {
            // Keep the last baseline only for transient bounds failures while
            // bouncing. A later frame must pass every elastic safety check again.
            fallback(
              [glassOnly.reason],
              bouncing &&
                hasCompleteFrame &&
                glassOnly.reason ===
                  'Glass-only presentation requires the enclosing pane inside the scene and viewport.'
            )
          } else if (!glassClipSupported) {
            fallback(['Glass-only presentation needs CSS clip-path support.'])
          } else if (
            !renderer ||
            !(diagnostics
              ? diagnostics.measure('renderSubmitMs', () => renderer?.render(renderFrame) ?? false)
              : renderer.render(renderFrame))
          ) {
            fallback(['WebGL could not render this scene. Check media CORS and device support.'])
            renderer?.dispose()
            renderer = null
          } else {
            diagnostics?.submitted(current)
            clearPending()
            hasCompleteFrame = true
            if (presentation === 'glass-only' && !attached && !bouncing)
              elasticBaseline = elasticGeometry()
            if (canvasContained) {
              if (output.style.clipPath) output.style.removeProperty('clip-path')
            } else if (bounds && presentation === 'scene') {
              const x = bounds.x - (hostFixed ? 0 : current.scrollX)
              const y = bounds.y - (hostFixed ? 0 : current.scrollY)
              const clip = `inset(${Math.min(height, Math.max(0, y))}px ${Math.min(width, Math.max(0, width - x - bounds.width))}px ${Math.min(height, Math.max(0, height - y - bounds.height))}px ${Math.min(width, Math.max(0, x))}px)`
              if (output.style.clipPath !== clip) output.style.clipPath = clip
            }
            report({ status: 'ready' })
            const surface = renderer.surface ?? output
            surface.dispatchEvent(
              new CustomEvent('liquid-glass:scene-frame', {
                detail: { scrollX: current.scrollX, scrollY: current.scrollY, generation },
              })
            )
          }
        } catch (error) {
          fallback([error instanceof Error ? error.message : 'Scene rendering failed.'])
          renderer?.dispose()
          renderer = null
        }
      }
      previous = current
      previousTime = now
      wasAnimating = animating
      // Keep sampling during motion; an idle page schedules no animation frames.
      const hasLiveMedia =
        !remeasure && !projected
          ? mediaPlaying
          : scrollCapture && compiled
            ? hasPlayingSceneMedia(compiled.scene, current)
            : (compiled?.media.some(
                (media) => media instanceof HTMLCanvasElement || (!media.paused && !media.ended)
              ) ?? false)
      // Test the scroll window at frame start. A long draw can consume the
      // entire window while a later RAF still has another scroll step queued.
      // A moving clip can also enter the sampling area without a DOM mutation.
      if (
        dirty ||
        anyRunning ||
        hasLiveMedia ||
        now < scrollingUntil ||
        (remeasure &&
          compiled?.scrollTranslationSafe &&
          !compiled.issues.length &&
          !scrollCapture &&
          !blockedCapture)
      )
        start()
      diagnostics?.endFrame(now, Boolean(projected), remeasure)
    }
    function start() {
      if (!disposed && !document.hidden && !lost && frameRequest === undefined)
        frameRequest = requestAnimationFrame(frame)
    }
    const onWindowScroll = () => {
      diagnostics?.onScroll(window)
      if (canvasContained) return
      scrollingUntil = performance.now() + 120
      start()
    }
    const onPointerDown = () => {
      pointerActive = true
    }
    const onPointerEnd = () => {
      pointerActive = false
    }
    const viewportGeometry = () => {
      const viewport = window.visualViewport
      if (!viewport) return ''
      const values = [
        viewport.width,
        viewport.height,
        viewport.offsetLeft,
        viewport.offsetTop,
        viewport.scale,
      ]
      return values.every(Number.isFinite) ? values.join('|') : null
    }
    let lastViewportGeometry = viewportGeometry()
    const onVisualViewportChange = () => {
      const geometry = viewportGeometry()
      if (presentation === 'glass-only' && (geometry === null || geometry !== lastViewportGeometry))
        markDirty()
      else start()
      lastViewportGeometry = geometry
    }
    const onVisibility = () => {
      if (document.hidden) {
        cadence.reset()
        cancel()
        if (pendingSince !== undefined) fallback(['Scene paused while the document is hidden.'])
      } else {
        markDirty()
        start()
      }
    }
    const onLost = (event: Event) => {
      event.preventDefault()
      lost = true
      cancel()
      fallback(['WebGL context lost.'])
      renderer?.dispose()
      renderer = null
    }
    const onRestored = () => {
      lost = false
      markDirty()
      start()
    }
    const onNestedScroll = (event: Event) => {
      if (event.target !== document) {
        if (event.target instanceof Element) diagnostics?.onScroll(event.target)
        markDirty()
      }
    }
    const onAncestorMotion = (event: Event) => {
      const target = event.target
      if (!(target instanceof Element) || !target.contains(host)) return
      const starts = event.type === 'animationstart' || event.type === 'transitionrun'
      const count = ancestorMotionCounts.get(target) ?? 0
      if (starts) ancestorMotionCounts.set(target, count + 1)
      else if (count > 1) ancestorMotionCounts.set(target, count - 1)
      else ancestorMotionCounts.delete(target)
      markDirty()
    }
    const onClick = (event: MouseEvent) => {
      if (
        presentation === 'glass-only' ||
        redirected ||
        event.detail === 0 ||
        !compiled ||
        !previous ||
        host.dataset.liquidGlassSceneReady !== 'true' ||
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return
      const shown = previous
      const inFixedLayer =
        event.target instanceof Element &&
        (() => {
          for (
            let element: Element | null = event.target;
            element && element !== source;
            element = element.parentElement
          ) {
            if (getComputedStyle(element).position === 'fixed') return true
          }
          return false
        })()
      let target: HTMLElement | undefined
      for (let index = compiled.targets.length - 1; index >= 0; index -= 1) {
        const candidate = compiled.targets[index]
        if (!candidate || (inFixedLayer && candidate.space === 'document')) continue
        const { rect, space } = candidate
        const x = rect.x - (space === 'document' ? shown.scrollX : 0)
        const y = rect.y - (space === 'document' ? shown.scrollY : 0)
        if (
          event.clientX >= x &&
          event.clientX <= x + rect.width &&
          event.clientY >= y &&
          event.clientY <= y + rect.height
        ) {
          target = candidate.element
          break
        }
      }
      const nativeTarget =
        event.target instanceof Element
          ? event.target.closest('a, button, input, select, textarea, [tabindex]')
          : null
      if (nativeTarget === target || (!nativeTarget && !target)) return
      event.preventDefault()
      event.stopPropagation()
      if (target?.isConnected) {
        redirected = true
        try {
          target.focus({ preventScroll: true })
          target.click()
        } finally {
          redirected = false
        }
      }
    }

    const isFastPaneStyleMutation = (record: MutationRecord) => {
      if (record.type !== 'attributes' || record.attributeName !== 'style') return false
      const target = record.target
      return (
        target instanceof Element &&
        target.closest('[data-liquid-glass-fast-pane], [data-liquid-glass-fast-clip]') !== null &&
        host.contains(target)
      )
    }
    const mutation = new MutationObserver((records) => {
      if (
        records.some(
          (record) =>
            !isFastPaneStyleMutation(record) &&
            record.target !== output &&
            !output.contains(record.target) &&
            !(
              record.target instanceof HTMLCanvasElement &&
              record.target.hasAttribute('data-liquid-glass-scene-canvas')
            ) &&
            !(
              record.target === host &&
              record.type === 'attributes' &&
              [
                'data-liquid-glass-scene-ready',
                'data-liquid-glass-scene-pending',
                'data-liquid-glass-measuring-layers',
                'data-liquid-glass-layered-visible',
              ].includes(record.attributeName ?? '')
            )
        )
      )
        markDirty()
    })
    mutation.observe(
      presentation === 'glass-only' && canvasContainer ? document.documentElement : source,
      {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      }
    )
    const outsideStyles = new MutationObserver(markDirty)
    for (let ancestor: HTMLElement | null = host; ancestor; ancestor = ancestor.parentElement) {
      outsideStyles.observe(ancestor, {
        attributes: true,
        attributeFilter: ['aria-hidden', 'class', 'style'],
      })
    }
    outsideStyles.observe(document.head, { subtree: true, childList: true, characterData: true })
    const resize = new ResizeObserver(markDirty)
    resize.observe(host)
    resize.observe(source)
    const events = [
      'focusin',
      'focusout',
      'input',
      'change',
      'load',
      'error',
      'loadeddata',
      'seeked',
      'play',
      'pause',
      'animationstart',
      'animationend',
      'transitionrun',
      'transitionend',
      'pointerover',
      'pointerout',
      'pointerdown',
      'pointerup',
    ]
    for (const name of events) source.addEventListener(name, markDirty, true)
    const documentStateEvents = [
      'pointerover',
      'pointerout',
      'pointerdown',
      'pointerup',
      'focusin',
      'focusout',
      'input',
      'change',
      'fullscreenchange',
      'toggle',
      'invalid',
    ]
    for (const name of documentStateEvents) document.addEventListener(name, markDirty, true)
    window.addEventListener('hashchange', markDirty)
    const ancestorEvents = [
      'animationstart',
      'animationend',
      'animationcancel',
      'transitionrun',
      'transitionend',
      'transitioncancel',
    ]
    for (const name of ancestorEvents) document.addEventListener(name, onAncestorMotion, true)
    source.addEventListener('scroll', onNestedScroll, true)
    source.addEventListener('click', onClick, true)
    // Visual viewport events also fire for browser chrome and pinch movement.
    // Let the frame compare actual layout dimensions before rebuilding the DOM.
    window.addEventListener('resize', start)
    window.addEventListener('scroll', onWindowScroll, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('pointerup', onPointerEnd, { passive: true })
    window.addEventListener('pointercancel', onPointerEnd, { passive: true })
    window.addEventListener('blur', onPointerEnd)
    window.visualViewport?.addEventListener('resize', onVisualViewportChange)
    window.visualViewport?.addEventListener('scroll', onVisualViewportChange)
    document.addEventListener('visibilitychange', onVisibility)
    document.fonts?.addEventListener('loadingdone', markDirty)
    const preferenceQueries =
      typeof matchMedia === 'function'
        ? [
            '(prefers-color-scheme: dark)',
            '(prefers-reduced-motion: reduce)',
            '(prefers-reduced-transparency: reduce)',
            '(prefers-contrast: more)',
            '(forced-colors: active)',
          ].map((query) => matchMedia(query))
        : []
    for (const query of preferenceQueries) query.addEventListener('change', markDirty)
    void document.fonts?.ready.then(() => {
      if (!disposed) markDirty()
    })
    output.addEventListener('webglcontextlost', onLost)
    output.addEventListener('webglcontextrestored', onRestored)
    runtimeLoader.load().then(
      (loadedRuntime) => {
        if (disposed) return
        runtime = loadedRuntime
        renderer = makeRenderer()
        const cacheReporter = diagnostics
          ? (counters: SceneCacheCounters) => diagnostics?.cache(counters)
          : undefined
        compiler = loadedRuntime.createSceneCompiler(
          markDirty,
          nativeForegroundRoot,
          presentation === 'glass-only',
          false,
          undefined,
          undefined,
          cacheReporter,
          host3D
        )
        viewportCompiler = canvasContainer
          ? loadedRuntime.createSceneCompiler(
              markDirty,
              nativeForegroundRoot,
              presentation === 'glass-only',
              false,
              undefined,
              undefined,
              cacheReporter,
              host3D
            )
          : null
        markDirty()
      },
      () => {
        if (disposed) return
        // Mimic the unavailable-renderer path: keep native HTML visible and
        // report fallback instead of throwing from the chunk load.
        fallback(['WebGL could not render this scene. Check media CORS and device support.'])
      }
    )
    start()

    return () => {
      disposed = true
      diagnostics?.dispose()
      cancel()
      clearPending()
      mutation.disconnect()
      outsideStyles.disconnect()
      resize.disconnect()
      paneResize?.disconnect()
      for (const name of events) source.removeEventListener(name, markDirty, true)
      for (const name of documentStateEvents) document.removeEventListener(name, markDirty, true)
      window.removeEventListener('hashchange', markDirty)
      for (const name of ancestorEvents) document.removeEventListener(name, onAncestorMotion, true)
      ancestorMotionCounts.clear()
      source.removeEventListener('scroll', onNestedScroll, true)
      source.removeEventListener('click', onClick, true)
      window.removeEventListener('resize', start)
      window.removeEventListener('scroll', onWindowScroll)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerEnd)
      window.removeEventListener('pointercancel', onPointerEnd)
      window.removeEventListener('blur', onPointerEnd)
      window.visualViewport?.removeEventListener('resize', onVisualViewportChange)
      window.visualViewport?.removeEventListener('scroll', onVisualViewportChange)
      document.removeEventListener('visibilitychange', onVisibility)
      document.fonts?.removeEventListener('loadingdone', markDirty)
      for (const query of preferenceQueries) query.removeEventListener('change', markDirty)
      output.removeEventListener('webglcontextlost', onLost)
      output.removeEventListener('webglcontextrestored', onRestored)
      if (canvasContained) setContainedCanvas(false)
      runtimeLoader.cancel()
      host3D.current = null
      host3D.failureReason = null
      runtime?.dispose()
      renderer?.dispose()
      compiler?.dispose()
      viewportCompiler?.dispose()
      invalidate.current = () => {}
      repaint.current = () => {}
      if (refresh) refresh.current = () => false
      host.removeAttribute('data-liquid-glass-scene-ready')
      host.removeAttribute('data-liquid-glass-scene-pending')
      host.removeAttribute('data-liquid-glass-layered-visible')
    }
  }, [
    root,
    content,
    canvas,
    glasses,
    invalidate,
    repaint,
    refresh,
    background,
    minPixelRatio,
    maxPixelRatio,
    maxCanvasPixels,
    presentation,
    allowViewportClip,
    canvasContainer,
    foreground,
  ])
}
