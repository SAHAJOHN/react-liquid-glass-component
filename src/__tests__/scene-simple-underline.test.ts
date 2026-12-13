import { afterEach, describe, expect, it, vi } from 'vitest'
import { inspectSimpleUnderline, paintText } from '../scene/paint-content'

function fixture() {
  const root = document.createElement('div')
  const parent = document.createElement('a')
  const node = document.createTextNode('นโยบาย gap')
  parent.append(node)
  root.append(parent)
  document.body.append(root)
  const style = document.createElement('span').style
  style.color = 'rgb(0, 100, 56)'
  style.setProperty('text-decoration-line', 'underline')
  style.setProperty('text-decoration-style', 'solid')
  style.setProperty('text-decoration-skip-ink', 'none')
  style.setProperty('text-underline-position', 'auto')
  style.setProperty('text-underline-offset', '3px')
  style.setProperty('text-decoration-thickness', '2px')
  style.setProperty('text-decoration-color', 'rgb(0, 100, 56)')
  const rootStyle = document.createElement('div').style
  rootStyle.setProperty('text-decoration-line', 'none')
  vi.spyOn(document, 'createRange').mockImplementation(
    () =>
      ({
        selectNodeContents: vi.fn(),
        getClientRects: () => [new DOMRect(10, 20, 40, 20)],
      }) as unknown as Range
  )
  const readStyle = (element: Element) => (element === parent ? style : rootStyle)
  return { root, parent, node, style, rootStyle, readStyle }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('simple underline proof', () => {
  it('accepts a single text node with explicit solid underline parameters', () => {
    const { node, parent, root, readStyle } = fixture()
    expect(inspectSimpleUnderline(node, parent, root, readStyle)).toEqual({
      offset: 3,
      thickness: 2,
      color: 'rgb(0, 100, 56)',
    })
  })

  it.each([
    ['text-decoration-skip-ink', 'auto'],
    ['text-decoration-thickness', 'auto'],
    ['text-underline-offset', 'auto'],
    ['text-underline-position', 'from-font'],
    ['text-decoration-style', 'dashed'],
    ['text-decoration-color', 'rgb(10, 0, 0)'],
    ['text-decoration-line', 'underline line-through'],
    ['text-decoration-thickness', '0px'],
    ['text-decoration-thickness', '0.5px'],
    ['text-underline-offset', '1.5px'],
  ])('rejects unsupported %s=%s', (property, value) => {
    const { node, parent, root, style, readStyle } = fixture()
    style.setProperty(property, value)
    expect(inspectSimpleUnderline(node, parent, root, readStyle)).toBeNull()
  })

  it('rejects translucent text until decoration alpha composition is proven', () => {
    const { node, parent, root, style, readStyle } = fixture()
    style.color = 'rgba(0, 100, 56, 0.5)'
    style.setProperty('text-decoration-color', 'rgba(0, 100, 56, 0.5)')
    expect(inspectSimpleUnderline(node, parent, root, readStyle)).toBeNull()
  })

  it('rejects multiline text so WebKit line wrapping is not approximated', () => {
    const { node, parent, root, readStyle } = fixture()
    vi.mocked(document.createRange).mockReturnValue({
      selectNodeContents: vi.fn(),
      getClientRects: () => [new DOMRect(10, 20, 40, 20), new DOMRect(10, 40, 20, 20)],
    } as unknown as Range)
    expect(inspectSimpleUnderline(node, parent, root, readStyle)).toBeNull()
  })

  it('rejects multiple text nodes, descendants, and inherited decoration', () => {
    const { node, parent, root, rootStyle, readStyle } = fixture()
    parent.append(document.createTextNode('extra'))
    expect(inspectSimpleUnderline(node, parent, root, readStyle)).toBeNull()
    parent.lastChild?.remove()
    parent.append(document.createElement('span'))
    expect(inspectSimpleUnderline(node, parent, root, readStyle)).toBeNull()
    parent.lastChild?.remove()
    Object.defineProperty(rootStyle, 'textDecorationLine', { value: 'underline' })
    expect(inspectSimpleUnderline(node, parent, root, readStyle)).toBeNull()
  })
})

describe('verified underline paint', () => {
  function canvasFixture() {
    const { node, parent, root, style, readStyle } = fixture()
    const underline = inspectSimpleUnderline(node, parent, root, readStyle)
    if (!underline) throw new Error('Expected supported underline')
    Object.assign(style, {
      fontStyle: 'normal',
      fontWeight: '400',
      fontSize: '16px',
      fontFamily: 'sans-serif',
      letterSpacing: '0px',
      textTransform: 'none',
      textDecorationLine: 'underline',
    })
    const bounds = new DOMRect(10, 20, 40, 20)
    vi.mocked(document.createRange).mockImplementation(
      () =>
        ({
          setStart: vi.fn(),
          setEnd: vi.fn(),
          getBoundingClientRect: () => bounds,
        }) as unknown as Range
    )
    const context = {
      font: '',
      fillStyle: '',
      textBaseline: '',
      letterSpacing: '',
      scale: vi.fn(),
      translate: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({
        width: 40,
        fontBoundingBoxAscent: 12,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: 40,
        actualBoundingBoxAscent: 10,
        actualBoundingBoxDescent: 3,
      })),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    return { node, style, bounds, underline, context }
  }

  it('draws the explicit line behind text at the requested offset and thickness', () => {
    const { node, style, bounds, underline, context } = canvasFixture()
    paintText(node, bounds, style, 1, 1, 1, {
      insets: { left: 16, top: 16, right: 16, bottom: 16 },
      verifyBounds: true,
      underline,
    })
    expect(context.fillRect).toHaveBeenCalledWith(0, 15, 40, 2)
    expect(context.fillRect.mock.invocationCallOrder[0]).toBeLessThan(
      context.fillText.mock.invocationCallOrder[0]!
    )
  })

  it('fails closed if the underline would be clipped', () => {
    const { node, style, bounds, underline } = canvasFixture()
    expect(() =>
      paintText(node, bounds, style, 1, 1, 1, {
        insets: { left: 2, top: 2, right: 2, bottom: 2 },
        verifyBounds: true,
        underline: { ...underline, offset: 100 },
      })
    ).toThrow('Text effect exceeds the bitmap bounds')
  })
})
