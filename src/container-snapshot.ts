import { createSceneCompiler } from './scene/dom-scene'
import { createSceneRenderer } from './scene/renderer'
import { currentScene3DRuntime, loadScene3DRuntime } from './scene/scene-runtime-loader'
import { FAILED_3D_RUNTIME_ISSUE, type Scene3DHost } from './scene/scene-3d-host'
import type {
  CompiledScene,
  GlassOptions,
  GlassScene,
  SceneCompiler,
  SceneFrame,
  SceneRenderer,
} from './scene/types'
import type { ContainerBackdropRegion, ContainerBackdropStatus } from './container-backdrop'
import {
  CONTAINER_PAINT_BUDGET,
  measureContainerPaintBounds,
  planRegionSnapshot,
} from './container-bounds'
import type { ContainerPaintBounds, ContainerPaintRect } from './container-bounds'

export const CONTAINER_SNAPSHOT_BUDGET = CONTAINER_PAINT_BUDGET
export type { ContainerPaintBounds, RegionSnapshotPlan } from './container-bounds'

export interface ContainerSnapshotResult {
  status: ContainerBackdropStatus
  issues: readonly string[]
}

export interface ContainerSnapshotLease {
  draw(context: CanvasRenderingContext2D, region: ContainerBackdropRegion): ContainerSnapshotResult
  isLive(): boolean
  dispose(): void
}

interface SharedSnapshotRenderer {
  canvas: HTMLCanvasElement
  renderer: SceneRenderer
  scene: GlassScene | null
}

interface MediaListener {
  element: HTMLVideoElement
  cleanup: () => void
}

interface SnapshotEntry {
  element: HTMLElement
  compiler: SceneCompiler
  subscribers: Set<() => void>
  refs: number
  dirty: boolean
  compiled: CompiledScene | null
  frame: SceneFrame | null
  paintBounds: ContainerPaintBounds | null
  boundsRootRect: ContainerPaintRect | null
  snapshot: HTMLCanvasElement | null
  snapshotContext: CanvasRenderingContext2D | null
  mediaListeners: Map<HTMLVideoElement, MediaListener>
  mutationObserver: MutationObserver | null
  staticObserver: MutationObserver | null
  resizeObserver: ResizeObserver | null
  observedTargets: Set<Element>
  disposed: boolean
}

const EMPTY_GLASSES: ReadonlyMap<HTMLElement, GlassOptions> = new Map()
const entries = new WeakMap<HTMLElement, SnapshotEntry>()
const activeEntries = new Set<SnapshotEntry>()
let sharedRenderer: SharedSnapshotRenderer | null | undefined

function getSharedRenderer(): SharedSnapshotRenderer | null {
  if (sharedRenderer !== undefined) return sharedRenderer
  const canvas = document.createElement('canvas')
  const renderer = createSceneRenderer(
    canvas,
    false,
    'viewport',
    {
      alpha: true,
      preserveDrawingBuffer: true,
    },
    currentScene3DRuntime
  )
  sharedRenderer = renderer ? { canvas, renderer, scene: null } : null
  return sharedRenderer
}

function notify(entry: SnapshotEntry) {
  if (entry.disposed) return
  for (const subscriber of Array.from(entry.subscribers)) subscriber()
}

function isStatic(element: Element): boolean {
  return element.closest('[data-liquid-glass-static]') !== null
}

function hasRunningAnimations(element: HTMLElement): boolean {
  try {
    const animations = (
      element as HTMLElement & {
        getAnimations?: (options?: { subtree?: boolean }) => Animation[]
      }
    ).getAnimations?.({ subtree: true })
    return Boolean(animations?.some((animation) => animation.playState === 'running'))
  } catch {
    return false
  }
}

function syncMediaListeners(entry: SnapshotEntry, media: CompiledScene['media']) {
  const videos = new Set(
    media.filter((source): source is HTMLVideoElement => source instanceof HTMLVideoElement)
  )
  for (const [video, listener] of entry.mediaListeners) {
    if (videos.has(video)) continue
    listener.cleanup()
    entry.mediaListeners.delete(video)
  }
  for (const video of videos) {
    if (entry.mediaListeners.has(video)) continue
    const update = () => {
      if (entry.disposed) return
      entry.dirty = true
      notify(entry)
    }
    const events = ['play', 'playing', 'pause', 'ended', 'seeking', 'seeked', 'loadeddata']
    for (const event of events) video.addEventListener(event, update)
    entry.mediaListeners.set(video, {
      element: video,
      cleanup: () => {
        for (const event of events) video.removeEventListener(event, update)
      },
    })
  }
}

