import { createElement } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiquidGlass, LiquidGlassScene } from '../index'
import glassCss from '../styles/glass.css?inline'
import scrollEdgeCss from '../styles/scroll-edge.css?inline'
import * as compilerModule from '../scene/dom-scene'
import * as rendererModule from '../scene/renderer'
import type { CompiledScene, SceneCompiler } from '../scene/types'

describe('accessibility media queries', () => {
  it('loads both responsive stylesheets', () => {
    expect(glassCss.length).toBeGreaterThan(0)
    expect(scrollEdgeCss.length).toBeGreaterThan(0)
  })

  it('isolates every glass surface in its own stacking context', () => {
    const start = glassCss.indexOf(':where(.liquid-glass) {')
    const end = glassCss.indexOf('}', start)
    expect(start).toBeGreaterThan(-1)
    expect(glassCss.slice(start, end)).toContain('isolation: isolate')
  })

  it('makes surfaces opaque and disables backdrop filtering under reduced transparency', () => {
    const block = glassCss.slice(glassCss.indexOf('@media (prefers-reduced-transparency: reduce)'))
    expect(block).toContain('@media (prefers-reduced-transparency: reduce)')
    expect(block).toMatch(/backdrop-filter:\s*none/)
    expect(block).toMatch(/-webkit-backdrop-filter:\s*none/)
    expect(block).toMatch(
      /background:\s*light-dark\(rgba\(255, 255, 255, 0\.94\), rgba\(18, 18, 22, 0\.94\)\)/
    )
  })

  it('strengthens borders and removes faint shadows under increased contrast', () => {
    const start = glassCss.indexOf('@media (prefers-contrast: more)')
    const end = glassCss.indexOf('@media (forced-colors: active)')
    const block = glassCss.slice(start, end)
    expect(start).toBeGreaterThan(-1)
    expect(block).toContain('box-shadow: none')
    expect(block).toMatch(/border:\s*1px solid/)
    expect(block).toMatch(/outline:\s*2px solid/)
  })

  it('uses system colors and visible focus indicators under forced colors', () => {
    const start = glassCss.indexOf('@media (forced-colors: active)')
    const end = glassCss.indexOf('@media (prefers-reduced-motion: reduce)')
    const block = glassCss.slice(start, end)
    expect(start).toBeGreaterThan(-1)
    expect(block).toContain('background: Canvas')
    expect(block).toContain('border: 1px solid ButtonText')
    expect(block).toContain('background: Highlight')
    expect(block).toContain('color: HighlightText')
    expect(block).toContain('outline: 2px solid Highlight')
  })

  it('covers packaged controls and ScrollEdge with reduced motion rules', () => {
    const motion = glassCss.slice(glassCss.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(glassCss).toContain('@media (prefers-reduced-motion: no-preference)')
    expect(motion).toContain('.liquid-glass-segmented')
    expect(motion).toContain('.liquid-glass-tab-bar')
    expect(motion).toContain('transition: none')
    expect(scrollEdgeCss).toMatch(
      /@media \(prefers-reduced-motion: no-preference\)[\s\S]*?\.scroll-edge__overlay[\s\S]*?transition: opacity/
    )
    expect(scrollEdgeCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.scroll-edge__overlay[\s\S]*?transition: none/
    )
  })
})

describe('scene accessibility preference recompiles', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextId: number
  const compile = vi.fn<SceneCompiler['compile']>()
  const listeners = new Map<string, Set<() => void>>()

  beforeEach(() => {
    callbacks = new Map()
    nextId = 0
    const result: CompiledScene = {
      scene: { background: [1, 1, 1, 1], items: [] },
      targets: [],
      issues: [],
      liveGeometry: false,
      media: [],
    }
    compile.mockReturnValue(result)
    vi.stubGlobal('innerWidth', 400)
    vi.stubGlobal('innerHeight', 800)
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callbacks.set(++nextId, callback)
      return nextId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: (_name: string, listener: () => void) => {
        const set = listeners.get(query) ?? new Set()
        set.add(listener)
        listeners.set(query, set)
      },
      removeEventListener: (_name: string, listener: () => void) => {
        listeners.get(query)?.delete(listener)
      },
    }))
    vi.spyOn(compilerModule, 'createSceneCompiler').mockReturnValue({ compile, dispose: vi.fn() })
    vi.spyOn(rendererModule, 'createSceneRenderer').mockReturnValue({
      render: vi.fn(() => true),
      setScene: vi.fn(),
      dispose: vi.fn(),
    })
  })

  afterEach(() => {
    cleanup()
    listeners.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('marks the scene dirty when each accessibility preference changes', async () => {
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
    const { container } = render(
      createElement(LiquidGlassScene, null, createElement(LiquidGlass, null, 'Pane'))
    )
    expect(container.querySelector('[data-liquid-glass-scene]')).toBeTruthy()
    await tick()
    const initial = compile.mock.calls.length
    for (const query of [
      '(prefers-reduced-motion: reduce)',
      '(prefers-reduced-transparency: reduce)',
      '(prefers-contrast: more)',
      '(forced-colors: active)',
      '(prefers-color-scheme: dark)',
    ]) {
      expect(listeners.get(query)?.size).toBeGreaterThan(0)
      const before = compile.mock.calls.length
      act(() => {
        for (const listener of listeners.get(query) ?? []) listener()
      })
      await tick()
      expect(compile.mock.calls.length).toBeGreaterThan(before)
    }
    expect(compile.mock.calls.length).toBeGreaterThan(initial)
  })
})
