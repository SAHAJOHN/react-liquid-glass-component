import { afterEach, describe, expect, it, vi } from 'vitest'
import { proveNativeControlPaintBounds } from '../scene/native-control-bounds'
import { samplingRelationToRegions } from '../scene/sampling-boundary'

function fixture(kind: 'checkbox' | 'select' = 'checkbox') {
  const root = document.createElement('main')
  const wrapper = document.createElement('div')
  const control = document.createElement(kind === 'select' ? 'select' : 'input')
  if (control instanceof HTMLInputElement) control.type = 'checkbox'
  else control.disabled = true
  wrapper.append(control)
  root.append(wrapper)
  document.body.append(root)

  const makeStyle = () => {
    const style = document.createElement('div').style
    const defaults: Record<string, string> = {
      display: 'inline-block',
      visibility: 'visible',
      position: 'static',
      transform: 'none',
      transformStyle: 'flat',
      translate: 'none',
      rotate: 'none',
      scale: 'none',
      perspective: 'none',
      filter: 'none',
      backdropFilter: 'none',
      mixBlendMode: 'normal',
      contentVisibility: 'visible',
      contain: 'paint',
      clipPath: 'none',
      maskImage: 'none',
      borderImageSource: 'none',
      textShadow: 'none',
      boxShadow: 'none',
      outlineStyle: 'none',
      outlineWidth: '0px',
      outlineOffset: '0px',
      backgroundAttachment: 'scroll',
      color: 'rgb(0, 0, 0)',
    }
    for (const [key, value] of Object.entries(defaults))
      Object.defineProperty(style, key, { value, writable: true, configurable: true })
    const extra: Record<string, string> = {}
    vi.spyOn(style, 'getPropertyValue').mockImplementation((name) => extra[name] ?? '')
    return { value: style, extra }
  }
  const rootStyle = makeStyle()
  const wrapperStyle = makeStyle()
  const controlStyle = makeStyle()
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle.value],
    [wrapper, wrapperStyle.value],
    [control, controlStyle.value],
  ])
  const readStyle = (element: Element, pseudo?: string | null) => {
    if (pseudo) throw new Error('native pseudo contents must not be read')
    const result = styles.get(element)
    if (!result) throw new Error('missing style')
    return result
  }
  const bounds = vi
    .spyOn(control, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(10, 200, 100, 40))
  const prove = () =>
    proveNativeControlPaintBounds({
      element: control,
      root,
      readStyle,
      readRect: (element) => element.getBoundingClientRect(),
    })
  return { root, wrapper, control, rootStyle, wrapperStyle, controlStyle, bounds, prove }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('native control paint bounds', () => {
  it.each(['checkbox', 'select'] as const)(
    'proves an atomic contained %s without reading its value or generated content',
    (kind) => {
      const { control, prove } = fixture(kind)
      vi.spyOn(control, 'value', 'get').mockImplementation(() => {
        throw new Error('native value must not be read')
      })
      const result = prove()
      expect(result?.space).toBe('viewport')
      expect(result?.rect).toEqual({ x: 7, y: 197, width: 106, height: 46 })
      expect(result?.watch).toBe(control)
    }
  )

  it('keeps focused controls on the native path', () => {
    const { control, prove } = fixture()
    control.focus()
    expect(document.activeElement).toBe(control)
    expect(prove()).toBeNull()
  })

  it('includes explicit outline and unblurred box-shadow outsets', () => {
    const { controlStyle, prove } = fixture()
    controlStyle.value.outlineStyle = 'solid'
    controlStyle.value.outlineWidth = '4px'
    controlStyle.value.outlineOffset = '3px'
    controlStyle.value.boxShadow = 'rgb(0, 0, 0) 8px 10px 0px 5px'
    expect(prove()?.rect).toEqual({ x: 1, y: 191, width: 124, height: 66 })
  })

  it('compares expanded paint bounds against every valid sampling region', () => {
    const { controlStyle, prove } = fixture()
    controlStyle.value.outlineStyle = 'solid'
    controlStyle.value.outlineWidth = '4px'
    controlStyle.value.outlineOffset = '3px'
    const proof = prove()
    expect(proof).not.toBeNull()
    if (!proof) throw new Error('Expected provable control')
    expect(samplingRelationToRegions(proof.rect, [{ x: 0, y: 0, width: 200, height: 180 }])).toBe(
      'outside'
    )
    expect(samplingRelationToRegions(proof.rect, [{ x: 0, y: 0, width: 200, height: 200 }])).toBe(
      'inside'
    )
    expect(samplingRelationToRegions(proof.rect, [])).toBe('invalid')
  })

  it.each([
    [
      'uncontained content',
      (f: ReturnType<typeof fixture>) => (f.controlStyle.value.contain = 'none'),
    ],
    [
      'nonzero clip margin',
      (f: ReturnType<typeof fixture>) => (f.controlStyle.extra['overflow-clip-margin'] = '2px'),
    ],
    [
      'unresolved outline',
      (f: ReturnType<typeof fixture>) => {
        f.controlStyle.value.outlineStyle = 'solid'
        f.controlStyle.value.outlineWidth = 'calc(3px + 1px)'
      },
    ],
    [
      'native auto outline',
      (f: ReturnType<typeof fixture>) => (f.controlStyle.value.outlineStyle = 'auto'),
    ],
    [
      'blurred box shadow',
      (f: ReturnType<typeof fixture>) =>
        (f.controlStyle.value.boxShadow = 'rgb(0, 0, 0) 0px 0px 4px 0px'),
    ],
    [
      'text shadow',
      (f: ReturnType<typeof fixture>) =>
        (f.controlStyle.value.textShadow = 'rgb(0, 0, 0) 0px 0px 1px'),
    ],
    [
      'control mask',
      (f: ReturnType<typeof fixture>) =>
        (f.controlStyle.value.maskImage = 'linear-gradient(black, transparent)'),
    ],
    [
      'ancestor filter',
      (f: ReturnType<typeof fixture>) => (f.wrapperStyle.value.filter = 'blur(1px)'),
    ],
    [
      'ancestor rotation',
      (f: ReturnType<typeof fixture>) => (f.wrapperStyle.value.rotate = '20deg'),
    ],
    ['ancestor zoom', (f: ReturnType<typeof fixture>) => (f.wrapperStyle.extra.zoom = '2')],
    [
      'auto content visibility',
      (f: ReturnType<typeof fixture>) => (f.wrapperStyle.value.contentVisibility = 'auto'),
    ],
    [
      'protected control',
      (f: ReturnType<typeof fixture>) => f.wrapper.setAttribute('data-liquid-glass-ignore', ''),
    ],
    [
      'ancestor top layer',
      (f: ReturnType<typeof fixture>) => f.wrapper.setAttribute('popover', ''),
    ],
    [
      'nonfinite geometry',
      (f: ReturnType<typeof fixture>) =>
        f.bounds.mockReturnValue(new DOMRect(Number.NaN, 0, 10, 10)),
    ],
  ])('fails closed for %s', (_name, mutate) => {
    const value = fixture()
    mutate(value)
    expect(value.prove()).toBeNull()
  })

  it('rejects list boxes and enabled selects without a supported open-state selector', () => {
    const { control, prove } = fixture('select')
    if (!(control instanceof HTMLSelectElement)) throw new Error('Expected select')
    control.multiple = true
    expect(prove()).toBeNull()
    control.multiple = false
    control.disabled = false
    vi.stubGlobal('CSS', { supports: () => false })
    expect(prove()).toBeNull()
  })
})
