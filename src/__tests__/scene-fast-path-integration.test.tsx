import { act, cleanup, render } from '@testing-library/react'
import { useContext, useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiquidGlass, LiquidGlassScene } from '../index'
import { LiquidGlassSceneContext, type SceneController } from '../scene/context'
import * as compilerModule from '../scene/dom-scene'
import * as rendererModule from '../scene/renderer'
import type { CompiledScene, SceneClip, SceneItem } from '../scene/types'

function Probe({ onController }: { onController: (controller: SceneController | null) => void }) {
  const controller = useContext(LiquidGlassSceneContext)
  const assigned = useRef(false)
  if (!assigned.current) {
    assigned.current = true
    onController(controller)
  }
  return null
}

function compiledScene(
  root: HTMLElement,
  options: { includeOwner?: boolean } = {}
): CompiledScene {
  const pane = root.querySelector<HTMLElement>('[data-liquid-glass-fast-pane]')
  const clipOwner = root.querySelector<HTMLElement>('[data-liquid-glass-fast-clip]')
  const clip: SceneClip = {
    rect: { x: 10, y: 10, width: 150, height: 80 },
    space: 'viewport',
    radius: 12,
    ...(clipOwner ? { owner: clipOwner } : {}),
  }
  const items: SceneItem[] = [
    {
      kind: 'sprite',
      rect: { x: 10, y: 10, width: 150, height: 80 },
      space: 'viewport',
      opacity: 1,
      bitmap: document.createElement('canvas'),
      clips: [clip],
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
      ...(options.includeOwner === false ? {} : { owner: pane }),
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

describe('fast path scene integration', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextId: number
  let controller: SceneController | null
  const compile = vi.fn()
  const draw = vi.fn(() => true)
  const setScene = vi.fn()
  const dispose = vi.fn()
  const disposeCompiler = vi.fn()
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
  const settleMutations = async (mutate: () => void) => {
    await act(async () => {
      mutate()
      await Promise.resolve()
      await Promise.resolve()
    })
  }

  beforeEach(() => {
    callbacks = new Map()
    nextId = 0
    controller = null
    compile.mockReset()
    draw.mockClear()
    setScene.mockClear()
    dispose.mockClear()
    disposeCompiler.mockClear()
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callbacks.set(++nextId, callback)
      return nextId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
    vi.stubGlobal('CSS', { supports: (property: string) => property === '-webkit-touch-callout' })
    vi.spyOn(rendererModule, 'createSceneRenderer').mockReturnValue({
      render: draw,
      setScene,
      dispose,
    })
    compile.mockImplementation(
      (root: HTMLElement, options?: { includeOwner?: boolean }) =>
        compiledScene(root, options)
    )
    vi.spyOn(compilerModule, 'createSceneCompiler').mockReturnValue({
      compile,
      dispose: disposeCompiler,
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  function renderScene(presentation: 'scene' | 'glass-only' = 'scene') {
    const result = render(
      <LiquidGlassScene presentation={presentation}>
        <Probe
          onController={(value) => {
            controller = value
          }}
        />
        <div data-liquid-glass-fast-clip="">
          <LiquidGlass data-liquid-glass-fast-pane="">Pane</LiquidGlass>
        </div>
      </LiquidGlassScene>
    )
    const pane = result.container.querySelector<HTMLElement>('[data-liquid-glass-fast-pane]')
    const clip = result.container.querySelector<HTMLElement>('[data-liquid-glass-fast-clip]')
    if (!pane || !clip) throw new Error('Missing fast path markers')
    vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 30, 100, 40))
    vi.spyOn(clip, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 150, 80))
    return { ...result, pane, clip }
  }

  it('ignores inline style mutations and patches glass and clips together on refresh', async () => {
    const { pane, clip } = renderScene()
    await tick()
    expect(compile).toHaveBeenCalledTimes(1)
    expect(setScene).toHaveBeenCalled()
    const setSceneCalls = setScene.mock.calls.length

    vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 60, 120, 44))
    vi.spyOn(clip, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 70, 100, 50))
    await settleMutations(() => {
      pane.style.transform = 'translateX(12px)'
      clip.style.transform = 'translateX(4px)'
    })
    await tick()
    expect(compile).toHaveBeenCalledTimes(1)
    expect(setScene).toHaveBeenCalledTimes(setSceneCalls)

    act(() => controller?.refresh?.(pane))
    expect(compile).toHaveBeenCalledTimes(1)
    expect(setScene.mock.calls.length).toBe(setSceneCalls + 1)
    const updated = setScene.mock.calls[setScene.mock.calls.length - 1]?.[0]
    const glass = updated?.items.find(
      (item: SceneItem) => item.kind === 'glass' && item.owner === pane
    )
    expect(glass?.rect).toEqual({ x: 50, y: 60, width: 120, height: 44 })
    const sprite = updated?.items.find(
      (item: SceneItem) => item.kind === 'sprite'
    ) as Extract<SceneItem, { kind: 'sprite' }> | undefined
    expect(sprite?.clips?.[0]?.rect).toEqual({ x: 40, y: 70, width: 100, height: 50 })
    expect(sprite?.clips?.[0]?.radius).toBe(25)
    await tick()
    expect(draw).toHaveBeenCalled()
  })

  it('compiles once when an aria attribute outside the ignored style set changes', async () => {
    const { pane } = renderScene()
    await tick()
    expect(compile).toHaveBeenCalledTimes(1)
    await settleMutations(() => {
      pane.setAttribute('aria-expanded', 'true')
    })
    await tick()
    expect(compile).toHaveBeenCalledTimes(2)
  })

  it('falls back to a normal compile when the compiled scene has no fast owner', async () => {
    compile.mockImplementation((root: HTMLElement) => compiledScene(root, { includeOwner: false }))
    const { pane } = renderScene()
    await tick()
    expect(compile).toHaveBeenCalledTimes(1)
    act(() => controller?.refresh?.(pane))
    await tick()
    expect(compile).toHaveBeenCalledTimes(2)
  })

  it('falls back to a normal compile when the fast marker is missing', async () => {
    const { pane } = renderScene()
    await tick()
    expect(compile).toHaveBeenCalledTimes(1)
    await settleMutations(() => {
      pane.style.transform = 'translateX(8px)'
    })
    expect(compile).toHaveBeenCalledTimes(1)
    pane.removeAttribute('data-liquid-glass-fast-pane')
    act(() => controller?.refresh?.(pane))
    await tick()
    expect(compile).toHaveBeenCalledTimes(2)
  })

  it('falls back to a normal compile outside the scene presentation', async () => {
    const { pane } = renderScene('glass-only')
    await tick()
    expect(compile).toHaveBeenCalledTimes(1)
    act(() => controller?.refresh?.(pane))
    await tick()
    expect(compile).toHaveBeenCalledTimes(2)
  })
})
