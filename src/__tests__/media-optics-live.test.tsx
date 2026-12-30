import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setStandaloneOpticsRuntimeForTests } from '../standalone-optics-loader'
import * as backdropModule from '../container-backdrop'
import { useMediaOptics, type MediaOpticsOptions } from '../media-optics'
import * as refraction from '../webgl-refraction'
import type { BackdropSource } from '../backdrop-target'

const context = {
  setTransform: vi.fn(),
  clearRect: vi.fn(),
  drawImage: vi.fn(),
}

function baseOptions(
  source: BackdropSource,
  overrides: Partial<MediaOpticsOptions> = {}
): MediaOpticsOptions {
  const root = { current: document.createElement('div') }
  const canvas = { current: document.createElement('canvas') }
  vi.spyOn(root.current, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 50, 80, 40))
  return {
    enabled: true,
    root: root as MediaOpticsOptions['root'],
    canvas: canvas as MediaOpticsOptions['canvas'],
    source,
    borderRadius: 20,
    distortionScale: -180,
    redOffset: 0,
    greenOffset: 0,
    blueOffset: 0,
    ...overrides,
  }
}

function videoSource(canPlay: boolean) {
  const video = document.createElement('video')
  Object.defineProperties(video, {
    readyState: { configurable: true, value: 2 },
    videoWidth: { configurable: true, value: 160 },
    videoHeight: { configurable: true, value: 90 },
    paused: { configurable: true, value: !canPlay },
  })
  vi.spyOn(video, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400))
  let nextFrame: (() => void) | undefined
  const cancel = vi.fn()
  video.requestVideoFrameCallback = vi.fn((callback: VideoFrameRequestCallback) => {
    nextFrame = () => callback(0, {} as VideoFrameCallbackMetadata)
    return 1
  })
  video.cancelVideoFrameCallback = cancel
  return {
    source: { kind: 'video' as const, element: video } satisfies BackdropSource,
    fireFrame: () => nextFrame?.(),
    cancel,
    video,
  }
}

function canvasSource(staticCanvas = false) {
  const canvas = document.createElement('canvas')
  canvas.width = 100
  canvas.height = 60
  if (staticCanvas) canvas.setAttribute('data-liquid-glass-static', '')
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 200))
  return { source: { kind: 'canvas' as const, element: canvas } satisfies BackdropSource, canvas }
}

describe('live media optics', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextId: number
  const render = vi.fn(() => true)
  const dispose = vi.fn()
  const tick = () =>
    act(() => {
      const pending = [...callbacks.values()]
      callbacks.clear()
      pending.forEach((callback) => callback(100))
    })

  beforeEach(() => {
    setStandaloneOpticsRuntimeForTests({
      createWebGLRefraction: (
        ...args: Parameters<typeof refraction.createWebGLRefraction>
      ) => refraction.createWebGLRefraction(...args),
      createContainerBackdropPainter: (
        ...args: Parameters<typeof backdropModule.createContainerBackdropPainter>
      ) => backdropModule.createContainerBackdropPainter(...args),
    } as never)
    render.mockClear()
    dispose.mockClear()
    callbacks = new Map()
    nextId = 0
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callbacks.set(++nextId, callback)
      return nextId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
    vi.stubGlobal('IntersectionObserver', undefined)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      kind: string
    ) {
      return kind === '2d' ? (context as unknown as CanvasRenderingContext2D) : null
    } as typeof HTMLCanvasElement.prototype.getContext)
    vi.spyOn(refraction, 'createWebGLRefraction').mockReturnValue({ render, dispose })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('drives video renders from frame callbacks only while playing', () => {
    const media = videoSource(true)
    const opts = baseOptions(media.source)
    const { unmount } = renderHook(() => useMediaOptics(opts))
    expect(media.video.requestVideoFrameCallback).toHaveBeenCalled()
    const before = render.mock.calls.length
    act(() => media.fireFrame())
    expect(render.mock.calls.length).toBe(before + 1)
    unmount()
  })

  it('stops video requests on pause and resumes on play', () => {
    const media = videoSource(true)
    const opts = baseOptions(media.source)
    renderHook(() => useMediaOptics(opts))
    Object.defineProperty(media.video, 'paused', { configurable: true, value: true })
    act(() => {
      media.video.dispatchEvent(new Event('pause'))
    })
    const calls = vi.mocked(media.video.requestVideoFrameCallback).mock.calls.length
    tick()
    expect(media.video.requestVideoFrameCallback).toHaveBeenCalledTimes(calls)
    expect(callbacks.size).toBe(0)
    Object.defineProperty(media.video, 'paused', { configurable: true, value: false })
    act(() => {
      media.video.dispatchEvent(new Event('play'))
    })
    expect(media.video.requestVideoFrameCallback).toHaveBeenCalledTimes(calls + 1)
  })

  it('stops while the document is hidden and restores on visibility', () => {
    const media = videoSource(true)
    const opts = baseOptions(media.source)
    renderHook(() => useMediaOptics(opts))
    const hidden = vi.spyOn(document, 'hidden', 'get')
    hidden.mockReturnValue(true)
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    expect(callbacks.size).toBe(0)
    const calls = vi.mocked(media.video.requestVideoFrameCallback).mock.calls.length
    hidden.mockReturnValue(false)
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    expect(media.video.requestVideoFrameCallback).toHaveBeenCalledTimes(calls + 1)
  })

  it('samples live canvases every frame and static canvases only once', () => {
    const live = canvasSource(false)
    const liveOpts = baseOptions(live.source)
    const liveHook = renderHook(() => useMediaOptics(liveOpts))
    const before = render.mock.calls.length
    tick()
    expect(render.mock.calls.length).toBe(before + 1)
    expect(callbacks.size).toBe(1)
    liveHook.unmount()

    render.mockClear()
    callbacks.clear()
    const still = canvasSource(true)
    const stillOpts = baseOptions(still.source)
    renderHook(() => useMediaOptics(stillOpts))
    expect(render).toHaveBeenCalledOnce()
    expect(callbacks.size).toBe(0)
  })

  it('cancels callbacks and observers on cleanup', () => {
    const media = videoSource(true)
    const opts = baseOptions(media.source)
    const { unmount } = renderHook(() => useMediaOptics(opts))
    unmount()
    expect(media.cancel).toHaveBeenCalled()
    expect(dispose).toHaveBeenCalledOnce()
    expect(callbacks.size).toBe(0)
  })

  it('inherits the static marker from an ancestor container and observes toggles', async () => {
    const container = document.createElement('div')
    container.setAttribute('data-liquid-glass-static', '')
    const still = canvasSource(false)
    container.append(still.canvas)
    document.body.append(container)
    const opts = baseOptions(still.source)
    const { unmount } = renderHook(() => useMediaOptics(opts))
    expect(render).toHaveBeenCalledOnce()
    expect(callbacks.size).toBe(0)

    await act(async () => {
      container.removeAttribute('data-liquid-glass-static')
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(callbacks.size).toBe(1)
    expect(render).toHaveBeenCalledTimes(2)
    tick()
    expect(render).toHaveBeenCalledTimes(3)
    expect(callbacks.size).toBe(1)

    await act(async () => {
      container.setAttribute('data-liquid-glass-static', '')
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(callbacks.size).toBe(0)
    unmount()
    container.remove()
  })
})
