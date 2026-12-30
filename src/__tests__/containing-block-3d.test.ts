import { afterEach, describe, expect, it } from 'vitest'
import {
  createsAbsoluteContainingBlock,
  createsFixedContainingBlock,
  createsFixedContainingBlockByPerspective,
  proveContainingBlock3D,
  proveContainingBlock3DPlacement,
  proveFixedRootPlacement,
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
  placement: (captureRoot?: Element | null) => ReturnType<typeof proveContainingBlock3DPlacement>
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
    placement: (captureRoot) =>
      proveContainingBlock3DPlacement({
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

describe('createsFixedContainingBlockByPerspective', () => {
  it('accepts a positive perspective with no other fixed containing block cause', () => {
    expect(createsFixedContainingBlockByPerspective(fakeStyle({ perspective: '400px' }))).toBe(true)
    expect(
      createsFixedContainingBlockByPerspective(fakeStyle({ perspective: ' 600px ', filter: 'none' }))
    ).toBe(true)
  })

  it.each([
    ['default style', {}],
    ['none perspective', { perspective: 'none' }],
    ['empty perspective', { perspective: '' }],
    ['zero perspective', { perspective: '0px' }],
    ['invalid perspective', { perspective: 'large' }],
    ['transform', { perspective: '400px', transform: 'scale(1.1)' }],
    ['translate', { perspective: '400px', translate: '10px 0' }],
    ['filter', { perspective: '400px', filter: 'blur(2px)' }],
    ['backdrop filter', { perspective: '400px', backdropFilter: 'blur(2px)' }],
    ['contain layout', { perspective: '400px', contain: 'layout' }],
    ['content visibility', { perspective: '400px', contentVisibility: 'hidden' }],
    ['will-change transform', { perspective: '400px', willChange: 'transform' }],
    ['will-change perspective', { perspective: '400px', willChange: 'perspective' }],
  ])('rejects %s', (_label, overrides) => {
    expect(createsFixedContainingBlockByPerspective(fakeStyle(overrides))).toBe(false)
  })

  it('rejects missing styles', () => {
    expect(createsFixedContainingBlockByPerspective(null)).toBe(false)
    expect(createsFixedContainingBlockByPerspective(undefined)).toBe(false)
  })
})

describe('proveContainingBlock3DPlacement', () => {
  it('classifies a clean subtree as root placement without a reason', () => {
    const harness = createHarness()
    harness.add(harness.root)
    const placement = harness.placement()
    expect(placement.fixed).toEqual({ kind: 'root', anchor: harness.root })
    expect(placement.absolute).toEqual({ kind: 'root', anchor: harness.root })
    expect(placement.perspectiveRoot).toBe(true)
    expect(placement.innerFixedAnchors).toEqual([])
    expect(placement.reason).toBeUndefined()
  })

  it('classifies a fixed descendant anchored to the root as root placement', () => {
    const harness = createHarness()
    const wrapper = harness.add(harness.root)
    const leaf = harness.add(wrapper, { position: 'fixed' })
    harness.setOffset(leaf, harness.root)
    const placement = harness.placement()
    expect(placement.fixed).toEqual({ kind: 'root', anchor: harness.root })
    expect(placement.innerFixedAnchors).toEqual([])
  })

  it('records an inner perspective anchor and its chain to the root', () => {
    const harness = createHarness()
    const inner = harness.add(harness.root, { perspective: '400px' })
    const leaf = harness.add(inner, { position: 'fixed' })
    harness.setOffset(leaf, inner)
    harness.setOffset(inner, harness.root)
    const placement = harness.placement()
    expect(placement.fixed.kind).toBe('inner')
    if (placement.fixed.kind === 'inner') {
      expect(placement.fixed.anchor).toBe(inner)
      expect(placement.fixed.chain).toEqual([inner, harness.root])
    }
    expect(placement.innerFixedAnchors).toHaveLength(1)
    expect(placement.innerFixedAnchors[0]).toMatchObject({
      descendant: leaf,
      anchor: inner,
      chain: [inner, harness.root],
    })
    expect(placement.absolute).toEqual({ kind: 'root', anchor: harness.root })
    expect(placement.perspectiveRoot).toBe(true)
    expect(placement.reason).toBeUndefined()
    const legacy = harness.proof()
    expect(legacy.fixed).toBe(false)
    expect(legacy.reason).toContain('inner')
  })

  it('records multiple inner anchors deterministically', () => {
    const harness = createHarness()
    const first = harness.add(harness.root, { perspective: '300px' })
    const second = harness.add(harness.root, { perspective: '500px' })
    const firstLeaf = harness.add(first, { position: 'fixed' })
    const secondLeaf = harness.add(second, { position: 'fixed' })
    harness.setOffset(firstLeaf, first)
    harness.setOffset(first, harness.root)
    harness.setOffset(secondLeaf, second)
    harness.setOffset(second, harness.root)
    const placement = harness.placement()
    expect(placement.fixed.kind).toBe('inner')
    expect(placement.innerFixedAnchors).toHaveLength(2)
    expect(placement.innerFixedAnchors.map((entry) => entry.anchor).sort()).toEqual(
      [first, second].sort()
    )
    expect(placement.innerFixedAnchors.map((entry) => entry.descendant).sort()).toEqual(
      [firstLeaf, secondLeaf].sort()
    )
    expect(placement.innerFixedAnchors.every((entry) => entry.chain[entry.chain.length - 1] === harness.root)).toBe(
      true
    )
  })

  it('keeps an inner anchor with an unreadable chain invalid', () => {
    const harness = createHarness()
    const inner = harness.add(harness.root, { perspective: '400px' })
    const leaf = harness.add(inner, { position: 'fixed' })
    harness.setOffset(leaf, inner)
    harness.setOffset(inner, harness.root)
    const original = harness.readStyle
    harness.readStyle = (element) => {
      if (element === inner) throw new Error('unreadable')
      return original(element)
    }
    const placement = harness.placement()
    expect(placement.fixed.kind).toBe('invalid')
    expect(placement.innerFixedAnchors).toEqual([])
    expect(placement.reason).toContain('cannot be read')
  })

  it('classifies a fixed descendant without a containing block as unanchored', () => {
    const harness = createHarness({})
    const leaf = harness.add(harness.root, { position: 'fixed' })
    harness.setOffset(leaf, harness.root)
    const placement = harness.placement()
    expect(placement.fixed).toEqual({ kind: 'unanchored' })
    expect(placement.reason).toContain('no proven containing block')
  })

  it('classifies a fixed root without a capture containing block as unanchored', () => {
    const harness = createHarness({ position: 'fixed' })
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture)
    const middle = harness.add(capture)
    middle.appendChild(harness.root)
    const placement = harness.placement(capture)
    expect(placement.fixed).toEqual({ kind: 'unanchored' })
    expect(placement.absolute).toEqual({ kind: 'root', anchor: harness.root })
    expect(placement.reason).toContain('Fixed placement of the 3D root')
  })

  it('classifies an absolute descendant anchored to an inner ancestor', () => {
    const harness = createHarness()
    const inner = harness.add(harness.root, { position: 'relative' })
    const leaf = harness.add(inner, { position: 'absolute' })
    harness.setOffset(leaf, inner)
    harness.setOffset(inner, harness.root)
    const placement = harness.placement()
    expect(placement.absolute.kind).toBe('inner')
    if (placement.absolute.kind === 'inner') {
      expect(placement.absolute.anchor).toBe(inner)
      expect(placement.absolute.chain).toEqual([inner, harness.root])
    }
    expect(harness.proof()).toEqual({ fixed: true, absolute: true, perspectiveRoot: true })
  })

  it('classifies invalid root input as invalid for both placement kinds', () => {
    const placement = proveContainingBlock3DPlacement(null as never)
    expect(placement.fixed.kind).toBe('invalid')
    expect(placement.absolute.kind).toBe('invalid')
    expect(placement.perspectiveRoot).toBe(false)
    expect(placement.innerFixedAnchors).toEqual([])
  })

  it('fails closed with an invalid placement when the node budget is exceeded', () => {
    const harness = createHarness()
    for (let index = 0; index < 513; index += 1) harness.add(harness.root)
    const placement = harness.placement()
    expect(placement.fixed.kind).toBe('invalid')
    expect(placement.absolute.kind).toBe('invalid')
    expect(placement.perspectiveRoot).toBe(false)
    expect(placement.innerFixedAnchors).toEqual([])
    expect(placement.reason).toContain('node budget')
  })

  it('does not throw when style and offset readers throw', () => {
    const harness = createHarness()
    const placement = proveContainingBlock3DPlacement({
      root: harness.root,
      readStyle: () => {
        throw new Error('style')
      },
      readOffsetParent: () => {
        throw new Error('offset')
      },
    })
    expect(placement.fixed.kind).toBe('invalid')
    expect(placement.absolute.kind).toBe('invalid')
    expect(placement.reason).toContain('cannot be read')
  })
})


describe('proveFixedRootPlacement', () => {
  it('reports a fixed host containing block inside the capture', () => {
    const harness = createHarness({ position: 'fixed' })
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture, { transform: 'scale(1.05)' })
    capture.appendChild(harness.root)
    const proof = proveFixedRootPlacement({
      root: harness.root,
      captureRoot: capture,
      readStyle: harness.readStyle,
      readOffsetParent: harness.readOffsetParent,
      isViewportHost: () => false,
    })
    expect(proof).toEqual({ stable: true, space: 'fixed-host' })
  })

  it('accepts a fixed root on a proven viewport host', () => {
    const harness = createHarness({ position: 'fixed' })
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture, { position: 'fixed' })
    capture.appendChild(harness.root)
    const proof = proveFixedRootPlacement({
      root: harness.root,
      captureRoot: capture,
      readStyle: harness.readStyle,
      readOffsetParent: harness.readOffsetParent,
      isViewportHost: (element) => element === capture,
    })
    expect(proof).toEqual({ stable: true, space: 'viewport' })
  })

  it('keeps a fixed root without a proven host on the unanchored fallback', () => {
    const harness = createHarness({ position: 'fixed' })
    const capture = document.createElement('div')
    document.body.appendChild(capture)
    harness.setStyle(capture)
    capture.appendChild(harness.root)
    const placement = harness.placement(capture)
    expect(placement.fixed).toEqual({ kind: 'unanchored' })
    expect(placement.fixedRootUnanchored).toBe(true)
    expect(placement.unanchoredFixedDescendants).toEqual([])
    const proof = proveFixedRootPlacement({
      root: harness.root,
      captureRoot: capture,
      readStyle: harness.readStyle,
      readOffsetParent: harness.readOffsetParent,
      isViewportHost: () => false,
    })
    expect(proof).toEqual({
      stable: false,
      space: 'unanchored',
      reason: 'Fixed placement of the 3D root has no containing block inside the capture',
    })
  })

  it('records fixed descendants that resolve to the viewport', () => {
    const harness = createHarness({})
    const leaf = harness.add(harness.root, { position: 'fixed' })
    harness.setOffset(leaf, harness.root)
    const placement = harness.placement()
    expect(placement.fixed).toEqual({ kind: 'unanchored' })
    expect(placement.fixedRootUnanchored).toBe(false)
    expect(placement.unanchoredFixedDescendants).toEqual([leaf])
  })

  it('reports stable viewport placement for a non-fixed root', () => {
    const harness = createHarness()
    const proof = proveFixedRootPlacement({
      root: harness.root,
      readStyle: harness.readStyle,
      readOffsetParent: harness.readOffsetParent,
    })
    expect(proof).toEqual({ stable: true, space: 'viewport' })
  })

  it('fails closed for unreadable styles and invalid capture roots', () => {
    const harness = createHarness({ position: 'fixed' })
    const unreadable = proveFixedRootPlacement({
      root: harness.root,
      readStyle: () => {
        throw new Error('style')
      },
    })
    expect(unreadable.stable).toBe(false)
    expect(unreadable.space).toBe('unanchored')
    expect(unreadable.reason).toContain('cannot be read')

    const capture = document.createElement('div')
    const detached = proveFixedRootPlacement({
      root: harness.root,
      captureRoot: capture,
      readStyle: harness.readStyle,
      readOffsetParent: harness.readOffsetParent,
    })
    expect(detached.stable).toBe(false)
    expect(detached.reason).toContain('does not contain')

    const invalid = proveFixedRootPlacement(null as never)
    expect(invalid.stable).toBe(false)
    expect(invalid.reason).toContain('3D root element')
  })
})
