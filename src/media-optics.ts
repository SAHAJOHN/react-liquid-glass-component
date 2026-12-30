import { useEffect, useRef, useState, type RefObject } from 'react'
import type { BackdropSource } from './backdrop-target'
import type { ContainerBackdropPainter } from './container-backdrop'
import type { ContainerCapture } from './container-capture'
import {
  currentStandaloneOpticsRuntime,
  loadStandaloneOpticsRuntime,
  type StandaloneOpticsRuntime,
} from './standalone-optics-loader'

export interface MediaBackdropRegion {
  x: number
  y: number
  width: number
  height: number
}

export interface MediaBackdrop {
  source: HTMLImageElement
  revision: number
  region: MediaBackdropRegion
}

export interface LiveMediaSource {
  kind: 'video' | 'canvas'
  element: HTMLVideoElement | HTMLCanvasElement
  revision: number
  isLive(): boolean
}

export interface MediaOpticsOptions {
  enabled: boolean
  root: RefObject<HTMLDivElement>
  canvas: RefObject<HTMLCanvasElement>
  source: BackdropSource | null
  borderRadius: number
  distortionScale: number
  redOffset: number
  greenOffset: number
  blueOffset: number
}

/**
 * Lifecycle of the lazily loaded container capture for a marked generic
 * container. The capture module (snapshot compiler and renderer) is imported
 * dynamically inside the effect only for `media.kind === 'element'`; while it
 * is loading or unsupported the synchronous CSS background painter serves
 * draws, and a rejected import leaves that fallback in place.
 */
export interface LazyContainerCapture {
  status: 'idle' | 'loading' | 'ready' | 'unsupported'
  capture?: ContainerCapture
  dispose(): void
}

interface Optics {
  borderRadius: number
  distortionScale: number
  redOffset: number
  greenOffset: number
  blueOffset: number
}

type MediaElement = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement

function isStaticCanvas(canvas: HTMLCanvasElement): boolean {
  return canvas.closest('[data-liquid-glass-static]') !== null
}

function intrinsicSize(element: MediaElement): { width: number; height: number } | null {
  if (element instanceof HTMLImageElement) {
    if (!element.complete || element.naturalWidth <= 0 || element.naturalHeight <= 0) return null
    return { width: element.naturalWidth, height: element.naturalHeight }
  }
  if (element instanceof HTMLVideoElement) {
    if (element.readyState < 2 || element.videoWidth <= 0 || element.videoHeight <= 0) return null
    return { width: element.videoWidth, height: element.videoHeight }
  }
  if (element.width <= 0 || element.height <= 0) return null
  return { width: element.width, height: element.height }
}

function positionOffset(position: string | undefined, available: number): number {
  if (!position || position === 'center') return available / 2
  if (position === 'left' || position === 'top') return 0
  if (position === 'right' || position === 'bottom') return available
  const value = Number.parseFloat(position)
  if (!Number.isFinite(value)) return available / 2
  return position.endsWith('%') ? (available * value) / 100 : value
}

function isLiveVideo(video: HTMLVideoElement): boolean {
  return !video.paused && !video.ended
}

