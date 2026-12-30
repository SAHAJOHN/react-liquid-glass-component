import { describe, expect, it } from 'vitest'
import {
  parseGroupFilterChain,
  planGroupCompositing,
  proveGroupIsolation,
  type GroupCompositingInput,
} from '../scene/group-compositing'
import type { SceneRect } from '../scene/types'

function fakeStyle(overrides: Record<string, string> = {}): CSSStyleDeclaration {
  const values: Record<string, string> = {
    filter: 'none',
    mixBlendMode: 'normal',
    transform: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    transformOrigin: '50% 50%',
    perspective: 'none',
    transformStyle: 'flat',
    opacity: '1',
    position: 'static',
    contentVisibility: 'visible',
    backdropFilter: 'none',
    maskImage: 'none',
    clipPath: 'none',
    width: '100px',
    height: '80px',
    ...overrides,
  }
  const getPropertyValue = (name: string): string => {
    if (Object.prototype.hasOwnProperty.call(values, name)) return values[name] ?? ''
    if (name.startsWith('-')) return ''
    const camel = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
    return values[camel] ?? ''
  }
  return { ...values, getPropertyValue } as unknown as CSSStyleDeclaration
}

interface FixtureOptions {
  elementStyle?: Record<string, string>
  childStyle?: Record<string, string>
  ancestorStyle?: Record<string, string>
  childTag?: string
  childAttributes?: Record<string, string>
  withChild?: boolean
  withAncestor?: boolean
  input?: Partial<GroupCompositingInput>
}

function makeFixture(options: FixtureOptions = {}) {
  const root = document.createElement('div')
  const ancestor = document.createElement('div')
  const element = document.createElement('div')
  const child = document.createElement(options.childTag ?? 'span')
  for (const [name, value] of Object.entries(options.childAttributes ?? {}))
    child.setAttribute(name, value)
  const styles = new Map<Element, CSSStyleDeclaration>()
  styles.set(element, fakeStyle(options.elementStyle ?? { filter: 'saturate(1.2)' }))
  styles.set(child, fakeStyle(options.childStyle ?? {}))
  styles.set(ancestor, fakeStyle(options.ancestorStyle ?? {}))
  styles.set(root, fakeStyle())
  if (options.withChild !== false) element.appendChild(child)
  if (options.withAncestor !== false) {
    ancestor.appendChild(element)
    root.appendChild(ancestor)
  } else {
    root.appendChild(element)
  }
  document.body.appendChild(root)
  const input: GroupCompositingInput = {
    element,
    root,
    space: 'document',
    bounds: { x: 10, y: 20, width: 100, height: 80 },
    rasterScale: 1,
    readStyle: (candidate) => styles.get(candidate) ?? fakeStyle(),
    ...options.input,
  }
  return { root, ancestor, element, child, styles, input }
}

function expectRectClose(actual: SceneRect | null, expected: SceneRect) {
  expect(actual).not.toBeNull()
  if (!actual) return
  expect(actual.x).toBeCloseTo(expected.x, 6)
  expect(actual.y).toBeCloseTo(expected.y, 6)
  expect(actual.width).toBeCloseTo(expected.width, 6)
  expect(actual.height).toBeCloseTo(expected.height, 6)
}

