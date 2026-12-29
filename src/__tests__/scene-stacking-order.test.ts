import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  compareOrderedPaint,
  isStackingOrderProven,
  planStackingOrder,
  stackingOrderElements,
  type StackingOrderInput,
} from '../scene/stacking-order'

function style(values: Record<string, string> = {}) {
  const result = document.createElement('div').style
  result.display = 'block'
  result.position = 'static'
  result.zIndex = 'auto'
  result.opacity = '1'
  result.overflowX = 'visible'
  result.overflowY = 'visible'
  result.clipPath = 'none'
  result.maskImage = 'none'
  result.mixBlendMode = 'normal'
  result.isolation = 'auto'
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(result, key, { value, configurable: true, writable: true })
  }
  return result
}

function createsContext(element: Element, elementStyle: CSSStyleDeclaration): boolean {
  void element
  return (
    elementStyle.position === 'fixed' ||
    elementStyle.position === 'sticky' ||
    (elementStyle.position !== 'static' && elementStyle.zIndex !== 'auto') ||
    Number.parseFloat(elementStyle.opacity) < 1 ||
    elementStyle.isolation === 'isolate'
  )
}

function fixture() {
  const context = document.createElement('section')
  const wrapper = document.createElement('div')
  const negativeDirect = document.createElement('div')
  const negativeEscaping = document.createElement('aside')
  const negativeChild = document.createElement('span')
  const flowChild = document.createElement('p')
  const positionedAuto = document.createElement('div')
  const positiveEscaping = document.createElement('nav')
  const overlay = document.createElement('div')
  const overlayChild = document.createElement('span')
  const flowSibling = document.createElement('article')
  const sameA = document.createElement('div')
  const sameB = document.createElement('div')
  const zeroContext = document.createElement('div')

  negativeEscaping.append(negativeChild)
  wrapper.append(negativeDirect, negativeEscaping, flowChild, positionedAuto, positiveEscaping)
  overlay.append(overlayChild)
  context.append(wrapper, overlay, flowSibling, sameA, sameB, zeroContext)

  const styles = new Map<Element, CSSStyleDeclaration>()
  const register = (element: Element, values: Record<string, string> = {}) =>
    styles.set(element, style(values))
  register(context, { position: 'relative', zIndex: '1' })
  register(wrapper)
  register(negativeDirect, { position: 'absolute', zIndex: '-5' })
  register(negativeEscaping, { position: 'absolute', zIndex: '-2' })
  register(negativeChild)
  register(flowChild)
  register(positionedAuto, { position: 'absolute', zIndex: 'auto' })
  register(positiveEscaping, { position: 'relative', zIndex: '5' })
  register(overlay, { position: 'relative', zIndex: '3' })
  register(overlayChild)
  register(flowSibling)
  register(sameA, { position: 'relative', zIndex: '2' })
  register(sameB, { position: 'relative', zIndex: '2' })
  register(zeroContext, { opacity: '0.5' })

  const pseudoStyle = style()
  Object.defineProperty(pseudoStyle, 'content', { value: 'none', configurable: true })
  const readStyle = vi.fn((element: Element, pseudo?: string | null) => {
    if (pseudo) return pseudoStyle
    const result = styles.get(element)
    if (!result) throw new Error(`Unexpected style request for ${element.tagName}`)
    return result
  })
  const plan = (overrides: Partial<StackingOrderInput> = {}) =>
    planStackingOrder({ context, createsContext, readStyle, ...overrides })
  return {
    context,
    wrapper,
    negativeDirect,
    negativeEscaping,
    negativeChild,
    flowChild,
    positionedAuto,
    positiveEscaping,
    overlay,
    overlayChild,
    flowSibling,
    sameA,
    sameB,
    zeroContext,
    styles,
    pseudoStyle,
    readStyle,
    plan,
  }
}

afterEach(() => vi.restoreAllMocks())

