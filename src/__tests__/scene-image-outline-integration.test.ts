import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import * as imageOutline from '../scene/image-outline'
import * as paintContent from '../scene/paint-content'
import type * as PaintBox from '../scene/paint-box'
import type { SceneFrame } from '../scene/types'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof PaintBox>()),
  createColorReader: () => () => [0, 0, 0, 1],
  paintBox: () => document.createElement('canvas'),
}))

const frame: SceneFrame = { scrollX: 0, scrollY: 0, width: 400, height: 300, pixelRatio: 1 }

function fixture() {
  const root = document.createElement('div')
  const image = document.createElement('img')
  image.src = '/example.png'
  Object.defineProperties(image, {
    naturalWidth: { configurable: true, value: 180 },
    complete: { configurable: true, value: true },
  })
  root.append(image)
  document.body.append(root)
  const defaults = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    transform: 'none',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    textShadow: 'none',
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
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomRightRadius: '0px',
    borderBottomLeftRadius: '0px',
    outlineStyle: 'none',
    getPropertyValue: () => '',
  }
  const makeStyle = () => {
    const style = document.createElement('div').style
    for (const [key, value] of Object.entries(defaults))
      Object.defineProperty(style, key, { value, writable: true, configurable: true })
    return style
  }
  const rootStyle = makeStyle()
  const imageStyle = makeStyle()
  for (const [key, value] of Object.entries({
    outlineStyle: 'solid',
    outlineWidth: '8px',
    outlineOffset: '-4px',
    outlineColor: 'rgb(45, 95, 63)',
    borderTopLeftRadius: '13px',
    borderTopRightRadius: '13px',
    borderBottomRightRadius: '13px',
    borderBottomLeftRadius: '13px',
  }))
    Object.defineProperty(imageStyle, key, { value, writable: true, configurable: true })
  const pseudo = makeStyle()
  Object.defineProperty(pseudo, 'content', { value: 'none' })
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudoName) =>
    pseudoName ? pseudo : element === root ? rootStyle : imageStyle
  )
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 300))
  vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 180, 100))
  const imageBitmap = document.createElement('canvas')
  vi.spyOn(paintContent, 'paintImage').mockReturnValue(imageBitmap)
  const outlines: HTMLCanvasElement[] = []
  const paintOutline = vi.spyOn(imageOutline, 'paintImageOutline').mockImplementation(() => {
    const bitmap = document.createElement('canvas')
    outlines.push(bitmap)
    return bitmap
  })
  const compiler = createSceneCompiler(() => {})
  return { root, image, imageStyle, imageBitmap, outlines, paintOutline, compiler }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('image outline scene compilation', () => {
  it('emits the outlined image and the outline as ordered, separately positioned sprites', () => {
    const { root, imageBitmap, outlines, compiler } = fixture()
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toEqual([])
    expect(result.liveGeometry).toBe(false)
    const items = result.scene.items
    const imageIndex = items.findIndex(
      (item) => item.kind === 'sprite' && item.bitmap === imageBitmap
    )
    const outlineIndex = items.findIndex(
      (item) => item.kind === 'sprite' && item.bitmap === outlines[0]
    )
    expect(imageIndex).toBeGreaterThanOrEqual(0)
    expect(outlineIndex).toBeGreaterThan(imageIndex)
    expect(items[outlineIndex]?.rect).toEqual({ x: 95, y: 95, width: 190, height: 110 })
    compiler.dispose()
  })

  it('reuses the bitmap until its outline style changes', () => {
    const { root, imageStyle, outlines, paintOutline, compiler } = fixture()
    compiler.compile(root, new Map(), frame, 'white')
    compiler.compile(root, new Map(), frame, 'white')
    expect(paintOutline).toHaveBeenCalledTimes(1)
    imageStyle.outlineColor = 'rgb(80, 50, 20)'
    const changed = compiler.compile(root, new Map(), frame, 'white')
    expect(paintOutline).toHaveBeenCalledTimes(2)
    expect(
      changed.scene.items.some((item) => item.kind === 'sprite' && item.bitmap === outlines[1])
    ).toBe(true)
    compiler.dispose()
  })

  it('keeps a visible image border before the image and its outline', () => {
    const { root, imageStyle, imageBitmap, outlines, compiler } = fixture()
    for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
      imageStyle[`border${side}Width`] = '4px'
      imageStyle[`border${side}Style`] = 'solid'
      imageStyle[`border${side}Color`] = 'rgb(45, 95, 63)'
    }
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toEqual([])
    const imageIndex = result.scene.items.findIndex(
      (item) => item.kind === 'sprite' && item.bitmap === imageBitmap
    )
    const outlineIndex = result.scene.items.findIndex(
      (item) => item.kind === 'sprite' && item.bitmap === outlines[0]
    )
    expect(imageIndex).toBeGreaterThan(0)
    expect(result.scene.items[imageIndex - 1]).toMatchObject({
      kind: 'sprite',
      rect: { x: 100, y: 100, width: 180, height: 100 },
    })
    expect(outlineIndex).toBe(imageIndex + 1)
    compiler.dispose()
  })

  it('preserves the native fallback for unsupported outlines', () => {
    const { root, imageStyle, paintOutline, compiler } = fixture()
    imageStyle.outlineStyle = 'dashed'
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toContain('Image outline requires native HTML rendering')
    expect(paintOutline).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('includes the outline halo when the image border box is outside the sampling region', () => {
    const { root, outlines, compiler } = fixture()
    const result = compiler.compile(root, new Map(), frame, 'white', {
      x: 282,
      y: 120,
      width: 5,
      height: 20,
    })
    expect(result.issues).toEqual([])
    expect(
      result.scene.items.some((item) => item.kind === 'sprite' && item.bitmap === outlines[0])
    ).toBe(true)
    compiler.dispose()
  })
})
