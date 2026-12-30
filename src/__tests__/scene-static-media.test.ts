import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { LiquidGlass, LiquidGlassScene } from '../index'
import { createSceneCompiler } from '../scene/dom-scene'
import * as compilerModule from '../scene/dom-scene'
import * as rendererModule from '../scene/renderer'
import { paintBoxShadows } from '../scene/paint-shadow'
import * as paintContent from '../scene/paint-content'
import type * as PaintBoxModule from '../scene/paint-box'
import type { CompiledScene, SceneFrame } from '../scene/types'

vi.mock('../scene/paint-shadow', () => ({ paintBoxShadows: vi.fn() }))
vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof PaintBoxModule>()),
  createColorReader: () => () => [1, 1, 1, 1],
  paintBox: () => document.createElement('canvas'),
}))

const frame: SceneFrame = { width: 400, height: 800, pixelRatio: 2, scrollX: 0, scrollY: 0 }

function fixture(staticCanvas: boolean, viaContainer = false) {
  const root = document.createElement('main')
  const canvas = document.createElement('canvas')
  canvas.width = 50
  canvas.height = 40
  if (staticCanvas && !viaContainer) canvas.setAttribute('data-liquid-glass-static', '')
  if (viaContainer) {
    const container = document.createElement('div')
    container.setAttribute('data-liquid-glass-static', '')
    container.append(canvas)
    root.append(container)
  } else {
    root.append(canvas)
  }
  const defaults: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    transform: 'none',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    textShadow: 'none',
    borderImageSource: 'none',
    backgroundBlendMode: 'normal',
    perspective: 'none',
    listStyleType: 'none',
    clipPath: 'none',
    maskImage: 'none',
    mixBlendMode: 'normal',
    backgroundClip: 'border-box',
    backgroundAttachment: 'scroll',
    writingMode: 'horizontal-tb',
    zIndex: 'auto',
    isolation: 'auto',
    contain: 'none',
    willChange: 'auto',
    overflowX: 'visible',
    overflowY: 'visible',
    backgroundColor: 'transparent',
    backgroundImage: 'none',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomRightRadius: '0px',
    borderBottomLeftRadius: '0px',
    objectFit: 'fill',
    objectPosition: '50% 50%',
  }
  function style() {
    const result = document.createElement('div').style
    for (const [key, value] of Object.entries(defaults))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    return result
  }
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, style()],
    [canvas, style()],
  ])
  const container = canvas.parentElement
  if (container && container !== root) {
    styles.set(container, style())
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 20, 50, 40))
  }
  const pseudo = style()
  Object.defineProperty(pseudo, 'content', { value: 'none' })
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, name) => {
    if (name) return pseudo
    const result = styles.get(element)
    if (!result) throw new Error('Unexpected element in fixture')
    return result
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 800))
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 20, 50, 40))
  vi.mocked(paintBoxShadows).mockReturnValue({ status: 'none' })
  vi.spyOn(paintContent, 'paintImage').mockReturnValue(document.createElement('canvas'))
  const drawImage = vi.fn()
  const context = {
    scale: vi.fn(),
    drawImage,
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray([255, 255, 255, 255]) })),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  const compiler = createSceneCompiler(() => {})
  return { root, canvas, compiler, drawImage }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('scene static canvas opt-in', () => {
  it('paints a static canvas once into a sprite item', () => {
    const { root, canvas, compiler, drawImage } = fixture(true)
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toEqual([])
    expect(result.scene.items).toContainEqual(
      expect.objectContaining({ kind: 'sprite', bitmap: expect.any(HTMLCanvasElement) })
    )
    expect(drawImage).toHaveBeenCalledWith(canvas, 0, 0, 50, 40)
    expect(result.scene.items.some((item) => item.kind === 'media')).toBe(false)
    compiler.dispose()
  })

  it('inherits the static marker from an ancestor container', () => {
    const { root, canvas, compiler } = fixture(true, true)
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toEqual([])
    expect(result.media).not.toContain(canvas)
    expect(result.scene.items).toContainEqual(
      expect.objectContaining({ kind: 'sprite', bitmap: expect.any(HTMLCanvasElement) })
    )
    compiler.dispose()
  })

  it('excludes a static canvas from compiled media', () => {
    const { root, compiler } = fixture(true)
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.media).toHaveLength(0)
    compiler.dispose()
  })

  it('keeps live canvases as media items', () => {
    const { root, canvas, compiler } = fixture(false)
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.media).toContain(canvas)
    expect(result.scene.items).toContainEqual(
      expect.objectContaining({ kind: 'media', source: canvas })
    )
    compiler.dispose()
  })

  it('reports no live media for a scene with only a static canvas', () => {
    const { root, compiler } = fixture(true)
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.media.some((element) => element instanceof HTMLCanvasElement)).toBe(false)
    expect(result.issues).toEqual([])
    compiler.dispose()
  })

  it('reflects changed canvas pixels after the static attribute is reselected', () => {
    const { root, canvas, compiler } = fixture(true)
    const first = compiler.compile(root, new Map(), frame, 'white')
    expect(first.media).toHaveLength(0)
    canvas.removeAttribute('data-liquid-glass-static')
    const live = compiler.compile(root, new Map(), frame, 'white')
    expect(live.media).toContain(canvas)
    canvas.setAttribute('data-liquid-glass-static', '')
    const again = compiler.compile(root, new Map(), frame, 'white')
    expect(again.media).toHaveLength(0)
    compiler.dispose()
  })
})

describe('scene static attribute observer', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextId: number
  const compile = vi.fn<() => CompiledScene>()
  const renderFrame = vi.fn(() => true)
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
    vi.spyOn(compilerModule, 'createSceneCompiler').mockReturnValue({
      compile,
      dispose: vi.fn(),
    })
    vi.spyOn(rendererModule, 'createSceneRenderer').mockReturnValue({
      render: renderFrame,
      setScene: vi.fn(),
      dispose: vi.fn(),
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('marks the scene dirty when data-liquid-glass-static toggles', async () => {
    const { container } = render(
      createElement(
        LiquidGlassScene,
        null,
        createElement('canvas', {
          'data-testid': 'static-canvas',
          width: 10,
          height: 10,
          'data-liquid-glass-static': '',
        }),
        createElement(LiquidGlass, null, 'Pane')
      )
    )
    await tick()
    const initial = compile.mock.calls.length
    expect(initial).toBeGreaterThan(0)
    const canvas = container.querySelector('[data-testid="static-canvas"]')
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing canvas')
    await act(async () => {
      canvas.removeAttribute('data-liquid-glass-static')
      await Promise.resolve()
      await Promise.resolve()
    })
    await tick()
    expect(compile.mock.calls.length).toBeGreaterThan(initial)
  })
})