describe('stacking order plan', () => {
  it('orders root, negative, flow, zero and positive participants in a proven context', () => {
    const f = fixture()
    const plan = f.plan()

    expect(isStackingOrderProven(plan)).toBe(true)
    expect(plan.proven).toBe(true)
    if (!plan.proven) throw new Error('expected a proven plan')
    expect(stackingOrderElements(plan)).toEqual([
      f.context,
      f.negativeDirect,
      f.negativeEscaping,
      f.wrapper,
      f.flowChild,
      f.flowSibling,
      f.positionedAuto,
      f.zeroContext,
      f.sameA,
      f.sameB,
      f.overlay,
      f.positiveEscaping,
    ])
    expect(plan.items.map((item) => item.layer)).toEqual([
      'root',
      'negative',
      'negative',
      'flow',
      'flow',
      'flow',
      'zero',
      'zero',
      'positive',
      'positive',
      'positive',
      'positive',
    ])
    expect(plan.items.map((item) => item.order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    const escaping = plan.items.find((item) => item.element === f.positiveEscaping)
    expect(escaping).toMatchObject({
      level: 5,
      boundary: true,
      escapesContext: true,
      intermediates: [f.wrapper],
    })
    const negative = plan.items.find((item) => item.element === f.negativeEscaping)
    expect(negative).toMatchObject({ level: -2, escapesContext: true, intermediates: [f.wrapper] })
    const direct = plan.items.find((item) => item.element === f.overlay)
    expect(direct).toMatchObject({
      level: 3,
      boundary: true,
      escapesContext: false,
      intermediates: [],
    })
    expect(plan.items.some((item) => item.element === f.overlayChild)).toBe(false)
    expect(plan.items.some((item) => item.element === f.negativeChild)).toBe(false)
  })

  it('descends through display contents elements without emitting an entry for them', () => {
    const f = fixture()
    f.styles.get(f.wrapper)!.display = 'contents'
    const plan = f.plan()
    expect(plan.proven).toBe(true)
    if (!plan.proven) throw new Error('expected a proven plan')
    expect(stackingOrderElements(plan)).not.toContain(f.wrapper)
    expect(stackingOrderElements(plan)).toContain(f.negativeEscaping)
    expect(stackingOrderElements(plan)).toContain(f.flowChild)
  })

  it('breaks equal stacking levels by document order in the comparator', () => {
    const a = { layer: 'positive' as const, level: 2, documentOrder: 8 }
    const b = { layer: 'positive' as const, level: 2, documentOrder: 3 }
    expect(compareOrderedPaint(a, b)).toBeGreaterThan(0)
    expect(compareOrderedPaint(b, a)).toBeLessThan(0)
    expect(
      compareOrderedPaint(
        { layer: 'negative', level: -10, documentOrder: 9 },
        { layer: 'negative', level: -1, documentOrder: 1 }
      )
    ).toBeLessThan(0)
    expect(
      compareOrderedPaint(
        { layer: 'flow', level: 0, documentOrder: 2 },
        { layer: 'zero', level: 0, documentOrder: 1 }
      )
    ).toBeLessThan(0)
  })

  it('fails closed when the context itself is not proven', () => {
    const f = fixture()
    f.styles.get(f.context)!.position = 'static'
    f.styles.get(f.context)!.zIndex = 'auto'
    const plan = f.plan()
    expect(plan).toMatchObject({
      proven: false,
      code: 'stacking-context-not-proven',
      items: [],
    })
    expect(plan.proven && plan.items.length).toBeFalsy()
    expect(stackingOrderElements(plan)).toEqual([])
  })

  it('fails closed for an invalid z-index instead of coercing it to zero', () => {
    const f = fixture()
    Object.defineProperty(f.styles.get(f.positiveEscaping)!, 'zIndex', {
      value: 'calc(2)',
      configurable: true,
    })
    expect(f.plan()).toMatchObject({ proven: false, code: 'invalid-z-index', items: [] })
  })

  it('fails closed when a level has no stacking context', () => {
    const f = fixture()
    const plan = planStackingOrder({
      context: f.context,
      readStyle: f.readStyle,
      createsContext: (element, elementStyle) =>
        element !== f.positiveEscaping && createsContext(element, elementStyle),
    })
    expect(plan).toMatchObject({
      proven: false,
      code: 'z-index-without-stacking-context',
      items: [],
    })
  })

  it('fails closed when an escaping participant crosses a clipped ancestor', () => {
    const f = fixture()
    f.styles.get(f.wrapper)!.overflowX = 'hidden'
    expect(f.plan()).toMatchObject({
      proven: false,
      code: 'escaping-through-clipped-ancestor',
      items: [],
    })
  })

  it('fails closed for generated content with an escaping pseudo z-index', () => {
    const f = fixture()
    const escapingPseudo = style()
    Object.defineProperty(escapingPseudo, 'content', { value: '""', configurable: true })
    escapingPseudo.zIndex = '4'
    const original = f.readStyle.getMockImplementation()!
    f.readStyle.mockImplementation((element, pseudo) => {
      if (element === f.flowChild && pseudo === '::before') return escapingPseudo
      return original(element, pseudo)
    })
    expect(f.plan()).toMatchObject({ proven: false, code: 'pseudo-stacking-unproven', items: [] })
  })

  it('fails closed for open shadow content and unproven custom elements', () => {
    const f = fixture()
    const host = document.createElement('div')
    host.attachShadow({ mode: 'open' })
    host.append(document.createElement('span'))
    f.styles.set(host, style())
    f.context.append(host)
    expect(f.plan()).toMatchObject({ proven: false, code: 'shadow-content-unproven', items: [] })

    const g = fixture()
    const custom = document.createElement('x-widget')
    g.styles.set(custom, style())
    g.context.append(custom)
    expect(g.plan()).toMatchObject({ proven: false, code: 'custom-element-unproven', items: [] })
  })

  it('fails closed for top layer content and order-modified flex items', () => {
    const f = fixture()
    const dialog = document.createElement('dialog')
    dialog.setAttribute('open', '')
    f.styles.set(dialog, style())
    f.context.append(dialog)
    expect(f.plan()).toMatchObject({ proven: false, code: 'top-layer-content-unproven', items: [] })

    const g = fixture()
    g.styles.get(g.context)!.display = 'flex'
    g.styles.get(g.wrapper)!.order = '2'
    expect(g.plan()).toMatchObject({
      proven: false,
      code: 'order-modified-document-order-unproven',
      items: [],
    })
  })

  it('fails closed over the node budget and on style failures without partial items', () => {
    const f = fixture()
    expect(f.plan({ maxNodes: 3 })).toMatchObject({
      proven: false,
      code: 'node-budget-exceeded',
      items: [],
      nodeCount: 4,
    })

    const g = fixture()
    g.readStyle.mockImplementation((element, pseudo) => {
      if (!pseudo && element === g.wrapper) throw new Error('style unavailable')
      if (pseudo) return g.pseudoStyle
      const result = g.styles.get(element)
      if (!result) throw new Error('unexpected element')
      return result
    })
    expect(g.plan()).toMatchObject({ proven: false, code: 'style-unavailable', items: [] })
    expect(g.plan({ maxNodes: 0 })).toMatchObject({
      proven: false,
      code: 'invalid-input',
      items: [],
    })
  })

  it('keeps a negative direct participant below flow content of the same context', () => {
    const f = fixture()
    const plan = f.plan()
    expect(plan.proven).toBe(true)
    if (!plan.proven) throw new Error('expected a proven plan')
    const negative = plan.items.find((item) => item.element === f.negativeDirect)!
    const wrapper = plan.items.find((item) => item.element === f.wrapper)!
    expect(negative.order).toBeLessThan(wrapper.order)
    expect(negative.layer).toBe('negative')
  })
})
