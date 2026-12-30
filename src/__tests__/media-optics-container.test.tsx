import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setStandaloneOpticsRuntimeForTests } from '../standalone-optics-loader'
import * as backdropModule from '../container-backdrop'
import { useMediaOptics, type MediaOpticsOptions } from '../media-optics'
import * as refraction from '../webgl-refraction'
import * as captureModule from '../container-capture'
import type * as ContainerCaptureModule from '../container-capture'
import type { BackdropSource } from '../backdrop-target'

const captureState = vi.hoisted(() => ({
  draw: null as unknown as ReturnType<typeof vi.fn>,
  isLive: null as unknown as ReturnType<typeof vi.fn>,
  dispose: null as unknown as ReturnType<typeof vi.fn>,
  onUpdate: null as (() => void) | null,
}))

vi.mock('../container-capture', async (importOriginal) => {
  const actual = await importOriginal<typeof ContainerCaptureModule>()
  return {
    ...actual,
    createContainerCapture: vi.fn((_element: HTMLElement, onUpdate: () => void) => {
      captureState.onUpdate = onUpdate
      return {
        draw: captureState.draw,
        isLive: captureState.isLive,
        dispose: captureState.dispose,
      }
    }),
  }
})

const context = {
  setTransform: vi.fn(),
  clearRect: vi.fn(),
  drawImage: vi.fn(),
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

describe('media optics container live loop', () => {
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
  const settle = async () => {
    for (let index = 0; index < 20; index += 1) {
      await act(async () => {
        await Promise.resolve()
      })
    }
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
    captureState.draw = vi.fn(() => ({ status: 'ready', route: 'snapshot' }))
    captureState.isLive = vi.fn(() => true)
    captureState.dispose = vi.fn()
    captureState.onUpdate = null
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

  it('schedules element sampling frames while the container reports live content', async () => {
    const element = document.createElement('div')
    document.body.append(element)
    const opts = options({ kind: 'element', element })
    const { unmount } = renderHook(() => useMediaOptics(opts))
    await settle()
    expect(captureModule.createContainerCapture).toHaveBeenCalledOnce()
    tick()
    expect(captureState.draw).toHaveBeenCalled()
    expect(callbacks.size).toBe(1)
    const drawsBefore = captureState.draw.mock.calls.length
    tick()
    expect(captureState.draw.mock.calls.length).toBe(drawsBefore + 1)
    expect(callbacks.size).toBe(1)
    unmount()
    expect(captureState.dispose).toHaveBeenCalledOnce()
    element.remove()
  })

  it('stops the element loop when content becomes static and resumes on update', async () => {
    const element = document.createElement('div')
    document.body.append(element)
    const opts = options({ kind: 'element', element })
    const { unmount } = renderHook(() => useMediaOptics(opts))
    await settle()
    tick()
    expect(callbacks.size).toBe(1)
    captureState.isLive.mockReturnValue(false)
    act(() => captureState.onUpdate?.())
    tick()
    expect(callbacks.size).toBe(0)
    captureState.isLive.mockReturnValue(true)
    act(() => captureState.onUpdate?.())
    tick()
    expect(callbacks.size).toBe(1)
    unmount()
    element.remove()
  })

  it('does not start the loop for a static container', async () => {
    captureState.isLive.mockReturnValue(false)
    const element = document.createElement('div')
    document.body.append(element)
    const opts = options({ kind: 'element', element })
    const { unmount } = renderHook(() => useMediaOptics(opts))
    await settle()
    tick()
    expect(captureState.draw).toHaveBeenCalledOnce()
    expect(callbacks.size).toBe(0)
    unmount()
    element.remove()
  })

  it('starts the loop when a scheduled draw discovers live content', async () => {
    captureState.isLive.mockReturnValue(false)
    const element = document.createElement('div')
    document.body.append(element)
    const opts = options({ kind: 'element', element })
    const { unmount } = renderHook(() => useMediaOptics(opts))
    expect(callbacks.size).toBe(0)
    await settle()
    captureState.draw.mockImplementation(() => {
      captureState.isLive.mockReturnValue(true)
      return { status: 'ready', route: 'snapshot' }
    })
    act(() => captureState.onUpdate?.())
    tick()
    expect(callbacks.size).toBe(1)
    unmount()
    element.remove()
  })
})
