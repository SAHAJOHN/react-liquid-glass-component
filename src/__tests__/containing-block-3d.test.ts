import { afterEach, describe, expect, it } from 'vitest'
import {
  createsAbsoluteContainingBlock,
  createsFixedContainingBlock,
  proveContainingBlock3D,
} from '../scene/containing-block-3d'

function fakeStyle(overrides: Record<string, string> = {}): CSSStyleDeclaration {
  const values: Record<string, string> = {
    backdropFilter: 'none',
    contain: 'none',
    contentVisibility: 'visible',
    display: '',
    filter: 'none',
    perspective: 'none',
    position: 'static',
    rotate: 'none',
    scale: 'none',
    transform: 'none',
    translate: 'none',
    willChange: 'auto',
    ...overrides,
  }
  const getPropertyValue = (name: string): string => {
    if (Object.prototype.hasOwnProperty.call(values, name)) return values[name] ?? ''
    if (name === '-webkit-backdrop-filter') {
      return values['-webkit-backdrop-filter'] ?? values.webkitBackdropFilter ?? ''
    }
    if (name === 'backdrop-filter') return values.backdropFilter ?? ''
    const camel = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
    return values[camel] ?? ''
  }
  return { ...values, getPropertyValue } as unknown as CSSStyleDeclaration
}

interface Harness {
  root: HTMLDivElement
  styles: Map<Element, CSSStyleDeclaration>
  offsets: Map<Element, Element | null>
  add: (parent: Element, overrides?: Record<string, string>) => HTMLDivElement
  setStyle: (element: Element, overrides?: Record<string, string>) => void
  setOffset: (element: Element, parent: Element | null) => void
  readStyle: (element: Element) => CSSStyleDeclaration
  readOffsetParent: (element: Element) => Element | null
  proof: (captureRoot?: Element | null) => ReturnType<typeof proveContainingBlock3D>
}

function createHarness(rootOverrides: Record<string, string> = { transform: 'rotateY(20deg)' }) {
  const root = document.createElement('div')
  const styles = new Map<Element, CSSStyleDeclaration>()
  const offsets = new Map<Element, Element | null>()
  styles.set(root, fakeStyle(rootOverrides))
  document.body.appendChild(root)

  const harness: Harness = {
    root,
    styles,
    offsets,
    add: (parent, overrides = {}) => {
      const element = document.createElement('div')
      parent.appendChild(element)
      styles.set(element, fakeStyle(overrides))
      return element
    },
    setStyle: (element, overrides = {}) => {
      styles.set(element, fakeStyle(overrides))
    },
    setOffset: (element, parent) => {
      offsets.set(element, parent)
    },
    readStyle: (element) => styles.get(element) ?? fakeStyle(),
    readOffsetParent: (element) => offsets.get(element) ?? null,
    proof: (captureRoot) =>
      proveContainingBlock3D({
        root,
        ...(captureRoot === undefined ? {} : { captureRoot }),
        readStyle: harness.readStyle,
        readOffsetParent: harness.readOffsetParent,
      }),
  }
  return harness
}

afterEach(() => {
  document.body.replaceChildren()
})

