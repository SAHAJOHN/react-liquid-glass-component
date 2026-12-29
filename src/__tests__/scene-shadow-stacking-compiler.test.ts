import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import type * as PaintBox from '../scene/paint-box'
import * as paintContent from '../scene/paint-content'

vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof PaintBox>()),
  createColorReader: () => () => [1, 1, 1, 1],
  paintBox: (style: CSSStyleDeclaration) => {
    const canvas = document.createElement('canvas')
    canvas.dataset.paint = style.backgroundColor
    return canvas
  },
}))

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
}

const frame = { scrollX: 0, scrollY: 0, width: 400, height: 800, pixelRatio: 1 }
const shadowError = 'Shadow DOM content requires native HTML rendering'

function makeStyle(backgroundColor: string, overrides: Record<string, string> = {}) {
  const result = document.createElement('div').style
  for (const [key, value] of Object.entries({ ...defaults, backgroundColor, ...overrides }))
    Object.defineProperty(result, key, { value, configurable: true, writable: true })
  return result
}

function compileWithStyles(
  root: HTMLElement,
  styles: Map<Element, CSSStyleDeclaration>,
  elements: Element[]
) {
  const pseudoStyle = makeStyle('transparent')
  Object.defineProperty(pseudoStyle, 'content', { value: 'none', configurable: true })
  for (const element of elements)
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 100, 50))
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return pseudoStyle
    const result = styles.get(element)
    if (!result) throw new Error(`Unexpected element: ${element.tagName}`)
    return result
  })
  const compiler = createSceneCompiler(() => {})
  const result = compiler.compile(root, new Map(), frame, 'white')
  const paints = result.scene.items.map((item) =>
    item.kind === 'sprite' ? item.bitmap.dataset.paint : item.kind
  )
  compiler.dispose()
  return { result, paints }
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('shadow DOM compiler integration', () => {
  it('paints open shadow content and shadow text without a shadow issue', () => {
    const root = document.createElement('div')
    const host = document.createElement('div')
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const inner = document.createElement('div')
    inner.append(document.createTextNode('ShadowText'))
    shadowRoot.append(inner)
    root.append(host)
    document.body.append(root)
    const styles = new Map<Element, CSSStyleDeclaration>([
      [root, makeStyle('rootbg')],
      [host, makeStyle('hostbg')],
      [inner, makeStyle('innerbg')],
    ])
    const range = {
      selectNodeContents: vi.fn(),
      getBoundingClientRect: () => new DOMRect(10, 10, 40, 15),
    }
    vi.spyOn(document, 'createRange').mockReturnValue(range as unknown as Range)
    const paintText = vi
      .spyOn(paintContent, 'paintText')
      .mockReturnValue(document.createElement('canvas'))

    const { result, paints } = compileWithStyles(root, styles, [root, host, inner])
    expect(result.issues).toEqual([])
    expect(paints.slice(0, 3)).toEqual(['rootbg', 'hostbg', 'innerbg'])
    expect(paintText).toHaveBeenCalled()
    expect((paintText.mock.calls[0]?.[0] as Text).data).toBe('ShadowText')
  })

  it('paints slotted light nodes and never paints unassigned light children', () => {
    const root = document.createElement('div')
    const host = document.createElement('div')
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const wrapper = document.createElement('div')
    const slot = document.createElement('slot')
    slot.setAttribute('name', 'body')
    wrapper.append(slot)
    shadowRoot.append(wrapper)
    const assigned = document.createElement('div')
    assigned.setAttribute('slot', 'body')
    const unassigned = document.createElement('div')
    host.append(assigned, unassigned)
    root.append(host)
    document.body.append(root)
    const styles = new Map<Element, CSSStyleDeclaration>([
      [root, makeStyle('rootbg')],
      [host, makeStyle('hostbg')],
      [wrapper, makeStyle('shadowbg')],
      [slot, makeStyle('slotbg')],
      [assigned, makeStyle('assignedbg')],
      [unassigned, makeStyle('unassignedbg')],
    ])

    const { result, paints } = compileWithStyles(root, styles, [
      root,
      host,
      wrapper,
      slot,
      assigned,
      unassigned,
    ])
    expect(result.issues).toEqual([])
    expect(paints).toEqual(['rootbg', 'hostbg', 'shadowbg', 'slotbg', 'assignedbg'])
    expect(paints).not.toContain('unassignedbg')
  })

  it('keeps native fallback for an unproven custom element beside proven shadow content', () => {
    const root = document.createElement('div')
    const host = document.createElement('div')
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const inner = document.createElement('div')
    shadowRoot.append(inner)
    const widget = document.createElement('x-widget')
    root.append(host, widget)
    document.body.append(root)
    const styles = new Map<Element, CSSStyleDeclaration>([
      [root, makeStyle('rootbg')],
      [host, makeStyle('hostbg')],
      [inner, makeStyle('innerbg')],
      [widget, makeStyle('widgetbg')],
    ])

    const { result } = compileWithStyles(root, styles, [root, host, inner, widget])
    expect(result.issues).toContain(shadowError)
  })

  it('keeps native fallback when slot assignment cannot be read', () => {
    const root = document.createElement('div')
    const host = document.createElement('div')
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const slot = document.createElement('slot')
    shadowRoot.append(slot)
    root.append(host)
    document.body.append(root)
    Object.defineProperty(slot, 'assignedNodes', {
      configurable: true,
      value: () => {
        throw new Error('assignment unavailable')
      },
    })
    const styles = new Map<Element, CSSStyleDeclaration>([
      [root, makeStyle('rootbg')],
      [host, makeStyle('hostbg')],
      [slot, makeStyle('slotbg')],
    ])

    const { result } = compileWithStyles(root, styles, [root, host, slot])
    expect(result.issues).toContain(shadowError)
  })

  it('still falls back when a shadow descendant has another unsupported effect', () => {
    const root = document.createElement('div')
    const host = document.createElement('div')
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const inner = document.createElement('div')
    shadowRoot.append(inner)
    root.append(host)
    document.body.append(root)
    const styles = new Map<Element, CSSStyleDeclaration>([
      [root, makeStyle('rootbg')],
      [host, makeStyle('hostbg')],
      [inner, makeStyle('innerbg', { mixBlendMode: 'multiply' })],
    ])

    const { result } = compileWithStyles(root, styles, [root, host, inner])
    expect(result.issues).toContain('CSS blend modes require native HTML rendering')
    expect(result.issues).not.toContain(shadowError)
  })
})