describe('parseGroupFilterChain', () => {
  it('reads a color-only chain with sigma zero', () => {
    expect(parseGroupFilterChain('saturate(180%) brightness(1.2)')).toEqual({
      sigma: 0,
      ops: [
        { kind: 'saturate', amount: 1.8 },
        { kind: 'brightness', amount: 1.2 },
      ],
    })
  })

  it('reads a blur-only chain and a zero blur', () => {
    expect(parseGroupFilterChain('blur(12px)')).toEqual({ sigma: 12, ops: [] })
    expect(parseGroupFilterChain(' blur( 0px ) ')).toEqual({ sigma: 0, ops: [] })
  })

  it('preserves blur then color order and hue normalization', () => {
    expect(parseGroupFilterChain('blur(4px) contrast(120%) hue-rotate(-90deg)')).toEqual({
      sigma: 4,
      ops: [
        { kind: 'contrast', amount: 1.2 },
        { kind: 'hue-rotate', amount: 270 },
      ],
    })
  })

  it('reads percentages and angle units in color operations', () => {
    expect(
      parseGroupFilterChain('grayscale(50%) sepia(0.5) invert(25%) hue-rotate(0.25turn)')
    ).toEqual({
      sigma: 0,
      ops: [
        { kind: 'grayscale', amount: 0.5 },
        { kind: 'sepia', amount: 0.5 },
        { kind: 'invert', amount: 0.25 },
        { kind: 'hue-rotate', amount: 90 },
      ],
    })
  })

  it('accepts exactly eight color operations', () => {
    const chain = `blur(1px) ${'saturate(1) '.repeat(8)}`.trim()
    expect(parseGroupFilterChain(chain)?.ops).toHaveLength(8)
    expect(parseGroupFilterChain('saturate(1) '.repeat(8).trim())?.ops).toHaveLength(8)
  })

  it.each([
    '',
    'none',
    '   ',
    'saturate(1) blur(4px)',
    'blur(4px) blur(2px)',
    'saturate(1) '.repeat(9).trim(),
    `blur(1px) ${'saturate(1) '.repeat(9)}`,
    'drop-shadow(0 0 2px black)',
    'blur(4px) drop-shadow(0 0 2px black)',
    'opacity(0.5)',
    'url(#filter)',
    'blur(201px)',
    'blur(-1px)',
    'saturate(401%)',
    'brightness(4.1)',
    'grayscale(101%)',
    'sepia(2)',
    'invert(-0.1)',
    'contrast(5)',
    'blur(4px',
    'saturate(',
    'saturate(1))',
    'blur(4)',
    'blur(1em)',
    'saturate(calc(2))',
    'blur(4px) saturate(1) garbage',
  ])('rejects %s', (value) => {
    expect(parseGroupFilterChain(value)).toBeNull()
  })

  it('rejects non-string runtime input', () => {
    expect(parseGroupFilterChain(7 as never)).toBeNull()
  })
})

describe('proveGroupIsolation', () => {
  it('proves a plain filtered subtree', () => {
    const fixture = makeFixture()
    expect(proveGroupIsolation(fixture.input)).toEqual({
      stackingContext: true,
      backdropRootFree: true,
      shadowFree: true,
      escaping: true,
      bounds: true,
    })
  })

  it('rejects group effects on the capture root itself', () => {
    const fixture = makeFixture()
    const proof = proveGroupIsolation({ ...fixture.input, root: fixture.element })
    expect(proof.stackingContext).toBe(false)
    expect(proof.reason).toContain('capture root')
  })

  it('requires a proven stacking context without an own effect', () => {
    const fixture = makeFixture({ elementStyle: {}, input: { createsContext: () => false } })
    const proof = proveGroupIsolation(fixture.input)
    expect(proof.stackingContext).toBe(false)
    expect(proof.reason).toContain('stacking context')
  })

  it('lets an own filter effect prove the stacking context', () => {
    const fixture = makeFixture({ input: { createsContext: () => false } })
    expect(proveGroupIsolation(fixture.input).stackingContext).toBe(true)
  })

  it('flags a backdrop root between the element and its root', () => {
    const fixture = makeFixture({ input: { hasBackdropRootBetween: () => true } })
    const proof = proveGroupIsolation(fixture.input)
    expect(proof.backdropRootFree).toBe(false)
    expect(proof.reason).toContain('backdrop root')
  })

  it('flags over-budget bounds', () => {
    const fixture = makeFixture({
      input: { bounds: { x: 0, y: 0, width: 2000, height: 2000 } },
    })
    const proof = proveGroupIsolation(fixture.input)
    expect(proof.bounds).toBe(false)
    expect(proof.reason).toContain('bounds')
  })
})

