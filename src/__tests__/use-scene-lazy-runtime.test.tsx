import { act, cleanup, render } from '@testing-library/react'
import { useContext, useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiquidGlass, LiquidGlassScene } from '../index'
import { LiquidGlassSceneContext, type SceneController } from '../scene/context'
import * as compilerModule from '../scene/dom-scene'
import * as loaderModule from '../scene/scene-runtime-loader'
import * as rendererModule from '../scene/renderer'
import type { CompiledScene, SceneItem } from '../scene/types'

function Probe({ onController }: { onController: (controller: SceneController | null) => void }) {
  const controller = useContext(LiquidGlassSceneContext)
  const assigned = useRef(false)
  if (!assigned.current) {
    assigned.current = true
    onController(controller)
  }
  return null
}

function compiledScene(root: HTMLElement): CompiledScene {
  const pane = root.querySelector<HTMLElement>('[data-liquid-glass-fast-pane]')
  const items: SceneItem[] = [
    {
      kind: 'solid',
      rect: { x: 10, y: 10, width: 150, height: 80 },
      space: 'viewport',
      opacity: 1,
      radius: 0,
      color: [1, 1, 1, 1],
    },
  ]
  if (pane) {
    items.push({
      kind: 'glass',
      rect: { x: 20, y: 30, width: 100, height: 40 },
      space: 'viewport',
      opacity: 1,
      radius: 10,
      displacement: [-180, -180, -180],
      blur: 1,
      saturation: 1,
      tint: [1, 1, 1, 0.9],
      owner: pane,
    })
  }
  return {
    scene: { background: [0, 0, 0, 1], items },
    targets: [],
    issues: [],
    liveGeometry: false,
    media: [],
  }
}

