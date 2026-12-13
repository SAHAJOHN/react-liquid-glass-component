import { afterEach, describe, expect, it, vi } from 'vitest'
import { proveMaskedImageBounds } from '../scene/foreground-region-proof'

function fixture() {
  const root = document.createElement('main')
  const wrapper = document.createElement('span')
  const image = document.createElement('img')
  wrapper.append(image)
  root.append(wrapper)
  document.body.append(root)

  const createStyle = (overrides: Record<string, string> = {}) => {
    const values: Record<string, string> = {
      display: 'block',
      position: 'static',
      transform: 'none',
      rotate: 'none',
      scale: 'none',
      translate: 'none',
      perspective: 'none',
      transformStyle: 'flat',
      filter: 'none',
      backdropFilter: 'none',
      boxShadow: 'none',
      outlineStyle: 'none',
      borderImageSource: 'none',
      backgroundAttachment: 'scroll',
      contain: 'none',
      containerType: 'normal',
      willChange: 'auto',
      clipPath: 'none',
      maskImage: 'none',
      contentVisibility: 'visible',
      content: 'none',
      ...overrides,
    }
    const style = document.createElement('div').style
    for (const [key, value] of Object.entries(values))
      Object.defineProperty(style, key, { value, writable: true, configurable: true })
    const css: Record<string, string> = {
      'mask-clip': 'border-box',
      'mask-composite': 'add',
    }
    vi.spyOn(style, 'getPropertyValue').mockImplementation((name) => css[name] ?? '')
    return { style, css }
  }
  const rootStyle = createStyle()
  const wrapperStyle = createStyle({
    position: 'absolute',
    maskImage: 'linear-gradient(transparent, black 8%)',
  })
  const imageStyle = createStyle({ position: 'absolute' })
  const pseudoStyle = createStyle()
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle.style],
    [wrapper, wrapperStyle.style],
    [image, imageStyle.style],
  ])
  const readStyle = (element: Element, pseudo?: string | null) => {
    if (pseudo) return pseudoStyle.style
    const value = styles.get(element)
    if (!value) throw new Error('Missing style')
    return value
  }
  vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 400, 100, 120))
  const prove = () =>
    proveMaskedImageBounds({
      element: wrapper,
      root,
      readStyle,
      readRect: (element) => element.getBoundingClientRect(),
      shouldSkip: () => false,
      containsGlass: () => false,
      budget: { remaining: 512 },
    })
  return { image, wrapper, wrapperStyle, imageStyle, pseudoStyle, prove }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('masked image paint bounds', () => {
  it('bounds a simple absolute image masked by a gradient at the wrapper border', () => {
    const { wrapper, prove } = fixture()
    expect(prove()).toEqual({
      status: 'proven',
      rect: { x: 8, y: 398, width: 104, height: 124 },
      watch: wrapper,
      strategy: 'masked-image',
    })
  })

  it.each([
    ['no-clip', 'mask-clip', 'no-clip'],
    ['unsafe composite', 'mask-composite', 'exclude'],
    ['prefixed composite', '-webkit-mask-composite', 'destination-out'],
    ['external mask border', 'mask-border-source', 'url(#border)'],
  ])('rejects %s', (_label, name, value) => {
    const { wrapperStyle, prove } = fixture()
    wrapperStyle.css[name] = value
    expect(prove()).toEqual({ status: 'unproven' })
  })

  it('rejects external masks, multiple children and fixed descendants', () => {
    const { wrapper, image, wrapperStyle, imageStyle, prove } = fixture()
    wrapperStyle.style.maskImage = 'url(#mask)'
    expect(prove().status).toBe('unproven')
    wrapperStyle.style.maskImage = 'linear-gradient(transparent, black)'
    imageStyle.style.position = 'fixed'
    expect(prove().status).toBe('unproven')
    imageStyle.style.position = 'absolute'
    wrapper.append(document.createElement('div'))
    expect(prove().status).toBe('unproven')
    image.remove()
  })

  it('rejects generated content and top-layer descendants', () => {
    const { image, pseudoStyle, prove } = fixture()
    pseudoStyle.style.content = '"generated"'
    expect(prove().status).toBe('unproven')
    pseudoStyle.style.content = 'none'
    image.setAttribute('popover', '')
    expect(prove().status).toBe('unproven')
  })

  it('rejects auto content visibility on the wrapper and image', () => {
    const { wrapperStyle, imageStyle, prove } = fixture()
    wrapperStyle.style.contentVisibility = 'auto'
    expect(prove().status).toBe('unproven')
    wrapperStyle.style.contentVisibility = 'visible'
    imageStyle.style.contentVisibility = 'auto'
    expect(prove().status).toBe('unproven')
  })

  it('accepts two border-box gradients only when they explicitly intersect', () => {
    const { wrapperStyle, prove } = fixture()
    wrapperStyle.style.maskImage =
      'linear-gradient(transparent, black), linear-gradient(to right, black, transparent)'
    wrapperStyle.css['mask-composite'] = 'intersect, add'
    expect(prove().status).toBe('proven')
    wrapperStyle.css['mask-composite'] = 'exclude, add'
    expect(prove().status).toBe('unproven')
  })

  it('bounds a masked image leaf without reading its pixels', () => {
    const { image, imageStyle } = fixture()
    imageStyle.style.maskImage = 'linear-gradient(transparent, black)'
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 400, 100, 120))
    const root = image.parentElement!
    const proof = proveMaskedImageBounds({
      element: image,
      root,
      readStyle: (candidate, pseudo) =>
        pseudo
          ? document.createElement('div').style
          : candidate === image
            ? imageStyle.style
            : document.createElement('div').style,
      readRect: (candidate) => candidate.getBoundingClientRect(),
      shouldSkip: () => false,
      containsGlass: () => false,
      budget: { remaining: 512 },
    })
    expect(proof.status).toBe('proven')
  })
})