describe('planGroupCompositing positive plans', () => {
  it('plans a color-only group filter', () => {
    const fixture = makeFixture({
      elementStyle: { filter: 'saturate(160%) contrast(110%)' },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('ready')
    expect(plan.effects).toEqual([
      {
        kind: 'filter',
        sigma: 0,
        ops: [
          { kind: 'saturate', amount: 1.6 },
          { kind: 'contrast', amount: 1.1 },
        ],
      },
    ])
    expect(plan.sourceBounds).toEqual({ x: 10, y: 20, width: 100, height: 80 })
    expect(plan.bounds).toEqual({ x: 10, y: 20, width: 100, height: 80 })
    expect(plan.isolation).toEqual({
      stackingContext: true,
      backdropRootFree: true,
      shadowFree: true,
      escaping: true,
      bounds: true,
    })
  })

  it('plans a blur plus color filter with a halo', () => {
    const fixture = makeFixture({
      elementStyle: { filter: 'blur(2px) brightness(120%)' },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('ready')
    expect(plan.effects[0]).toEqual({
      kind: 'filter',
      sigma: 2,
      ops: [{ kind: 'brightness', amount: 1.2 }],
    })
    expectRectClose(plan.bounds, { x: 2, y: 12, width: 116, height: 96 })
    expect(plan.sourceBounds).toEqual({ x: 10, y: 20, width: 100, height: 80 })
  })

  it('plans a rotated group transform about the center origin', () => {
    const fixture = makeFixture({ elementStyle: { transform: 'rotate(90deg)' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('ready')
    const effect = plan.effects.find((candidate) => candidate.kind === 'transform')
    if (!effect || effect.kind !== 'transform') throw new Error('Missing transform effect')
    expect(effect.origin.x).toBeCloseTo(50)
    expect(effect.origin.y).toBeCloseTo(40)
    expect(effect.matrix.a).toBeCloseTo(0)
    expect(effect.matrix.b).toBeCloseTo(1)
    expect(effect.matrix.c).toBeCloseTo(-1)
    expect(effect.matrix.d).toBeCloseTo(0)
    expect(effect.matrix.e).toBeCloseTo(90)
    expect(effect.matrix.f).toBeCloseTo(-10)
    expect(effect.sourceBounds).toEqual({ x: 10, y: 20, width: 100, height: 80 })
    expectRectClose(effect.transformedBounds, { x: 20, y: 10, width: 80, height: 100 })
    expectRectClose(plan.bounds, { x: 20, y: 10, width: 80, height: 100 })
  })

  it('plans scaling about an explicit zero origin', () => {
    const fixture = makeFixture({
      elementStyle: { transform: 'scale(2)', transformOrigin: '0 0' },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('ready')
    expect(plan.effects).toEqual([
      {
        kind: 'transform',
        matrix: { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 },
        origin: { x: 0, y: 0 },
        sourceBounds: { x: 10, y: 20, width: 100, height: 80 },
        transformedBounds: { x: 10, y: 20, width: 200, height: 160 },
      },
    ])
  })

  it('plans a skewed group transform', () => {
    const fixture = makeFixture({
      elementStyle: { transform: 'skewX(45deg)', transformOrigin: 'left top' },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('ready')
    expectRectClose(plan.bounds, { x: 10, y: 20, width: 180, height: 80 })
  })

  it('plans an individual translate property', () => {
    const fixture = makeFixture({ elementStyle: { translate: '10px 5px' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('ready')
    expectRectClose(plan.bounds, { x: 20, y: 25, width: 100, height: 80 })
  })

  it('uses localSize for transform origin math', () => {
    const fixture = makeFixture({
      elementStyle: { transform: 'scale(2)' },
      input: { localSize: { width: 50, height: 40 } },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('ready')
    const effect = plan.effects.find((candidate) => candidate.kind === 'transform')
    if (!effect || effect.kind !== 'transform') throw new Error('Missing transform effect')
    expect(effect.origin).toEqual({ x: 25, y: 20 })
    expectRectClose(effect.transformedBounds, { x: -15, y: 0, width: 100, height: 80 })
  })

  it('plans a blend with a proven isolated ancestor', () => {
    const fixture = makeFixture({ elementStyle: { mixBlendMode: 'multiply' } })
    const plan = planGroupCompositing({
      ...fixture.input,
      createsContext: (candidate) => candidate === fixture.ancestor,
    })
    expect(plan.status).toBe('ready')
    expect(plan.effects).toEqual([{ kind: 'blend', mode: 'multiply' }])
    expect(plan.bounds).toEqual({ x: 10, y: 20, width: 100, height: 80 })
  })

  it('plans a blend with a caller-proven isolated backdrop', () => {
    const fixture = makeFixture({
      elementStyle: { mixBlendMode: 'screen' },
      input: { isolatedBackdrop: true },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('ready')
    expect(plan.effects).toEqual([{ kind: 'blend', mode: 'screen' }])
  })

  it('plans combined filter and transform effects together', () => {
    const fixture = makeFixture({
      elementStyle: {
        filter: 'blur(2px) saturate(120%)',
        transform: 'scale(2)',
        transformOrigin: '0 0',
      },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('ready')
    expect(plan.effects.map((effect) => effect.kind)).toEqual(['filter', 'transform'])
    const effect = plan.effects.find((candidate) => candidate.kind === 'transform')
    if (!effect || effect.kind !== 'transform') throw new Error('Missing transform effect')
    expect(effect.sourceBounds).toEqual({ x: 2, y: 12, width: 116, height: 96 })
    expectRectClose(effect.transformedBounds, { x: -6, y: 4, width: 232, height: 192 })
    expectRectClose(plan.bounds, { x: -6, y: 4, width: 232, height: 192 })
    expect(plan.sourceBounds).toEqual({ x: 10, y: 20, width: 100, height: 80 })
  })

  it('reads the element style once', () => {
    const fixture = makeFixture()
    let elementReads = 0
    let childReads = 0
    const input: GroupCompositingInput = {
      ...fixture.input,
      readStyle: (candidate) => {
        if (candidate === fixture.element) elementReads += 1
        if (candidate === fixture.child) childReads += 1
        return fixture.styles.get(candidate) ?? fakeStyle()
      },
    }
    expect(planGroupCompositing(input).status).toBe('ready')
    expect(elementReads).toBe(1)
    expect(childReads).toBe(1)
  })
})

describe('planGroupCompositing unsupported plans', () => {
  it('rejects a blend without an isolated backdrop', () => {
    const fixture = makeFixture({ elementStyle: { mixBlendMode: 'multiply' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toBe('Blend requires an isolated backdrop')
    expect(plan.effects).toEqual([])
    expect(plan.bounds).toBeNull()
    expect(plan.sourceBounds).toBeNull()
  })

  it('rejects an unknown blend mode', () => {
    const fixture = makeFixture({
      elementStyle: { mixBlendMode: 'plus-lighter' },
      input: { isolatedBackdrop: true },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toContain('plus-lighter')
    expect(plan.effects).toEqual([])
  })

  it('rejects an unknown filter function and never returns a subset', () => {
    const fixture = makeFixture({ elementStyle: { filter: 'drop-shadow(0 0 2px black)' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toContain('Unsupported group filter')
    expect(plan.effects).toEqual([])
  })

  it('rejects a glass pane inside the group', () => {
    const fixture = makeFixture()
    const glass = document.createElement('div')
    fixture.child.appendChild(glass)
    const plan = planGroupCompositing({
      ...fixture.input,
      containsGlass: (candidate) => candidate === glass,
    })
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.escaping).toBe(false)
    expect(plan.reason).toContain('glass')
  })

  it('rejects a backdrop filter inside the group', () => {
    const fixture = makeFixture({ childStyle: { backdropFilter: 'blur(4px)' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.backdropRootFree).toBe(false)
    expect(plan.reason).toContain('backdrop filter')
  })

  it('rejects a prefixed backdrop filter inside the group', () => {
    const fixture = makeFixture({ childStyle: { '-webkit-backdrop-filter': 'blur(2px)' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.backdropRootFree).toBe(false)
  })

  it.each([
    ['video', {}],
    ['input', {}],
    ['button', {}],
    ['select', {}],
    ['canvas', {}],
    ['div', { contenteditable: '' }],
    ['div', { role: 'searchbox' }],
    ['div', { 'data-liquid-glass-ignore': '' }],
    ['div', { 'data-liquid-glass-foreground': '' }],
    ['div', { 'data-liquid-glass-scene': '' }],
  ] as const)('rejects protected content inside the group: %s', (tag, attributes) => {
    const fixture = makeFixture({ childTag: tag, childAttributes: { ...attributes } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.escaping).toBe(false)
    expect(plan.reason).toContain('protected')
  })

  it('rejects a protected element as the group target itself', () => {
    const fixture = makeFixture()
    const button = document.createElement('button')
    button.appendChild(document.createElement('span'))
    fixture.root.appendChild(button)
    const plan = planGroupCompositing({
      ...fixture.input,
      element: button,
      readStyle: (candidate) =>
        candidate === button ? fakeStyle({ filter: 'saturate(1.2)' }) : fakeStyle(),
    })
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.escaping).toBe(false)
    expect(plan.reason).toContain('protected')
  })

  it('rejects a shadow root inside the group', () => {
    const fixture = makeFixture()
    Object.defineProperty(fixture.child, 'shadowRoot', {
      configurable: true,
      value: { mode: 'open' },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.shadowFree).toBe(false)
    expect(plan.reason).toContain('shadow root')
  })

  it('rejects a slot and a custom element inside the group', () => {
    for (const childTag of ['slot', 'my-widget']) {
      const fixture = makeFixture({ childTag })
      const plan = planGroupCompositing(fixture.input)
      expect(plan.status).toBe('unsupported')
      expect(plan.isolation.shadowFree).toBe(false)
    }
  })

  it('rejects a nested blend mode inside the group', () => {
    const fixture = makeFixture({ childStyle: { mixBlendMode: 'multiply' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.escaping).toBe(false)
    expect(plan.reason).toContain('nested')
  })

  it('rejects a fixed descendant inside the group', () => {
    const fixture = makeFixture({ childStyle: { position: 'fixed' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.escaping).toBe(false)
    expect(plan.reason).toContain('fixed')
  })

  it('allows a caller-proven fixed descendant containing block', () => {
    const fixture = makeFixture({ childStyle: { position: 'fixed' } })
    const plan = planGroupCompositing({ ...fixture.input, allowFixedDescendants: true })
    expect(plan.status).toBe('ready')
    expect(plan.isolation.escaping).toBe(true)
  })

  it('rejects a skipped descendant inside the group', () => {
    const fixture = makeFixture()
    const plan = planGroupCompositing({
      ...fixture.input,
      shouldSkip: (candidate) => candidate === fixture.child,
    })
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.escaping).toBe(false)
  })

  it('rejects a mask inside the group', () => {
    const fixture = makeFixture({
      childStyle: { maskImage: 'linear-gradient(black, transparent)' },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.escaping).toBe(false)
    expect(plan.reason).toContain('mask')
  })

  it('rejects when the active element sits inside the group', () => {
    const fixture = makeFixture()
    fixture.child.setAttribute('tabindex', '0')
    fixture.child.focus()
    expect(document.activeElement).toBe(fixture.child)
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.escaping).toBe(false)
    expect(plan.reason).toContain('active element')
  })

  it('rejects perspective transforms', () => {
    const fixture = makeFixture({
      elementStyle: { perspective: '600px', transform: 'rotate(10deg)' },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toContain('perspective')
    expect(plan.effects).toEqual([])
  })

  it('rejects preserve-3d transforms', () => {
    const fixture = makeFixture({
      elementStyle: { transformStyle: 'preserve-3d', transform: 'rotate(10deg)' },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toContain('preserve-3d')
  })

  it('rejects singular transform matrices', () => {
    const fixture = makeFixture({ elementStyle: { transform: 'matrix(0, 0, 0, 0, 0, 0)' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toContain('singular-transform')
  })

  it('rejects a filter whose blur target exceeds safe size', () => {
    const fixture = makeFixture({ elementStyle: { filter: 'blur(200px)' } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toContain('Sprite blur')
    expect(plan.effects).toEqual([])
  })

  it.each([
    [{ x: 0, y: 0, width: 5000, height: 10 }, 1],
    [{ x: 0, y: 0, width: 2000, height: 2000 }, 1],
    [{ x: 0, y: 0, width: 3000, height: 10 }, 2],
  ])('rejects over-budget bounds %s at scale %s', (bounds, rasterScale) => {
    const fixture = makeFixture({ input: { bounds, rasterScale } })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.bounds).toBe(false)
  })

  it('rejects a subtree over the node budget', () => {
    const fixture = makeFixture({ input: { maxNodes: 2 } })
    fixture.child.appendChild(document.createElement('span'))
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.isolation.bounds).toBe(false)
    expect(plan.reason).toContain('element nodes')
  })

  it('never returns ready for a partial combined plan', () => {
    const fixture = makeFixture({
      elementStyle: {
        filter: 'saturate(1.2)',
        perspective: '600px',
        transform: 'rotate(10deg)',
      },
    })
    const plan = planGroupCompositing(fixture.input)
    expect(plan.status).toBe('unsupported')
    expect(plan.effects).toEqual([])
    expect(plan.bounds).toBeNull()
  })

  it('never throws on unreadable styles or invalid runtime input', () => {
    const fixture = makeFixture()
    const plan = planGroupCompositing({
      ...fixture.input,
      readStyle: () => {
        throw new Error('style unavailable')
      },
    })
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toContain('Styles cannot be read')
    expect(planGroupCompositing({} as never).status).toBe('unsupported')
    expect(proveGroupIsolation({} as never).stackingContext).toBe(false)
  })
})