describe('createsFixedContainingBlock', () => {
  const positives: Array<[string, Record<string, string>]> = [
    ['transform', { transform: 'rotateY(20deg)' }],
    ['translate', { translate: '10px 0' }],
    ['rotate', { rotate: '10deg' }],
    ['scale', { scale: '1.2' }],
    ['perspective', { perspective: '600px' }],
    ['filter', { filter: 'blur(2px)' }],
    ['standard backdrop filter', { backdropFilter: 'blur(4px)' }],
    ['prefixed backdrop filter', { '-webkit-backdrop-filter': 'blur(4px)' }],
    ['contain paint', { contain: 'paint' }],
    ['contain layout', { contain: 'layout' }],
    ['contain strict', { contain: 'strict' }],
    ['contain content', { contain: 'content' }],
    ['contain size paint', { contain: 'size paint' }],
    ['contentVisibility hidden', { contentVisibility: 'hidden' }],
    ['contentVisibility auto', { contentVisibility: 'auto' }],
    ['willChange transform', { willChange: 'transform' }],
    ['willChange translate', { willChange: 'translate' }],
    ['willChange rotate', { willChange: 'rotate' }],
    ['willChange scale', { willChange: 'scale' }],
    ['willChange perspective', { willChange: 'perspective' }],
    ['willChange filter', { willChange: 'opacity, filter' }],
    ['willChange backdrop-filter', { willChange: 'backdrop-filter' }],
    ['willChange contain', { willChange: 'contain' }],
  ]

  it.each(positives)('creates a fixed containing block for %s', (_label, overrides) => {
    expect(createsFixedContainingBlock(fakeStyle(overrides))).toBe(true)
  })

  const negatives: Array<[string, Record<string, string>]> = [
    ['default style', {}],
    [
      'explicit none values',
      {
        backdropFilter: 'none',
        contain: 'none',
        contentVisibility: 'visible',
        filter: 'none',
        perspective: 'none',
        rotate: 'none',
        scale: 'none',
        transform: 'none',
        translate: 'none',
        willChange: 'auto',
      },
    ],
    [
      'empty values',
      {
        backdropFilter: '',
        contain: '',
        contentVisibility: '',
        filter: '',
        perspective: '',
        transform: '',
        willChange: '',
      },
    ],
    ['whitespace transform', { transform: '   ' }],
    ['position fixed alone', { position: 'fixed' }],
    ['position absolute alone', { position: 'absolute' }],
    ['willChange opacity', { willChange: 'opacity' }],
    ['contain size only', { contain: 'size' }],
    ['contain size and style', { contain: 'size style' }],
    ['contentVisibility visible', { contentVisibility: 'visible' }],
  ]

  it.each(negatives)('does not create a fixed containing block for %s', (_label, overrides) => {
    expect(createsFixedContainingBlock(fakeStyle(overrides))).toBe(false)
  })
})

describe('createsAbsoluteContainingBlock', () => {
  it.each(['relative', 'absolute', 'fixed', 'sticky'])(
    'creates an absolute containing block for position %s',
    (position) => {
      expect(createsAbsoluteContainingBlock(fakeStyle({ position }))).toBe(true)
    }
  )

  it('creates an absolute containing block for a transformed static element', () => {
    expect(
      createsAbsoluteContainingBlock(fakeStyle({ position: 'static', transform: 'scale(1.1)' }))
    ).toBe(true)
  })

  it('does not create an absolute containing block for a plain static element', () => {
    expect(createsAbsoluteContainingBlock(fakeStyle({ position: 'static' }))).toBe(false)
    expect(createsAbsoluteContainingBlock(fakeStyle({ position: '' }))).toBe(false)
    expect(createsAbsoluteContainingBlock(fakeStyle())).toBe(false)
  })
})

describe('proveContainingBlock3D clean subtrees', () => {
  it('proves a clean subtree under a transformed root', () => {
    const harness = createHarness()
    const child = harness.add(harness.root)
    harness.add(child)
    expect(harness.proof()).toEqual({ fixed: true, absolute: true, perspectiveRoot: true })
  })

  it('keeps fixed and absolute true when a plain root has no positioned descendants', () => {
    const harness = createHarness({})
    harness.add(harness.root)
    expect(harness.proof()).toEqual({ fixed: true, absolute: true, perspectiveRoot: false })
  })
})

