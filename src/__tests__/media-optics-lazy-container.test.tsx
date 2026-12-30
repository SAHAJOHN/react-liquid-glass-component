import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setStandaloneOpticsRuntimeForTests } from '../standalone-optics-loader'
import * as backdropModule from '../container-backdrop'
import type { MediaOpticsOptions } from '../media-optics'
import type { BackdropSource } from '../backdrop-target'
import * as refraction from '../webgl-refraction'
import type { ContainerCapture, ContainerCaptureResult } from '../container-capture'

const lazyState = vi.hoisted(() => {
  const state = {
    gate: null as Promise<void> | null,
    rejectImport: false,
    live: false,
    captures: [] as Array<{
      element: HTMLElement
      onUpdate: () => void
      draw: ReturnType<typeof vi.fn>
      isLive: ReturnType<typeof vi.fn>
      dispose: ReturnType<typeof vi.fn>
    }>,
    createContainerCapture: null as unknown as ReturnType<typeof vi.fn>,
    render: null as unknown as ReturnType<typeof vi.fn>,
    rendererDispose: null as unknown as ReturnType<typeof vi.fn>,
  }
  state.createContainerCapture = vi.fn((element: HTMLElement, onUpdate: () => void) => {
    const instance = {
      element,
      onUpdate,
      draw: vi.fn(() => ({ status: 'ready', route: 'snapshot' }) as ContainerCaptureResult),
      isLive: vi.fn(() => state.live),
      dispose: vi.fn(),
    }
    state.captures.push(instance)
    return {
      draw: instance.draw as ContainerCapture['draw'],
      isLive: instance.isLive as ContainerCapture['isLive'],
      dispose: instance.dispose as ContainerCapture['dispose'],
    } satisfies ContainerCapture
  })
  state.render = vi.fn(() => true)
  state.rendererDispose = vi.fn()
  return state
})

vi.mock('../container-capture', async () => {
  if (lazyState.gate) await lazyState.gate
  if (lazyState.rejectImport) throw new Error('container chunk failed to load')
  return { createContainerCapture: lazyState.createContainerCapture }
})

vi.mock('../webgl-refraction', () => ({
  createWebGLRefraction: () => ({
    render: lazyState.render,
    dispose: lazyState.rendererDispose,
  }),
}))

const context = {
  setTransform: vi.fn(),
  clearRect: vi.fn(),
  drawImage: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  beginPath: vi.fn(),
  rect: vi.fn(),
  clip: vi.fn(),
  fillRect: vi.fn(),
  createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
}

function options(source: BackdropSource): MediaOpticsOptions {
  const root = { current: document.createElement('div') }
  const canvas = { current: document.createElement('canvas') }
  vi.spyOn(root.current, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 80, 40))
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
  }
}

function simpleBackground(element: HTMLElement) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400))
  vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
    backgroundColor: 'rgb(20, 40, 60)',
    backgroundImage: 'none',
    backgroundSize: 'auto',
    backgroundPosition: '50% 50%',
    backgroundRepeat: 'repeat',
  } as unknown as CSSStyleDeclaration)
}

async function loadUseMediaOptics() {
  vi.resetModules()
  const loader = await import('../standalone-optics-loader')
  loader.setStandaloneOpticsRuntimeForTests({
    createWebGLRefraction: (
      ...args: Parameters<typeof refraction.createWebGLRefraction>
    ) => refraction.createWebGLRefraction(...args),
    createContainerBackdropPainter: (
      ...args: Parameters<typeof backdropModule.createContainerBackdropPainter>
    ) => backdropModule.createContainerBackdropPainter(...args),
  } as never)
  const mod = await import('../media-optics')
  return mod.useMediaOptics
}