function syncResizeTargets(entry: SnapshotEntry) {
  if (!entry.resizeObserver) return
  const next = new Set<Element>([entry.element])
  if (entry.element.childElementCount) {
    for (const descendant of Array.from(entry.element.querySelectorAll('*'))) {
      next.add(descendant)
    }
  }
  for (const target of entry.observedTargets) {
    if (next.has(target)) continue
    try {
      entry.resizeObserver.unobserve(target)
    } catch {
      // The observer can already be disconnected during teardown.
    }
    entry.observedTargets.delete(target)
  }
  for (const target of next) {
    if (entry.observedTargets.has(target)) continue
    try {
      entry.resizeObserver.observe(target)
      entry.observedTargets.add(target)
    } catch {
      // Unsupported observed targets are left to mutation and load events.
    }
  }
}

function updateSnapshotCanvas(entry: SnapshotEntry, width: number, height: number) {
  const pixelWidth = Math.max(1, Math.round(width))
  const pixelHeight = Math.max(1, Math.round(height))
  let canvas = entry.snapshot
  let context = entry.snapshotContext
  if (!canvas || !context) {
    canvas = document.createElement('canvas')
    canvas.width = pixelWidth
    canvas.height = pixelHeight
    try {
      context = canvas.getContext('2d')
    } catch {
      context = null
    }
    if (!context) return null
    entry.snapshot = canvas
    entry.snapshotContext = context
    return context
  }
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight
  return context
}

function renderCompiledScene(entry: SnapshotEntry): ContainerSnapshotResult {
  const compiled = entry.compiled
  const frame = entry.frame
  if (!compiled || !frame) {
    return { status: 'unsupported', issues: ['No snapshot'] }
  }
  const shared = getSharedRenderer()
  if (!shared) {
    return { status: 'unsupported', issues: ['No renderer'] }
  }
  try {
    if (shared.scene !== compiled.scene) {
      shared.renderer.setScene(compiled.scene)
      shared.scene = compiled.scene
    }
    if (!shared.renderer.render(frame)) {
      return { status: 'unsupported', issues: ['Render failed'] }
    }
    const context = updateSnapshotCanvas(entry, frame.width, frame.height)
    if (!context || !entry.snapshot) {
      return { status: 'unsupported', issues: ['No canvas'] }
    }
    context.setTransform?.(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, entry.snapshot.width, entry.snapshot.height)
    context.drawImage(shared.canvas, 0, 0, entry.snapshot.width, entry.snapshot.height)
    syncResizeTargets(entry)
    return { status: 'ready', issues: [] }
  } catch {
    return { status: 'unsupported', issues: ['Render failed'] }
  }
}

