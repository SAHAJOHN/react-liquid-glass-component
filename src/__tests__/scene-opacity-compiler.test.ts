import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import type * as BoxModule from '../scene/paint-box'
import { paintBoxShadows } from '../scene/paint-shadow'
import type * as ShadowModule from '../scene/paint-shadow'
import * as paintContent from '../scene/paint-content'
import { GLASS_STUDIO_DEFAULTS } from '../studio-props'
import type { GlassOptions } from '../scene/types'

vi.mock('../scene/paint-shadow', async (importOriginal) => ({
  ...(await importOriginal<typeof ShadowModule>()),
  paintBoxShadows: vi.fn(),
}))
vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof BoxModule>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: () => document.createElement('canvas'),
}))

const frame = { width: 400, height: 800, pixelRatio: 2, scrollX: 0, scrollY: 0 }
const groupError = 'CSS group opacity requires native HTML rendering'

function fixture() {
  const root = document.createElement('main')
  const button = document.createElement('button')
  const label = document.createElement('span')
  label.appendChild(document.createTextNode('Hello'))
  button.appendChild(label)
  root.appendChild(button)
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
    backgroundColor: 'white',
    backgroundImage: 'none',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomRightRadius: '0px',
    borderBottomLeftRadius: '0px',
    color: 'black',
  }
  function style(overrides: Record<string, string> = {}) {
    const result = document.createElement('div').style
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    return result
  }
  const rootStyle = style()
  const buttonStyle = style({ opacity: '0.5', boxShadow: 'rgb(0, 0, 0) 0px 3px 8px' })
  const labelStyle = style()
  const pseudoStyle = style({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle],
    [button, buttonStyle],
    [label, labelStyle],
  ])
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return pseudoStyle
    const value = styles.get(element)
    if (!value) throw new Error('Unexpected element')
    return value
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 800))
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 40, 100, 50))
  vi.spyOn(label, 'getBoundingClientRect').mockReturnValue(new DOMRect(45, 55, 40, 20))
  vi.spyOn(document, 'createRange').mockReturnValue({
    selectNodeContents: vi.fn(),
    getBoundingClientRect: () => new DOMRect(45, 55, 40, 20),
  } as unknown as Range)
  vi.spyOn(paintContent, 'paintText').mockReturnValue(document.createElement('canvas'))
  const shadow = document.createElement('canvas')
  vi.mocked(paintBoxShadows).mockReturnValue({
    status: 'ready',
    outer: {
      bitmap: shadow,
      offsetX: -10,
      offsetY: -10,
      width: 120,
      height: 70,
    },
  })
  const drawing = { drawImage: vi.fn(), fillRect: vi.fn(), setTransform: vi.fn() }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    drawing as unknown as CanvasRenderingContext2D
  )
  const compiler = createSceneCompiler(() => {})
  return {
    root,
    button,
    label,
    rootStyle,
    buttonStyle,
    labelStyle,
    styles,
    style,
    drawing,
    compiler,
  }
}

afterEach(() => vi.restoreAllMocks())

