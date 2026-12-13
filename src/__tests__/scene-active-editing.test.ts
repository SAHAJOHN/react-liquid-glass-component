import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import type { GlassOptions } from '../scene/types'
import type * as BoxModule from '../scene/paint-box'
import type * as ShadowModule from '../scene/paint-shadow'

vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof BoxModule>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: () => document.createElement('canvas'),
}))
vi.mock('../scene/paint-shadow', async (importOriginal) => ({
  ...(await importOriginal<typeof ShadowModule>()),
  paintBoxShadows: () => ({ status: 'none' }),
}))

const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
const pane = { x: 40, y: 20, width: 200, height: 80 }
const activeError = 'Active text editing requires native HTML rendering'
const groupError = 'CSS group opacity requires native HTML rendering'
const protectedError = 'Protected native content cannot be safely excluded from glass sampling'

function fixture(tag: 'input' | 'textarea' = 'input') {
  const root = document.createElement('main')
  const control = document.createElement(tag)
  if (control instanceof HTMLInputElement) control.type = 'text'
  control.value = 'Editing'
  root.append(control)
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
    willChange: 'auto',
    overflowX: 'visible',
    overflowY: 'visible',
    backgroundColor: 'white',
    backgroundImage: 'none',
    borderTopWidth: '1px',
    borderRightWidth: '1px',
    borderBottomWidth: '1px',
    borderLeftWidth: '1px',
    borderTopStyle: 'solid',
    borderRightStyle: 'solid',
    borderBottomStyle: 'solid',
    borderLeftStyle: 'solid',
    borderTopColor: 'black',
    borderRightColor: 'black',
    borderBottomColor: 'black',
    borderLeftColor: 'black',
    borderTopLeftRadius: '8px',
    borderTopRightRadius: '8px',
    borderBottomRightRadius: '8px',
    borderBottomLeftRadius: '8px',
    paddingLeft: '12px',
    paddingRight: '12px',
    paddingTop: '8px',
    paddingBottom: '8px',
    color: 'black',
    font: '16px sans-serif',
    fontFamily: 'sans-serif',
    fontSize: '16px',
    fontWeight: '400',
    fontStyle: 'normal',
    letterSpacing: 'normal',
    lineHeight: 'normal',
    textTransform: 'none',
    textDecorationLine: 'none',
    textAlign: 'left',
    textOverflow: 'clip',
    appearance: 'none',
  }
  function makeStyle(overrides: Record<string, string> = {}) {
    const value = document.createElement('div').style
    for (const [name, initial] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(value, name, { value: initial, configurable: true, writable: true })
    const extra: Record<string, string> = {}
    vi.spyOn(value, 'getPropertyValue').mockImplementation((name) => {
      if (name in extra) return extra[name] ?? ''
      const camel = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
      return Object.prototype.hasOwnProperty.call(value, camel) ? Reflect.get(value, camel) : ''
    })
    return { value, extra }
  }
  const rootStyle = makeStyle({ backgroundColor: 'transparent' })
  const controlStyle = makeStyle()
  const placeholderStyle = makeStyle({ color: 'gray' })
  const pseudoStyle = makeStyle({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle.value],
    [control, controlStyle.value],
  ])
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo === '::placeholder') return placeholderStyle.value
    if (pseudo) return pseudoStyle.value
    const style = styles.get(element)
    if (!style) throw new Error('Missing fixture style')
    return style
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 1600))
  const bounds = vi
    .spyOn(control, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(40, 600, 300, 48))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    measureText: () => ({ width: 50, actualBoundingBoxAscent: 12 }),
    scale: vi.fn(),
    fillText: vi.fn(),
  } as unknown as CanvasRenderingContext2D)
  control.focus()
  const compiler = createSceneCompiler(() => {})
  return { root, control, rootStyle, controlStyle, placeholderStyle, styles, makeStyle, bounds, compiler }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('active text editing outside glass sampling regions', () => {
  it.each(['password', 'text'] as const)(
    'does not read the value or placeholder of a protected %s input',
    (type) => {
      const { root, control, controlStyle, bounds } = fixture()
      if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
      control.type = type
      control.setAttribute('data-liquid-glass-ignore', '')
      controlStyle.value.contain = 'paint'
      const value = vi.fn(() => { throw new Error('protected value was read') })
      const placeholder = vi.fn(() => { throw new Error('protected placeholder was read') })
      Object.defineProperty(control, 'value', { configurable: true, get: value })
      Object.defineProperty(control, 'placeholder', { configurable: true, get: placeholder })
      const compiler = createSceneCompiler(() => {}, null, true)

      const outside = compiler.compile(root, new Map(), frame, 'white', pane)
      expect(outside.issues).not.toContain(protectedError)
      expect(outside.liveGeometry).toBe(true)
      expect(outside.scrollTranslationSafe).not.toBe(true)
      expect(outside.targets.some((target) => target.element === control)).toBe(false)

      bounds.mockReturnValue(new DOMRect(40, 30, 180, 48))
      expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
      expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain(protectedError)
      expect(value).not.toHaveBeenCalled()
      expect(placeholder).not.toHaveBeenCalled()
      compiler.dispose()
    }
  )

  it('does not inspect textarea value, placeholder, or child text', () => {
    const { root, control, controlStyle } = fixture('textarea')
    if (!(control instanceof HTMLTextAreaElement)) throw new Error('Expected textarea')
    control.setAttribute('data-liquid-glass-ignore', '')
    controlStyle.value.contain = 'paint'
    const value = vi.fn(() => { throw new Error('protected value was read') })
    const placeholder = vi.fn(() => { throw new Error('protected placeholder was read') })
    Object.defineProperty(control, 'value', { configurable: true, get: value })
    Object.defineProperty(control, 'placeholder', { configurable: true, get: placeholder })
    Object.defineProperty(control, 'textContent', { configurable: true, get: () => { throw new Error('protected text was read') } })
    const compiler = createSceneCompiler(() => {}, null, true)
    const result = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(result.issues).not.toContain(protectedError)
    expect(result.targets.some((target) => target.element === control)).toBe(false)
    expect(value).not.toHaveBeenCalled()
    expect(placeholder).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it.each(['hidden', 'button', 'number'])(
    'fails closed for protected unsupported input type %s without reading its value',
    (type) => {
      const { root, control } = fixture()
      if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
      control.type = type
      control.setAttribute('data-liquid-glass-ignore', '')
      const value = vi.fn(() => { throw new Error('protected value was read') })
      Object.defineProperty(control, 'value', { configurable: true, get: value })
      const compiler = createSceneCompiler(() => {}, null, true)
      expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
      expect(value).not.toHaveBeenCalled()
      compiler.dispose()
    }
  )

  it('fails closed in non-glass-only mode without reading protected inputs', () => {
    const { root, control } = fixture()
    if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
    control.setAttribute('data-liquid-glass-ignore', '')
    const value = vi.fn(() => { throw new Error('protected value was read') })
    Object.defineProperty(control, 'value', { configurable: true, get: value })
    const compiler = createSceneCompiler(() => {})
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    expect(value).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('fails closed on a protected wrapper without reading its nested input', () => {
    const { root, control, styles, makeStyle } = fixture()
    if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
    const wrapper = document.createElement('div')
    wrapper.setAttribute('data-liquid-glass-ignore', '')
    root.insertBefore(wrapper, control)
    wrapper.append(control)
    styles.set(wrapper, makeStyle().value)
    vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 590, 320, 70))
    const value = vi.fn(() => { throw new Error('protected value was read') })
    const placeholder = vi.fn(() => { throw new Error('protected placeholder was read') })
    Object.defineProperty(control, 'value', { configurable: true, get: value })
    Object.defineProperty(control, 'placeholder', { configurable: true, get: placeholder })
    const compiler = createSceneCompiler(() => {}, null, true)
    const result = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(result.issues).toContain(protectedError)
    expect(result.targets.some((target) => target.element === control)).toBe(false)
    expect(value).not.toHaveBeenCalled()
    expect(placeholder).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('fails closed if the protected marker encloses the scene root', () => {
    const { root, control } = fixture()
    if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
    root.setAttribute('data-liquid-glass-ignore', '')
    const value = vi.fn(() => { throw new Error('protected value was read') })
    Object.defineProperty(control, 'value', { configurable: true, get: value })
    const compiler = createSceneCompiler(() => {}, null, true)
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    expect(value).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('fails closed when a protected subtree contains a managed glass pane', () => {
    const { root, control, styles, makeStyle } = fixture()
    if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
    const wrapper = document.createElement('div')
    const paneElement = document.createElement('div')
    wrapper.setAttribute('data-liquid-glass-ignore', '')
    root.insertBefore(wrapper, control)
    wrapper.append(control, paneElement)
    styles.set(wrapper, makeStyle().value)
    vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 590, 320, 70))
    const value = vi.fn(() => { throw new Error('protected value was read') })
    Object.defineProperty(control, 'value', { configurable: true, get: value })
    const glass: GlassOptions = {
      radius: 0,
      displacement: [0, 0, 0],
      blur: 0,
      saturation: 1,
      color: 'transparent',
      opacity: 0,
    }
    const compiler = createSceneCompiler(() => {}, null, true)
    const result = compiler.compile(root, new Map([[paneElement, glass]]), frame, 'white', pane)
    expect(result.issues).toContain(protectedError)
    expect(result.scene.items.some((item) => item.kind === 'glass')).toBe(false)
    expect(value).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('fails closed for unbounded ancestors and rechecks when the control moves', () => {
    const { root, control, controlStyle, rootStyle, bounds } = fixture()
    control.setAttribute('data-liquid-glass-ignore', '')
    controlStyle.value.contain = 'paint'
    const compiler = createSceneCompiler(() => {}, null, true)
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).not.toContain(protectedError)
    rootStyle.value.filter = 'blur(5px)'
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    rootStyle.value.filter = 'none'
    rootStyle.extra.zoom = '2'
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    rootStyle.extra.zoom = '1'
    bounds.mockReturnValue(new DOMRect(40, 30, 200, 48))
    const overlapping = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(overlapping.issues).toContain(protectedError)
    expect(overlapping.liveGeometry).toBe(true)
    compiler.dispose()
  })

  it('uses viewport-space bounds for protected inputs after document scroll', () => {
    const { root, control, controlStyle, bounds } = fixture()
    control.setAttribute('data-liquid-glass-ignore', '')
    controlStyle.value.contain = 'paint'
    const compiler = createSceneCompiler(() => {}, null, true)
    const scrolled = { ...frame, scrollY: 12_000 }
    bounds.mockReturnValue(new DOMRect(40, 430, 300, 48))
    expect(compiler.compile(root, new Map(), scrolled, 'white', pane).issues).not.toContain(
      protectedError
    )
    bounds.mockReturnValue(new DOMRect(40, 30, 200, 48))
    expect(compiler.compile(root, new Map(), scrolled, 'white', pane).issues).toContain(
      protectedError
    )
    compiler.dispose()
  })

  it('skips a newly protected input on later compiles without reading it again', () => {
    const { root, control, controlStyle } = fixture()
    if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
    control.blur()
    const compiler = createSceneCompiler(() => {}, null, true)
    const before = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(before.targets.some((target) => target.element === control)).toBe(true)
    control.setAttribute('data-liquid-glass-ignore', '')
    controlStyle.value.contain = 'paint'
    const value = vi.fn(() => { throw new Error('protected value was read') })
    Object.defineProperty(control, 'value', { configurable: true, get: value })
    const after = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(after.issues).not.toContain(protectedError)
    expect(after.targets.some((target) => target.element === control)).toBe(false)
    expect(value).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('fails closed if protected paint can reach the sampling region', () => {
    const { root, control, controlStyle, bounds } = fixture()
    control.setAttribute('data-liquid-glass-ignore', '')
    controlStyle.value.contain = 'paint'
    const compiler = createSceneCompiler(() => {}, null, true)
    bounds.mockReturnValue(new DOMRect(40, 180, 180, 48))
    controlStyle.value.outlineStyle = 'solid'
    controlStyle.value.outlineWidth = '100px'
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    controlStyle.value.outlineStyle = 'none'
    controlStyle.value.boxShadow = 'var(--unknown-shadow)'
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    compiler.dispose()
  })

  it('fails closed on placeholder shadow without reading the placeholder', () => {
    const { root, control, controlStyle, placeholderStyle } = fixture()
    if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
    control.setAttribute('data-liquid-glass-ignore', '')
    controlStyle.value.contain = 'paint'
    placeholderStyle.value.textShadow = 'black 0px -100px 1px'
    const placeholder = vi.fn(() => { throw new Error('protected placeholder was read') })
    Object.defineProperty(control, 'placeholder', { configurable: true, get: placeholder })
    const compiler = createSceneCompiler(() => {}, null, true)
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    expect(placeholder).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('excludes a paint-contained input without inspecting generated pseudo content', () => {
    const { root, control, controlStyle } = fixture()
    if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
    control.setAttribute('data-liquid-glass-ignore', '')
    controlStyle.value.contain = 'paint'
    const value = vi.fn(() => { throw new Error('protected value was read') })
    const placeholder = vi.fn(() => { throw new Error('protected placeholder was read') })
    Object.defineProperty(control, 'value', { configurable: true, get: value })
    Object.defineProperty(control, 'placeholder', { configurable: true, get: placeholder })
    const computed = vi.mocked(getComputedStyle)
    const original = computed.getMockImplementation()
    if (!original) throw new Error('Expected computed style fixture')
    computed.mockImplementation((element, pseudo) => {
      if (element === control && (pseudo === '::before' || pseudo === '::after'))
        throw new Error('protected pseudo content was inspected')
      return original(element, pseudo)
    })
    const compiler = createSceneCompiler(() => {}, null, true)
    const result = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(result.issues).not.toContain(protectedError)
    expect(result.targets.some((target) => target.element === control)).toBe(false)
    expect(value).not.toHaveBeenCalled()
    expect(placeholder).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('fails closed without effective paint containment or with a nonzero clip margin', () => {
    const { root, control, controlStyle } = fixture()
    control.setAttribute('data-liquid-glass-ignore', '')
    const compiler = createSceneCompiler(() => {}, null, true)
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    controlStyle.value.contain = 'paint'
    controlStyle.extra['overflow-clip-margin'] = '20px'
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    controlStyle.extra['overflow-clip-margin'] = '0px'
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).not.toContain(protectedError)
    compiler.dispose()
  })

  it('fails closed for a protected custom element without inspecting its contents', () => {
    const { root, control, styles, makeStyle } = fixture()
    if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
    const wrapper = document.createElement('secret-field')
    wrapper.setAttribute('data-liquid-glass-ignore', '')
    root.insertBefore(wrapper, control)
    wrapper.append(control)
    styles.set(wrapper, makeStyle().value)
    vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 590, 320, 70))
    const value = vi.fn(() => { throw new Error('protected value was read') })
    Object.defineProperty(control, 'value', { configurable: true, get: value })
    const compiler = createSceneCompiler(() => {}, null, true)
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    expect(value).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('fails closed on a protected wrapper containing text without inspecting that text', () => {
    const { root, control, styles, makeStyle } = fixture()
    const wrapper = document.createElement('div')
    wrapper.setAttribute('data-liquid-glass-ignore', '')
    const secret = document.createTextNode('test-only')
    Object.defineProperty(secret, 'data', { configurable: true, get: () => { throw new Error('protected text was read') } })
    Object.defineProperty(secret, 'textContent', { configurable: true, get: () => { throw new Error('protected textContent was read') } })
    Object.defineProperty(wrapper, 'textContent', { configurable: true, get: () => { throw new Error('protected subtree text was read') } })
    root.insertBefore(wrapper, control)
    wrapper.append(secret, control)
    styles.set(wrapper, makeStyle().value)
    vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 590, 320, 70))
    const compiler = createSceneCompiler(() => {}, null, true)
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(protectedError)
    compiler.dispose()
  })

  it.each(['input', 'textarea'] as const)(
    'keeps a focused %s native without falling back while it is outside the glass',
    (tag) => {
      const { root, control, bounds, compiler } = fixture(tag)
      expect(document.activeElement).toBe(control)

      const outside = compiler.compile(root, new Map(), frame, 'white', pane)
      expect(outside.issues).not.toContain(activeError)
      expect(outside.liveGeometry).toBe(true)
      expect(outside.scrollTranslationSafe).not.toBe(true)

      bounds.mockReturnValue(new DOMRect(40, 30, 180, 48))
      expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(activeError)

      control.blur()
      expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).not.toContain(
        activeError
      )
      compiler.dispose()
    }
  )

  it('fails closed without sampling bounds or when focus paint can escape', () => {
    const { root, controlStyle, compiler } = fixture()
    expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain(activeError)

    controlStyle.value.boxShadow = 'var(--unresolved-focus-ring)'
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(activeError)
    compiler.dispose()
  })

  it('never defers active password fields', () => {
    const { root, control, compiler } = fixture()
    if (!(control instanceof HTMLInputElement)) throw new Error('Expected input')
    control.type = 'password'
    const result = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(result.issues).toContain(activeError)
    expect(result.issues).toContain('Password fields retain native HTML rendering')
    compiler.dispose()
  })

  it('does not let an off-region focus ring break an opacity group', () => {
    const { root, control, rootStyle, bounds, compiler } = fixture()
    const matches = control.matches.bind(control)
    vi.spyOn(control, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' || matches(selector)
    )
    rootStyle.value.opacity = '0.5'

    const outside = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(outside.issues).not.toContain(activeError)
    expect(outside.issues).not.toContain('CSS group opacity requires native HTML rendering')

    bounds.mockReturnValue(new DOMRect(40, 30, 180, 48))
    const overlapping = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(overlapping.issues).toContain(activeError)
    expect(overlapping.issues).toContain('CSS group opacity requires native HTML rendering')
    compiler.dispose()
  })

  it.each([
    {
      name: 'wide outline',
      effect: (style: CSSStyleDeclaration) => {
        style.outlineStyle = 'solid'
        style.outlineWidth = '100px'
      },
    },
    {
      name: 'outset box shadow',
      effect: (style: CSSStyleDeclaration) => {
        style.boxShadow = 'black 0px -100px 0px 0px'
      },
    },
  ])('keeps fallback when a focused $name reaches the glass', ({ effect }) => {
    const { root, control, rootStyle, controlStyle, bounds, compiler } = fixture()
    control.blur()
    const matches = control.matches.bind(control)
    vi.spyOn(control, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' || matches(selector)
    )
    rootStyle.value.opacity = '0.5'
    bounds.mockReturnValue(new DOMRect(40, 180, 180, 48))
    effect(controlStyle.value)

    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(
      'CSS group opacity requires native HTML rendering'
    )
    compiler.dispose()
  })

  it('allows a focused field outside glass inside a backdrop-filter card', () => {
    const { root, control, controlStyle, styles, makeStyle, bounds, compiler } = fixture()
    const card = document.createElement('div')
    root.insertBefore(card, control)
    card.append(control)
    const cardStyle = makeStyle({
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      backdropFilter: 'blur(10px)',
      filter: 'blur(0px)',
      opacity: '0.5',
    })
    cardStyle.extra['-webkit-backdrop-filter'] = 'blur(10px)'
    styles.set(card, cardStyle.value)
    const cardBounds = vi
      .spyOn(card, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(20, 520, 360, 180))
    control.focus()
    expect(document.activeElement).toBe(control)
    controlStyle.value.outlineStyle = 'solid'
    controlStyle.value.outlineWidth = '3px'
    controlStyle.value.outlineOffset = '1px'
    controlStyle.value.boxShadow =
      'rgba(0, 0, 0, 0) 0px 0px 0px 1px, oklab(0.55 0.05 -0.1 / 0.5) 0px 0px 0px 3px'
    vi.stubGlobal('CSS', { supports: (property: string) => property === 'color' })

    const outside = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(outside.issues).not.toContain(activeError)
    expect(outside.issues).not.toContain(groupError)

    cardStyle.value.backdropFilter = 'url(#unknown-filter)'
    cardStyle.extra['-webkit-backdrop-filter'] = 'url(#unknown-filter)'
    cardBounds.mockReturnValue(new DOMRect(20, 0, 360, 700))
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(activeError)
    cardBounds.mockReturnValue(new DOMRect(20, 520, 360, 180))
    cardStyle.value.backdropFilter = 'blur(10px)'
    cardStyle.extra['-webkit-backdrop-filter'] = 'blur(10px)'

    cardStyle.value.filter = 'blur(3px)'
    expect(compiler.compile(root, new Map(), frame, 'white', pane).issues).toContain(activeError)
    cardStyle.value.filter = 'none'

    cardBounds.mockReturnValue(new DOMRect(20, 10, 360, 150))
    bounds.mockReturnValue(new DOMRect(40, 30, 180, 48))
    const overlapping = compiler.compile(root, new Map(), frame, 'white', pane)
    expect(overlapping.issues).toContain(activeError)
    expect(overlapping.issues).toContain(groupError)
    compiler.dispose()
  })

  it.each([
    { space: 'document', position: 'static' },
    { space: 'viewport', position: 'fixed' },
  ])('compares $space active editor bounds in viewport coordinates', ({ position }) => {
    const { root, controlStyle, bounds, compiler } = fixture()
    controlStyle.value.position = position
    const scrolled = { ...frame, scrollY: 12_000 }

    bounds.mockReturnValue(new DOMRect(40, 430, 300, 48))
    expect(compiler.compile(root, new Map(), scrolled, 'white', pane).issues).not.toContain(
      activeError
    )

    bounds.mockReturnValue(new DOMRect(40, 50, 180, 48))
    expect(compiler.compile(root, new Map(), scrolled, 'white', pane).issues).toContain(activeError)
    compiler.dispose()
  })
})