describe('proveContainingBlock3D fixed descendants', () => {
  it('proves a fixed descendant anchored directly to the transformed root', () => {
    const harness = createHarness()
    const wrapper = harness.add(harness.root)
    const leaf = harness.add(wrapper, { position: 'fixed' })
    harness.setOffset(leaf, harness.root)
    expect(harness.proof()).toEqual({ fixed: true, absolute: true, perspectiveRoot: true })
  })

  const innerStyles: Array<[string, Record<string, string>]> = [
    ['transform', { transform: 'scale(1.1)' }],
    ['filter', { filter: 'blur(2px)' }],
    ['perspective', { perspective: '600px' }],
    ['contain paint', { contain: 'paint' }],
  ]

  it.each(innerStyles)(
    'rejects a fixed descendant anchored to an inner %s ancestor',
    (_label, overrides) => {
      const harness = createHarness()
      const inner = harness.add(harness.root, overrides)
      const leaf = harness.add(inner, { position: 'fixed' })
      harness.setOffset(leaf, inner)
      harness.setOffset(inner, harness.root)
      const proof = harness.proof()
      expect(proof.fixed).toBe(false)
      expect(proof.absolute).toBe(true)
      expect(proof.perspectiveRoot).toBe(true)
      expect(proof.reason).toContain('inner')
    }
  )

  it('rejects a fixed descendant whose offsetParent is null', () => {
    const harness = createHarness()
    const leaf = harness.add(harness.root, { position: 'fixed' })
    harness.setOffset(leaf, null)
    const proof = harness.proof()
    expect(proof.fixed).toBe(false)
    expect(proof.reason).toContain('not measurable')
  })

  it('rejects a fixed descendant whose offsetParent escapes the root', () => {
    const harness = createHarness()
    const leaf = harness.add(harness.root, { position: 'fixed' })
    harness.setOffset(leaf, document.body)
    const proof = harness.proof()
    expect(proof.fixed).toBe(false)
    expect(proof.reason).toContain('not measurable')
  })

  it('rejects a fixed descendant with an offsetParent cycle without hanging', () => {
    const harness = createHarness()
    const leaf = harness.add(harness.root, { position: 'fixed' })
    harness.setOffset(leaf, leaf)
    const proof = harness.proof()
    expect(proof.fixed).toBe(false)
    expect(proof.reason).toContain('not measurable')
  })

  it('rejects a fixed descendant when the root creates no containing block', () => {
    const harness = createHarness({})
    const wrapper = harness.add(harness.root)
    const leaf = harness.add(wrapper, { position: 'fixed' })
    harness.setOffset(leaf, harness.root)
    const proof = harness.proof()
    expect(proof.fixed).toBe(false)
    expect(proof.perspectiveRoot).toBe(false)
    expect(proof.reason).toContain('no proven containing block')
  })
})

describe('proveContainingBlock3D absolute descendants', () => {
  it('proves an absolute descendant anchored to an inner relative ancestor', () => {
    const harness = createHarness()
    const inner = harness.add(harness.root, { position: 'relative' })
    const leaf = harness.add(inner, { position: 'absolute' })
    harness.setOffset(leaf, inner)
    harness.setOffset(inner, harness.root)
    expect(harness.proof()).toEqual({ fixed: true, absolute: true, perspectiveRoot: true })
  })

  it('rejects an absolute descendant whose offsetParent chain escapes the root', () => {
    const harness = createHarness()
    const leaf = harness.add(harness.root, { position: 'absolute' })
    harness.setOffset(leaf, document.body)
    const proof = harness.proof()
    expect(proof.absolute).toBe(false)
    expect(proof.reason).toContain('not measurable')
  })

  it('rejects an absolute descendant when the root creates no containing block', () => {
    const harness = createHarness({})
    const leaf = harness.add(harness.root, { position: 'absolute' })
    harness.setOffset(leaf, harness.root)
    const proof = harness.proof()
    expect(proof.absolute).toBe(false)
    expect(proof.perspectiveRoot).toBe(false)
    expect(proof.reason).toContain('outside the 3D root')
  })
})

