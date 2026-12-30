import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import type * as BoxModule from '../scene/paint-box'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof BoxModule>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' || value === 'rgba(0, 0, 0, 0)' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: () => {
    const canvas = document.createElement('canvas')
    canvas.width = 80
    canvas.height = 80
    return canvas
  },
}))

const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
const transformError =
  'Rotated, skewed, mirrored or perspective transforms require native HTML rendering'

function fixture(ownerOverrides: Record<string, string> = {}) {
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
    position: 'absolute',
    transform: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    transformStyle: 'flat',
    transformOrigin: '50% 50%',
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
    width: '80px',
    height: '80px',
  }
  const makeStyle = (overrides: Record<string, string> = {}) => {
    const result = document.createElement('div').style
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    return result
  }
  const rootStyle = makeStyle({ position: 'static' })
  const ownerStyle = makeStyle(ownerOverrides)
  const childStyle = makeStyle({ backgroundColor: 'white', width: '40px', height: '40px' })
  const pseudoStyle = makeStyle({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [document.body, makeStyle({ position: 'static' })],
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
  vi.spyOn(owner, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 80, 80))
  vi.spyOn(child, 'getBoundingClientRect').mockReturnValue(new DOMRect(112, 112, 40, 40))
  Object.defineProperties(child, {
    offsetLeft: { configurable: true, value: 12 },
    offsetTop: { configurable: true, value: 12 },
    offsetWidth: { configurable: true, value: 40 },
    offsetHeight: { configurable: true, value: 40 },
    offsetParent: { configurable: true, value: owner },
  })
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

describe('group transform compiler integration', () => {
  it('keeps translation-only transforms on the existing paint path', () => {
    const { root, owner, compiler } = fixture({
      transform: 'matrix(1, 0, 0, 1, 10, 5)',
      backgroundColor: 'white',
    })
    vi.spyOn(owner, 'getBoundingClientRect').mockReturnValue(new DOMRect(110, 105, 80, 80))
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(transformError)
    expect(result.scene.items.some((item) => item.kind === 'filtered-group')).toBe(false)
    expect(result.scene.items.some((item) => item.kind === 'sprite')).toBe(true)
    compiler.dispose()
  })

  it('emits a scaled group whose destination bounds use the transformed texture size', () => {
    const { root, ownerStyle, compiler } = fixture({ transform: 'matrix(1.5, 0, 0, 1.5, 0, 0)' })
    vi.spyOn(globalThis.document.body, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 800)
    )
    const owner = document.querySelector('main > div') as HTMLElement
    vi.spyOn(owner, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 80, 120, 120))
    expect(ownerStyle.transform).toBe('matrix(1.5, 0, 0, 1.5, 0, 0)')
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(transformError)
    const group = result.scene.items.find(
      (item) => item.kind === 'filtered-group' && item.transform
    )
    if (group?.kind !== 'filtered-group') throw new Error('Expected a scaled group')
    expect(group.transform?.matrix.a).toBeCloseTo(1.5)
    expect(group.transform?.matrix.d).toBeCloseTo(1.5)
    expect(group.rect.width).toBeCloseTo(group.sourceRect.width * 1.5, 3)
    expect(group.rect.height).toBeCloseTo(group.sourceRect.height * 1.5, 3)
    compiler.dispose()
  })

  it('composes a color filter with a group transform and keeps opacity', () => {
    const { root, compiler } = fixture({
      transform: 'matrix(1.5, 0, 0, 1.5, 0, 0)',
      filter: 'grayscale(1)',
      opacity: '0.6',
    })
    const owner = document.querySelector('main > div') as HTMLElement
    vi.spyOn(owner, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 80, 120, 120))
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    const group = result.scene.items.find((item) => item.kind === 'filtered-group')
    expect(group).toMatchObject({
      kind: 'filtered-group',
      opacity: 0.6,
      sigma: 0,
      filterOps: [{ kind: 'grayscale', amount: 1 }],
    })
    if (group?.kind !== 'filtered-group') throw new Error('Expected a transformed group')
    expect(group.transform).toBeDefined()
    compiler.dispose()
  })

  it('paints identity transforms under perspective without a blanket fallback', () => {
    const { root, ownerStyle, compiler } = fixture({
      transform: 'matrix(1, 0, 0, 1, 0, 0)',
      perspective: '400px',
    })
    expect(ownerStyle.perspective).toBe('400px')
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(
      'Rotated, skewed, mirrored or perspective transforms require native HTML rendering'
    )
    expect(result.issues).not.toContain('CSS perspective requires native HTML rendering')
    compiler.dispose()
  })

  it('keeps singular group transforms on native fallback', () => {
    const { root, compiler } = fixture({ transform: 'matrix(0, 0, 0, 0, 0, 0)' })
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(transformError)
    expect(result.scene.items.some((item) => item.kind === 'filtered-group')).toBe(false)
    compiler.dispose()
  })
})
