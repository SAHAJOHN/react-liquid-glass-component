import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import type * as PaintBox from '../scene/paint-box'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof PaintBox>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' || value === 'rgba(0, 0, 0, 0)' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: () => document.createElement('canvas'),
}))

const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
const region = { x: 0, y: 0, width: 200, height: 80 }

function fixture(kind: 'select' | 'checkbox') {
  const root = document.createElement('main')
  const control = document.createElement(kind === 'select' ? 'select' : 'input')
  if (control instanceof HTMLInputElement) control.type = 'checkbox'
  control.disabled = true
  root.append(control)
  document.body.append(root)

  const defaults: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    transform: 'none',
    transformStyle: 'flat',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    textShadow: 'none',
    outlineStyle: 'none',
    outlineWidth: '0px',
    outlineOffset: '0px',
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
    contentVisibility: 'visible',
    willChange: 'auto',
    overflowX: 'visible',
    overflowY: 'visible',
    backgroundColor: 'transparent',
    backgroundImage: 'none',
    color: 'black',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    borderTopStyle: 'none',
    borderRightStyle: 'none',
    borderBottomStyle: 'none',
    borderLeftStyle: 'none',
    borderTopColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomRightRadius: '0px',
    borderBottomLeftRadius: '0px',
  }
  const makeStyle = (overrides: Record<string, string> = {}) => {
    const style = document.createElement('div').style
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(style, key, { value, writable: true, configurable: true })
    vi.spyOn(style, 'getPropertyValue').mockImplementation((name) => {
      const camel = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
      return Object.prototype.hasOwnProperty.call(style, camel) ? Reflect.get(style, camel) : ''
    })
    return style
  }
  const rootStyle = makeStyle()
  const controlStyle = makeStyle({ contain: 'paint', display: 'inline-block' })
  const pseudoStyle = makeStyle({ content: 'none' })
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return pseudoStyle
    if (element === root) return rootStyle
    if (element === control) return controlStyle
    throw new Error('Unexpected fixture element')
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 2000))
  const bounds = vi
    .spyOn(control, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(10, 500, 100, 40))
  const compiler = createSceneCompiler(() => {})
  const error =
    kind === 'select'
      ? 'Native select controls require HTML rendering'
      : 'Native checkbox inputs require HTML rendering'
  return { root, control, controlStyle, bounds, compiler, error }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('native control compiler boundaries', () => {
  it.each(['select', 'checkbox'] as const)(
    'defers an off-region contained disabled %s and preserves fallback on intersection',
    (kind) => {
      const { root, control, bounds, compiler, error } = fixture(kind)
      const value = vi.spyOn(control, 'value', 'get').mockImplementation(() => {
        throw new Error('Native control value must not be read')
      })
      const outside = compiler.compile(root, new Map(), frame, 'white', region)
      expect(outside.issues).not.toContain(error)
      expect(outside.liveGeometry).toBe(true)
      expect(outside.scrollTranslationSafe).not.toBe(true)
      expect(value).not.toHaveBeenCalled()
      expect(
        vi
          .mocked(getComputedStyle)
          .mock.calls.filter(([element, pseudo]) => element === control && pseudo)
      ).toHaveLength(0)

      bounds.mockReturnValue(new DOMRect(10, 20, 100, 40))
      const inside = compiler.compile(root, new Map(), frame, 'white', region)
      expect(inside.issues).toContain(error)
      expect(value).not.toHaveBeenCalled()
      compiler.dispose()
    }
  )

  it.each(['select', 'checkbox'] as const)(
    'keeps an uncontained off-region %s on the native fallback path',
    (kind) => {
      const { root, controlStyle, compiler, error } = fixture(kind)
      controlStyle.contain = 'none'
      expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(error)
      compiler.dispose()
    }
  )

  it('keeps a focused off-region checkbox on the native fallback path', () => {
    const { root, control, compiler } = fixture('checkbox')
    control.disabled = false
    control.focus()
    expect(document.activeElement).toBe(control)
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(
      'Active text editing requires native HTML rendering'
    )
    compiler.dispose()
  })

  it('keeps a hovered off-region checkbox on the native fallback path', () => {
    const { root, control, compiler, error } = fixture('checkbox')
    const matches = control.matches.bind(control)
    vi.spyOn(control, 'matches').mockImplementation((selector) =>
      selector === ':hover' ? true : matches(selector)
    )
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(error)
    compiler.dispose()
  })
})