function drawMedia(
  context: CanvasRenderingContext2D,
  sample: HTMLCanvasElement,
  source: Extract<BackdropSource, { kind: 'image' | 'video' | 'canvas' }>,
  region: MediaBackdropRegion
): boolean {
  const element = source.element
  const size = intrinsicSize(element)
  if (!size) return false
  const bounds = element.getBoundingClientRect()
  if (bounds.width <= 0 || bounds.height <= 0) return false
  if (sample.width !== region.width) sample.width = region.width
  if (sample.height !== region.height) sample.height = region.height
  context.setTransform?.(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, region.width, region.height)

  const style = getComputedStyle(element)
  const fit = style.objectFit || 'fill'
  let drawWidth = bounds.width
  let drawHeight = bounds.height
  if (fit !== 'fill') {
    const scaleX = bounds.width / size.width
    const scaleY = bounds.height / size.height
    const contain = Math.min(scaleX, scaleY)
    const scale =
      fit === 'cover'
        ? Math.max(scaleX, scaleY)
        : fit === 'none'
          ? 1
          : fit === 'scale-down'
            ? Math.min(1, contain)
            : contain
    drawWidth = size.width * scale
    drawHeight = size.height * scale
  }
  const positions = (style.objectPosition || '50% 50%').split(/\s+/)
  const x = bounds.left + positionOffset(positions[0], bounds.width - drawWidth)
  const y = bounds.top + positionOffset(positions[1], bounds.height - drawHeight)
  try {
    const scaleX = size.width / drawWidth
    const scaleY = size.height / drawHeight
    const sourceX = (region.x - x) * scaleX
    const sourceY = (region.y - y) * scaleY
    const sourceWidth = region.width * scaleX
    const sourceHeight = region.height * scaleY
    if (
      fit === 'fill' &&
      sourceX >= 0 &&
      sourceY >= 0 &&
      sourceWidth >= 0 &&
      sourceHeight >= 0 &&
      sourceX + sourceWidth <= size.width + 0.001 &&
      sourceY + sourceHeight <= size.height + 0.001
    ) {
      context.drawImage(
        element,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        region.width,
        region.height
      )
    } else {
      context.drawImage(element, x - region.x, y - region.y, drawWidth, drawHeight)
    }
  } catch {
    return false
  }
  return true
}

/**
 * Samples a marked image, video, canvas or generic container into the pane's
 * viewport region and renders it through the shared WebGL refraction path.
 * Sampling stops while the document is hidden, while the pane is offscreen,
 * and for video while it is paused or ended. A canvas marked
 * `data-liquid-glass-static` on itself or on an ancestor is painted once per
 * resize or viewport change instead of every frame. A generic container
 * samples its own CSS background only; unsupported backgrounds fall back.
 */
