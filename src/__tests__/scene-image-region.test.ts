import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import { paintBoxShadows } from '../scene/paint-shadow'
import * as paintContent from '../scene/paint-content'
import * as pseudoModule from '../scene/paint-pseudo'
import * as paintLucideModule from '../scene/paint-lucide'
import type * as PaintBoxModule from '../scene/paint-box'
import type { SceneFrame, SceneRect } from '../scene/types'

vi.mock('../scene/paint-shadow', () => ({ paintBoxShadows: vi.fn() }))
vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof PaintBoxModule>()),
  createColorReader: () => () => [0, 0, 0, 1],
  paintBox: () => document.createElement('canvas'),
}))

const frame: SceneFrame = { scrollX: 9, scrollY: 100, width: 400, height: 800, pixelRatio: 2 }
const region: SceneRect = { x: 50, y: 300, width: 250, height: 150 }

function fixture() {
  const root = document.createElement('div')
  const image = document.createElement('img')
  image.src = '/example.png'
  Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 40 })
  root.append(image)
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
    getPropertyValue: () => '',
  }
  const makeStyle = () => {
    const style = document.createElement('div').style
    for (const [property, value] of Object.entries(defaults))
      Object.defineProperty(style, property, { value, configurable: true, writable: true })
    return style
  }
  const rootStyle = makeStyle()
  const imageStyle = makeStyle()
  const pseudoStyle = makeStyle()
  Object.defineProperty(pseudoStyle, 'content', { value: 'none' })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 2000))
  const imageRect = vi.spyOn(image, 'getBoundingClientRect')
  imageRect.mockReturnValue(new DOMRect(100, 20, 50, 50))
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return pseudoStyle
    return element === root ? rootStyle : imageStyle
  })
  const loadingImage = document.createElement('img')
  const imageConstructor = vi.fn(function Image() {
    return loadingImage
  })
  vi.stubGlobal('Image', imageConstructor)
  vi.mocked(paintBoxShadows).mockReturnValue({ status: 'none' })
  const paint = vi
    .spyOn(paintContent, 'paintImage')
    .mockReturnValue(document.createElement('canvas'))
  const compiler = createSceneCompiler(() => {})
  return {
    root,
    rootStyle,
    image,
    imageRect,
    imageStyle,
    loadingImage,
    imageConstructor,
    paint,
    compiler,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('reports the general pseudo failure and its sanitized detail', () => {
  const { root, image, compiler } = fixture()
  image.remove()
  vi.spyOn(pseudoModule, 'measurePseudoBox').mockReturnValue({
    status: 'unsupported',
    reason: 'Pseudo-element effects require native HTML rendering',
    detail: 'PSEUDO_MASK_COMPOSITE',
  })
  const result = compiler.compile(root, new Map(), frame, 'white', region)
  expect(result.issues).toContain('Pseudo-element effects require native HTML rendering')
  expect(result.issues).toContain('PSEUDO_MASK_COMPOSITE')
  compiler.dispose()
})

describe('off-region image deferral', () => {
  it('does not download a responsive image fallback while the browser is choosing a source', () => {
    const { root, image, imageRect, imageConstructor, paint, compiler } = fixture()
    image.srcset = '/mobile.png 640w, /wide.png 3840w'
    image.loading = 'lazy'
    Object.defineProperties(image, {
      complete: { configurable: true, value: false },
      naturalWidth: { configurable: true, value: 0 },
    })
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toEqual([])
    imageRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    const beforeSelection = compiler.compile(root, new Map(), frame, 'white', region)
    expect(beforeSelection.issues).toEqual([])
    expect(beforeSelection.samplingWatches).toContainEqual({ element: image, relation: 'inside' })
    expect(imageConstructor).not.toHaveBeenCalled()
    expect(paint).not.toHaveBeenCalled()
    Object.defineProperties(image, {
      currentSrc: { value: new URL('/mobile.png', document.baseURI).href },
      complete: { value: true },
      naturalWidth: { value: 195 },
      naturalHeight: { value: 109 },
    })
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toEqual([])
    expect(paint.mock.calls[0]?.[0]).toBe(image)
    compiler.dispose()
  })

  it('warms an image outside its overflow clip even when the optical apron reaches it', () => {
    const { root, rootStyle, imageRect, loadingImage, paint, compiler } = fixture()
    rootStyle.overflowX = 'hidden'
    const apron = { x: -78, y: 300, width: 546, height: 150 }
    imageRect.mockReturnValue(new DOMRect(435, 310, 173, 102))
    const clipped = compiler.compile(root, new Map(), frame, 'white', apron)
    expect(clipped.issues).toEqual([])
    expect(clipped.liveGeometry).toBe(true)
    expect(clipped.scene.items.filter((item) => item.kind === 'sprite')).toHaveLength(2)
    expect(paint).not.toHaveBeenCalled()

    imageRect.mockReturnValue(new DOMRect(401, 310, 173, 102))
    expect(compiler.compile(root, new Map(), frame, 'white', apron).issues).toContain(
      'Image is loading'
    )
    loadingImage.dispatchEvent(new Event('load'))
    imageRect.mockReturnValue(new DOMRect(375, 310, 173, 102))
    expect(compiler.compile(root, new Map(), frame, 'white', apron).issues).toEqual([])
    expect(paint).toHaveBeenCalledOnce()
    compiler.dispose()
  })

  it('does not discard image issues without proven regional and same-space clip bounds', () => {
    const { root, rootStyle, imageRect, imageStyle, compiler } = fixture()
    rootStyle.overflowX = 'clip'
    const apron = { x: -78, y: 300, width: 546, height: 150 }
    imageRect.mockReturnValue(new DOMRect(435, 310, 173, 102))
    expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain('Image is loading')
    expect(compiler.compile(root, new Map(), frame, 'white', { ...apron, width: NaN }).issues)
      .toContain('Image is loading')
    imageStyle.position = 'fixed'
    expect(compiler.compile(root, new Map(), frame, 'white', apron).issues).toContain(
      'Image is loading'
    )
    compiler.dispose()
  })

  it('keeps the box visible without painting an image until its DOM pixels are available', () => {
    const { root, image, imageRect, loadingImage, paint, compiler } = fixture()
    imageRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 0 })

    const loading = compiler.compile(root, new Map(), frame, 'white', region)
    expect(loading.issues).toEqual([])
    expect(loading.samplingWatches).toContainEqual({ element: image, relation: 'inside' })
    expect(loading.scene.items.filter((item) => item.kind === 'sprite')).toHaveLength(2)
    expect(paint).not.toHaveBeenCalled()

    // A speculative decode does not mean the native DOM image is painted.
    loadingImage.dispatchEvent(new Event('load'))
    const waitingForDom = compiler.compile(root, new Map(), frame, 'white', region)
    expect(waitingForDom.issues).toEqual([])
    expect(paint).not.toHaveBeenCalled()

    Object.defineProperties(image, {
      complete: { configurable: true, value: true },
      naturalWidth: { configurable: true, value: 40 },
    })
    const ready = compiler.compile(root, new Map(), frame, 'white', region)
    expect(ready.issues).toEqual([])
    expect(paint).toHaveBeenCalledWith(
      image,
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      expect.anything(),
      expect.anything()
    )
    compiler.dispose()
  })

  it('does not paint the previous image after its source changes to an undecoded image', () => {
    const { root, image, imageRect, paint, compiler } = fixture()
    imageRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    Object.defineProperty(image, 'complete', { configurable: true, value: true })
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toEqual([])
    expect(paint).toHaveBeenCalledOnce()

    image.src = '/replacement.png'
    Object.defineProperties(image, {
      complete: { configurable: true, value: false },
      naturalWidth: { configurable: true, value: 0 },
    })
    paint.mockClear()
    const loading = compiler.compile(root, new Map(), frame, 'white', region)
    expect(loading.issues).toEqual([])
    expect(paint).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('still waits when an incomplete DOM image has decoded dimensions', () => {
    const { root, imageRect, compiler } = fixture()
    imageRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(
      'Image is loading'
    )
    compiler.dispose()
  })

  it('reports an error from the capture request while the DOM image is still undecoded', () => {
    const { root, image, imageRect, loadingImage, compiler } = fixture()
    imageRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 0 })
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toEqual([])
    loadingImage.dispatchEvent(new Event('error'))
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(
      'Image could not be read; check its URL and CORS permission'
    )
    compiler.dispose()
  })

  it('defers bounded mask and backdrop effects on an off-region leaf until it enters', () => {
    const { root, image, imageStyle, compiler } = fixture()
    image.remove()
    const effect = document.createElement('div')
    root.append(effect)
    const effectRect = vi.spyOn(effect, 'getBoundingClientRect')
    effectRect.mockReturnValue(new DOMRect(100, 20, 50, 50))
    imageStyle.backdropFilter = 'blur(12px)'
    imageStyle.maskImage = 'linear-gradient(black, transparent)'

    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(outside.issues).toEqual([])
    expect(outside.samplingWatches).toEqual([{ element: effect, relation: 'outside' }])

    effectRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    const inside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(inside.issues).toContain('CSS filters outside LiquidGlass require native HTML rendering')
    expect(inside.issues).toContain('CSS masks and clip paths require native HTML rendering')
    compiler.dispose()
  })

  it('does not defer an off-region effect whose descendant paint is unbounded', () => {
    const { root, image, imageStyle, compiler } = fixture()
    imageStyle.backdropFilter = 'blur(12px)'
    imageStyle.maskImage = 'linear-gradient(black, transparent)'
    image.append(document.createElement('span'))

    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).not.toContain(
      'CSS filters outside LiquidGlass require native HTML rendering'
    )
    expect(result.issues).toContain('CSS masks and clip paths require native HTML rendering')
    compiler.dispose()
  })

  it('defers only an off-region backdrop effect and still validates its pseudo-elements', () => {
    const { root, image, imageStyle, compiler } = fixture()
    image.remove()
    const effect = document.createElement('div')
    const child = document.createElement('span')
    effect.append(child)
    root.append(effect)
    vi.spyOn(effect, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 20, 50, 50))
    vi.spyOn(child, 'getBoundingClientRect').mockReturnValue(new DOMRect(105, 25, 20, 20))
    imageStyle.backdropFilter = 'blur(12px)'
    vi.spyOn(pseudoModule, 'measurePseudoBox').mockImplementation((element) =>
      element === effect
        ? {
            status: 'unsupported',
            reason: 'Pseudo-element effects require native HTML rendering',
            detail: 'PSEUDO_FILTER',
          }
        : { status: 'none' }
    )

    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).not.toContain(
      'CSS filters outside LiquidGlass require native HTML rendering'
    )
    expect(result.issues).toContain('Pseudo-element effects require native HTML rendering')
    expect(result.issues).toContain('PSEUDO_FILTER')
    expect(result.samplingWatches).toContainEqual({ element: effect, relation: 'outside' })
    compiler.dispose()
  })

  it('starts loading outside the region and reports pending as soon as the image enters', () => {
    const { root, image, imageRect, loadingImage, imageConstructor, paint, compiler } = fixture()
    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(outside.issues).toEqual([])
    expect(outside.samplingWatches).toHaveLength(1)
    expect(outside.samplingWatches).toEqual([{ element: image, relation: 'outside' }])
    expect(imageConstructor).toHaveBeenCalledOnce()
    expect(paint).not.toHaveBeenCalled()

    // The next compilation reflects a scroll: getBoundingClientRect returns the
    // new viewport position, while the scene stores this image in document space.
    imageRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    const inside = compiler.compile(root, new Map(), { ...frame, scrollY: 400 }, 'white', region)
    expect(inside.issues).toContain('Image is loading')
    expect(inside.samplingWatches).toHaveLength(1)
    expect(inside.samplingWatches).toEqual([{ element: image, relation: 'inside' }])
    expect(imageConstructor).toHaveBeenCalledOnce()

    loadingImage.dispatchEvent(new Event('load'))
    const ready = compiler.compile(root, new Map(), { ...frame, scrollY: 400 }, 'white', region)
    expect(ready.issues).toEqual([])
    expect(ready.samplingWatches).toHaveLength(0)
    expect(ready.samplingWatches).toEqual([])
    expect(paint).toHaveBeenCalledOnce()
    compiler.dispose()
  })

  it('uses viewport coordinates for fixed images even when the document is scrolled', () => {
    const { root, imageRect, imageStyle, compiler } = fixture()
    imageStyle.position = 'fixed'
    imageRect.mockReturnValue(new DOMRect(100, 320, 50, 50))
    const inside = compiler.compile(root, new Map(), { ...frame, scrollY: 900 }, 'white', region)
    expect(inside.issues).toContain('Image is loading')
    expect(inside.samplingWatches).toHaveLength(1)
    imageRect.mockReturnValue(new DOMRect(100, 20, 50, 50))
    const outside = compiler.compile(root, new Map(), { ...frame, scrollY: 900 }, 'white', region)
    expect(outside.issues).toEqual([])
    expect(outside.samplingWatches).toHaveLength(1)
    compiler.dispose()
  })

  it('uses viewport bounds for a fixed image inside a transformed ancestor', () => {
    const { root, rootStyle, imageRect, imageStyle, compiler } = fixture()
    rootStyle.transform = 'matrix(2, 0, 0, 2, 0, 0)'
    imageStyle.position = 'fixed'
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        is2D = true
        a = 2
        b = 0
        c = 0
        d = 2
      }
    )
    imageRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    const inside = compiler.compile(root, new Map(), { ...frame, scrollY: 900 }, 'white', region)
    expect(inside.issues).toContain('Image is loading')
    expect(inside.samplingWatches).toHaveLength(1)
    imageRect.mockReturnValue(new DOMRect(100, 20, 50, 50))
    const outside = compiler.compile(root, new Map(), { ...frame, scrollY: 900 }, 'white', region)
    expect(outside.issues).toEqual([])
    expect(outside.samplingWatches).toHaveLength(1)
    compiler.dispose()
  })

  it('does not defer touching pixels, absent regions or invalid regions', () => {
    const { root, imageRect, compiler } = fixture()
    imageRect.mockReturnValue(new DOMRect(100, 250, 50, 50))
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(
      'Image is loading'
    )
    // Raster safety keeps a one-pixel gap at the region boundary.
    imageRect.mockReturnValue(new DOMRect(100, 249, 50, 50))
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(
      'Image is loading'
    )
    imageRect.mockReturnValue(new DOMRect(100, 20, 50, 50))
    expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain('Image is loading')
    expect(
      compiler.compile(root, new Map(), frame, 'white', { ...region, width: NaN }).issues
    ).toContain('Image is loading')
    expect(
      compiler.compile(root, new Map(), { ...frame, scrollY: Infinity }, 'white', region).issues
    ).toContain('Image is loading')
    compiler.dispose()
  })

  it('defers a failed off-region image but reports the error when it enters', () => {
    const { root, imageRect, loadingImage, compiler } = fixture()
    compiler.compile(root, new Map(), frame, 'white', region)
    loadingImage.dispatchEvent(new Event('error'))
    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(outside.issues).toEqual([])
    expect(outside.samplingWatches).toHaveLength(1)
    imageRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    const inside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(inside.issues).toContain('Image could not be read; check its URL and CORS permission')
    expect(inside.samplingWatches).toHaveLength(1)
    imageRect.mockReturnValue(new DOMRect(100, 20, 50, 50))
    const movedOut = compiler.compile(root, new Map(), frame, 'white', region)
    expect(movedOut.issues).toEqual([])
    expect(movedOut.samplingWatches).toHaveLength(1)
    compiler.dispose()
  })

  it('defers a tainted DOM image retry only while it is outside the region', () => {
    const { root, image, imageRect, loadingImage, paint, compiler } = fixture()
    Object.defineProperties(image, {
      complete: { configurable: true, value: true },
      naturalWidth: { configurable: true, value: 40 },
    })
    paint.mockImplementation((source, _width, _height, _ratio, _style, issues) => {
      if (source === image) issues.add('Cross-origin image requires CORS permission')
      return document.createElement('canvas')
    })
    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(outside.issues).toEqual([])
    expect(outside.samplingWatches).toHaveLength(1)

    imageRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    const inside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(inside.issues).toContain('Image is loading')
    expect(inside.samplingWatches).toHaveLength(1)
    loadingImage.dispatchEvent(new Event('error'))
    const error = compiler.compile(root, new Map(), frame, 'white', region)
    expect(error.issues).toContain('Image could not be read; check its URL and CORS permission')
    compiler.dispose()
  })

  it('still paints image box and shadow and retains unsupported CSS errors outside the region', () => {
    const { root, imageStyle, compiler } = fixture()
    imageStyle.filter = 'blur(2px)'
    imageStyle.boxShadow = 'rgb(0, 0, 0) 0px 3px 8px'
    const shadow = {
      bitmap: document.createElement('canvas'),
      offsetX: -10,
      offsetY: -5,
      width: 70,
      height: 60,
    }
    vi.mocked(paintBoxShadows).mockReturnValue({ status: 'ready', outer: shadow })
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).toContain('CSS filters outside LiquidGlass require native HTML rendering')
    expect(result.samplingWatches).toHaveLength(1)
    expect(
      result.scene.items.some((item) => item.kind === 'sprite' && item.bitmap === shadow.bitmap)
    ).toBe(true)
    // Root and the image's own background box are still rendered.
    expect(result.scene.items.filter((item) => item.kind === 'sprite')).toHaveLength(3)
    compiler.dispose()
  })
})