describe('opacity group compiler integration', () => {
  it('skips rasterizing a fading group outside every source region, including its shadow', () => {
    const { root, compiler, drawing, label } = fixture()
    const away = { x: 0, y: 400, width: 200, height: 60 }
    const shadow = { x: 30, y: 25, width: 90, height: 8 }
    const outside = compiler.compile(root, new Map(), frame, 'white', away)
    expect(outside.issues).toEqual([])
    expect(outside.liveGeometry).toBe(true)
    expect(drawing.drawImage).not.toHaveBeenCalled()
    expect(paintContent.paintText).not.toHaveBeenCalled()
    label.firstChild!.textContent = 'Second frame'
    const near = compiler.compile(root, new Map(), frame, 'white', away, [away, shadow])
    expect(near.issues).toEqual([])
    expect(paintContent.paintText).toHaveBeenCalledOnce()
    expect(vi.mocked(paintContent.paintText).mock.calls[0]?.[0].data).toBe('Second frame')
    expect(drawing.drawImage).toHaveBeenCalledTimes(4)
    expect(compiler.compile(root, new Map(), frame, 'white', shadow).issues).toEqual([])
    expect(paintContent.paintText).toHaveBeenCalledOnce()
    compiler.dispose()
  })

  it('keeps unmasked group text for reusable captures and invalid sampling regions', () => {
    const { root, label, compiler } = fixture()
    const away = { x: 0, y: 400, width: 200, height: 60 }
    const captured = compiler.compile(root, new Map(), frame, 'white', away, [away], label)
    expect(captured.issues).toEqual([])
    expect(paintContent.paintText).toHaveBeenCalledOnce()
    label.firstChild!.textContent = 'Changed'
    const invalid = compiler.compile(root, new Map(), frame, 'white', { ...away, width: NaN })
    expect(invalid.issues).toEqual([])
    expect(paintContent.paintText).toHaveBeenCalledTimes(2)
    compiler.dispose()
  })

  it('defers nested opacity only while the inner paints cannot reach the glass', () => {
    const { root, label, labelStyle, drawing, compiler } = fixture()
    label.replaceChildren()
    labelStyle.opacity = '0.92'
    vi.mocked(label.getBoundingClientRect).mockReturnValue(new DOMRect(45, 320, 40, 68))
    const pane = { x: 0, y: 30, width: 200, height: 80 }
    const outside = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(outside.issues).toEqual([])
    expect(outside.scene.items.some((item) => item.opacity === 0.5)).toBe(true)
    expect(outside.liveGeometry).toBe(true)
    expect(outside.scrollTranslationSafe).not.toBe(true)
    expect(drawing.fillRect).not.toHaveBeenCalled()

    const inside = { ...pane, y: 320 }
    const visible = compiler.compile(root, new Map(), frame, 'white', inside)
    expect(visible.issues).toEqual([])
    expect(visible.scene.items.some((item) => item.opacity === 0.5)).toBe(true)
    expect(drawing.fillRect).toHaveBeenCalledOnce()
    expect(
      compiler.compile(root, new Map(), frame, 'white', { ...pane, width: 0 }).issues
    ).toContain(groupError)
    compiler.dispose()
  })

  it('composites a nested hover fade once before applying a card backdrop and opacity', () => {
    const { root, buttonStyle, labelStyle, compiler, drawing } = fixture()
    buttonStyle.boxShadow = 'none'
    buttonStyle.backdropFilter = 'blur(10px)'
    labelStyle.opacity = '0.92'
    labelStyle.boxShadow = 'rgb(0, 0, 0) 0px 3px 8px'
    const pane = { x: 0, y: 30, width: 200, height: 80 }
    const compile = () => compiler.compile(root, new Map(), frame, 'white', pane)
    const first = compile()
    expect(first.issues).toEqual([])
    const group = first.scene.items.find((item) => item.kind === 'opacity-group')
    if (group?.kind !== 'opacity-group') throw new Error('Expected a GPU card')
    expect(group.opacity).toBe(0.5)
    expect(group.items[0]?.kind).toBe('backdrop')
    expect(group.items[group.items.length - 1]).toMatchObject({ kind: 'sprite', opacity: 1 })
    expect(drawing).toMatchObject({ globalCompositeOperation: 'destination-in', globalAlpha: 0.92 })
    drawing.fillRect.mockClear()
    expect(compile().issues).toEqual([])
    expect(drawing.fillRect).not.toHaveBeenCalled()
    labelStyle.opacity = '0.85'
    expect(compile().issues).toEqual([])
    expect(drawing.fillRect).toHaveBeenCalledOnce()
    expect(drawing).toMatchObject({ globalAlpha: 0.85 })
    compiler.dispose()
  })

  it('defers an ambiguous clipped opacity group only while all of its paint is outside the glass', () => {
    const { root, button, label, labelStyle, styles, compiler } = fixture()
    const first = document.createElement('div')
    const second = document.createElement('div')
    label.replaceChildren(first, second)
    labelStyle.overflowX = 'hidden'
    labelStyle.overflowY = 'hidden'
    styles.set(first, labelStyle)
    styles.set(second, labelStyle)
    vi.mocked(button.getBoundingClientRect).mockReturnValue(new DOMRect(30, 600, 100, 100))
    vi.mocked(label.getBoundingClientRect).mockReturnValue(new DOMRect(40, 630, 40, 20))
    vi.spyOn(first, 'getBoundingClientRect').mockReturnValue(new DOMRect(35, 625, 30, 30))
    vi.spyOn(second, 'getBoundingClientRect').mockReturnValue(new DOMRect(35, 625, 30, 30))
    const pane = { x: 0, y: 0, width: 200, height: 80 }

    const outside = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(outside.issues).not.toContain(groupError)
    expect(outside.scrollTranslationSafe).not.toBe(true)
    expect(outside.scene.items).toHaveLength(1)

    const inside = compiler.compile(root, new Map(), frame, 'white', {
      x: 0,
      y: 600,
      width: 200,
      height: 80,
    })
    expect(inside.issues).toContain(groupError)
    // The outer shadow starts above the owner's border box and can reach the glass first.
    const shadowOverlap = compiler.compile(root, new Map(), frame, 'white', {
      x: 0,
      y: 580,
      width: 200,
      height: 14,
    })
    expect(shadowOverlap.issues).toContain(groupError)
    expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain(groupError)
    expect(
      compiler.compile(root, new Map(), frame, 'white', { ...pane, width: 0 }).issues
    ).toContain(groupError)
    compiler.dispose()
  })

  it('does not certify scrolling an incomplete scene after deferring an opacity group', () => {
    const { root, button, label, labelStyle, styles, style, compiler } = fixture()
    const first = document.createElement('div')
    const second = document.createElement('div')
    const fixed = document.createElement('div')
    const pane = document.createElement('div')
    root.append(fixed)
    fixed.append(pane)
    document.body.append(root)
    styles.set(fixed, style({ position: 'fixed', backgroundColor: 'transparent' }))
    styles.set(pane, style({ backgroundColor: 'transparent' }))
    vi.spyOn(fixed, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 80))
    vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 80))
    const options: GlassOptions = {
      radius: 20,
      displacement: [0, 0, 0],
      blur: 0,
      saturation: 1,
      color: '#fff',
      opacity: 1,
      studio: { ...GLASS_STUDIO_DEFAULTS, shapeRoundness: 2, shadowFactor: 0 },
    }
    const region = { x: 0, y: 0, width: 200, height: 80 }
    const compile = () =>
      compiler.compile(root, new Map([[pane, options]]), frame, 'white', region, undefined, fixed)

    // Prove the fixture is eligible for the optimization before deferring paint.
    label.replaceChildren()
    vi.mocked(button.getBoundingClientRect).mockReturnValue(new DOMRect(30, 600, 100, 100))
    vi.mocked(label.getBoundingClientRect).mockReturnValue(new DOMRect(40, 630, 40, 20))
    expect(compile().scrollTranslationSafe).toBe(true)

    labelStyle.overflowX = 'hidden'
    labelStyle.overflowY = 'hidden'
    label.append(first, second)
    styles.set(first, labelStyle)
    styles.set(second, labelStyle)
    vi.spyOn(first, 'getBoundingClientRect').mockReturnValue(new DOMRect(35, 625, 30, 30))
    vi.spyOn(second, 'getBoundingClientRect').mockReturnValue(new DOMRect(35, 625, 30, 30))
    const deferred = compile()
    expect(deferred.issues).not.toContain(groupError)
    expect(deferred.scrollTranslationSafe).not.toBe(true)
    expect(deferred.liveGeometry).toBe(true)
    root.remove()
    compiler.dispose()
  })

  it('keeps a fading Studio glass and its native controls in one GPU opacity group', () => {
    const { root, button, buttonStyle, labelStyle, styles, compiler } = fixture()
    buttonStyle.boxShadow = 'none'
    buttonStyle.backgroundColor = 'transparent'
    const pane = document.createElement('div')
    button.prepend(pane)
    styles.set(pane, labelStyle)
    vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 40, 100, 50))
    const options: GlassOptions = {
      radius: 20,
      displacement: [0, 0, 0],
      blur: 0,
      saturation: 1,
      color: '#fff',
      opacity: 1,
      studio: { ...GLASS_STUDIO_DEFAULTS, shapeRoundness: 2, shadowFactor: 0 },
    }
    const result = compiler.compile(root, new Map([[pane, options]]), frame, 'white')
    expect(result.issues).not.toContain(groupError)
    const group = result.scene.items.find((item) => item.kind === 'opacity-group')
    expect(group?.kind).toBe('opacity-group')
    if (group?.kind === 'opacity-group') {
      expect(group.opacity).toBe(0.5)
      expect(group.items[0]).toMatchObject({ kind: 'glass', opacity: 1 })
    }
    expect(result.targets.some((target) => target.element === button)).toBe(true)
    compiler.dispose()
  })

  it('composes box, outer shadow, child background and text into one translucent sprite', () => {
    const { root, button, drawing, compiler } = fixture()
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(groupError)
    expect(result.issues).not.toContain(
      'CSS box shadows with opacity require native HTML rendering'
    )
    const sprites = result.scene.items.filter((item) => item.kind === 'sprite')
    expect(sprites).toHaveLength(2)
    expect(sprites[1]).toMatchObject({ opacity: 0.5, space: 'document' })
    expect(result.targets.some((target) => target.element === button)).toBe(true)
    expect(drawing.drawImage).toHaveBeenCalledTimes(4)
    compiler.dispose()
  })

  it('reuses the raster when only parent opacity changes', () => {
    const { root, buttonStyle, drawing, compiler } = fixture()
    const first = compiler.compile(root, new Map(), frame, 'white')
    buttonStyle.opacity = '0.25'
    const second = compiler.compile(root, new Map(), frame, 'white')
    const a = first.scene.items.find((item) => item.kind === 'sprite' && item.opacity === 0.5)
    const b = second.scene.items.find((item) => item.kind === 'sprite' && item.opacity === 0.25)
    expect(a?.kind).toBe('sprite')
    expect(b?.kind).toBe('sprite')
    if (a?.kind === 'sprite' && b?.kind === 'sprite') expect(a.bitmap).toBe(b.bitmap)
    expect(drawing.drawImage).toHaveBeenCalledTimes(4)
    compiler.dispose()
  })

  it('composes a bounded static nested opacity group without fallback', () => {
    const { root, labelStyle, compiler } = fixture()
    labelStyle.opacity = '0.5'
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(groupError)
    expect(result.scene.items.some((item) => item.kind === 'sprite' && item.opacity === 0.5)).toBe(
      true
    )
    compiler.dispose()
  })

  it('keeps focus-visible fallback because the focus indicator is emitted outside the group', () => {
    const { root, button, compiler } = fixture()
    const matches = button.matches.bind(button)
    vi.spyOn(button, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' || matches(selector)
    )
    expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain(groupError)
    compiler.dispose()
  })

  it('keeps fallback when a nested backdrop effect belongs to another backdrop root', () => {
    const { root, labelStyle, compiler } = fixture()
    labelStyle.backdropFilter = 'blur(10px)'
    expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain(
      'CSS filters outside LiquidGlass require native HTML rendering'
    )
    compiler.dispose()
  })

  it('keeps fallback for live canvas media inside the group', () => {
    const { root, button, styles, labelStyle, compiler } = fixture()
    const canvas = document.createElement('canvas')
    canvas.width = 30
    canvas.height = 20
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 50, 30, 20))
    styles.set(canvas, labelStyle)
    button.appendChild(canvas)
    expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain(groupError)
    compiler.dispose()
  })

  it('retains a shared ancestor clip on the composited opacity group', () => {
    const { root, rootStyle, compiler } = fixture()
    rootStyle.overflowX = 'hidden'
    rootStyle.overflowY = 'hidden'
    vi.mocked(root.getBoundingClientRect).mockReturnValue(new DOMRect(30, 40, 100, 50))
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(groupError)
    expect(result.scene.items.some((item) => (item.clips?.length ?? 0) > 0)).toBe(true)
    compiler.dispose()
  })
})