describe('proveContainingBlock3D root placement', () => {
  it('rejects a fixed root with no fixed containing block inside the capture', () => {
    const harness = createHarness({ position: 'fixed' })
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture)
    const middle = harness.add(capture)
    middle.appendChild(harness.root)
    const proof = harness.proof(capture)
    expect(proof.fixed).toBe(false)
    expect(proof.absolute).toBe(true)
    expect(proof.reason).toContain('Fixed placement of the 3D root')
  })

  it('proves a fixed root whose capture ancestor has a transform', () => {
    const harness = createHarness({ position: 'fixed' })
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture, { transform: 'scale(1.05)' })
    const middle = harness.add(capture)
    middle.appendChild(harness.root)
    expect(harness.proof(capture).fixed).toBe(true)
  })

  it('proves a fixed root whose inner capture ancestor has a transform', () => {
    const harness = createHarness({ position: 'fixed' })
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture)
    const middle = harness.add(capture, { transform: 'rotate(1deg)' })
    middle.appendChild(harness.root)
    expect(harness.proof(capture).fixed).toBe(true)
  })

  it('proves an absolute root when the capture root is positioned', () => {
    const harness = createHarness({ position: 'absolute', transform: 'rotateY(20deg)' })
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture, { position: 'relative' })
    capture.appendChild(harness.root)
    expect(harness.proof(capture).absolute).toBe(true)
  })

  it('rejects an absolute root when the capture chain is static', () => {
    const harness = createHarness({ position: 'absolute', transform: 'rotateY(20deg)' })
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture)
    const middle = harness.add(capture)
    middle.appendChild(harness.root)
    const proof = harness.proof(capture)
    expect(proof.absolute).toBe(false)
    expect(proof.reason).toContain('Absolute placement of the 3D root')
  })

  it('rejects a capture root that does not contain the 3D root', () => {
    const harness = createHarness()
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture, { transform: 'scale(1.05)' })
    const proof = harness.proof(capture)
    expect(proof.fixed).toBe(false)
    expect(proof.absolute).toBe(false)
    expect(proof.reason).toContain('does not contain')
  })
})

describe('proveContainingBlock3D skipped subtrees', () => {
  it('skips a hidden subtree containing an unprovable fixed descendant', () => {
    const harness = createHarness({})
    const hidden = harness.add(harness.root)
    hidden.setAttribute('hidden', '')
    const leaf = harness.add(hidden, { position: 'fixed' })
    harness.setOffset(leaf, harness.root)
    expect(harness.proof()).toEqual({ fixed: true, absolute: true, perspectiveRoot: false })
  })

  it('skips a display none subtree containing an unprovable fixed descendant', () => {
    const harness = createHarness({})
    const wrapper = harness.add(harness.root, { display: 'none' })
    const leaf = harness.add(wrapper, { position: 'fixed' })
    harness.setOffset(leaf, harness.root)
    expect(harness.proof()).toEqual({ fixed: true, absolute: true, perspectiveRoot: false })
  })
})

describe('proveContainingBlock3D fail-closed behaviour', () => {
  it('fails closed for null input', () => {
    const proof = proveContainingBlock3D(null as never)
    expect(proof.fixed).toBe(false)
    expect(proof.absolute).toBe(false)
    expect(proof.perspectiveRoot).toBe(false)
    expect(proof.reason).toContain('3D root element')
  })

  it('fails closed when the root is missing', () => {
    const proof = proveContainingBlock3D({} as never)
    expect(proof.fixed).toBe(false)
    expect(proof.absolute).toBe(false)
    expect(proof.perspectiveRoot).toBe(false)
    expect(proof.reason).toBeTruthy()
  })

  it('fails closed when readStyle throws', () => {
    const harness = createHarness()
    const proof = proveContainingBlock3D({
      root: harness.root,
      readStyle: () => {
        throw new Error('style unavailable')
      },
      readOffsetParent: harness.readOffsetParent,
    })
    expect(proof.fixed).toBe(false)
    expect(proof.absolute).toBe(false)
    expect(proof.perspectiveRoot).toBe(false)
    expect(proof.reason).toContain('cannot be read')
  })

  it('fails closed when the node budget is exceeded', () => {
    const harness = createHarness()
    for (let index = 0; index < 513; index += 1) harness.add(harness.root)
    const proof = harness.proof()
    expect(proof.fixed).toBe(false)
    expect(proof.absolute).toBe(false)
    expect(proof.perspectiveRoot).toBe(false)
    expect(proof.reason).toContain('node budget')
  })

  it('proves a subtree exactly at the node budget', () => {
    const harness = createHarness()
    for (let index = 0; index < 512; index += 1) harness.add(harness.root)
    expect(harness.proof()).toEqual({ fixed: true, absolute: true, perspectiveRoot: true })
  })
})