export function useMediaOptics(options: MediaOpticsOptions): boolean {
  const { enabled, root, canvas, source } = options
  const [ready, setReady] = useState(false)
  const optics = useRef<Optics>({
    borderRadius: options.borderRadius,
    distortionScale: options.distortionScale,
    redOffset: options.redOffset,
    greenOffset: options.greenOffset,
    blueOffset: options.blueOffset,
  })
  const redraw = useRef<(() => void) | null>(null)

  useEffect(() => {
    optics.current = {
      borderRadius: options.borderRadius,
      distortionScale: options.distortionScale,
      redOffset: options.redOffset,
      greenOffset: options.greenOffset,
      blueOffset: options.blueOffset,
    }
    redraw.current?.()
  }, [
    options.borderRadius,
    options.distortionScale,
    options.redOffset,
    options.greenOffset,
    options.blueOffset,
  ])

  const sourceKind = source?.kind ?? null
  const sourceElement = source && source.kind !== 'element' ? source.element : null
  const revision = useRef(0)

  useEffect(() => {
    setReady(false)
    redraw.current = null
    const element = root.current
    const output = canvas.current
    if (!enabled || !element || !output || !source) return
    let cancelled = false
    let cleanup: (() => void) | undefined
    const start = (runtime: StandaloneOpticsRuntime): (() => void) | undefined => {
    const renderer = runtime.createWebGLRefraction(output)
    if (!renderer) return
    const media = source
    const target = media.element
    let disposed = false
    let intersecting = true
    let drawFrame: number | undefined
    let videoCallback: number | undefined
    let loopFrame: number | undefined
    let revisionCount = revision.current
    let capture: ContainerCapture | null = null
    let painter: ContainerBackdropPainter | null = null
    let captureGeneration = 0
    function disposeLazyCapture(): void {
      captureGeneration += 1
      capture?.dispose()
      capture = null
      painter?.dispose()
      painter = null
      delete lazyCapture.capture
      lazyCapture.status = 'idle'
    }
    const lazyCapture: LazyContainerCapture = {
      status: 'idle',
      dispose: disposeLazyCapture,
    }
    const sample = document.createElement('canvas')
    const context = sample.getContext('2d')
    if (!context) {
      renderer.dispose()
      return
    }

    const canRun = () => !disposed && !document.hidden && intersecting

    const drawNow = (): boolean => {
      if (disposed) return false
      const rect = element.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return false
      const currentOptics = optics.current
      const maxShift = Math.max(
        Math.abs(currentOptics.distortionScale + currentOptics.redOffset),
        Math.abs(currentOptics.distortionScale + currentOptics.greenOffset),
        Math.abs(currentOptics.distortionScale + currentOptics.blueOffset)
      )
      const apron = Math.max(24, Math.ceil(maxShift * 0.12) + 4)
      const region: MediaBackdropRegion = {
        x: Math.floor(rect.left - apron),
        y: Math.floor(rect.top - apron),
        width: Math.max(1, Math.ceil(rect.width + apron * 2)),
        height: Math.max(1, Math.ceil(rect.height + apron * 2)),
      }
      let drawn = true
      if (media.kind === 'element') {
        if (sample.width !== region.width) sample.width = region.width
        if (sample.height !== region.height) sample.height = region.height
        drawn = capture
          ? capture.draw(context, region).status === 'ready'
          : painter !== null && painter.paint(context, region) === 'ready'
      } else {
        drawn = drawMedia(context, sample, media, region)
      }
      if (!drawn) {
        if (!disposed) setReady(false)
        return false
      }
      revisionCount += 1
      revision.current = revisionCount
      let rendered = false
      try {
        rendered = renderer.render(sample, {
          left: rect.left - region.x,
          top: rect.top - region.y,
          width: rect.width,
          height: rect.height,
          viewportWidth: region.width,
          viewportHeight: region.height,
          borderRadius: currentOptics.borderRadius,
          distortionScale: currentOptics.distortionScale,
          redOffset: currentOptics.redOffset,
          greenOffset: currentOptics.greenOffset,
          blueOffset: currentOptics.blueOffset,
          frameId: revisionCount,
        })
      } catch {
        rendered = false
      }
      if (!disposed) setReady(rendered)
      return rendered
    }

    const cancelDrawFrame = () => {
      if (drawFrame !== undefined) cancelAnimationFrame(drawFrame)
      drawFrame = undefined
    }
    const scheduleDraw = () => {
      if (disposed || drawFrame !== undefined) return
      drawFrame = requestAnimationFrame(() => {
        drawFrame = undefined
        if (!canRun()) return
        const rendered = drawNow()
        if (rendered && media.kind === 'element' && capture?.isLive() && loopFrame === undefined) {
          scheduleElementLoop()
        }
      })
    }
    const onContainerUpdate = () => {
      if (!canRun()) return
      scheduleDraw()
      if (media.kind !== 'element') return
      if (capture?.isLive()) scheduleElementLoop()
      else if (loopFrame !== undefined) {
        cancelAnimationFrame(loopFrame)
        loopFrame = undefined
      }
    }
    const startLazyContainerCapture = () => {
      if (media.kind !== 'element') return
      const generation = ++captureGeneration
      lazyCapture.status = 'loading'
      const markUnsupported = () => {
        if (disposed || generation !== captureGeneration) return
        lazyCapture.status = 'unsupported'
        delete lazyCapture.capture
        if (canRun()) scheduleDraw()
      }
      void import('./container-capture').then((containerCaptureModule) => {
        if (disposed || generation !== captureGeneration) return
        let created: ContainerCapture | null = null
        try {
          created = containerCaptureModule.createContainerCapture(target, () => {
            if (created !== null && capture !== created) return
            onContainerUpdate()
          })
        } catch {
          markUnsupported()
          return
        }
        if (disposed || generation !== captureGeneration) {
          created.dispose()
          return
        }
        capture = created
        lazyCapture.status = 'ready'
        lazyCapture.capture = created
        if (painter) {
          painter.dispose()
          painter = null
        }
        onContainerUpdate()
      }, markUnsupported)
    }
    if (media.kind === 'element') {
      painter = runtime.createContainerBackdropPainter(target, onContainerUpdate)
      startLazyContainerCapture()
    }
    redraw.current = () => {
      if (canRun()) {
        drawNow()
      }
    }

    const cancelVideoLoop = () => {
      if (videoCallback !== undefined) {
        if (
          target instanceof HTMLVideoElement &&
          typeof target.cancelVideoFrameCallback === 'function'
        ) {
          target.cancelVideoFrameCallback(videoCallback)
        }
      }
      videoCallback = undefined
      if (loopFrame !== undefined) cancelAnimationFrame(loopFrame)
      loopFrame = undefined
    }

    const scheduleVideo = () => {
      if (!canRun() || !(target instanceof HTMLVideoElement)) return
      if (!isLiveVideo(target)) return
      if (typeof target.requestVideoFrameCallback === 'function') {
        if (videoCallback !== undefined) return
        videoCallback = target.requestVideoFrameCallback(() => {
          videoCallback = undefined
          if (!canRun() || !isLiveVideo(target)) return
          drawNow()
          scheduleVideo()
        })
        return
      }
      if (loopFrame !== undefined) return
      loopFrame = requestAnimationFrame(() => {
        loopFrame = undefined
        if (!canRun() || !isLiveVideo(target)) return
        drawNow()
        scheduleVideo()
      })
    }

    const scheduleCanvasLoop = () => {
      if (!canRun() || !(target instanceof HTMLCanvasElement)) return
      if (isStaticCanvas(target)) return
      if (loopFrame !== undefined) return
      loopFrame = requestAnimationFrame(() => {
        loopFrame = undefined
        if (!canRun() || !(target instanceof HTMLCanvasElement)) return
        if (isStaticCanvas(target)) {
          drawNow()
          return
        }
        drawNow()
        scheduleCanvasLoop()
      })
    }

    const scheduleElementLoop = () => {
      if (!canRun() || media.kind !== 'element' || !capture?.isLive()) return
      if (loopFrame !== undefined) return
      loopFrame = requestAnimationFrame(() => {
        loopFrame = undefined
        if (!canRun() || media.kind !== 'element') return
        drawNow()
        scheduleElementLoop()
      })
    }

    const resumeLoop = () => {
      if (!canRun()) return
      if (media.kind === 'video') {
        if (!isLiveVideo(target as HTMLVideoElement)) return
        scheduleVideo()
      } else if (media.kind === 'canvas') {
        scheduleCanvasLoop()
      } else if (media.kind === 'element') {
        if (capture?.isLive()) scheduleElementLoop()
      }
    }

    const pauseLoop = () => {
      cancelDrawFrame()
      cancelVideoLoop()
    }

    const onViewportChange = () => {
      if (canRun()) scheduleDraw()
    }
    const onVisibility = () => {
      if (document.hidden) pauseLoop()
      else {
        scheduleDraw()
        resumeLoop()
      }
    }
    const onImageLoad = () => {
      if (canRun()) scheduleDraw()
    }
    const onVideoPlay = () => {
      if (!canRun()) return
      scheduleVideo()
    }
    const onVideoFrameReady = () => {
      if (canRun()) scheduleDraw()
    }
    const onVideoPause = () => {
      if (!canRun()) return
      cancelVideoLoop()
    }
    const onStaticChange = () => {
      if (!canRun()) return
      cancelVideoLoop()
      cancelDrawFrame()
      if (target instanceof HTMLCanvasElement) {
        if (isStaticCanvas(target)) {
          drawNow()
        } else {
          drawNow()
          scheduleCanvasLoop()
        }
      }
    }

    window.addEventListener('scroll', onViewportChange, { capture: true, passive: true })
    window.addEventListener('resize', onViewportChange)
    document.addEventListener('visibilitychange', onVisibility)
    let paneObserver: MutationObserver | undefined
    if (typeof MutationObserver !== 'undefined') {
      paneObserver = new MutationObserver(onViewportChange)
      paneObserver.observe(element, { attributes: true, attributeFilter: ['style', 'class'] })
    }

    let resizeObserver: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(onViewportChange)
      resizeObserver.observe(element)
      resizeObserver.observe(target)
    }
    let intersectionObserver: IntersectionObserver | undefined
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver((entries) => {
        const entry = entries[0]
        intersecting = entry ? entry.isIntersecting : true
        if (intersecting) {
          scheduleDraw()
          resumeLoop()
        } else pauseLoop()
      })
      intersectionObserver.observe(element)
    }
    let attributeObserver: MutationObserver | undefined

    if (media.kind === 'image') {
      target.addEventListener('load', onImageLoad)
      target.addEventListener('error', onImageLoad)
    } else if (media.kind === 'video') {
      const video = target as HTMLVideoElement
      video.addEventListener('play', onVideoPlay)
      video.addEventListener('playing', onVideoPlay)
      video.addEventListener('seeking', onVideoFrameReady)
      video.addEventListener('seeked', onVideoFrameReady)
      video.addEventListener('loadeddata', onVideoFrameReady)
      video.addEventListener('pause', onVideoPause)
      video.addEventListener('ended', onVideoPause)
    } else if (media.kind === 'canvas') {
      attributeObserver = new MutationObserver(onStaticChange)
      let node: Element | null = target
      const root = target.ownerDocument.documentElement
      while (node) {
        attributeObserver.observe(node, {
          attributes: true,
          attributeFilter: ['data-liquid-glass-static'],
        })
        if (node === root) break
        node = node.parentElement
      }
    } else {
      attributeObserver = new MutationObserver(() => {
        if (canRun()) scheduleDraw()
      })
      attributeObserver.observe(target, {
        attributes: true,
        attributeFilter: ['style', 'class'],
      })
    }

    if (canRun()) {
      if (media.kind === 'image') {
        drawNow()
      } else if (media.kind === 'video') {
        drawNow()
        if (isLiveVideo(target as HTMLVideoElement)) scheduleVideo()
      } else if (media.kind === 'canvas') {
        drawNow()
        if (!isStaticCanvas(target as HTMLCanvasElement)) scheduleCanvasLoop()
      } else {
        drawNow()
        scheduleElementLoop()
      }
    }

    return () => {
      disposed = true
      redraw.current = null
      lazyCapture.dispose()
      cancelDrawFrame()
      cancelVideoLoop()
      window.removeEventListener('scroll', onViewportChange, true)
      window.removeEventListener('resize', onViewportChange)
      document.removeEventListener('visibilitychange', onVisibility)
      paneObserver?.disconnect()
      resizeObserver?.disconnect()
      intersectionObserver?.disconnect()
      attributeObserver?.disconnect()
      if (media.kind === 'image') {
        target.removeEventListener('load', onImageLoad)
        target.removeEventListener('error', onImageLoad)
      } else if (media.kind === 'video') {
        const video = target as HTMLVideoElement
        video.removeEventListener('play', onVideoPlay)
        video.removeEventListener('playing', onVideoPlay)
        video.removeEventListener('seeking', onVideoFrameReady)
        video.removeEventListener('seeked', onVideoFrameReady)
        video.removeEventListener('loadeddata', onVideoFrameReady)
        video.removeEventListener('pause', onVideoPause)
        video.removeEventListener('ended', onVideoPause)
      }
      renderer.dispose()
    }
    }
    const existing = currentStandaloneOpticsRuntime()
    if (existing) {
      cleanup = start(existing)
      return () => {
        cancelled = true
        redraw.current = null
        cleanup?.()
      }
    }
    void loadStandaloneOpticsRuntime().then(
      (runtime) => {
        if (cancelled) return
        cleanup = start(runtime)
      },
      () => {
        if (!cancelled) setReady(false)
      }
    )
    return () => {
      cancelled = true
      redraw.current = null
      cleanup?.()
    }
  }, [enabled, root, canvas, sourceKind, sourceElement, source])

  return ready
}
