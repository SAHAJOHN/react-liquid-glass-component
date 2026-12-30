import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setStandaloneOpticsRuntimeForTests } from '../standalone-optics-loader'
import * as backdropModule from '../container-backdrop'
import { useMediaOptics, type MediaOpticsOptions } from '../media-optics'
import * as refraction from '../webgl-refraction'
import type { WebGLRefraction } from '../webgl-refraction'
import type { BackdropSource } from '../backdrop-target'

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

function options(
  source: BackdropSource,
  overrides: Partial<MediaOpticsOptions> = {}
): MediaOpticsOptions {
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
    ...overrides,
  }
}

function imageBackdrop(): BackdropSource {
  const image = document.createElement('img')
  Object.defineProperties(image, {
    complete: { configurable: true, value: true },
    naturalWidth: { configurable: true, value: 100 },
    naturalHeight: { configurable: true, value: 100 },
  })
  vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400))
  return { kind: 'image', element: image }
}

describe('media optics for images', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextId: number
  const render = vi.fn<WebGLRefraction['render']>(() => true)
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
    context.setTransform.mockClear()
    context.clearRect.mockClear()
    context.drawImage.mockClear()
    callbacks = new Map()
    nextId = 0
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callbacks.set(++nextId, callback)
      return nextId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }))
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

  it('selects media mode for a marked image and renders through WebGL', () => {
    const source = imageBackdrop()
    const opts = options(source)
    const { result } = renderHook(() => useMediaOptics(opts))
    expect(render).toHaveBeenCalledOnce()
    expect(context.drawImage).toHaveBeenCalledOnce()
    expect(render.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        left: 26,
        top: 26,
        width: 80,
        height: 40,
      })
    )
    expect(result.current).toBe(true)
  })

  it('does not use DOM capture or html2canvas timers', () => {
    const source = imageBackdrop()
    const opts = options(source)
    vi.useFakeTimers()
    renderHook(() => useMediaOptics(opts))
    expect(vi.getTimerCount()).toBe(0)
    const sourceText = context.drawImage.mock.calls[0]?.[0]
    expect(sourceText).toBe(source.element)
    vi.useRealTimers()
  })

  it('recomputes the region on resize and scroll', () => {
    const source = imageBackdrop()
    const opts = options(source)
    const rootRect = vi
      .spyOn(opts.root.current!, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(100, 100, 80, 40))
    renderHook(() => useMediaOptics(opts))
    const first = render.mock.calls[0]?.[1]
    rootRect.mockReturnValue(new DOMRect(40, 60, 120, 50))
    act(() => window.dispatchEvent(new Event('resize')))
    tick()
    const lastCall = render.mock.calls[render.mock.calls.length - 1]
    const second = lastCall?.[1]
    if (!first || !second) throw new Error('Missing render calls')
    expect(second.width).toBe(120)
    expect(second.height).toBe(50)
    expect(second.viewportWidth ?? 0).toBeGreaterThan(first.viewportWidth ?? 0)
    expect(second.viewportHeight ?? 0).toBeGreaterThan(first.viewportHeight ?? 0)
  })

  it('recomputes the region when the pane style moves', async () => {
    const source = imageBackdrop()
    const opts = options(source)
    const rootRect = vi
      .spyOn(opts.root.current!, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(100, 100, 80, 40))
    document.body.append(opts.root.current!)
    const { unmount } = renderHook(() => useMediaOptics(opts))
    expect(render).toHaveBeenCalledTimes(1)
    context.drawImage.mockClear()
    await act(async () => {
      rootRect.mockReturnValue(new DOMRect(150, 120, 80, 40))
      opts.root.current!.style.transform = 'translateX(50px)'
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    tick()
    expect(render).toHaveBeenCalledTimes(2)
    expect(context.drawImage).toHaveBeenCalled()
    unmount()
    opts.root.current!.remove()
  })

  it('disposes renderer resources on unmount', () => {
    const source = imageBackdrop()
    const opts = options(source)
    const { unmount } = renderHook(() => useMediaOptics(opts))
    expect(dispose).not.toHaveBeenCalled()
    unmount()
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('falls back cleanly when renderer creation fails or samples fail', () => {
    const source = imageBackdrop()
    vi.mocked(refraction.createWebGLRefraction).mockReturnValueOnce(null)
    const failedOptions = options(source)
    const failed = renderHook(() => useMediaOptics(failedOptions))
    expect(failed.result.current).toBe(false)
    failed.unmount()

    render.mockReturnValue(false)
    const lostOptions = options(source)
    const lost = renderHook(() => useMediaOptics(lostOptions))
    expect(lost.result.current).toBe(false)
    lost.unmount()
    expect(dispose).toHaveBeenCalled()
  })

  it('samples a marked generic container background through WebGL', () => {
    const container = document.createElement('div')
    document.body.append(container)
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400))
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      backgroundColor: 'rgb(20, 40, 60)',
      backgroundImage: 'none',
      backgroundSize: 'auto',
      backgroundPosition: '50% 50%',
      backgroundRepeat: 'repeat',
    } as unknown as CSSStyleDeclaration)
    const opts = options({ kind: 'element', element: container })
    const { result, unmount } = renderHook(() => useMediaOptics(opts))
    expect(render).toHaveBeenCalledOnce()
    expect(result.current).toBe(true)
    expect(context.fillRect).toHaveBeenCalled()
    unmount()
    container.remove()
  })

  it('falls back when a marked container has an unsupported background', () => {
    const container = document.createElement('div')
    document.body.append(container)
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400))
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      backgroundColor: 'rgba(0, 0, 0, 0)',
      backgroundImage: 'radial-gradient(circle, red, blue)',
      backgroundSize: 'auto',
      backgroundPosition: '50% 50%',
      backgroundRepeat: 'repeat',
    } as unknown as CSSStyleDeclaration)
    const opts = options({ kind: 'element', element: container })
    const { result, unmount } = renderHook(() => useMediaOptics(opts))
    expect(result.current).toBe(false)
    expect(render).not.toHaveBeenCalled()
    unmount()
    container.remove()
  })
})
