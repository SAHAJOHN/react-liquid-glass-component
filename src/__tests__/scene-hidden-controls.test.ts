import { afterEach, describe, expect, it, vi } from 'vitest'
import { proveHiddenNativeControl } from '../scene/hidden-controls'

type Tag = 'input' | 'textarea' | 'select' | 'button'

function fixture(tag: Tag = 'input') {
  const root = document.createElement('main')
  const wrapper = document.createElement('div')
  const control = document.createElement(tag)
  control.disabled = true
  control.style.opacity = '0'
  const option = document.createElement('option')
  if (control instanceof HTMLSelectElement) control.append(option)
  wrapper.append(control)
  root.append(wrapper)
  document.body.append(root)
  const readStyle = vi.fn((element: Element, pseudo?: string | null) => {
    if (element !== control || pseudo) throw new Error('Only the control style may be inspected')
    return control.style
  })
  const prove = () => proveHiddenNativeControl({ element: control, root, readStyle })
  return { root, wrapper, control, option, readStyle, prove }
}

function denyRead(element: Element, name: string) {
  Object.defineProperty(element, name, {
    configurable: true,
    get() {
      throw new Error(`${name} must not be read`)
    },
  })
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('hidden native control proof', () => {
  it.each(['input', 'textarea', 'select', 'button'] as const)(
    'proves a disabled invisible %s without reading its value or content',
    (tag) => {
      const { control, option, readStyle, prove } = fixture(tag)
      for (const property of ['value', 'placeholder', 'textContent', 'innerText'])
        denyRead(control, property)
      if (tag === 'select') {
        for (const property of ['value', 'text', 'textContent', 'selected'])
          denyRead(option, property)
        denyRead(control, 'selectedIndex')
      }
      const proof = prove()
      expect(proof?.root).toBe(control)
      if (tag === 'select') expect(proof?.root.contains(option)).toBe(true)
      expect(readStyle).toHaveBeenCalledOnce()
      expect(readStyle).toHaveBeenCalledWith(control)
    }
  )

  it('also accepts disabled controls with computed display none', () => {
    const { control, prove } = fixture()
    control.style.opacity = ''
    control.style.display = 'none'
    expect(prove()?.root).toBe(control)
  })

  it('rechecks disabled and opacity state on every capture', () => {
    const { control, prove } = fixture()
    expect(prove()?.root).toBe(control)
    control.disabled = false
    expect(prove()).toBeNull()
    control.disabled = true
    control.style.opacity = '0.0001'
    expect(prove()).toBeNull()
    control.style.opacity = '0'
    expect(prove()?.root).toBe(control)
  })

  it('recognizes a disabled ancestor fieldset without reading the value', () => {
    const { root, wrapper, control, prove } = fixture()
    const fieldset = document.createElement('fieldset')
    fieldset.disabled = true
    root.append(fieldset)
    fieldset.append(wrapper)
    control.disabled = false
    denyRead(control, 'value')
    expect(control.matches(':disabled')).toBe(true)
    expect(prove()?.root).toBe(control)
  })

  it('does not omit focused controls even when disabled and invisible', () => {
    const { control, prove } = fixture()
    vi.spyOn(document, 'activeElement', 'get').mockReturnValue(control)
    expect(prove()).toBeNull()
  })

  it('omits hovered controls only when no inherited title can show a native tooltip', () => {
    const { wrapper, control, prove } = fixture()
    const matches = control.matches.bind(control)
    vi.spyOn(control, 'matches').mockImplementation((selector) =>
      selector === ':hover' ? true : matches(selector)
    )
    expect(prove()?.root).toBe(control)
    wrapper.title = 'Native tooltip'
    expect(prove()).toBeNull()
  })

  it.each([
    'data-liquid-glass-ignore',
    'data-liquid-glass-foreground',
    'contenteditable',
    'popover',
  ])('rejects protected ancestry marked %s', (attribute) => {
    const { wrapper, prove } = fixture()
    wrapper.setAttribute(attribute, '')
    expect(prove()).toBeNull()
  })

  it('does not inspect protected descendants or option values', () => {
    const { control, option, readStyle, prove } = fixture('select')
    option.setAttribute('data-liquid-glass-ignore', '')
    denyRead(option, 'value')
    denyRead(option, 'textContent')
    denyRead(option, 'selected')
    expect(prove()).toBeNull()
    expect(readStyle).not.toHaveBeenCalled()
    expect(control.contains(option)).toBe(true)
  })

  it('rejects custom, nested native, and shadow descendants', () => {
    const { control, prove } = fixture('button')
    const custom = document.createElement('my-widget')
    control.append(custom)
    expect(prove()).toBeNull()
    custom.remove()
    const nested = document.createElement('input')
    control.append(nested)
    expect(prove()).toBeNull()
    nested.remove()
    const span = document.createElement('span')
    span.attachShadow({ mode: 'open' })
    control.append(span)
    expect(prove()).toBeNull()
  })

  it('rejects detached roots and style read failures', () => {
    const { root, control, readStyle, prove } = fixture()
    readStyle.mockImplementation(() => {
      throw new Error('style unavailable')
    })
    expect(prove()).toBeNull()
    root.remove()
    expect(proveHiddenNativeControl({ element: control, root, readStyle })).toBeNull()
  })
})
