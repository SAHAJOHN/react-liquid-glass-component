import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CompiledScene, SceneFrame } from '../scene/types'

const compilerState = vi.hoisted(() => ({
  compile: vi.fn(),
  dispose: vi.fn(),
  invalidate: null as (() => void) | null,
  host: null as {
    current: unknown
    failureReason?: string | null
    request: () => void
  } | null,
}))
const rendererState = vi.hoisted(() => ({
  setScene: vi.fn(),
  render: vi.fn(),
  dispose: vi.fn(),
  create: vi.fn(),
}))
const loaderState = vi.hoisted(() => ({
  current3D: null as unknown,
  load3D: vi.fn(),
}))

vi.mock('../scene/dom-scene', () => ({
  createSceneCompiler: vi.fn((invalidate: () => void, ...args: unknown[]) => {
    compilerState.invalidate = invalidate
    compilerState.host = args[args.length - 1] as typeof compilerState.host
    return { compile: compilerState.compile, dispose: compilerState.dispose }
  }),
}))
vi.mock('../scene/renderer', () => ({
  createSceneRenderer: rendererState.create,
}))
vi.mock('../scene/scene-runtime-loader', () => ({
  currentScene3DRuntime: () => loaderState.current3D,
  loadScene3DRuntime: () => loaderState.load3D(),
}))

import {
  acquireContainerSnapshot,
  CONTAINER_SNAPSHOT_BUDGET,
  resetContainerSnapshotForTests,
} from '../container-snapshot'
import { FAILED_3D_RUNTIME_ISSUE, PENDING_3D_RUNTIME_ISSUE } from '../scene/scene-3d-host'

function compiled(overrides: Partial<CompiledScene> = {}): CompiledScene {
  return {
    scene: { background: [0, 0, 0, 0], items: [] },
    targets: [],
    issues: [],
    liveGeometry: false,
    samplingWatches: [],
    media: [],
    ...overrides,
  }
}

function canvasContext() {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D & {
    clearRect: ReturnType<typeof vi.fn>
    drawImage: ReturnType<typeof vi.fn>
  }
}

function container(width = 200, height = 100) {
  const element = document.createElement('div')
  const child = document.createElement('span')
  child.textContent = 'Child'
  element.append(child)
  document.body.append(element)
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 40, width, height))
  return element
}

function overflowContainer() {
  const element = document.createElement('div')
  const badge = document.createElement('span')
  badge.textContent = 'Badge'
  element.append(badge)
  document.body.append(element)
  const rootRect = vi
    .spyOn(element, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(30, 40, 200, 100))
  const badgeRect = vi
    .spyOn(badge, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(210, 120, 60, 40))
  return { element, badge, rootRect, badgeRect }
}

function mockStyles(styles: Map<Element, Record<string, string>>) {
  vi.spyOn(window, 'getComputedStyle').mockImplementation(((element: Element) => {
    const style = {
      overflowX: 'visible',
      overflowY: 'visible',
      boxShadow: 'none',
      textShadow: 'none',
      outlineStyle: 'none',
      outlineWidth: '0px',
      outlineOffset: '0px',
      color: 'rgb(0, 0, 0)',
      transform: 'none',
      translate: 'none',
      rotate: 'none',
      scale: 'none',
      perspective: 'none',
      transformStyle: 'flat',
      filter: 'none',
      backdropFilter: 'none',
      visibility: 'visible',
      display: 'block',
      position: 'static',
      contain: 'none',
      willChange: 'auto',
      getPropertyValue: (name: string) => (name === '-webkit-backdrop-filter' ? 'none' : ''),
      ...(styles.get(element) ?? {}),
    }
    return style as unknown as CSSStyleDeclaration
  }) as typeof window.getComputedStyle)
}

function compileCall(index: number) {
  return compilerState.compile.mock.calls[index] as unknown as [
    HTMLElement,
    Map<HTMLElement, unknown>,
    SceneFrame,
    string,
    { x: number; y: number; width: number; height: number } | undefined,
  ]
}

