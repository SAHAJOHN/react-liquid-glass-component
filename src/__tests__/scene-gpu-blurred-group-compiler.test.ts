import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import type * as BlurredGroupModule from '../scene/blurred-group'
import type * as BoxModule from '../scene/paint-box'

const composeBlurredGroupInputs = vi.hoisted(() => vi.fn())

vi.mock('../scene/blurred-group', async (original) => {
  const actual = await original<typeof BlurredGroupModule>()
  return {
    ...actual,
    composeBlurredGroup: (input: BlurredGroupModule.BlurredGroupInput) => {
      composeBlurredGroupInputs(input)
      return actual.composeBlurredGroup(input)
    },
  }
})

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
  }
  const makeStyle = (overrides: Record<string, string> = {}) => {
    const result = document.createElement('div').style
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    return result
  }
  const rootStyle = makeStyle()
  const ownerStyle = makeStyle({ filter: 'blur(4px)', opacity: '0.5', backgroundColor: 'white' })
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
    context,
    compiler: createSceneCompiler(() => {}),
  }
}

afterEach(() => {
  document.body.replaceChildren()
  composeBlurredGroupInputs.mockClear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('GPU blurred group compiler', () => {
  it('captures the complete group and applies its opacity only after blur', () => {
    const { root, compiler } = fixture()
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    const group = result.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(group).toMatchObject({ kind: 'sprite', opacity: 0.5, blur: { sigma: 4 } })
    compiler.dispose()
  })

  it('blurs a painted background and its direct text together with group opacity', () => {
    const { root, owner, ownerStyle, context, compiler } = fixture()
    owner.replaceChildren(document.createTextNode('Heading'))
    const fillText = vi.fn()
    Object.assign(ownerStyle, {
      fontSize: '16px',
      fontFamily: 'sans-serif',
      fontStyle: 'normal',
      fontWeight: '400',
      letterSpacing: '0px',
      textDecorationLine: 'none',
    })
    Object.assign(context, {
      scale: vi.fn(),
      translate: vi.fn(),
      fillText,
      measureText: vi.fn(() => ({
        fontBoundingBoxAscent: 12,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: 40,
        actualBoundingBoxAscent: 10,
        actualBoundingBoxDescent: 3,
      })),
    })
    vi.spyOn(document, 'createRange').mockImplementation(
      () =>
        ({
          selectNodeContents: vi.fn(),
          setStart: vi.fn(),
          setEnd: vi.fn(),
          getBoundingClientRect: () => new DOMRect(45, 50, 50, 20),
          getClientRects: () => [new DOMRect(45, 50, 50, 20)],
        }) as unknown as Range
    )

    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    const group = result.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(group).toMatchObject({ kind: 'sprite', opacity: 0.5, blur: { sigma: 4 } })
    expect(fillText).toHaveBeenCalledWith('Heading', 0, 12)
    expect(context.drawImage).toHaveBeenCalledTimes(2)
    compiler.dispose()
  })

  it('captures a proven single-line underline and invalidates when its thickness changes', () => {
    const { root, child, childStyle, context, compiler } = fixture()
    child.replaceChildren(document.createTextNode('Link'))
    Object.assign(childStyle, {
      fontSize: '16px',
      fontFamily: 'sans-serif',
      fontStyle: 'normal',
      fontWeight: '400',
      letterSpacing: '0px',
      textDecorationLine: 'underline',
      color: 'rgb(0, 100, 56)',
    })
    childStyle.setProperty('text-decoration-style', 'solid')
    childStyle.setProperty('text-decoration-skip-ink', 'none')
    childStyle.setProperty('text-underline-position', 'auto')
    childStyle.setProperty('text-underline-offset', '3px')
    childStyle.setProperty('text-decoration-thickness', '1px')
    childStyle.setProperty('text-decoration-color', 'rgb(0, 100, 56)')
    Object.assign(context, {
      scale: vi.fn(),
      translate: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({
        width: 40,
        fontBoundingBoxAscent: 12,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: 40,
        actualBoundingBoxAscent: 10,
        actualBoundingBoxDescent: 3,
      })),
    })
    vi.spyOn(document, 'createRange').mockImplementation(
      () =>
        ({
          selectNodeContents: vi.fn(),
          setStart: vi.fn(),
          setEnd: vi.fn(),
          getBoundingClientRect: () => new DOMRect(45, 50, 50, 20),
          getClientRects: () => [new DOMRect(45, 50, 50, 20)],
        }) as unknown as Range
    )
    const first = compiler.compile(root, new Map(), frame, 'transparent')
    expect(first.issues).not.toContain(filterError)
    const original = first.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(original?.kind).toBe('sprite')
    expect(context.fillRect).toHaveBeenCalledWith(0, 15, 40, 1)
    childStyle.setProperty('text-decoration-thickness', '2px')
    const second = compiler.compile(root, new Map(), frame, 'transparent')
    const updated = second.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    if (original?.kind !== 'sprite' || updated?.kind !== 'sprite')
      throw new Error('Expected sprites')
    expect(updated.bitmap).not.toBe(original.bitmap)
    expect(context.fillRect).toHaveBeenCalledWith(0, 15, 40, 2)
    compiler.dispose()
  })

  it('keeps an exponentially serialized blur frame on the GPU path', () => {
    const { root, ownerStyle, compiler } = fixture()
    ownerStyle.filter = 'blur(1.88034e-05px)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    const group = result.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(group?.kind === 'sprite' && group.blur?.sigma).toBeCloseTo(0.0000188034, 10)
    compiler.dispose()
  })

  it('reuses the source bitmap when only blur radius or owner opacity changes', () => {
    const { root, ownerStyle, compiler } = fixture()
    const first = compiler.compile(root, new Map(), frame, 'transparent')
    const original = first.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    ownerStyle.filter = 'blur(2px)'
    ownerStyle.opacity = '0.75'
    const next = compiler.compile(root, new Map(), frame, 'transparent')
    const updated = next.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(original?.kind).toBe('sprite')
    expect(updated?.kind).toBe('sprite')
    if (original?.kind !== 'sprite' || updated?.kind !== 'sprite')
      throw new Error('Expected sprites')
    expect(updated.bitmap).toBe(original.bitmap)
    expect(updated.blur?.sigma).toBe(2)
    expect(updated.opacity).toBe(0.75)
    compiler.dispose()
  })

  it('composes a partially transparent child before the owner blur and opacity', () => {
    const { root, childStyle, compiler } = fixture()
    childStyle.opacity = '0.4'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    const group = result.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(group).toMatchObject({ kind: 'sprite', opacity: 0.5, blur: { sigma: 4 } })
    compiler.dispose()
  })

  it('plans nested Gaussian filters without flattening their halos', () => {
    const { root, owner, child, childStyle, styles, makeStyle, compiler } = fixture()
    const grandchild = document.createElement('div')
    child.append(grandchild)
    styles.set(grandchild, makeStyle({ backgroundColor: 'white' }))
    vi.spyOn(grandchild, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 55, 20, 10))
    childStyle.filter = 'blur(2px)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    const group = result.scene.items.find((item) => item.kind === 'filtered-group')
    expect(group?.kind).toBe('filtered-group')
    if (group?.kind !== 'filtered-group') throw new Error('Expected a nested filtered group')
    expect(group.items.some((item) => item.kind === 'sprite' && item.blur?.sigma === 2)).toBe(true)
    expect(group.opacity).toBe(0.5)
    expect(
      composeBlurredGroupInputs.mock.calls.filter(([input]) => input.owner === owner)
    ).toHaveLength(0)
    compiler.dispose()
  })

  it('rejects an excluded image in a blurred wrapper before reading its style or source', () => {
    const { root, owner, compiler } = fixture()
    const image = document.createElement('img')
    const currentSrc = vi.fn(() => {
      throw new Error('excluded currentSrc was read')
    })
    const src = vi.fn(() => {
      throw new Error('excluded src was read')
    })
    image.setAttribute('data-liquid-glass-ignore', '')
    Object.defineProperties(image, {
      currentSrc: { get: currentSrc },
      src: { get: src },
    })
    owner.replaceChildren(image)

    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'sprite' && item.blur)).toBe(false)
    expect(getComputedStyle).not.toHaveBeenCalledWith(image)
    expect(currentSrc).not.toHaveBeenCalled()
    expect(src).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it.each([false, true])(
    'keeps a fixed filter root anchored while scrolling (nested %s)',
    (nested) => {
      const { root, ownerStyle, child, childStyle, styles, makeStyle, compiler } = fixture()
      ownerStyle.position = 'fixed'
      if (nested) {
        const grandchild = document.createElement('div')
        child.append(grandchild)
        styles.set(grandchild, makeStyle({ backgroundColor: 'white' }))
        vi.spyOn(grandchild, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 55, 20, 10))
        childStyle.filter = 'blur(2px)'
      }
      const capture = (scrollY: number) => {
        const result = compiler.compile(root, new Map(), { ...frame, scrollY }, 'transparent')
        expect(result.issues).toEqual([])
        const group = result.scene.items.find((item) =>
          nested ? item.kind === 'filtered-group' : item.kind === 'sprite' && item.blur
        )
        expect(group?.space).toBe('viewport')
        if (group?.kind === 'filtered-group')
          expect(group.items.every((item) => item.space === 'viewport')).toBe(true)
        return group?.rect
      }
      expect(capture(600)).toEqual(capture(0))
      compiler.dispose()
    }
  )

  it('propagates ancestor scale and viewport space into nested filtered captures', () => {
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        is2D = true
        a = 0.92
        b = 0
        c = 0
        d = 0.92
        e = 0
        f = 0
      }
    )
    const { root, rootStyle, ownerStyle, child, childStyle, styles, makeStyle, compiler } =
      fixture()
    const grandchild = document.createElement('div')
    child.append(grandchild)
    styles.set(grandchild, makeStyle({ backgroundColor: 'white' }))
    vi.spyOn(grandchild, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 55, 20, 10))
    rootStyle.position = 'fixed'
    ownerStyle.transform = 'matrix(0.92, 0, 0, 0.92, 0, 0)'
    childStyle.filter = 'blur(2px)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    const group = result.scene.items.find((item) => item.kind === 'filtered-group')
    expect(group?.kind).toBe('filtered-group')
    if (group?.kind !== 'filtered-group') throw new Error('Expected a nested filtered group')
    expect(group.space).toBe('viewport')
    expect(group.sigma).toBeCloseTo(3.68)
    const childBlur = group.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(childBlur?.space).toBe('viewport')
    expect(childBlur?.kind === 'sprite' && childBlur.blur?.sigma).toBeCloseTo(1.84)
    compiler.dispose()
  })

  it('captures a backdrop inside the isolated filter root in scaled coordinates', () => {
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        is2D = true
        a = 0.92
        b = 0
        c = 0
        d = 0.92
        e = 0
        f = 0
      }
    )
    const { root, ownerStyle, childStyle, compiler } = fixture()
    ownerStyle.transform = 'matrix(0.92, 0, 0, 0.92, 0, 0)'
    ownerStyle.willChange = 'filter, opacity'
    childStyle.backdropFilter = 'blur(2px)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    const group = result.scene.items.find((item) => item.kind === 'filtered-group')
    if (group?.kind !== 'filtered-group') throw new Error('Expected a filtered group')
    const backdrop = group.items.find((item) => item.kind === 'backdrop')
    expect(backdrop?.kind).toBe('backdrop')
    expect(backdrop?.kind === 'backdrop' && backdrop.sigma).toBeCloseTo(1.84)
    compiler.dispose()
  })

  it('retains fallback for a backdrop separated by an intermediate opacity root', () => {
    const { root, child, childStyle, styles, makeStyle, compiler } = fixture()
    const backdrop = document.createElement('div')
    child.append(backdrop)
    childStyle.opacity = '0.5'
    styles.set(backdrop, makeStyle({ backdropFilter: 'blur(2px)' }))
    vi.spyOn(backdrop, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 55, 20, 10))
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'filtered-group')).toBe(false)
    compiler.dispose()
  })

  it('keeps the owner fallback if an unsupported descendant filter has the same issue', () => {
    const { root, childStyle, compiler } = fixture()
    childStyle.filter = 'contrast(2)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'sprite' && item.blur)).toBe(false)
    compiler.dispose()
  })

  it('ignores a visually hidden empty clip within an otherwise supported blur group', () => {
    const { root, childStyle, compiler } = fixture()
    childStyle.clipPath = 'inset(50%)'

    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    expect(result.scene.items.find((item) => item.kind === 'sprite' && item.blur)).toMatchObject({
      kind: 'sprite',
      opacity: 0.5,
      blur: { sigma: 4 },
    })
    compiler.dispose()
  })

  it('does not capture protected content or form controls in a group', () => {
    const { root, owner, child, compiler } = fixture()
    child.setAttribute('data-liquid-glass-ignore', '')
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'sprite' && item.blur)).toBe(false)
    owner.remove()
    compiler.dispose()
  })

  it('prunes hidden disabled controls without reading values and retains link targets', () => {
    const { root, owner, styles, makeStyle, compiler } = fixture()
    const form = document.createElement('form')
    const input = document.createElement('input')
    const select = document.createElement('select')
    const option = document.createElement('option')
    const link = document.createElement('a')
    input.disabled = true
    select.disabled = true
    link.href = '/privacy'
    Object.defineProperty(input, 'value', {
      get: () => {
        throw new Error('value read')
      },
    })
    Object.defineProperty(input, 'placeholder', {
      get: () => {
        throw new Error('placeholder read')
      },
    })
    Object.defineProperty(option, 'selected', {
      get: () => {
        throw new Error('option read')
      },
    })
    select.append(option)
    form.append(input, select, link)
    owner.append(form)
    styles.set(form, makeStyle())
    styles.set(input, makeStyle({ opacity: '0' }))
    styles.set(select, makeStyle({ opacity: '0' }))
    styles.set(link, makeStyle({ backgroundColor: 'white' }))
    for (const node of [form, input, select, link])
      vi.spyOn(node, 'getBoundingClientRect').mockReturnValue(new DOMRect(55, 55, 20, 10))
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'sprite' && item.blur)).toBe(true)
    expect(result.targets.some((target) => target.element === link)).toBe(true)
    compiler.dispose()
  })

  it('retains fallback if a disabled control becomes visible', () => {
    const { root, owner, styles, makeStyle, compiler } = fixture()
    const input = document.createElement('input')
    input.disabled = true
    owner.append(input)
    const style = makeStyle({ opacity: '0' })
    styles.set(input, style)
    vi.spyOn(input, 'getBoundingClientRect').mockReturnValue(new DOMRect(55, 55, 20, 10))
    const hidden = compiler.compile(root, new Map(), frame, 'transparent')
    expect(hidden.scene.items.some((item) => item.kind === 'sprite' && item.blur)).toBe(true)
    style.opacity = '1'
    const visible = compiler.compile(root, new Map(), frame, 'transparent')
    expect(visible.issues).toContain(filterError)
    expect(visible.scene.items.some((item) => item.kind === 'sprite' && item.blur)).toBe(false)
    compiler.dispose()
  })

  it('scales the blur radius with an animated uniform transform', () => {
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        is2D = true
        a = 0.92
        b = 0
        c = 0
        d = 0.92
        e = 0
        f = 0
      }
    )
    const { root, ownerStyle, compiler } = fixture()
    ownerStyle.transform = 'matrix(0.92, 0, 0, 0.92, 0, 0)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    const group = result.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(group?.kind === 'sprite' && group.blur?.sigma).toBeCloseTo(3.68)
    compiler.dispose()
  })

  it('keeps ancestor clipping after the blurred group', () => {
    const { root, rootStyle, compiler } = fixture()
    rootStyle.overflowX = 'hidden'
    rootStyle.overflowY = 'hidden'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    const group = result.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(group?.clips?.[0]?.owner).toBe(root)
    compiler.dispose()
  })

  it('keeps a fixed filter with an external overflow clip on the conservative path', () => {
    const { root, rootStyle, ownerStyle, compiler } = fixture()
    rootStyle.overflowX = rootStyle.overflowY = 'hidden'
    ownerStyle.position = 'fixed'
    const result = compiler.compile(root, new Map(), { ...frame, scrollY: 112 }, 'transparent')
    expect(result.issues).toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'sprite' && item.blur)).toBe(false)
    compiler.dispose()
  })

  it('does not cull a child outside the glass before composing the source', () => {
    const { root, child, context, compiler } = fixture()
    vi.mocked(child.getBoundingClientRect).mockReturnValue(new DOMRect(300, 40, 40, 20))
    const result = compiler.compile(root, new Map(), frame, 'transparent', {
      x: 0,
      y: 0,
      width: 120,
      height: 100,
    })
    const group = result.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    expect(group?.kind === 'sprite' && group.blur?.sourceRect.width).toBeGreaterThan(300)
    expect(context.drawImage).toHaveBeenCalledTimes(2)
    compiler.dispose()
  })

  it('releases a cached blur source when a connected owner no longer has a filter', () => {
    const { root, ownerStyle, compiler } = fixture()
    const first = compiler.compile(root, new Map(), frame, 'transparent')
    const original = first.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    ownerStyle.filter = 'none'
    compiler.compile(root, new Map(), frame, 'transparent')
    ownerStyle.filter = 'blur(4px)'
    const next = compiler.compile(root, new Map(), frame, 'transparent')
    const updated = next.scene.items.find((item) => item.kind === 'sprite' && item.blur)
    if (original?.kind !== 'sprite' || updated?.kind !== 'sprite')
      throw new Error('Expected sprites')
    expect(updated.bitmap).not.toBe(original.bitmap)
    compiler.dispose()
  })

  it('disposes isolated compilers when their owners leave the scene', () => {
    const previous = Object.getOwnPropertyDescriptor(document, 'fonts')
    const fonts = { addEventListener: vi.fn(), removeEventListener: vi.fn() }
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true })
    try {
      const { root, owner, compiler } = fixture()
      compiler.compile(root, new Map(), frame, 'transparent')
      expect(fonts.addEventListener).toHaveBeenCalledTimes(4)
      owner.remove()
      compiler.compile(root, new Map(), frame, 'transparent')
      expect(fonts.removeEventListener).toHaveBeenCalledTimes(2)
      compiler.dispose()
      expect(fonts.removeEventListener).toHaveBeenCalledTimes(4)
    } finally {
      if (previous) Object.defineProperty(document, 'fonts', previous)
      else Reflect.deleteProperty(document, 'fonts')
    }
  })
})
