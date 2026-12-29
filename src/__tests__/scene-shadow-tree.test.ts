import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isShadowTraversalReady,
  planShadowTraversal,
  type ShadowRectLike,
} from '../scene/shadow-tree'

function style(display = 'block') {
  const result = document.createElement('div').style
  result.display = display
  return result
}

function fixture() {
  const root = document.createElement('div')
  const host = document.createElement('x-panel')
  const light = document.createElement('p')
  light.setAttribute('slot', 'body')
  const password = document.createElement('input')
  password.type = 'password'
  password.setAttribute('slot', 'body')
  const sibling = document.createElement('aside')
  const shadowRoot = host.attachShadow({ mode: 'open' })
  const wrapper = document.createElement('section')
  const slot = document.createElement('slot')
  slot.setAttribute('name', 'body')
  const fallback = document.createElement('span')
  slot.append(fallback)
  wrapper.append(slot)
  shadowRoot.append(wrapper)
  host.append(light, password)
  root.append(host, sibling)
  document.body.append(root)

  let formReads = 0
  Object.defineProperty(password, 'value', {
    configurable: true,
    get: () => {
      formReads += 1
      return 'secret'
    },
    set: () => undefined,
  })

  const styles = new Map<Element, CSSStyleDeclaration>()
  const rects = new Map<Element, ShadowRectLike>()
  const readStyle = vi.fn((element: Element, pseudo?: string | null) => {
    void pseudo
    return styles.get(element) ?? style()
  })
  const readRect = vi.fn(
    (element: Element) => rects.get(element) ?? { x: 0, y: 0, width: 10, height: 10 }
  )
  return {
    root,
    host,
    light,
    password,
    sibling,
    shadowRoot,
    wrapper,
    slot,
    fallback,
    styles,
    rects,
    readStyle,
    readRect,
    formValueReads: () => formReads,
  }
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('shadow composed-tree traversal plan', () => {
  it('traverses open shadow content and slotted light nodes in composed order', () => {
    const f = fixture()
    f.rects.set(f.host, { x: 5, y: 6, width: 120, height: 80 })
    const plan = planShadowTraversal({ root: f.root, readStyle: f.readStyle, readRect: f.readRect })

    expect(isShadowTraversalReady(plan)).toBe(true)
    if (!plan || plan.status !== 'ready') throw new Error('expected a ready plan')
    expect(plan.nodeCount).toBe(7)
    expect(plan.hosts).toEqual([
      {
        root: f.shadowRoot,
        host: f.host,
        styleScope: 'shadow',
        status: 'ready',
        order: 1,
        rect: { x: 5, y: 6, width: 120, height: 80 },
      },
    ])
    expect(plan.entries.map((entry) => entry.element)).toEqual([
      f.root,
      f.host,
      f.wrapper,
      f.slot,
      f.light,
      f.password,
      f.sibling,
    ])
    expect(plan.entries.map((entry) => entry.styleScope)).toEqual([
      'document',
      'document',
      'shadow',
      'shadow',
      'document',
      'document',
      'document',
    ])
    const assigned = plan.entries[4]
    expect(assigned).toMatchObject({
      host: null,
      composedParent: f.slot,
      viaSlot: true,
      slotName: 'body',
      depth: 4,
    })
    expect(plan.entries[3]).toMatchObject({ element: f.slot, host: f.host, slotName: 'body' })
    expect(plan.entries[2]).toMatchObject({ host: f.host, composedParent: f.host })
    expect(plan.entries[1]?.shadowRoot).toBe(f.shadowRoot)
    expect(f.readStyle.mock.calls.every(([, pseudo]) => pseudo === undefined)).toBe(true)
    expect(f.formValueReads()).toBe(0)
  })

  it('uses slot fallback content when no light nodes are assigned', () => {
    const root = document.createElement('div')
    const host = document.createElement('x-note')
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const slot = document.createElement('slot')
    const fallback = document.createElement('span')
    slot.append(fallback)
    shadowRoot.append(slot)
    root.append(host)
    document.body.append(root)

    const plan = planShadowTraversal({ root })
    expect(plan.status).toBe('ready')
    if (plan.status !== 'ready') throw new Error('expected a ready plan')
    expect(plan.entries.map((entry) => entry.element)).toEqual([root, host, slot, fallback])
    expect(plan.entries[3]).toMatchObject({
      styleScope: 'shadow',
      host,
      composedParent: slot,
      viaSlot: false,
    })
  })

  it('traverses nested open shadow roots and restores the outer style scope for assigned nodes', () => {
    const root = document.createElement('div')
    const outer = document.createElement('x-outer')
    const outerRoot = outer.attachShadow({ mode: 'open' })
    const inner = document.createElement('x-inner')
    const innerRoot = inner.attachShadow({ mode: 'open' })
    const innerText = document.createElement('span')
    innerRoot.append(innerText)
    const outerSlot = document.createElement('slot')
    outerRoot.append(inner, outerSlot)
    const assigned = document.createElement('p')
    outer.append(assigned)
    root.append(outer)
    document.body.append(root)

    const plan = planShadowTraversal({ root })
    expect(plan.status).toBe('ready')
    if (plan.status !== 'ready') throw new Error('expected a ready plan')
    expect(plan.entries.map((entry) => entry.element)).toEqual([
      root,
      outer,
      inner,
      innerText,
      outerSlot,
      assigned,
    ])
    expect(plan.entries.map((entry) => entry.styleScope)).toEqual([
      'document',
      'document',
      'shadow',
      'shadow',
      'shadow',
      'document',
    ])
    expect(plan.entries[5]).toMatchObject({ host: null, composedParent: outerSlot, viaSlot: true })
    expect(plan.hosts.map((hostPlan) => hostPlan.host)).toEqual([outer, inner])
  })

  it('skips display none subtrees and counts only the visited hidden element', () => {
    const f = fixture()
    const hidden = document.createElement('div')
    const hiddenChild = document.createElement('span')
    hidden.append(hiddenChild)
    f.styles.set(hidden, style('none'))
    f.sibling.append(hidden)

    const plan = planShadowTraversal({ root: f.root, readStyle: f.readStyle, readRect: f.readRect })
    expect(plan.status).toBe('ready')
    if (plan.status !== 'ready') throw new Error('expected a ready plan')
    expect(plan.entries).not.toContainEqual(expect.objectContaining({ element: hidden }))
    expect(plan.entries.map((entry) => entry.element)).not.toContain(hiddenChild)
    expect(plan.nodeCount).toBe(8)
  })

  it('fails closed over the element budget without partial entries', () => {
    const f = fixture()
    const plan = planShadowTraversal({
      root: f.root,
      maxNodes: 2,
      readStyle: f.readStyle,
      readRect: f.readRect,
    })
    expect(plan).toMatchObject({
      status: 'unsupported',
      reason: 'node-budget-exceeded',
      entries: [],
      hosts: [],
      nodeCount: 3,
      maxNodes: 2,
    })
  })

  it('fails closed for a custom element with a closed root', () => {
    const root = document.createElement('div')
    const closed = document.createElement('x-closed')
    closed.attachShadow({ mode: 'closed' })
    closed.append(document.createElement('span'))
    root.append(closed)
    document.body.append(root)

    const plan = planShadowTraversal({ root })
    expect(plan.status).toBe('unsupported')
    if (plan.status !== 'unsupported') throw new Error('expected an unsupported plan')
    expect(plan.reason).toBe('custom-element-unproven')
    expect(plan.detail).toContain('closed shadow root')
    expect(plan.entries).toEqual([])
  })

  it('fails closed for a customized built-in element without an open root', () => {
    const f = fixture()
    const customized = document.createElement('button')
    customized.setAttribute('is', 'x-button')
    f.root.append(customized)

    const plan = planShadowTraversal({ root: f.root, readStyle: f.readStyle, readRect: f.readRect })
    expect(plan).toMatchObject({
      status: 'unsupported',
      reason: 'custom-element-unproven',
      entries: [],
    })
  })

  it('fails closed when slot assignment cannot be read', () => {
    const f = fixture()
    Object.defineProperty(f.slot, 'assignedNodes', {
      configurable: true,
      value: () => {
        throw new Error('assignment unavailable')
      },
    })
    const plan = planShadowTraversal({ root: f.root, readStyle: f.readStyle, readRect: f.readRect })
    expect(plan).toMatchObject({
      status: 'unsupported',
      reason: 'slot-assignment-unprovable',
      entries: [],
    })
  })

  it('fails closed when one node is assigned through two slots', () => {
    const root = document.createElement('div')
    const host = document.createElement('x-panel')
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const first = document.createElement('slot')
    const second = document.createElement('slot')
    const shared = document.createElement('p')
    shadowRoot.append(first, second)
    host.append(shared)
    root.append(host)
    document.body.append(root)
    Object.defineProperty(first, 'assignedNodes', { configurable: true, value: () => [shared] })
    Object.defineProperty(second, 'assignedNodes', { configurable: true, value: () => [shared] })

    const plan = planShadowTraversal({ root })
    expect(plan).toMatchObject({
      status: 'unsupported',
      reason: 'duplicate-composed-node',
      entries: [],
    })
  })

  it('fails closed when a slot assigns another slot element', () => {
    const f = fixture()
    Object.defineProperty(f.slot, 'assignedNodes', {
      configurable: true,
      value: () => [document.createElement('slot')],
    })
    const plan = planShadowTraversal({ root: f.root, readStyle: f.readStyle, readRect: f.readRect })
    expect(plan).toMatchObject({
      status: 'unsupported',
      reason: 'slot-assignment-unprovable',
      entries: [],
    })
  })

  it('fails closed when host geometry cannot be proven', () => {
    const f = fixture()
    f.readRect.mockImplementation((element) =>
      element === f.host
        ? { x: Number.NaN, y: 0, width: 10, height: 10 }
        : { x: 0, y: 0, width: 1, height: 1 }
    )
    const plan = planShadowTraversal({ root: f.root, readStyle: f.readStyle, readRect: f.readRect })
    expect(plan).toMatchObject({
      status: 'unsupported',
      reason: 'host-geometry-unprovable',
      entries: [],
    })

    const g = fixture()
    g.styles.set(g.host, style('contents'))
    const contentsPlan = planShadowTraversal({
      root: g.root,
      readStyle: g.readStyle,
      readRect: g.readRect,
    })
    expect(contentsPlan).toMatchObject({
      status: 'unsupported',
      reason: 'host-geometry-unprovable',
    })
  })

  it('fails closed when a style read fails and validates its inputs', () => {
    const f = fixture()
    f.readStyle.mockImplementation((element) => {
      if (element === f.wrapper) throw new Error('style unavailable')
      return style()
    })
    expect(planShadowTraversal({ root: f.root, readStyle: f.readStyle })).toMatchObject({
      status: 'unsupported',
      reason: 'style-unavailable',
      entries: [],
    })
    expect(planShadowTraversal({ root: f.root, maxNodes: 0 })).toMatchObject({
      status: 'unsupported',
      reason: 'invalid-input',
      nodeCount: 0,
    })
  })
})