describe('off-region SVG asset deferral', () => {
  function svgFixture() {
    const result = fixture()
    result.image.remove()
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 50 50')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', 'M0 0 L50 50')
    svg.append(path)
    result.root.append(svg)
    const svgRect = vi.spyOn(svg, 'getBoundingClientRect')
    svgRect.mockReturnValue(new DOMRect(100, 20, 50, 50))
    result.imageStyle.overflowX = 'hidden'
    result.imageStyle.overflowY = 'hidden'
    vi.spyOn(paintContent, 'canStretchSvg').mockReturnValue(false)
    const serialize = vi.spyOn(paintContent, 'serializeSvg')
    return { ...result, svg, svgRect, serialize }
  }

  it('primes an inline icon during a nearby opacity delay and validates it again on entry', () => {
    const { root, rootStyle, svg, svgRect, loadingImage, imageConstructor, paint, compiler } =
      svgFixture()
    rootStyle.opacity = '0'
    svgRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toEqual([])
    expect(imageConstructor).toHaveBeenCalledOnce()
    expect(paint).not.toHaveBeenCalled()
    Object.defineProperties(loadingImage, {
      naturalWidth: { value: 50 },
      naturalHeight: { value: 50 },
    })
    loadingImage.dispatchEvent(new Event('load'))
    rootStyle.opacity = '1'
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toEqual([])
    expect(paint).toHaveBeenCalledOnce()
    svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'animate'))
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(
      'SVG SMIL animation requires native HTML rendering'
    )
    compiler.dispose()
  })

  it('uses the synchronous icon without hiding SVG validation issues', () => {
    const { root, svg, imageConstructor, compiler } = svgFixture()
    const bitmap = document.createElement('canvas')
    const fastPath = vi.spyOn(paintLucideModule, 'paintLucide').mockReturnValue({
      status: 'ready',
      bitmap,
    })
    svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'animate'))
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(fastPath).toHaveBeenCalledOnce()
    expect(imageConstructor).not.toHaveBeenCalled()
    expect(result.scene.items).toContainEqual(expect.objectContaining({ kind: 'sprite', bitmap }))
    expect(result.issues).toContain('SVG SMIL animation requires native HTML rendering')
    compiler.dispose()
  })

  it('does not prime unsupported icons or issue diagnostics for invisible content', () => {
    const { root, rootStyle, svg, imageConstructor, compiler } = svgFixture()
    rootStyle.opacity = '0'
    svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject'))
    const hidden = compiler.compile(root, new Map(), frame, 'white', region)
    expect(hidden.issues).toEqual([])
    expect(imageConstructor).not.toHaveBeenCalled()
    rootStyle.opacity = '1'
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(
      'SVG foreignObject and embedded image sources require native HTML rendering'
    )
    compiler.dispose()
  })

  it('still serializes and starts loading a clipped SVG outside the region, then reports loading on entry', () => {
    const { root, svgRect, imageConstructor, loadingImage, serialize, paint, compiler } =
      svgFixture()
    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(serialize).toHaveBeenCalledOnce()
    expect(imageConstructor).toHaveBeenCalledOnce()
    expect(outside.issues).toEqual([])
    expect(outside.samplingWatches).toHaveLength(1)
    expect(paint).not.toHaveBeenCalled()

    svgRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    const inside = compiler.compile(root, new Map(), { ...frame, scrollY: 400 }, 'white', region)
    expect(inside.issues).toContain('SVG is loading')
    expect(inside.samplingWatches).toHaveLength(1)
    loadingImage.dispatchEvent(new Event('load'))
    const ready = compiler.compile(root, new Map(), { ...frame, scrollY: 400 }, 'white', region)
    expect(ready.issues).toEqual([])
    expect(ready.samplingWatches).toHaveLength(0)
    expect(paint).toHaveBeenCalledOnce()
    compiler.dispose()
  })

  it('keeps clipped SVGs that touch the region and always waits when no valid region is supplied', () => {
    const { root, svgRect, compiler } = svgFixture()
    svgRect.mockReturnValue(new DOMRect(100, 250, 50, 50))
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(
      'SVG is loading'
    )
    svgRect.mockReturnValue(new DOMRect(100, 249, 50, 50))
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toContain(
      'SVG is loading'
    )
    svgRect.mockReturnValue(new DOMRect(100, 20, 50, 50))
    const standard = compiler.compile(root, new Map(), frame, 'white')
    expect(standard.issues).toContain('SVG is loading')
    expect(standard.samplingWatches).toHaveLength(0)
    expect(standard.samplingWatches).toEqual([])
    expect(
      compiler.compile(root, new Map(), frame, 'white', { ...region, width: NaN }).issues
    ).toContain('SVG is loading')
    compiler.dispose()
  })

  it('does not defer SVGs with visible or ambiguous overflow on either axis', () => {
    const { root, imageStyle, compiler } = svgFixture()
    for (const [x, y] of [
      ['visible', 'hidden'],
      ['hidden', 'visible'],
      ['', 'hidden'],
      ['clip', 'auto'],
    ] as const) {
      imageStyle.overflowX = x
      imageStyle.overflowY = y
      const result = compiler.compile(root, new Map(), frame, 'white', region)
      expect(result.issues).toContain('SVG is loading')
      expect(result.samplingWatches).toEqual([])
    }
    compiler.dispose()
  })

  it('does not defer SVG rasters with effects whose extent is not proven', () => {
    const { root, imageStyle, compiler } = svgFixture()
    imageStyle.filter = 'blur(20px)'
    let result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).toContain('CSS filters outside LiquidGlass require native HTML rendering')
    expect(result.issues).toContain('SVG is loading')

    imageStyle.filter = 'none'
    Object.defineProperty(imageStyle, 'outlineStyle', {
      value: 'solid',
      writable: true,
      configurable: true,
    })
    result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).toContain('SVG is loading')

    imageStyle.outlineStyle = 'none'
    imageStyle.boxShadow = 'red 0px 0px 20px'
    vi.mocked(paintBoxShadows).mockReturnValue({ status: 'unsupported', reason: 'unknown shadow' })
    result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).toContain('CSS box shadow: unknown shadow')
    expect(result.issues).toContain('SVG is loading')
    compiler.dispose()
  })

  it('never hides unsupported SVG features while the raster is deferred', () => {
    const { root, svg, serialize, compiler } = svgFixture()
    for (const tag of ['animate', 'foreignObject', 'image']) {
      svg.append(document.createElementNS('http://www.w3.org/2000/svg', tag))
    }
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
    use.setAttribute('href', 'https://untrusted.example/remote.svg#icon')
    svg.append(use)
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(serialize).toHaveBeenCalledOnce()
    expect(result.issues).toContain('SVG SMIL animation requires native HTML rendering')
    expect(result.issues).toContain(
      'SVG foreignObject and embedded image sources require native HTML rendering'
    )
    expect(result.issues).toContain('External SVG use references require native HTML rendering')
    expect(result.issues).not.toContain('SVG is loading')
    expect(result.samplingWatches).toHaveLength(1)
    compiler.dispose()
  })

  it('converts fixed SVG bounds correctly and reports decode errors when the region is entered', () => {
    const { root, imageStyle, svgRect, loadingImage, compiler } = svgFixture()
    imageStyle.position = 'fixed'
    imageStyle.overflowX = 'clip'
    imageStyle.overflowY = 'hidden'
    const outside = compiler.compile(root, new Map(), { ...frame, scrollY: 900 }, 'white', region)
    expect(outside.issues).toEqual([])
    expect(outside.samplingWatches).toHaveLength(1)
    loadingImage.dispatchEvent(new Event('error'))
    expect(compiler.compile(root, new Map(), frame, 'white', region).issues).toEqual([])
    svgRect.mockReturnValue(new DOMRect(100, 310, 50, 50))
    const inside = compiler.compile(root, new Map(), { ...frame, scrollY: 900 }, 'white', region)
    expect(inside.issues).toContain('SVG could not be rendered')
    expect(inside.samplingWatches).toHaveLength(1)
    compiler.dispose()
  })
})