describe('container snapshot store', () => {
  let ctx: ReturnType<typeof canvasContext>

  beforeEach(() => {
    compilerState.compile.mockReset()
    compilerState.dispose.mockReset()
    compilerState.invalidate = null
    compilerState.host = null
    loaderState.current3D = null
    loaderState.load3D.mockReset()
    rendererState.setScene.mockReset()
    rendererState.render.mockReset()
    rendererState.render.mockReturnValue(true)
    rendererState.dispose.mockReset()
    rendererState.create.mockReset()
    rendererState.create.mockImplementation(() => ({
      setScene: rendererState.setScene,
      render: rendererState.render,
      dispose: rendererState.dispose,
    }))
    compilerState.compile.mockReturnValue(compiled())
    ctx = canvasContext()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      kind: string
    ) {
      return kind === '2d' ? (ctx as unknown as CanvasRenderingContext2D) : null
    } as typeof HTMLCanvasElement.prototype.getContext)
    resetContainerSnapshotForTests()
  })

  afterEach(() => {
    resetContainerSnapshotForTests()
    document.body.replaceChildren()
    vi.restoreAllMocks()
  })

  it('compiles container-local coordinates and copies the snapshot crop into the region', () => {
    const element = container()
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    const result = lease.draw(ctx, { x: 10, y: 20, width: 260, height: 160 })
    expect(result).toEqual({ status: 'ready', issues: [] })
    expect(rendererState.create).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      false,
      'viewport',
      { alpha: true, preserveDrawingBuffer: true },
      expect.any(Function)
    )
    expect(compilerState.compile).toHaveBeenCalledOnce()
    const [root, glasses, frame, background] = compilerState.compile.mock.calls[0] as [
      HTMLElement,
      Map<HTMLElement, unknown>,
      SceneFrame,
      string,
    ]
    expect(root).toBe(element)
    expect(glasses.size).toBe(0)
    expect(background).toBe('transparent')
    expect(frame).toMatchObject({
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      width: 200,
      height: 100,
      pixelRatio: 1,
    })
    expect(rendererState.setScene).toHaveBeenCalledOnce()
    expect(rendererState.render).toHaveBeenCalledOnce()
    expect(rendererState.render.mock.calls[0]?.[0]).toMatchObject({
      scrollX: window.scrollX + 30,
      scrollY: window.scrollY + 40,
      width: 200,
      height: 100,
    })
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 260, 160)
    expect(ctx.drawImage).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), 20, 20, 200, 100)
    lease.dispose()
    expect(compilerState.dispose).toHaveBeenCalledOnce()
  })

  it('shares one compile and render across panes until invalidation', () => {
    const element = container()
    const firstUpdate = vi.fn()
    const secondUpdate = vi.fn()
    const first = acquireContainerSnapshot(element, firstUpdate)
    const second = acquireContainerSnapshot(element, secondUpdate)
    if (!first || !second) throw new Error('Expected snapshot leases')
    first.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })
    second.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })
    expect(compilerState.compile).toHaveBeenCalledOnce()
    expect(rendererState.render).toHaveBeenCalledOnce()
    compilerState.invalidate?.()
    expect(firstUpdate).toHaveBeenCalledOnce()
    expect(secondUpdate).toHaveBeenCalledOnce()
    first.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })
    second.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })
    expect(compilerState.compile).toHaveBeenCalledTimes(2)
    expect(rendererState.render).toHaveBeenCalledTimes(2)
    first.dispose()
    expect(compilerState.dispose).not.toHaveBeenCalled()
    second.dispose()
    expect(compilerState.dispose).toHaveBeenCalledOnce()
  })

  it('reports loading issues without discarding the compiler', () => {
    compilerState.compile.mockReturnValue(compiled({ issues: ['Image is loading'] }))
    const element = container()
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })).toEqual({
      status: 'loading',
      issues: ['Image is loading'],
    })
    expect(rendererState.render).not.toHaveBeenCalled()
    expect(compilerState.dispose).not.toHaveBeenCalled()
    lease.dispose()
  })

  it('reports unsupported compiler issues and clears the cached snapshot', () => {
    compilerState.compile.mockReturnValue(compiled({ issues: ['CSS filter requires native HTML'] }))
    const element = container()
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })).toEqual({
      status: 'unsupported',
      issues: ['CSS filter requires native HTML'],
    })
    expect(rendererState.render).not.toHaveBeenCalled()
    lease.dispose()
  })

  it('rejects containers over pixel and node budgets without compiling', () => {
    const large = container(CONTAINER_SNAPSHOT_BUDGET.maxWidth + 1, 100)
    const largeLease = acquireContainerSnapshot(large, vi.fn())
    if (!largeLease) throw new Error('Expected snapshot lease')
    expect(largeLease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('unsupported')
    expect(compilerState.compile).not.toHaveBeenCalled()
    largeLease.dispose()

    const busy = document.createElement('div')
    document.body.append(busy)
    for (let index = 0; index < CONTAINER_SNAPSHOT_BUDGET.maxNodes; index += 1) {
      busy.append(document.createElement('span'))
    }
    vi.spyOn(busy, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100))
    const busyLease = acquireContainerSnapshot(busy, vi.fn())
    if (!busyLease) throw new Error('Expected snapshot lease')
    expect(busyLease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('unsupported')
    expect(compilerState.compile).not.toHaveBeenCalled()
    busyLease.dispose()
  })

  it('falls back when shared renderer creation fails and recovers after reset', () => {
    rendererState.create.mockReturnValueOnce(null)
    const element = container()
    const first = acquireContainerSnapshot(element, vi.fn())
    if (!first) throw new Error('Expected snapshot lease')
    expect(first.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('unsupported')
    first.dispose()

    resetContainerSnapshotForTests()
    const second = acquireContainerSnapshot(element, vi.fn())
    if (!second) throw new Error('Expected snapshot lease')
    expect(second.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('ready')
    second.dispose()
  })

  it('renders live canvas content without recompiling and stops when static', () => {
    const liveCanvas = document.createElement('canvas')
    const element = container()
    element.append(liveCanvas)
    compilerState.compile.mockReturnValue(compiled({ media: [liveCanvas] }))
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('ready')
    expect(lease.isLive()).toBe(true)
    expect(compilerState.compile).toHaveBeenCalledOnce()
    expect(rendererState.render).toHaveBeenCalledOnce()
    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('ready')
    expect(compilerState.compile).toHaveBeenCalledOnce()
    expect(rendererState.render).toHaveBeenCalledTimes(2)

    element.setAttribute('data-liquid-glass-static', '')
    expect(lease.isLive()).toBe(false)
    lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })
    expect(rendererState.render).toHaveBeenCalledTimes(2)
    element.removeAttribute('data-liquid-glass-static')
    expect(lease.isLive()).toBe(true)
    document.body.setAttribute('data-liquid-glass-static', '')
    expect(lease.isLive()).toBe(false)
    document.body.removeAttribute('data-liquid-glass-static')
    lease.dispose()
  })

  it('treats running subtree animations as live and recompiles each draw', () => {
    const element = container()
    let playState: AnimationPlayState = 'running'
    Object.defineProperty(element, 'getAnimations', {
      configurable: true,
      value: vi.fn(() => [{ playState }]),
    })
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('ready')
    expect(lease.isLive()).toBe(true)
    expect(compilerState.compile).toHaveBeenCalledOnce()
    lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })
    expect(compilerState.compile).toHaveBeenCalledTimes(2)
    playState = 'finished'
    expect(lease.isLive()).toBe(false)
    lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })
    expect(compilerState.compile).toHaveBeenCalledTimes(2)
    lease.dispose()
  })

  it('tracks playing videos and notifies subscribers on media events', () => {
    const video = document.createElement('video')
    video.addEventListener = vi.fn(video.addEventListener.bind(video))
    Object.defineProperties(video, {
      paused: { configurable: true, value: false },
      ended: { configurable: true, value: false },
      readyState: { configurable: true, value: 2 },
    })
    const element = container()
    element.append(video)
    compilerState.compile.mockReturnValue(compiled({ media: [video] }))
    const onUpdate = vi.fn()
    const lease = acquireContainerSnapshot(element, onUpdate)
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('ready')
    expect(lease.isLive()).toBe(true)
    video.dispatchEvent(new Event('pause'))
    expect(onUpdate).toHaveBeenCalledOnce()
    Object.defineProperty(video, 'paused', { configurable: true, value: true })
    expect(lease.isLive()).toBe(false)
    lease.dispose()
  })

  it('observes subtree mutations and static marker toggles', async () => {
    const element = container()
    const onUpdate = vi.fn()
    const lease = acquireContainerSnapshot(element, onUpdate)
    if (!lease) throw new Error('Expected snapshot lease')
    lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })
    const child = document.createElement('b')
    child.textContent = 'New'
    element.append(child)
    await Promise.resolve()
    await Promise.resolve()
    expect(onUpdate).toHaveBeenCalled()
    onUpdate.mockClear()
    document.body.setAttribute('data-liquid-glass-static', '')
    await Promise.resolve()
    await Promise.resolve()
    expect(onUpdate).toHaveBeenCalled()
    lease.dispose()
  })

  it('compiles and maps an expanded paint-bounds region under visible overflow', () => {
    const { element } = overflowContainer()
    mockStyles(new Map())
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 10, y: 20, width: 300, height: 200 })).toEqual({
      status: 'ready',
      issues: [],
    })
    const call = compileCall(0)
    expect(call[2]).toMatchObject({ width: 240, height: 120 })
    expect(call[4]).toEqual({ x: 30, y: 40, width: 240, height: 120 })
    expect(rendererState.render.mock.calls[0]?.[0]).toMatchObject({
      scrollX: window.scrollX + 30,
      scrollY: window.scrollY + 40,
      width: 240,
      height: 120,
    })
    expect(ctx.drawImage).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), 20, 20, 240, 120)
    lease.dispose()
  })

  it('keeps border-box mapping under root overflow hidden without a sampling region', () => {
    const { element } = overflowContainer()
    mockStyles(new Map([[element, { overflowX: 'hidden', overflowY: 'hidden' }]]))
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 10, y: 20, width: 300, height: 200 }).status).toBe('ready')
    const call = compileCall(0)
    expect(call[2]).toMatchObject({ width: 200, height: 100 })
    expect(call[4]).toBeUndefined()
    expect(ctx.drawImage).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), 20, 20, 200, 100)
    lease.dispose()
  })

  it('expands the snapshot frame for shadow and outline outsets', () => {
    const shadowed = overflowContainer()
    shadowed.badgeRect.mockReturnValue(new DOMRect(200, 120, 30, 20))
    mockStyles(new Map([[shadowed.badge, { boxShadow: '10px 10px 0px black' }]]))
    const shadowLease = acquireContainerSnapshot(shadowed.element, vi.fn())
    if (!shadowLease) throw new Error('Expected snapshot lease')
    shadowLease.draw(ctx, { x: 0, y: 0, width: 300, height: 200 })
    expect(compileCall(0)[2]).toMatchObject({ width: 212, height: 112 })
    expect(compileCall(0)[4]).toEqual({ x: 30, y: 40, width: 212, height: 112 })
    expect(ctx.drawImage).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), 30, 40, 212, 112)
    shadowLease.dispose()
    resetContainerSnapshotForTests()
    ctx.drawImage.mockClear()
    compilerState.compile.mockClear()
    rendererState.render.mockClear()

    const outlined = overflowContainer()
    outlined.badgeRect.mockReturnValue(new DOMRect(35, 60, 20, 20))
    mockStyles(
      new Map([
        [outlined.badge, { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '3px' }],
      ])
    )
    const outlineLease = acquireContainerSnapshot(outlined.element, vi.fn())
    if (!outlineLease) throw new Error('Expected snapshot lease')
    outlineLease.draw(ctx, { x: 10, y: 20, width: 300, height: 200 })
    expect(compileCall(0)[2]).toMatchObject({ width: 202, height: 100 })
    expect(compileCall(0)[4]).toEqual({ x: 28, y: 40, width: 202, height: 100 })
    expect(rendererState.render.mock.calls[0]?.[0]).toMatchObject({
      scrollX: window.scrollX + 28,
      scrollY: window.scrollY + 40,
    })
    expect(ctx.drawImage).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), 18, 20, 202, 100)
    outlineLease.dispose()
  })

  it('refuses a proven expanded union over the pixel budget without compiling', () => {
    const { element, badgeRect } = overflowContainer()
    badgeRect.mockReturnValue(new DOMRect(2000, 40, 300, 50))
    mockStyles(new Map())
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 0, y: 0, width: 300, height: 200 })).toEqual({
      status: 'unsupported',
      issues: ['Pixel budget'],
    })
    expect(compilerState.compile).not.toHaveBeenCalled()
    lease.dispose()
  })

  it('recomputes paint bounds after invalidation', () => {
    const { element, badgeRect } = overflowContainer()
    mockStyles(new Map())
    const onUpdate = vi.fn()
    const lease = acquireContainerSnapshot(element, onUpdate)
    if (!lease) throw new Error('Expected snapshot lease')
    lease.draw(ctx, { x: 10, y: 20, width: 300, height: 200 })
    expect(compileCall(0)[2]).toMatchObject({ width: 240, height: 120 })
    badgeRect.mockReturnValue(new DOMRect(100, 60, 40, 20))
    compilerState.invalidate?.()
    expect(onUpdate).toHaveBeenCalledOnce()
    lease.draw(ctx, { x: 10, y: 20, width: 300, height: 200 })
    expect(compilerState.compile).toHaveBeenCalledTimes(2)
    expect(compileCall(1)[2]).toMatchObject({ width: 200, height: 100 })
    expect(compileCall(1)[4]).toBeUndefined()
    expect(ctx.drawImage).toHaveBeenLastCalledWith(expect.any(HTMLCanvasElement), 20, 20, 200, 100)
    lease.dispose()
  })

  it('moves the expanded origin with the root border box without recompiling', () => {
    const { element, rootRect } = overflowContainer()
    mockStyles(new Map())
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    lease.draw(ctx, { x: 10, y: 20, width: 300, height: 200 })
    rootRect.mockReturnValue(new DOMRect(30, 140, 200, 100))
    lease.draw(ctx, { x: 10, y: 20, width: 300, height: 200 })
    expect(compilerState.compile).toHaveBeenCalledOnce()
    expect(ctx.drawImage).toHaveBeenLastCalledWith(expect.any(HTMLCanvasElement), 20, 120, 240, 120)
    lease.dispose()
  })
  it('does not request the 3D runtime for a 2D container snapshot', () => {
    const element = container()
    const lease = acquireContainerSnapshot(element, vi.fn())
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('ready')
    expect(loaderState.load3D).not.toHaveBeenCalled()
    expect(compilerState.host?.current).toBeNull()
    lease.dispose()
  })

  it('reports loading while the 3D runtime resolves and notifies subscribers', async () => {
    let resolve3D!: (runtime: unknown) => void
    const promise = new Promise<unknown>((resolve) => {
      resolve3D = resolve
    })
    const runtime = { planTransform3D: vi.fn() }
    loaderState.load3D.mockReturnValue(promise)
    let calls = 0
    compilerState.compile.mockImplementation(() => {
      calls += 1
      if (calls === 1) {
        compilerState.host?.request()
        return compiled({ issues: [PENDING_3D_RUNTIME_ISSUE] })
      }
      return compiled()
    })
    const element = container()
    const onUpdate = vi.fn()
    const lease = acquireContainerSnapshot(element, onUpdate)
    if (!lease) throw new Error('Expected snapshot lease')

    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })).toEqual({
      status: 'loading',
      issues: [PENDING_3D_RUNTIME_ISSUE],
    })
    expect(loaderState.load3D).toHaveBeenCalledOnce()
    expect(rendererState.render).not.toHaveBeenCalled()

    resolve3D(runtime)
    await Promise.resolve()
    await Promise.resolve()
    expect(compilerState.host?.current).toBe(runtime)
    expect(onUpdate).toHaveBeenCalled()

    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })).toEqual({
      status: 'ready',
      issues: [],
    })
    expect(compilerState.compile).toHaveBeenCalledTimes(2)
    expect(rendererState.render).toHaveBeenCalledOnce()
    lease.dispose()
  })

  it('reports an explicit 3D runtime failure without discarding the fallback path', async () => {
    loaderState.load3D.mockRejectedValue(new Error('3D chunk failed'))
    let calls = 0
    compilerState.compile.mockImplementation(() => {
      calls += 1
      if (calls === 1) {
        compilerState.host?.request()
        return compiled({ issues: [PENDING_3D_RUNTIME_ISSUE] })
      }
      return compiled({ issues: [FAILED_3D_RUNTIME_ISSUE] })
    })
    const element = container()
    const onUpdate = vi.fn()
    const lease = acquireContainerSnapshot(element, onUpdate)
    if (!lease) throw new Error('Expected snapshot lease')

    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('loading')
    await Promise.resolve()
    await Promise.resolve()
    expect(compilerState.host?.failureReason).toBe(FAILED_3D_RUNTIME_ISSUE)
    expect(onUpdate).toHaveBeenCalled()

    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 })).toEqual({
      status: 'unsupported',
      issues: [FAILED_3D_RUNTIME_ISSUE],
    })
    expect(rendererState.render).not.toHaveBeenCalled()
    lease.dispose()
  })
  it('drops a 3D load callback after the snapshot lease is disposed', async () => {
    let resolve3D!: (runtime: unknown) => void
    const promise = new Promise<unknown>((resolve) => {
      resolve3D = resolve
    })
    loaderState.load3D.mockReturnValue(promise)
    compilerState.compile.mockImplementation(() => {
      compilerState.host?.request()
      return compiled({ issues: [PENDING_3D_RUNTIME_ISSUE] })
    })
    const element = container()
    const onUpdate = vi.fn()
    const lease = acquireContainerSnapshot(element, onUpdate)
    if (!lease) throw new Error('Expected snapshot lease')
    expect(lease.draw(ctx, { x: 0, y: 0, width: 240, height: 140 }).status).toBe('loading')
    lease.dispose()
    resolve3D({})
    await Promise.resolve()
    await Promise.resolve()
    expect(onUpdate).not.toHaveBeenCalled()
    expect(compilerState.dispose).toHaveBeenCalledOnce()
  })
})
