import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import { samplingBoundaryChanged } from '../scene/sampling-boundary'
import type * as PaintBoxModule from '../scene/paint-box'
import type { SceneFrame, SceneRect } from '../scene/types'

vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof PaintBoxModule>()),
  createColorReader: () => () => [0, 0, 0, 0],
  paintBox: () => document.createElement('canvas'),
}))

const frame: SceneFrame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
const region: SceneRect = { x: 50, y: 20, width: 250, height: 100 }
const pseudoError = 'Pseudo-element effects require native HTML rendering'

function fixture() {
  const root = document.createElement('main')
  const road = document.createElement('div')
  root.append(road)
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
    perspective: 'none',
    zoom: 'normal',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    textShadow: 'none',
    outlineStyle: 'none',
    borderImageSource: 'none',
    backgroundBlendMode: 'normal',
    listStyleType: 'none',
    clipPath: 'none',
    maskImage: 'none',
    maskClip: 'border-box',
    maskOrigin: 'border-box',
    maskRepeat: 'repeat',
    maskSize: 'auto',
    mixBlendMode: 'normal',
    backgroundClip: 'border-box',
    backgroundOrigin: 'border-box',
    backgroundAttachment: 'scroll',
    backgroundColor: 'transparent',
    backgroundImage: 'none',
    backgroundSize: 'auto',
    backgroundPosition: '0% 0%',
    backgroundRepeat: 'repeat',
    writingMode: 'horizontal-tb',
    zIndex: 'auto',
    isolation: 'auto',
    contain: 'none',
    contentVisibility: 'visible',
    willChange: 'auto',
    overflowX: 'visible',
    overflowY: 'visible',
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
    paddingTop: '0px',
    paddingRight: '0px',
    paddingBottom: '0px',
    paddingLeft: '0px',
    marginTop: '0px',
    marginRight: '0px',
    marginBottom: '0px',
    marginLeft: '0px',
  }
  const makeStyle = (overrides: Record<string, string> = {}) => {
    const style = document.createElement('div').style
    for (const [name, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(style, name, { value, writable: true, configurable: true })
    return style
  }
  const rootStyle = makeStyle()
  const roadStyle = makeStyle({ position: 'relative' })
  const absentPseudo = makeStyle({ content: 'none' })
  const pseudoStyle = makeStyle({
    content: '""',
    position: 'absolute',
    width: '240px',
    height: '70px',
    boxSizing: 'border-box',
    left: '-20px',
    right: 'auto',
    top: '-10px',
    bottom: 'auto',
    mixBlendMode: 'multiply',
    backgroundColor: 'rgb(45, 95, 63)',
    backgroundImage:
      'linear-gradient(90deg, transparent 0%, rgb(219, 255, 207) 35%, transparent 100%)',
    backgroundSize: '44% 100%',
    backgroundRepeat: 'no-repeat',
    maskImage: 'url("/road.svg")',
    maskClip: 'border-box',
    maskOrigin: 'border-box',
    maskRepeat: 'no-repeat',
    maskSize: '100% 100%',
  })
  const originalProperty = pseudoStyle.getPropertyValue.bind(pseudoStyle)
  const pseudoProperties: Record<string, string> = {
    '-webkit-mask-image': 'url("/road.svg")',
    '-webkit-mask-clip': 'border-box',
    'mask-border-source': 'none',
    '-webkit-mask-box-image-source': 'none',
  }
  Object.defineProperty(pseudoStyle, 'getPropertyValue', {
    configurable: true,
    value: (name: string) => pseudoProperties[name] ?? originalProperty(name),
  })
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return element === road && pseudo === '::after' ? pseudoStyle : absentPseudo
    if (element === root) return rootStyle
    if (element === road) return roadStyle
    return rootStyle
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 2000))
  const bounds = vi
    .spyOn(road, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(80, 300, 200, 50))
  Object.defineProperties(road, {
    clientWidth: { configurable: true, value: 200 },
    clientHeight: { configurable: true, value: 50 },
  })
  const compiler = createSceneCompiler(() => {})
  return { root, road, pseudoStyle, bounds, compiler }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('off-region pseudo blend deferral', () => {
  it('watches exact pseudo outsets outside and restores fallback when it enters', () => {
    const { root, road, bounds, compiler } = fixture()

    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(outside.issues).not.toContain(pseudoError)
    expect(outside.issues).not.toContain('PSEUDO_BLEND')
    expect(outside.liveGeometry).toBe(true)
    expect(outside.scrollTranslationSafe).not.toBe(true)
    expect(outside.samplingWatches).toContainEqual({
      element: road,
      relation: 'outside',
      outsets: { top: 10, right: 20, bottom: 10, left: 20 },
    })
    expect(samplingBoundaryChanged(root, outside.samplingWatches ?? [], region)).toBe(false)

    bounds.mockReturnValue(new DOMRect(80, 50, 200, 50))
    expect(samplingBoundaryChanged(root, outside.samplingWatches ?? [], region)).toBe(true)
    const inside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(inside.issues).toContain(pseudoError)
    expect(inside.issues).toContain('PSEUDO_BLEND')
    compiler.dispose()
  })

  it.each([
    {
      label: 'a paint-expanding shadow',
      alter: (style: CSSStyleDeclaration) => {
        style.boxShadow = '0px 0px 10px rgb(0, 0, 0)'
      },
      detail: 'PSEUDO_SHADOW',
    },
    {
      label: 'an unbounded URL mask clip',
      alter: (style: CSSStyleDeclaration) => {
        style.maskClip = 'no-clip'
      },
      detail: 'PSEUDO_BLEND',
    },
    {
      label: 'an unbounded background image',
      alter: (style: CSSStyleDeclaration) => {
        style.backgroundImage = 'url("/background.png")'
        style.backgroundSize = 'cover'
      },
      detail: 'PSEUDO_BLEND',
    },
    {
      label: 'uncertain geometry',
      alter: (style: CSSStyleDeclaration) => {
        style.width = 'auto'
      },
      detail: 'PSEUDO_BLEND',
    },
  ])('keeps fallback outside for $label', ({ alter, detail }) => {
    const { root, road, pseudoStyle, compiler } = fixture()
    alter(pseudoStyle)
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).toContain(pseudoError)
    expect(result.issues).toContain(detail)
    expect(result.samplingWatches).not.toContainEqual(expect.objectContaining({ element: road }))
    compiler.dispose()
  })
})