function compileSnapshot(entry: SnapshotEntry): ContainerSnapshotResult {
  const element = entry.element
  let rect: DOMRect
  try {
    rect = element.getBoundingClientRect()
  } catch {
    return { status: 'unsupported', issues: ['No bounds'] }
  }
  if (!(rect.width > 0 && rect.height > 0)) {
    return { status: 'unsupported', issues: ['Empty bounds'] }
  }
  const bounds = measureContainerPaintBounds(element)
  const plan = planRegionSnapshot(bounds)
  // A proven union that differs from the border box but is unsupported only
  // because it is over budget must refuse the snapshot; unproven bounds keep
  // the border-box compile below.
  const exceedsBorderBox =
    bounds.rect.x !== rect.left ||
    bounds.rect.y !== rect.top ||
    bounds.rect.width !== rect.width ||
    bounds.rect.height !== rect.height
  const effectiveRect: ContainerPaintRect =
    plan.budgetStatus === 'ready' || exceedsBorderBox
      ? bounds.rect
      : { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
  if (
    effectiveRect.width > CONTAINER_SNAPSHOT_BUDGET.maxWidth ||
    effectiveRect.height > CONTAINER_SNAPSHOT_BUDGET.maxHeight ||
    effectiveRect.width * effectiveRect.height > CONTAINER_SNAPSHOT_BUDGET.maxPixels
  ) {
    return { status: 'unsupported', issues: ['Pixel budget'] }
  }
  const nodeCount = 1 + element.querySelectorAll('*').length
  if (nodeCount > CONTAINER_SNAPSHOT_BUDGET.maxNodes) {
    return { status: 'unsupported', issues: ['Node budget'] }
  }
  const view = element.ownerDocument.defaultView
  const scrollX = view?.scrollX ?? 0
  const scrollY = view?.scrollY ?? 0
  const compileFrame: SceneFrame = {
    scrollX,
    scrollY,
    width: effectiveRect.width,
    height: effectiveRect.height,
    pixelRatio: 1,
    devicePixelRatio: view?.devicePixelRatio ?? 1,
  }
  const renderFrame: SceneFrame = {
    ...compileFrame,
    scrollX: scrollX + effectiveRect.x,
    scrollY: scrollY + effectiveRect.y,
  }
  const samplingRegion =
    plan.budgetStatus === 'ready' && bounds.source === 'paint-bounds'
      ? { ...effectiveRect }
      : undefined
  let compiled: CompiledScene
  try {
    compiled = entry.compiler.compile(
      element,
      EMPTY_GLASSES,
      compileFrame,
      'transparent',
      samplingRegion
    )
  } catch {
    return { status: 'unsupported', issues: ['Compile failed'] }
  }
  if (compiled.issues.length) {
    const loading = compiled.issues.every((issue) => /loading/i.test(issue))
    if (loading) {
      entry.dirty = true
      return { status: 'loading', issues: compiled.issues }
    }
    entry.compiled = null
    entry.frame = null
    entry.paintBounds = null
    entry.boundsRootRect = null
    entry.snapshot = null
    entry.snapshotContext = null
    syncMediaListeners(entry, [])
    return { status: 'unsupported', issues: compiled.issues }
  }
  entry.compiled = compiled
  entry.frame = renderFrame
  entry.paintBounds = bounds
  entry.boundsRootRect = { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
  syncMediaListeners(entry, compiled.media)
  const rendered = renderCompiledScene(entry)
  if (rendered.status !== 'ready') {
    entry.compiled = null
    entry.frame = null
    entry.paintBounds = null
    entry.boundsRootRect = null
    entry.snapshot = null
    entry.snapshotContext = null
    syncMediaListeners(entry, [])
    return rendered
  }
  entry.dirty = false
  return { status: 'ready', issues: [] }
}

function isEntryLive(entry: SnapshotEntry): boolean {
  if (entry.disposed || isStatic(entry.element)) return false
  const media = entry.compiled?.media ?? []
  for (const source of media) {
    if (isStatic(source)) continue
    if (source instanceof HTMLCanvasElement) return true
    if (
      source instanceof HTMLVideoElement &&
      !source.paused &&
      !source.ended &&
      source.readyState >= 2
    )
      return true
  }
  return hasRunningAnimations(entry.element)
}

function createEntry(element: HTMLElement): SnapshotEntry {
  const entry: SnapshotEntry = {
    element,
    compiler: null as unknown as SceneCompiler,
    subscribers: new Set(),
    refs: 0,
    dirty: true,
    compiled: null,
    frame: null,
    paintBounds: null,
    boundsRootRect: null,
    snapshot: null,
    snapshotContext: null,
    mediaListeners: new Map(),
    mutationObserver: null,
    staticObserver: null,
    resizeObserver: null,
    observedTargets: new Set(),
    disposed: false,
  }
  let requesting3D = false
  const host3D: Scene3DHost = {
    current: currentScene3DRuntime(),
    failureReason: null,
    request: () => {
      if (entry.disposed || host3D.current || requesting3D) return
      requesting3D = true
      host3D.failureReason = null
      void loadScene3DRuntime().then(
        (runtime) => {
          requesting3D = false
          if (entry.disposed) return
          host3D.current = runtime
          entry.dirty = true
          notify(entry)
        },
        () => {
          requesting3D = false
          if (entry.disposed) return
          host3D.failureReason = FAILED_3D_RUNTIME_ISSUE
          entry.dirty = true
          notify(entry)
        }
      )
    },
  }
  entry.compiler = createSceneCompiler(
    () => {
      entry.dirty = true
      notify(entry)
    },
    undefined,
    false,
    false,
    undefined,
    undefined,
    undefined,
    host3D
  )
  if (typeof MutationObserver !== 'undefined') {
    entry.mutationObserver = new MutationObserver(() => {
      entry.dirty = true
      notify(entry)
    })
    try {
      entry.mutationObserver.observe(element, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      })
    } catch {
      // Observation failure leaves event-driven refresh active.
    }
    entry.staticObserver = new MutationObserver(() => notify(entry))
    try {
      entry.staticObserver.observe(element.ownerDocument.documentElement, {
        attributes: true,
        subtree: true,
        attributeFilter: ['data-liquid-glass-static'],
      })
    } catch {
      // Ancestor static marker toggles are also picked up on the next draw event.
    }
  }
  if (typeof ResizeObserver !== 'undefined') {
    entry.resizeObserver = new ResizeObserver(() => {
      entry.dirty = true
      notify(entry)
    })
    syncResizeTargets(entry)
  }
  activeEntries.add(entry)
  return entry
}

function disposeEntry(entry: SnapshotEntry) {
  if (entry.disposed) return
  entry.disposed = true
  activeEntries.delete(entry)
  entries.delete(entry.element)
  entry.mutationObserver?.disconnect()
  entry.staticObserver?.disconnect()
  entry.resizeObserver?.disconnect()
  entry.observedTargets.clear()
  for (const listener of entry.mediaListeners.values()) listener.cleanup()
  entry.mediaListeners.clear()
  entry.subscribers.clear()
  entry.compiler.dispose()
  entry.compiled = null
  entry.frame = null
  entry.paintBounds = null
  entry.boundsRootRect = null
  if (entry.snapshot) {
    entry.snapshot.width = 0
    entry.snapshot.height = 0
  }
  entry.snapshot = null
  entry.snapshotContext = null
}

export function acquireContainerSnapshot(
  element: HTMLElement,
  onUpdate: () => void
): ContainerSnapshotLease | null {
  let entry = entries.get(element)
  if (!entry) {
    entry = createEntry(element)
    entries.set(element, entry)
  }
  entry.refs += 1
  entry.subscribers.add(onUpdate)
  const owner = entry
  return {
    draw(context, region) {
      if (owner.disposed) {
        return { status: 'unsupported', issues: ['Disposed'] }
      }
      const animated = !isStatic(owner.element) && hasRunningAnimations(owner.element)
      if (owner.compiled?.liveGeometry || animated) owner.dirty = true
      if (owner.dirty || !owner.compiled || !owner.snapshot) {
        const result = compileSnapshot(owner)
        if (result.status !== 'ready') return result
      } else if (isEntryLive(owner)) {
        const rendered = renderCompiledScene(owner)
        if (rendered.status !== 'ready') return rendered
      }
      const snapshot = owner.snapshot
      if (!snapshot) {
        return { status: 'unsupported', issues: ['No snapshot'] }
      }
      let rect: DOMRect
      try {
        rect = owner.element.getBoundingClientRect()
      } catch {
        return { status: 'unsupported', issues: ['No bounds'] }
      }
      if (!(rect.width > 0 && rect.height > 0)) {
        return { status: 'unsupported', issues: ['Empty bounds'] }
      }
      context.setTransform?.(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, region.width, region.height)
      const paintBounds = owner.paintBounds
      const compiledRoot = owner.boundsRootRect
      const boundsRect = paintBounds?.status === 'ready' && compiledRoot ? paintBounds.rect : null
      // The snapshot canvas is bounds-local; follow the root border box so a
      // pure scroll moves the expanded origin with the container.
      const originX =
        boundsRect && compiledRoot ? boundsRect.x + (rect.left - compiledRoot.x) : rect.left
      const originY =
        boundsRect && compiledRoot ? boundsRect.y + (rect.top - compiledRoot.y) : rect.top
      const drawWidth = boundsRect ? boundsRect.width : rect.width
      const drawHeight = boundsRect ? boundsRect.height : rect.height
      context.drawImage(snapshot, originX - region.x, originY - region.y, drawWidth, drawHeight)
      return { status: 'ready', issues: [] }
    },
    isLive() {
      return isEntryLive(owner)
    },
    dispose() {
      if (owner.disposed) return
      owner.subscribers.delete(onUpdate)
      owner.refs = Math.max(0, owner.refs - 1)
      if (owner.refs === 0) disposeEntry(owner)
    },
  }
}

export function resetContainerSnapshotForTests() {
  for (const entry of Array.from(activeEntries)) disposeEntry(entry)
  activeEntries.clear()
  if (sharedRenderer) {
    sharedRenderer.renderer.dispose()
    sharedRenderer.canvas.width = 0
    sharedRenderer.canvas.height = 0
    sharedRenderer = undefined
  } else {
    sharedRenderer = undefined
  }
}