describe('lazy container capture in media optics', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextId: number
  let gate: { promise: Promise<void>; resolve: () => void }
  const tick = () =>
    act(() => {
      const pending = [...callbacks.values()]
      callbacks.clear()
      pending.forEach((callback) => callback(100))
    })
  const flushImport = async () => {
    await act(async () => {
      for (let attempt = 0; attempt < 20; attempt += 1) await Promise.resolve()
    })
  }
  const resolveGate = async () => {
    gate.resolve()
    await flushImport()
  }

  beforeEach(() => {
    setStandaloneOpticsRuntimeForTests({
      createWebGLRefraction: (
        ...args: Parameters<typeof refraction.createWebGLRefraction>
      ) => refraction.createWebGLRefraction(...args),
      createContainerBackdropPainter: (
        ...args: Parameters<typeof backdropModule.createContainerBackdropPainter>
      ) => backdropModule.createContainerBackdropPainter(...args),
    } as never)
    let resolveGateFn!: () => void
    const promise = new Promise<void>((resolve) => {
      resolveGateFn = resolve
    })
    gate = { promise, resolve: resolveGateFn }
    lazyState.gate = promise
    lazyState.rejectImport = false
    lazyState.live = false
    lazyState.captures.length = 0
    lazyState.createContainerCapture.mockClear()
    lazyState.render.mockClear()
    lazyState.rendererDispose.mockClear()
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
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
    vi.resetModules()
    document.body.replaceChildren()
  })

  it('falls back to the CSS painter when the chunk import rejects', async () => {
    lazyState.rejectImport = true
    const useMediaOptics = await loadUseMediaOptics()
    const element = document.createElement('div')
    document.body.append(element)
    simpleBackground(element)
    const opts = options({ kind: 'element', element })
    const { result, unmount } = renderHook(() => useMediaOptics(opts))
    expect(lazyState.render).toHaveBeenCalledOnce()

    await resolveGate()
    expect(lazyState.createContainerCapture).not.toHaveBeenCalled()
    expect(lazyState.captures).toHaveLength(0)
    tick()
    expect(lazyState.render).toHaveBeenCalledTimes(2)
    expect(result.current).toBe(true)
    unmount()
    expect(lazyState.rendererDispose).toHaveBeenCalledOnce()
  })

  it('creates the container capture only after the dynamic import resolves', async () => {
    const useMediaOptics = await loadUseMediaOptics()
    const element = document.createElement('div')
    document.body.append(element)
    const opts = options({ kind: 'element', element })
    const { result, unmount } = renderHook(() => useMediaOptics(opts))
    expect(lazyState.createContainerCapture).not.toHaveBeenCalled()
    expect(lazyState.render).not.toHaveBeenCalled()
    expect(result.current).toBe(false)

    await resolveGate()
    expect(lazyState.createContainerCapture).toHaveBeenCalledOnce()
    expect(lazyState.createContainerCapture).toHaveBeenCalledWith(element, expect.any(Function))
    expect(lazyState.captures).toHaveLength(1)

    tick()
    expect(lazyState.captures[0]?.draw).toHaveBeenCalled()
    expect(lazyState.render).toHaveBeenCalledOnce()
    expect(result.current).toBe(true)
    expect(callbacks.size).toBe(0)
    unmount()
  })

  it('starts the live loop after the lazy capture reports live content', async () => {
    lazyState.live = true
    const useMediaOptics = await loadUseMediaOptics()
    const element = document.createElement('div')
    document.body.append(element)
    const opts = options({ kind: 'element', element })
    const { unmount } = renderHook(() => useMediaOptics(opts))
    expect(callbacks.size).toBe(0)

    await resolveGate()
    tick()
    expect(lazyState.captures[0]?.draw).toHaveBeenCalled()
    expect(callbacks.size).toBe(1)
    const drawsBefore = lazyState.captures[0]?.draw.mock.calls.length ?? 0
    tick()
    expect(lazyState.captures[0]?.draw.mock.calls.length).toBe(drawsBefore + 1)
    expect(callbacks.size).toBe(1)
    unmount()
    expect(lazyState.captures[0]?.dispose).toHaveBeenCalledOnce()
  })

  it('paints the synchronous CSS background fast path while the import is pending', async () => {
    const useMediaOptics = await loadUseMediaOptics()
    const element = document.createElement('div')
    document.body.append(element)
    simpleBackground(element)
    const opts = options({ kind: 'element', element })
    const { result, unmount } = renderHook(() => useMediaOptics(opts))
    expect(lazyState.createContainerCapture).not.toHaveBeenCalled()
    expect(lazyState.render).toHaveBeenCalledOnce()
    expect(context.fillRect).toHaveBeenCalled()
    expect(result.current).toBe(true)

    await resolveGate()
    expect(lazyState.captures).toHaveLength(1)
    tick()
    expect(lazyState.captures[0]?.draw).toHaveBeenCalled()
    expect(lazyState.render).toHaveBeenCalledTimes(2)
    unmount()
  })

  it('does not create a capture when unmounted before the import resolves', async () => {
    const useMediaOptics = await loadUseMediaOptics()
    const element = document.createElement('div')
    document.body.append(element)
    const opts = options({ kind: 'element', element })
    const { unmount } = renderHook(() => useMediaOptics(opts))
    unmount()
    expect(lazyState.rendererDispose).toHaveBeenCalledOnce()

    await resolveGate()
    expect(lazyState.createContainerCapture).not.toHaveBeenCalled()
    expect(lazyState.captures).toHaveLength(0)
    tick()
    expect(lazyState.render).not.toHaveBeenCalled()
  })

  it('disposes the capture after resolve and ignores stale updates', async () => {
    const useMediaOptics = await loadUseMediaOptics()
    const element = document.createElement('div')
    document.body.append(element)
    const opts = options({ kind: 'element', element })
    const { unmount } = renderHook(() => useMediaOptics(opts))
    await resolveGate()
    tick()
    const instance = lazyState.captures[0]
    expect(instance?.draw).toHaveBeenCalled()
    const drawsBefore = instance?.draw.mock.calls.length ?? 0

    unmount()
    expect(instance?.dispose).toHaveBeenCalledOnce()
    act(() => instance?.onUpdate())
    tick()
    expect(instance?.draw.mock.calls.length).toBe(drawsBefore)
  })

  it('creates and disposes fresh captures across repeated mounts', async () => {
    const useMediaOptics = await loadUseMediaOptics()
    const element = document.createElement('div')
    document.body.append(element)
    const firstOpts = options({ kind: 'element', element })
    const first = renderHook(() => useMediaOptics(firstOpts))
    await resolveGate()
    tick()
    expect(lazyState.captures).toHaveLength(1)
    first.unmount()
    expect(lazyState.captures[0]?.dispose).toHaveBeenCalledOnce()

    const secondOpts = options({ kind: 'element', element })
    const second = renderHook(() => useMediaOptics(secondOpts))
    await flushImport()
    expect(lazyState.captures).toHaveLength(2)
    expect(lazyState.captures[1]).not.toBe(lazyState.captures[0])
    tick()
    expect(lazyState.captures[1]?.draw).toHaveBeenCalled()
    second.unmount()
    expect(lazyState.captures[1]?.dispose).toHaveBeenCalledOnce()
    expect(lazyState.captures[0]?.dispose).toHaveBeenCalledOnce()
    expect(lazyState.createContainerCapture).toHaveBeenCalledTimes(2)
  })
})
