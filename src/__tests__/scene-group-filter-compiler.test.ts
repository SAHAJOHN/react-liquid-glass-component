import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import type * as BoxModule from '../scene/paint-box'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof BoxModule>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' || value === 'rgba(0, 0, 0, 0)' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: () => {
    const canvas = document.createElement('canvas')
    canvas.width = 100
    canvas.height = 50
    return canvas
  },
}))

const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
const filterError = 'CSS filters outside LiquidGlass require native HTML rendering'

function fixture() {
  const root = document.createElement('main')
  const owner = document.createElement('div')
  const child = document.createElement('div')
  owner.append(child)
  root.append(owner)
  document.body.append(root)
  const defaults: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    transform: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    transformStyle: 'flat',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    textShadow: 'none',
    outlineStyle: 'none',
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
    contentVisibility: 'visible',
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
    color: 'black',
    textDecorationLine: 'none',
    width: '100px',
    height: '50px',
  }
  const makeStyle = (overrides: Record<string, string> = {}) => {
    const result = document.createElement('div').style
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    return result
  }
  const rootStyle = makeStyle()
  const ownerStyle = makeStyle({ filter: 'grayscale(1) contrast(0.5)', backgroundColor: 'white' })
  const childStyle = makeStyle({ backgroundColor: 'white' })
  const pseudoStyle = makeStyle({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle],
    [owner, ownerStyle],
    [child, childStyle],
  ])
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return pseudoStyle
    const result = styles.get(element)
    if (!result) throw new Error('Unexpected element')
    return result
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 800))
  vi.spyOn(owner, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 40, 100, 50))
  vi.spyOn(child, 'getBoundingClientRect').mockReturnValue(new DOMRect(45, 50, 40, 20))
  const context = {
    save: vi.fn(),
    restore: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    setTransform: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  return {
    root,
    owner,
    child,
    rootStyle,
    ownerStyle,
    childStyle,
    styles,
    makeStyle,
    compiler: createSceneCompiler(() => {}),
  }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('group filter compiler integration', () => {
  it('emits a color-only filtered group with ordered filter operations', () => {
    const { root, compiler } = fixture()
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    const group = result.scene.items.find((item) => item.kind === 'filtered-group')
    expect(group).toMatchObject({
      kind: 'filtered-group',
      sigma: 0,
      filterOps: [
        { kind: 'grayscale', amount: 1 },
        { kind: 'contrast', amount: 0.5 },
      ],
    })
    if (group?.kind !== 'filtered-group') throw new Error('Expected a filtered group')
    expect(group.rect).toEqual(group.sourceRect)
    expect(group.items.length).toBeGreaterThan(0)
    compiler.dispose()
  })

  it('emits blur plus color with the blur halo and ordered color operations', () => {
    const { root, ownerStyle, compiler } = fixture()
    ownerStyle.filter = 'blur(4px) grayscale(1) brightness(0.5)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    const group = result.scene.items.find((item) => item.kind === 'filtered-group')
    expect(group).toMatchObject({
      kind: 'filtered-group',
      sigma: 4,
      filterOps: [
        { kind: 'grayscale', amount: 1 },
        { kind: 'brightness', amount: 0.5 },
      ],
    })
    if (group?.kind !== 'filtered-group') throw new Error('Expected a filtered group')
    expect(group.rect.width).toBeGreaterThan(group.sourceRect.width)
    expect(group.rect.height).toBeGreaterThan(group.sourceRect.height)
    compiler.dispose()
  })

  it('keeps group opacity on the filtered group item', () => {
    const { root, ownerStyle, compiler } = fixture()
    ownerStyle.opacity = '0.6'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    const group = result.scene.items.find((item) => item.kind === 'filtered-group')
    expect(group).toMatchObject({ kind: 'filtered-group', opacity: 0.6, sigma: 0 })
    compiler.dispose()
  })

  it('keeps blur after a color operation on native fallback', () => {
    const { root, ownerStyle, compiler } = fixture()
    ownerStyle.filter = 'grayscale(1) blur(4px)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'filtered-group')).toBe(false)
    compiler.dispose()
  })

  it('rejects a descendant backdrop root inside the group', () => {
    const { root, childStyle, compiler } = fixture()
    childStyle.backdropFilter = 'blur(4px)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'filtered-group')).toBe(false)
    compiler.dispose()
  })

  it('rejects live media inside the group', () => {
    const { root, owner, child, styles, makeStyle, compiler } = fixture()
    const canvas = document.createElement('canvas')
    child.replaceWith(canvas)
    owner.append(canvas)
    styles.set(canvas, makeStyle({ backgroundColor: 'white' }))
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(45, 50, 40, 20))
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'filtered-group')).toBe(false)
    compiler.dispose()
  })
})
