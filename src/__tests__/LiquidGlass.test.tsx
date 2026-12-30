import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { LiquidGlass } from '../LiquidGlass'
import * as renderer from '../webgl-refraction'
import * as backdropModule from '../container-backdrop'
import { resetStandaloneOpticsRuntimeForTests, setStandaloneOpticsRuntimeForTests } from '../standalone-optics-loader'
import { LiquidGlassSceneContext } from '../scene/context'
import { SceneStyles } from '../styles'

describe('LiquidGlass', () => {
  beforeEach(() => {
    setStandaloneOpticsRuntimeForTests({
      createWebGLRefraction: (
        ...args: Parameters<typeof renderer.createWebGLRefraction>
      ) => renderer.createWebGLRefraction(...args),
      createContainerBackdropPainter: (
        ...args: Parameters<typeof backdropModule.createContainerBackdropPainter>
      ) => backdropModule.createContainerBackdropPainter(...args),
    } as never)
  })

  afterEach(() => {
    resetStandaloneOpticsRuntimeForTests()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  it('renders children', () => {
    render(<LiquidGlass>hello</LiquidGlass>)
    expect(screen.getByText('hello')).toBeInTheDocument()
  })

  it('enables interaction listeners only for interactive managed glass', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const scene = { layered: false, register: vi.fn(() => () => {}), update: vi.fn(), repaint: vi.fn() }
    const { rerender, unmount } = render(
      <LiquidGlassSceneContext.Provider value={scene}>
        <LiquidGlass />
      </LiquidGlassSceneContext.Provider>
    )
    expect(add.mock.calls.some(([name]) => name === 'touchstart')).toBe(false)
    rerender(
      <LiquidGlassSceneContext.Provider value={scene}>
        <LiquidGlass glareAngleMode="interactive" />
      </LiquidGlassSceneContext.Provider>
    )
    expect(add.mock.calls.filter(([name]) => name === 'touchstart')).toHaveLength(1)
    expect(add.mock.calls.some(([name]) => name === 'deviceorientation')).toBe(false)
    unmount()
    expect(remove.mock.calls.filter(([name]) => name === 'touchstart')).toHaveLength(1)
  })

  it('applies default liquid-glass class', () => {
    const { container } = render(<LiquidGlass>x</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    expect(root).toHaveClass('liquid-glass')
  })

  it('uses the SVG filter when the URL syntax is supported outside WebKit', () => {
    vi.stubGlobal('CSS', { supports: () => false })
    const { container } = render(<LiquidGlass>x</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    expect(root).toHaveClass('liquid-glass--svg')
  })

  it('uses the CSS frost and rim fallback in WebKit for unmarked DOM', () => {
    vi.stubGlobal('CSS', { supports: (property: string) => property === '-webkit-touch-callout' })
    vi.spyOn(renderer, 'createWebGLRefraction').mockReturnValue(null)
    const { container } = render(<LiquidGlass>x</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    expect(root).toHaveClass('liquid-glass--fallback')
    expect(root).not.toHaveClass('liquid-glass--media')
    expect(root).not.toHaveClass('liquid-glass--webgl')
  })

  it('uses the CSS frost and rim fallback in Firefox even when the URL syntax parses', () => {
    vi.stubGlobal('CSS', { supports: () => false })
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:147.0) Gecko/20100101 Firefox/147.0'
    )
    vi.spyOn(renderer, 'createWebGLRefraction').mockReturnValue(null)
    const { container } = render(<LiquidGlass>x</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    expect(root).toHaveClass('liquid-glass--fallback')
    expect(root).not.toHaveClass('liquid-glass--svg')
  })

  it('detects WebKit from the Safari user agent even without the callout hook', () => {
    vi.stubGlobal('CSS', { supports: () => false })
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15'
    )
    vi.spyOn(renderer, 'createWebGLRefraction').mockReturnValue(null)
    const { container } = render(<LiquidGlass>x</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    expect(root).toHaveClass('liquid-glass--fallback')
    expect(root).not.toHaveClass('liquid-glass--svg')
  })

  function setupBackdropImage() {
    vi.stubGlobal('CSS', { supports: (property: string) => property === '-webkit-touch-callout' })
    const image = document.createElement('img')
    Object.defineProperties(image, {
      complete: { configurable: true, value: true },
      naturalWidth: { configurable: true, value: 100 },
      naturalHeight: { configurable: true, value: 100 },
    })
    image.setAttribute('data-liquid-glass-backdrop', '')
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 200))
    document.body.append(image)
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
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      kind: string
    ) {
      return kind === '2d' ? (context as unknown as CanvasRenderingContext2D) : null
    } as typeof HTMLCanvasElement.prototype.getContext)
    return { image, context }
  }

  function setupBackdropContainer() {
    vi.stubGlobal('CSS', { supports: (property: string) => property === '-webkit-touch-callout' })
    const container = document.createElement('div')
    container.setAttribute('data-liquid-glass-backdrop', '')
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 400)
    )
    document.body.append(container)
    const original = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      if (element === container) {
        return {
          backgroundColor: 'rgb(10, 20, 30)',
          backgroundImage: 'none',
          backgroundSize: 'auto',
          backgroundPosition: '50% 50%',
          backgroundRepeat: 'repeat',
        } as unknown as CSSStyleDeclaration
      }
      return original(element)
    })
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
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      kind: string
    ) {
      return kind === '2d' ? (context as unknown as CanvasRenderingContext2D) : null
    } as typeof HTMLCanvasElement.prototype.getContext)
    return { container, context }
  }

  function stubFrames() {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    const flush = () =>
      act(() => {
        const pending = frames.splice(0)
        pending.forEach((callback) => callback(100))
      })
    return { frames, flush }
  }

  it('renders the media optics canvas only after the WebGL renderer succeeds and cleans up', () => {
    const { image } = setupBackdropImage()
    const { flush } = stubFrames()
    const draw = vi.fn().mockReturnValue(true)
    const dispose = vi.fn()
    vi.spyOn(renderer, 'createWebGLRefraction').mockReturnValue({ render: draw, dispose })
    const { container, unmount } = render(<LiquidGlass>Content</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 20, 120, 60))
    expect(root).toHaveClass('liquid-glass--media')
    expect(root).not.toHaveClass('liquid-glass--webgl')
    act(() => window.dispatchEvent(new Event('resize')))
    flush()
    expect(draw).toHaveBeenCalled()
    expect(root).toHaveClass('liquid-glass--webgl')
    expect(screen.getByText('Content')).toBeInTheDocument()
    unmount()
    expect(dispose).toHaveBeenCalledOnce()
    image.remove()
  })

  it('renders a marked generic container background through media optics', () => {
    const { container: backdrop, context } = setupBackdropContainer()
    const { flush } = stubFrames()
    const draw = vi.fn().mockReturnValue(true)
    const dispose = vi.fn()
    vi.spyOn(renderer, 'createWebGLRefraction').mockReturnValue({ render: draw, dispose })
    const { container, unmount } = render(<LiquidGlass>Content</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 20, 120, 60))
    expect(root).toHaveClass('liquid-glass--media')
    act(() => window.dispatchEvent(new Event('resize')))
    flush()
    expect(context.fillRect).toHaveBeenCalledWith(6, 6, 400, 400)
    expect(draw).toHaveBeenCalled()
    expect(root).toHaveClass('liquid-glass--webgl')
    unmount()
    expect(dispose).toHaveBeenCalledOnce()
    backdrop.remove()
  })

  it('redraws changed optics without recreating the renderer', () => {
    const { image } = setupBackdropImage()
    const { flush } = stubFrames()
    const draw = vi.fn().mockReturnValue(true)
    const dispose = vi.fn()
    const create = vi
      .spyOn(renderer, 'createWebGLRefraction')
      .mockReturnValue({ render: draw, dispose })
    const { container, rerender, unmount } = render(<LiquidGlass distortionScale={-180}>Content</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 20, 120, 60))
    act(() => window.dispatchEvent(new Event('resize')))
    flush()
    expect(draw).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      expect.objectContaining({ distortionScale: -180 })
    )

    rerender(
      <LiquidGlass distortionScale={-260} redOffset={8}>
        Content
      </LiquidGlass>
    )
    expect(draw).toHaveBeenLastCalledWith(
      expect.any(HTMLCanvasElement),
      expect.objectContaining({ distortionScale: -260, redOffset: 8 })
    )
    expect(create).toHaveBeenCalledOnce()
    expect(dispose).not.toHaveBeenCalled()

    unmount()
    expect(dispose).toHaveBeenCalledOnce()
    image.remove()
  })

  it('redraws the sampled viewport region when the page scrolls', () => {
    const { image, context } = setupBackdropImage()
    const { flush } = stubFrames()
    const draw = vi.fn().mockReturnValue(true)
    vi.spyOn(renderer, 'createWebGLRefraction').mockReturnValue({ render: draw, dispose: vi.fn() })
    const { container, unmount } = render(<LiquidGlass>Content</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    const rect = vi
      .spyOn(root, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(10, 80, 200, 100))
    act(() => window.dispatchEvent(new Event('resize')))
    flush()
    const first = draw.mock.calls.length
    expect(first).toBeGreaterThan(0)
    const calls = context.drawImage.mock.calls
    const drawnBefore = calls[calls.length - 1]
    rect.mockReturnValue(new DOMRect(10, 20, 200, 100))
    act(() => window.dispatchEvent(new Event('scroll')))
    flush()
    expect(draw.mock.calls.length).toBeGreaterThan(first)
    const afterCalls = context.drawImage.mock.calls
    const drawnAfter = afterCalls[afterCalls.length - 1]
    expect(drawnAfter?.[2]).not.toBe(drawnBefore?.[2])
    unmount()
    image.remove()
  })

  it('forwards ref to root div element', () => {
    const ref = createRef<HTMLDivElement>()
    render(<LiquidGlass ref={ref}>x</LiquidGlass>)
    expect(ref.current).toBeInstanceOf(HTMLDivElement)
  })

  it('merges custom className with default classes', () => {
    const { container } = render(<LiquidGlass className="my-custom-class">x</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    expect(root).toHaveClass('my-custom-class')
    expect(root).toHaveClass('liquid-glass')
  })

  it('applies borderRadius as CSS pixels', () => {
    const { container } = render(<LiquidGlass borderRadius={50}>x</LiquidGlass>)
    const root = container.firstChild as HTMLElement
    expect(root.style.borderRadius).toBe('50px')
  })

  it('uses equal channel displacement by default to avoid colored edge bands', () => {
    const { container } = render(<LiquidGlass />)
    const scales = Array.from(container.querySelectorAll('feDisplacementMap'), (channel) =>
      channel.getAttribute('scale')
    )
    expect(scales).toEqual(['-180', '-180', '-180'])
  })

  it('renders without children (empty content)', () => {
    const { container } = render(<LiquidGlass />)
    const contentEl = container.querySelector('.liquid-glass__content')
    expect(contentEl).toBeInTheDocument()
  })

  it('preserves string width/height without appending px', () => {
    const { container } = render(
      <LiquidGlass width="100%" height="50vh">
        x
      </LiquidGlass>
    )
    const root = container.firstChild as HTMLElement
    expect(root.style.width).toBe('100%')
    expect(root.style.height).toBe('50vh')
  })

  it('sets glassColor and backgroundOpacity as CSS custom properties', () => {
    const { container } = render(
      <LiquidGlass glassColor="#ff6b6b" backgroundOpacity={0.5}>
        x
      </LiquidGlass>
    )
    const root = container.firstChild as HTMLElement
    expect(root.style.getPropertyValue('--glass-color')).toBe('#ff6b6b')
    expect(root.style.getPropertyValue('--glass-frost')).toBe('0.5')
  })

  it('uses the Studio material for a managed native fallback', () => {
    const controller = { layered: false, register: vi.fn(() => vi.fn()), update: vi.fn(), repaint: vi.fn() }
    const { container } = render(
      <LiquidGlassSceneContext.Provider value={controller}>
        <LiquidGlass shapeRadius={100} blurRadius={3} tint={{ r: 22, g: 35, b: 43, a: 0.75 }} />
      </LiquidGlassSceneContext.Provider>
    )
    const root = container.firstChild as HTMLElement
    expect(root).toHaveClass('liquid-glass--managed', 'liquid-glass--fallback')
    expect(root.style.getPropertyValue('--glass-managed-background')).toBe('rgba(22, 35, 43, 0.6)')
    expect(root.style.getPropertyValue('--glass-managed-simple-background')).toBe(
      'rgba(22, 35, 43, 0.6)'
    )
    expect(root.style.getPropertyValue('--glass-managed-blur')).toBe('3px')
    expect(root.style.borderRadius).toBe('var(--glass-managed-radius, var(--glass-base-radius))')
  })

  it('keeps legacy color and radius precedence for managed panes', () => {
    const controller = { layered: false, register: vi.fn(() => vi.fn()), update: vi.fn(), repaint: vi.fn() }
    const { container } = render(
      <LiquidGlassSceneContext.Provider value={controller}>
        <LiquidGlass glassColor="#ff6b6b" backgroundOpacity={0.5} borderRadius={12} />
      </LiquidGlassSceneContext.Provider>
    )
    const root = container.firstChild as HTMLElement
    expect(root.style.getPropertyValue('--glass-managed-background')).toBe(
      'color-mix(in oklch, var(--glass-color) calc(var(--glass-frost) * 100%), transparent)'
    )
    expect(root.style.getPropertyValue('--glass-color')).toBe('#ff6b6b')
    expect(root.style.getPropertyValue('--glass-frost')).toBe('0.5')
    expect(root.style.getPropertyValue('--glass-managed-simple-background')).toBe('')
    expect(root.style.borderRadius).toBe('12px')
  })

  it('only applies the Studio fallback treatment while the scene is not ready or pending', () => {
    const controller = { layered: false, register: vi.fn(() => vi.fn()), update: vi.fn(), repaint: vi.fn() }
    const { container } = render(
      <div data-liquid-glass-scene="">
        <LiquidGlassSceneContext.Provider value={controller}>
          <LiquidGlass tint={{ r: 22, g: 35, b: 43, a: 0.75 }} />
        </LiquidGlassSceneContext.Provider>
        <SceneStyles />
      </div>
    )
    const scene = container.firstChild as HTMLElement
    const root = scene.firstChild as HTMLElement
    const rules: CSSStyleRule[] = []
    const collect = (list: CSSRuleList) => {
      for (const rule of Array.from(list)) {
        if (rule instanceof CSSStyleRule) rules.push(rule)
        else if ('cssRules' in rule) collect((rule as CSSGroupingRule).cssRules)
      }
    }
    for (const sheet of Array.from(document.styleSheets)) collect(sheet.cssRules)
    const fallbackRule = rules.find(
      (rule) => rule.style.background === 'var(--glass-managed-background)'
    )
    if (!fallbackRule) throw new Error('Managed fallback selector was not generated')
    // jsdom's selector engine does not support nested :not() inside :where().
    const selector = fallbackRule.selectorText
      .replace(/\s+/g, ' ')
      .replace(/^:where\((.*)\) /, '$1 ')
    expect(root.matches(selector)).toBe(true)
    scene.dataset.liquidGlassSceneReady = 'true'
    expect(root.matches(selector)).toBe(false)
    delete scene.dataset.liquidGlassSceneReady
    scene.dataset.liquidGlassScenePending = 'true'
    expect(root.matches(selector)).toBe(false)
  })
})