describe('lazy scene runtime in useScene', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextId: number
  let controller: SceneController | null
  const compile = vi.fn()
  const draw = vi.fn(() => true)
  const setScene = vi.fn()
  const disposeRenderer = vi.fn()
  const disposeCompiler = vi.fn()
  const createCompiler = vi.fn(() => ({ compile, dispose: disposeCompiler }))
  const createRenderer = vi.fn(() => ({ render: draw, setScene, dispose: disposeRenderer }))
  const tick = () =>
    act(() => {
      const pending = [...callbacks.values()]
      callbacks.clear()
      pending.forEach((callback) => callback(100))
    })
  const flushRuntime = async () => {
    // The scene runtime loads lazily; let the import promise settle first.
    await act(async () => {
      for (let index = 0; index < 50; index += 1) await Promise.resolve()
    })
  }
  const settle = async () => {
    await flushRuntime()
    tick()
  }

  beforeEach(() => {
    callbacks = new Map()
    nextId = 0
    controller = null
    compile.mockReset()
    draw.mockClear()
    setScene.mockClear()
    disposeRenderer.mockClear()
    disposeCompiler.mockClear()
    createCompiler.mockClear()
    createRenderer.mockClear()
    compile.mockImplementation((root: HTMLElement) => compiledScene(root))
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callbacks.set(++nextId, callback)
      return nextId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
    vi.stubGlobal('CSS', { supports: (property: string) => property === '-webkit-touch-callout' })
    vi.spyOn(rendererModule, 'createSceneRenderer').mockImplementation(createRenderer)
    vi.spyOn(compilerModule, 'createSceneCompiler').mockImplementation(createCompiler)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('reports ready only after the lazy runtime resolves and a frame runs', async () => {
    const onStatusChange = vi.fn()
    const { container } = render(
      <LiquidGlassScene onStatusChange={onStatusChange}>
        <LiquidGlass>Pane</LiquidGlass>
      </LiquidGlassScene>
    )
    const host = container.querySelector('[data-liquid-glass-scene]')

    // Before the import settles nothing is compiled or reported yet.
    tick()
    expect(host).not.toHaveAttribute('data-liquid-glass-scene-ready')
    expect(compile).not.toHaveBeenCalled()
    expect(draw).not.toHaveBeenCalled()
    expect(onStatusChange).not.toHaveBeenCalled()

    await settle()
    expect(host).toHaveAttribute('data-liquid-glass-scene-ready', 'true')
    expect(compile).toHaveBeenCalledTimes(1)
    expect(draw).toHaveBeenCalled()
    expect(onStatusChange).toHaveBeenLastCalledWith({ status: 'ready' })
  })

  it('creates no compiler or renderer work when unmounted before the runtime resolves', async () => {
    const { unmount } = render(
      <LiquidGlassScene>
        <LiquidGlass>Pane</LiquidGlass>
      </LiquidGlassScene>
    )
    unmount()
    await flushRuntime()
    tick()
    expect(createCompiler).not.toHaveBeenCalled()
    expect(createRenderer).not.toHaveBeenCalled()
    expect(compile).not.toHaveBeenCalled()
    expect(draw).not.toHaveBeenCalled()
  })

  it('tolerates repeated mounts and disposes each created runtime', async () => {
    const first = render(
      <LiquidGlassScene>
        <LiquidGlass>Pane</LiquidGlass>
      </LiquidGlassScene>
    )
    await settle()
    expect(first.container.firstElementChild).toHaveAttribute('data-liquid-glass-scene-ready', 'true')
    first.unmount()
    expect(disposeRenderer).toHaveBeenCalledOnce()
    expect(disposeCompiler).toHaveBeenCalledOnce()

    const second = render(
      <LiquidGlassScene>
        <LiquidGlass>Pane</LiquidGlass>
      </LiquidGlassScene>
    )
    await settle()
    expect(second.container.firstElementChild).toHaveAttribute('data-liquid-glass-scene-ready', 'true')
    expect(createRenderer.mock.calls.length).toBeGreaterThanOrEqual(2)
    second.unmount()
    expect(disposeRenderer).toHaveBeenCalledTimes(2)
    expect(disposeCompiler).toHaveBeenCalledTimes(2)
  })

  it('returns false from refresh while not loaded, then patches the fast pane after ready', async () => {
    const { container } = render(
      <LiquidGlassScene>
        <Probe
          onController={(value) => {
            controller = value
          }}
        />
        <LiquidGlass data-liquid-glass-fast-pane="">Pane</LiquidGlass>
      </LiquidGlassScene>
    )
    const pane = container.querySelector<HTMLElement>('[data-liquid-glass-fast-pane]')
    if (!pane) throw new Error('Missing fast pane')
    vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 30, 100, 40))

    // Refresh before the runtime resolves must not compile or paint.
    act(() => controller?.refresh?.(pane))
    tick()
    expect(compile).not.toHaveBeenCalled()
    expect(setScene).not.toHaveBeenCalled()

    await settle()
    expect(container.firstElementChild).toHaveAttribute('data-liquid-glass-scene-ready', 'true')
    expect(compile).toHaveBeenCalledTimes(1)
    const scenesAfterReady = setScene.mock.calls.length

    vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 60, 120, 44))
    act(() => controller?.refresh?.(pane))
    expect(compile).toHaveBeenCalledTimes(1)
    expect(setScene.mock.calls.length).toBe(scenesAfterReady + 1)
    const updated = setScene.mock.calls[setScene.mock.calls.length - 1]?.[0]
    const glass = updated?.items.find(
      (item: SceneItem) => item.kind === 'glass' && item.owner === pane
    )
    expect(glass?.rect).toEqual({ x: 50, y: 60, width: 120, height: 44 })
  })

  it('reports fallback without throwing when the runtime import rejects', async () => {
    const realCreateLoader = loaderModule.createSceneRuntimeLoader
    vi.spyOn(loaderModule, 'createSceneRuntimeLoader').mockImplementation(() =>
      realCreateLoader(() => Promise.reject(new Error('chunk failed to load')))
    )
    const onStatusChange = vi.fn()
    const { container } = render(
      <LiquidGlassScene onStatusChange={onStatusChange}>
        <LiquidGlass>Pane</LiquidGlass>
      </LiquidGlassScene>
    )
    await settle()
    expect(container.firstElementChild).not.toHaveAttribute('data-liquid-glass-scene-ready')
    expect(onStatusChange).toHaveBeenLastCalledWith({
      status: 'fallback',
      reasons: ['WebGL could not render this scene. Check media CORS and device support.'],
    })
    expect(compile).not.toHaveBeenCalled()
    expect(draw).not.toHaveBeenCalled()
  })
})
