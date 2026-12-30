import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiquidGlass, LiquidGlassScene } from '../index'
import * as compilerModule from '../scene/dom-scene'
import * as rendererModule from '../scene/renderer'
import type { CompiledScene, SceneFrame, SceneItem } from '../scene/types'

function sceneWith(item: SceneItem): CompiledScene {
  return {
    scene: { background: [0, 0, 0, 1], items: [item] },
    targets: [],
    issues: [],
    liveGeometry: false,
    media: [],
  }
}

const documentSprite: SceneItem = {
  kind: 'solid',
  rect: { x: 30, y: 50, width: 40, height: 40 },
  space: 'document',
  opacity: 1,
  radius: 0,
  color: [1, 1, 1, 1],
}

describe('contained scene canvas', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextId: number
  let result: CompiledScene
  const renderFrame = vi.fn<(frame: SceneFrame) => boolean>(() => true)
  const setScene = vi.fn()
  const dispose = vi.fn()
  const tick = async () => {
    // The scene runtime loads lazily; let the import promise settle first.
    await act(async () => {
      for (let index = 0; index < 50; index += 1) await Promise.resolve()
    })
    act(() => {
      const pending = [...callbacks.values()]
      callbacks.clear()
      pending.forEach((callback) => callback(100))
    })
  }

  beforeEach(() => {
    callbacks = new Map()
    nextId = 0
    result = sceneWith(documentSprite)
    renderFrame.mockClear()
    setScene.mockClear()
    dispose.mockClear()
    vi.stubGlobal('innerWidth', 500)
    vi.stubGlobal('innerHeight', 600)
    vi.stubGlobal('devicePixelRatio', 1)
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callbacks.set(++nextId, callback)
      return nextId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
    vi.stubGlobal('CSS', { supports: () => false })
    vi.spyOn(rendererModule, 'createSceneRenderer').mockReturnValue({
      render: renderFrame,
      setScene,
      dispose,
    })
    vi.spyOn(compilerModule, 'createSceneCompiler').mockReturnValue({
      compile: () => result,
      dispose: vi.fn(),
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  async function mountAndMeasure(
    rect: DOMRect,
    overflow: { scrollWidth: number; clientWidth: number; scrollHeight: number; clientHeight: number } = {
      scrollWidth: rect.width,
      clientWidth: rect.width,
      scrollHeight: rect.height,
      clientHeight: rect.height,
    }
  ) {
    const rendered = render(
      <LiquidGlassScene>
        <div>Content</div>
        <LiquidGlass>Pane</LiquidGlass>
      </LiquidGlassScene>
    )
    const host = rendered.container.querySelector<HTMLElement>('[data-liquid-glass-scene]')
    const canvas = rendered.container.querySelector<HTMLCanvasElement>(
      '.liquid-glass-scene__canvas'
    )
    if (!host || !canvas) throw new Error('Missing scene host or canvas')
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(rect)
    for (const [key, value] of Object.entries(overflow)) {
      Object.defineProperty(host, key, { configurable: true, value })
    }
    await tick()
    return { ...rendered, host, canvas }
  }

  it('renders a contained document scene in host-local coordinates and scrolls with the host', async () => {
    const { canvas } = await mountAndMeasure(new DOMRect(25, 40, 300, 180))
    expect(renderFrame).toHaveBeenLastCalledWith(
      expect.objectContaining({
        width: 300,
        height: 180,
        scrollX: 25,
        scrollY: 40,
        pixelRatio: 1,
      })
    )
    expect(canvas.style.position).toBe('absolute')
    expect(canvas.style.left).toBe('0px')
    expect(canvas.style.top).toBe('0px')
    expect(canvas.style.width).toBe('300px')
    expect(canvas.style.height).toBe('180px')
    expect(canvas.style.clipPath).toBe('')

    const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(120)
    const scrollX = vi.spyOn(window, 'scrollX', 'get').mockReturnValue(0)
    const renders = renderFrame.mock.calls.length
    act(() => window.dispatchEvent(new Event('scroll')))
    await tick()
    expect(renderFrame).toHaveBeenCalledTimes(renders)
    expect(canvas.style.position).toBe('absolute')
    expect(canvas.style.clipPath).toBe('')
    scrollY.mockRestore()
    scrollX.mockRestore()
  })

  it('sizes the contained canvas to the host padding box inside a border', async () => {
    const rendered = render(
      <LiquidGlassScene>
        <div>Content</div>
      </LiquidGlassScene>
    )
    const host = rendered.container.querySelector<HTMLElement>('[data-liquid-glass-scene]')
    const canvas = rendered.container.querySelector<HTMLCanvasElement>(
      '.liquid-glass-scene__canvas'
    )
    if (!host || !canvas) throw new Error('Missing scene host or canvas')
    host.style.border = '1px solid black'
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(25, 40, 300, 180))
    Object.defineProperties(host, {
      scrollWidth: { configurable: true, value: 298 },
      clientWidth: { configurable: true, value: 298 },
      scrollHeight: { configurable: true, value: 178 },
      clientHeight: { configurable: true, value: 178 },
    })
    await tick()
    expect(renderFrame).toHaveBeenLastCalledWith(
      expect.objectContaining({
        width: 298,
        height: 178,
        scrollX: 26,
        scrollY: 41,
      })
    )
    expect(canvas.style.width).toBe('298px')
    expect(canvas.style.height).toBe('178px')
    expect(canvas.style.position).toBe('absolute')
  })

  it('keeps the fixed viewport canvas when the host is larger than the viewport', async () => {
    const { canvas } = await mountAndMeasure(new DOMRect(25, 40, 800, 900))
    expect(renderFrame).toHaveBeenLastCalledWith(
      expect.objectContaining({ width: 500, height: 600, scrollX: 0, scrollY: 0 })
    )
    expect(canvas.style.position).toBe('')
    expect(canvas.style.clipPath).toMatch(/^inset\(/)
  })

  it('keeps the fixed canvas for viewport-space paints or internally scrolling hosts', async () => {
    result = sceneWith({ ...documentSprite, space: 'viewport' })
    const viewportSpace = await mountAndMeasure(new DOMRect(25, 40, 300, 180))
    expect(viewportSpace.canvas.style.position).toBe('')
    expect(viewportSpace.canvas.style.clipPath).toMatch(/^inset\(/)
    cleanup()

    result = sceneWith(documentSprite)
    const scrollable = await mountAndMeasure(new DOMRect(25, 40, 300, 180), {
      scrollWidth: 300,
      clientWidth: 300,
      scrollHeight: 500,
      clientHeight: 180,
    })
    expect(scrollable.canvas.style.position).toBe('')
    expect(scrollable.canvas.style.clipPath).toMatch(/^inset\(/)
    cleanup()

    result = { ...sceneWith(documentSprite), liveGeometry: true }
    const live = await mountAndMeasure(new DOMRect(25, 40, 300, 180))
    expect(live.canvas.style.position).toBe('')
    expect(live.canvas.style.clipPath).toMatch(/^inset\(/)
  })

  it('restores fixed canvas styles when a contained host grows past the viewport', async () => {
    const { host, canvas } = await mountAndMeasure(new DOMRect(25, 40, 300, 180))
    expect(canvas.style.position).toBe('absolute')
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(25, 40, 800, 900))
    await act(async () => {
      const content = host.querySelector('div')
      if (!content) throw new Error('Missing scene content')
      content.textContent = 'Changed'
      await Promise.resolve()
      await Promise.resolve()
    })
    await tick()
    expect(canvas.style.position).toBe('')
    expect(canvas.style.width).toBe('')
    expect(canvas.style.height).toBe('')
    expect(canvas.style.clipPath).toMatch(/^inset\(/)
  })
})
