import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inspectAffineImageWrapper } from '../scene/affine-image-wrapper'

class TestMatrix {
  readonly is2D = true
  readonly a: number
  readonly b: number
  readonly c: number
  readonly d: number
  readonly e: number
  readonly f: number

  constructor(value?: string) {
    const match = /^matrix\(([^)]+)\)$/.exec(value ?? 'matrix(1, 0, 0, 1, 0, 0)')
    const values = match?.[1]?.split(',').map(Number)
    if (!values || values.length !== 6 || values.some((part) => !Number.isFinite(part)))
      throw new Error('invalid matrix')
    ;[this.a, this.b, this.c, this.d, this.e, this.f] = values as [
      number,
      number,
      number,
      number,
      number,
      number,
    ]
  }
}

function fixture(filter: string) {
  const root = document.createElement('main')
  const ancestor = document.createElement('div')
  const image = document.createElement('img')
  ancestor.append(image)
  root.append(ancestor)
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
    perspective: 'none',
    transformStyle: 'flat',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    clipPath: 'none',
    maskImage: 'none',
    mixBlendMode: 'normal',
    outlineStyle: 'none',
    borderImageSource: 'none',
    backgroundColor: 'rgba(0, 0, 0, 0)',
    backgroundImage: 'none',
    contentVisibility: 'visible',
    overflowX: 'clip',
    overflowY: 'clip',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    paddingTop: '0px',
    paddingRight: '0px',
    paddingBottom: '0px',
    paddingLeft: '0px',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomLeftRadius: '0px',
    borderBottomRightRadius: '0px',
    objectFit: 'fill',
    objectPosition: '50% 50%',
    imageRendering: 'auto',
    width: '40px',
    height: '20px',
  }
  const style = (overrides: Record<string, string> = {}) => {
    const result = document.createElement('div').style
    for (const [name, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, name, { value, writable: true, configurable: true })
    vi.spyOn(result, 'getPropertyValue').mockImplementation((name) => {
      const camel = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
      return Object.prototype.hasOwnProperty.call(result, camel) ? Reflect.get(result, camel) : ''
    })
    return result
  }
  const rootStyle = style()
  const ancestorStyle = style({ filter })
  const imageStyle = style({ rotate: '90deg' })
  const pseudoStyle = style({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle],
    [ancestor, ancestorStyle],
    [image, imageStyle],
  ])
  const readStyle = (element: Element, pseudo?: string | null) => {
    if (pseudo) return pseudoStyle
    const result = styles.get(element)
    if (!result) throw new Error('missing style')
    return result
  }
  const bounds = new DOMRect(10, 20, 20, 40)
  return {
    inspect: () =>
      inspectAffineImageWrapper({
        element: image,
        root,
        readStyle,
        readRect: () => bounds,
      }),
  }
}

beforeEach(() => vi.stubGlobal('DOMMatrixReadOnly', TestMatrix))
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('affine image identity ancestor filter', () => {
  it.each(['blur(0px)', 'blur(0.0px)', 'blur(0e-7px)'])(
    'accepts the visually identity ancestor filter %s',
    (filter) => {
      expect(fixture(filter).inspect()).not.toBeNull()
    }
  )

  it.each(['blur(0.000001px)', 'blur(2px)', 'brightness(1)', 'contrast(1)', 'url(#filter)'])(
    'retains fallback for the non-identity ancestor filter %s',
    (filter) => {
      expect(fixture(filter).inspect()).toBeNull()
    }
  )
})