describe('proven stacking order compiler integration', () => {
  it('orders direct negative, flow, zero and positive participants in a proven context', () => {
    const root = document.createElement('main')
    const zero = document.createElement('div')
    const flow = document.createElement('div')
    const negative = document.createElement('div')
    const positive = document.createElement('div')
    root.append(zero, flow, negative, positive)
    const styles = new Map<Element, CSSStyleDeclaration>([
      [root, makeStyle('rootbg', { position: 'relative', zIndex: '1' })],
      [zero, makeStyle('zerobg', { position: 'absolute', zIndex: '0' })],
      [flow, makeStyle('flowbg')],
      [negative, makeStyle('negbg', { position: 'absolute', zIndex: '-1' })],
      [positive, makeStyle('posbg', { position: 'absolute', zIndex: '2' })],
    ])

    const { result, paints } = compileWithStyles(root, styles, [
      root,
      zero,
      flow,
      negative,
      positive,
    ])
    expect(result.issues).toEqual([])
    expect(paints).toEqual(['rootbg', 'negbg', 'flowbg', 'zerobg', 'posbg'])
  })

  it('keeps the existing z sort when the container is not a proven stacking context', () => {
    const root = document.createElement('main')
    const zero = document.createElement('div')
    const flow = document.createElement('div')
    const negative = document.createElement('div')
    const positive = document.createElement('div')
    root.append(zero, flow, negative, positive)
    const styles = new Map<Element, CSSStyleDeclaration>([
      [root, makeStyle('rootbg')],
      [zero, makeStyle('zerobg', { position: 'absolute', zIndex: '0' })],
      [flow, makeStyle('flowbg')],
      [negative, makeStyle('negbg', { position: 'absolute', zIndex: '-1' })],
      [positive, makeStyle('posbg', { position: 'absolute', zIndex: '2' })],
    ])

    const { result, paints } = compileWithStyles(root, styles, [
      root,
      zero,
      flow,
      negative,
      positive,
    ])
    expect(result.issues).toEqual([])
    expect(paints).toEqual(['rootbg', 'negbg', 'zerobg', 'flowbg', 'posbg'])
  })

  it('retains the escaping negative guard inside a proven context', () => {
    const root = document.createElement('main')
    const wrapper = document.createElement('div')
    const escaping = document.createElement('div')
    wrapper.append(escaping)
    root.append(wrapper)
    const styles = new Map<Element, CSSStyleDeclaration>([
      [root, makeStyle('rootbg', { position: 'relative', zIndex: '1' })],
      [wrapper, makeStyle('wrapperbg')],
      [escaping, makeStyle('escapingbg', { position: 'absolute', zIndex: '-1' })],
    ])

    const { result } = compileWithStyles(root, styles, [root, wrapper, escaping])
    expect(result.issues).toContain(
      'Escaping negative stacking order requires native HTML rendering'
    )
  })
})
