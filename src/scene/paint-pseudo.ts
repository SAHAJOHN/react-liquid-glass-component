import { backgroundUrl, boxRadii, paintBox, parseBackgroundPosition, splitCss } from './paint-box'
import { paintDecorationLine, type TextDecorationPlan } from './paint-content'
import { inspectTextDecoration } from './text-effects'
import { isSupportedIndividualTranslate } from './translate'
import type { SceneRect } from './types'

export type PseudoName = '::before' | '::after'

export type PseudoMaskDetail =
  | 'PSEUDO_MASK_IMAGE'
  | 'PSEUDO_MASK_CLIP'
  | 'PSEUDO_MASK_ORIGIN'
  | 'PSEUDO_MASK_COMPOSITE'
  | 'PSEUDO_MASK_SIZE'
  | 'PSEUDO_MASK_REPEAT'
  | 'PSEUDO_MASK_POSITION'
  | 'PSEUDO_MASK_MODE'
  | 'PSEUDO_MASK_BORDER'
  | 'PSEUDO_MASK_PADDING'
  | 'PSEUDO_MASK_RADIUS'

export type PseudoEffectDetail =
  | PseudoMaskDetail
  | 'PSEUDO_TRANSFORM'
  | 'PSEUDO_FILTER'
  | 'PSEUDO_BACKDROP'
  | 'PSEUDO_SHADOW'
  | 'PSEUDO_CLIP'
  | 'PSEUDO_BORDER_IMAGE'
  | 'PSEUDO_BLEND'
  | 'PSEUDO_BACKGROUND_BLEND'
  | 'PSEUDO_ATTACHMENT'

export type PseudoBoxMeasurement =
  | { status: 'none' }
  | { status: 'unsupported'; reason: string; detail?: PseudoEffectDetail }
  | {
      status: 'ready'
      pseudo: PseudoName
      rect: SceneRect
      localSize: { width: number; height: number }
      scale: { x: number; y: number }
      style: CSSStyleDeclaration
      opacity: number
      zIndex: number
    }

export type PaintedPseudo =
  | { status: 'none' }
  | { status: 'unsupported'; reason: string; detail?: PseudoEffectDetail }
  | {
      status: 'ready'
      pseudo: PseudoName
      rect: SceneRect
      bitmap: HTMLCanvasElement
      opacity: number
      zIndex: number
    }

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

const none = (value: string | undefined) => !value || value === 'none' || value === 'normal'
const px = (value: string): number | undefined => {
  if (value === '0') return 0
  if (!/^-?(?:\d+\.?\d*|\.\d+)px$/.test(value)) return undefined
  const result = Number.parseFloat(value)
  return Number.isFinite(result) ? result : undefined
}
const allLayers = (value: string, allowed: readonly string[]) =>
  !value || value.split(',').every((layer) => allowed.includes(layer.trim()))
const axisScale = (value: string): { x: number; y: number } | null => {
  if (none(value)) return { x: 1, y: 1 }
  const match = /^matrix\(([^)]+)\)$/.exec(value)
  if (!match?.[1]) return null
  const values = match[1].split(',').map((part) => Number(part.trim()))
  if (
    values.length === 6 &&
    values.every(Number.isFinite) &&
    (values[0] ?? 0) > 0 &&
    Math.abs(values[1] ?? 1) < 0.000001 &&
    Math.abs(values[2] ?? 1) < 0.000001 &&
    (values[3] ?? 0) > 0
  )
    return { x: values[0] ?? 1, y: values[3] ?? 1 }
  return null
}

/** A pure translation has no transform-origin or raster-size effect. */
const axisTranslation = (value: string): { x: number; y: number } | null => {
  if (none(value)) return { x: 0, y: 0 }
  const match = /^matrix\(([^()]*)\)$/.exec(value)
  if (!match?.[1]) return null
  const parts = match[1].split(',').map((part) => part.trim())
  if (parts.length !== 6 || parts.some((part) => !part)) return null
  const values = parts.map(Number)
  if (
    values.every(Number.isFinite) &&
    values[0] === 1 &&
    values[1] === 0 &&
    values[2] === 0 &&
    values[3] === 1
  )
    return { x: values[4] ?? 0, y: values[5] ?? 0 }
  return null
}

/** Recognize only the opaque two-layer XOR mask used to create a padding-width ring. */
function ringMaskDetail(style: CSSStyleDeclaration): PseudoMaskDetail | null {
  const black =
    /^linear-gradient\(\s*rgb\(0,\s*0,\s*0\)\s+0(?:px|%)?,\s*rgb\(0,\s*0,\s*0\)\s+0(?:px|%)?\s*\)$/
  // CSS repeats a shorter value list to match the number of mask layers.
  const equalLayers = (value: string | undefined, expected: string) => {
    const parts = splitCss(value ?? '')
    return (parts.length === 1 || parts.length === 2) && parts.every((part) => part === expected)
  }
  const zeroPositions = (value: string | undefined) => {
    const positions = splitCss(value ?? '')
    return (
      (positions.length === 1 || positions.length === 2) &&
      positions.every((part) => /^(?:0px|0%) (?:0px|0%)$/.test(part))
    )
  }
  const pair = (value: string | undefined, a: string, b: string) => {
    const parts = splitCss(value ?? '')
    return parts.length === 2 && parts[0] === a && parts[1] === b
  }
  const property = (name: string) => style.getPropertyValue(name).trim()
  // Both CSSOM families can be present; do not silently prefer one when they disagree.
  const compatible = (
    prefixed: string | undefined,
    standard: string | undefined,
    prefixedMatches: (value: string) => boolean,
    standardMatches = prefixedMatches
  ) => {
    const a = (prefixed ?? '').trim()
    const b = (standard ?? '').trim()
    return Boolean(a || b) && (!a || prefixedMatches(a)) && (!b || standardMatches(b))
  }
  const imageMatches = (value: string) => {
    const layers = splitCss(value)
    return layers.length === 2 && layers.every((layer) => black.test(layer))
  }
  const padding = [
    style.paddingLeft,
    style.paddingRight,
    style.paddingTop,
    style.paddingBottom,
  ].map((value) => px(value || '0px'))
  const radii = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ]
  if (!compatible(property('-webkit-mask-image'), style.maskImage, imageMatches))
    return 'PSEUDO_MASK_IMAGE'
  const boxPair = (value: string) => pair(value, 'content-box', 'border-box')
  if (!compatible(property('-webkit-mask-clip'), style.maskClip, boxPair)) return 'PSEUDO_MASK_CLIP'
  if (!compatible(property('-webkit-mask-origin'), style.maskOrigin, boxPair))
    return 'PSEUDO_MASK_ORIGIN'
  const standardComposite = (value: string) =>
    equalLayers(value, 'exclude') || pair(value, 'exclude', 'add')
  const legacyComposite = (value: string) =>
    equalLayers(value, 'xor') || pair(value, 'xor', 'source-over')
  const prefixedComposite = property('-webkit-mask-composite')
  // Blink aliases both properties and may serialize either keyword family
  // through both names. Accept legacy names on the standard property only
  // when the prefixed alias returns the same supported value.
  const matchingLegacyAlias = (value: string) =>
    legacyComposite(value) &&
    splitCss(value)
      .map((part) => part.trim())
      .join(',') ===
      splitCss(prefixedComposite)
        .map((part) => part.trim())
        .join(',')
  if (
    !compatible(
      prefixedComposite,
      style.maskComposite,
      (value) =>
        legacyComposite(value) ||
        (standardComposite(style.maskComposite ?? '') && standardComposite(value)),
      (value) => standardComposite(value) || matchingLegacyAlias(value)
    )
  )
    return 'PSEUDO_MASK_COMPOSITE'
  if (
    !compatible(property('-webkit-mask-size'), style.maskSize, (value) =>
      equalLayers(value, 'auto')
    )
  )
    return 'PSEUDO_MASK_SIZE'
  if (
    !compatible(property('-webkit-mask-repeat'), style.maskRepeat, (value) =>
      equalLayers(value, 'repeat')
    )
  )
    return 'PSEUDO_MASK_REPEAT'
  if (!compatible(property('-webkit-mask-position'), style.maskPosition, zeroPositions))
    return 'PSEUDO_MASK_POSITION'
  if (style.maskMode && !equalLayers(style.maskMode, 'match-source')) return 'PSEUDO_MASK_MODE'
  if (
    ![
      style.borderLeftWidth,
      style.borderRightWidth,
      style.borderTopWidth,
      style.borderBottomWidth,
    ].every((value) => (px(value || '0px') ?? Number.NaN) === 0)
  )
    return 'PSEUDO_MASK_BORDER'
  if (
    padding[0] === undefined ||
    padding[0] <= 0 ||
    !padding.every((value) => value === padding[0])
  )
    return 'PSEUDO_MASK_PADDING'
  if (!radii.every((value) => value === radii[0])) return 'PSEUDO_MASK_RADIUS'
  return null
}

interface EllipticalRadius {
  x: number
  y: number
}

/** Use the equivalent elliptical arcs on browsers that predate Canvas roundRect. */
function appendRoundRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radii: readonly EllipticalRadius[]
) {
  if (typeof context.roundRect === 'function') {
    context.roundRect(x, y, width, height, [...radii])
    return
  }
  if (typeof context.ellipse !== 'function') throw new Error('Canvas ellipse unavailable')
  const [tl = { x: 0, y: 0 }, tr = { x: 0, y: 0 }, br = { x: 0, y: 0 }, bl = { x: 0, y: 0 }] = radii
  const ratio = (extent: number, sum: number) => (sum > 0 ? extent / sum : 1)
  const factor = Math.min(
    1,
    ratio(width, tl.x + tr.x),
    ratio(width, bl.x + br.x),
    ratio(height, tl.y + bl.y),
    ratio(height, tr.y + br.y)
  )
  const corners = [tl, tr, br, bl].map((radius) => ({
    x: radius.x * factor,
    y: radius.y * factor,
  }))
  const [a, b, c, d] = corners
  if (!a || !b || !c || !d) throw new Error('Canvas radius unavailable')
  context.moveTo(x + a.x, y)
  context.lineTo(x + width - b.x, y)
  if (b.x && b.y) context.ellipse(x + width - b.x, y + b.y, b.x, b.y, 0, -Math.PI / 2, 0)
  else context.lineTo(x + width, y + b.y)
  context.lineTo(x + width, y + height - c.y)
  if (c.x && c.y) context.ellipse(x + width - c.x, y + height - c.y, c.x, c.y, 0, 0, Math.PI / 2)
  else context.lineTo(x + width - c.x, y + height)
  context.lineTo(x + d.x, y + height)
  if (d.x && d.y) context.ellipse(x + d.x, y + height - d.y, d.x, d.y, 0, Math.PI / 2, Math.PI)
  else context.lineTo(x, y + height - d.y)
  context.lineTo(x, y + a.y)
  if (a.x && a.y) context.ellipse(x + a.x, y + a.y, a.x, a.y, 0, Math.PI, (3 * Math.PI) / 2)
  else context.lineTo(x + a.x, y)
  context.closePath()
}

function applyRingMask(
  context: CanvasRenderingContext2D,
  style: CSSStyleDeclaration,
  width: number,
  height: number
) {
  const radii = boxRadii(style, width, height)
  const [tl = [0, 0], tr = [0, 0], br = [0, 0], bl = [0, 0]] = radii
  const factor = Math.min(
    1,
    width / Math.max(1, tl[0] + tr[0]),
    width / Math.max(1, bl[0] + br[0]),
    height / Math.max(1, tl[1] + bl[1]),
    height / Math.max(1, tr[1] + br[1])
  )
  const outer = radii.map(([x, y]) => ({ x: x * factor, y: y * factor }))
  const left = px(style.paddingLeft) ?? 0
  const right = px(style.paddingRight) ?? 0
  const top = px(style.paddingTop) ?? 0
  const bottom = px(style.paddingBottom) ?? 0
  const cornerInsets = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ]
  const inner = outer.map(({ x, y }, index) => ({
    x: Math.max(0, x - (cornerInsets[index]?.[0] ?? 0)),
    y: Math.max(0, y - (cornerInsets[index]?.[1] ?? 0)),
  }))
  context.save()
  context.fillStyle = '#000'
  context.globalCompositeOperation = 'destination-in'
  context.beginPath()
  appendRoundRect(context, 0, 0, width, height, outer)
  context.fill()
  const innerWidth = Math.max(0, width - left - right)
  const innerHeight = Math.max(0, height - top - bottom)
  if (innerWidth && innerHeight) {
    context.globalCompositeOperation = 'destination-out'
    context.beginPath()
    appendRoundRect(context, left, top, innerWidth, innerHeight, inner)
    context.fill()
  }
  context.restore()
}

/** Measure the subset whose pseudo-element border box can be derived without layout guesses.
 * Returned coordinates are viewport-relative; scene geometry decides the coordinate space.
 */
export function measurePseudoBox(
  element: HTMLElement,
  pseudo: PseudoName,
  readStyle: StyleReader = (target, name) => getComputedStyle(target, name)
): PseudoBoxMeasurement {
  // Replaced images cannot generate pseudo-elements. Firefox reports an empty
  // string content for img::before instead of none.
  if (element instanceof HTMLImageElement) return { status: 'none' }
  const style = readStyle(element, pseudo)
  if (none(style.content) || style.display === 'none' || style.visibility === 'hidden')
    return { status: 'none' }
  const opacity = style.opacity ? Number(style.opacity) : 1
  if (opacity === 0) return { status: 'none' }
  const unsupported = (reason: string): PseudoBoxMeasurement => ({ status: 'unsupported', reason })
  if (style.content !== '""' && style.content !== "''")
    return unsupported(
      'Pseudo-elements with text or replaced content require native HTML rendering'
    )
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1)
    return unsupported('Unsupported pseudo-element opacity')
  if (style.position !== 'absolute')
    return unsupported('Non-absolute pseudo-element layout requires native HTML rendering')
  const parent = readStyle(element)
  if (!['relative', 'absolute', 'fixed', 'sticky'].includes(parent.position))
    return unsupported('Pseudo-element containing block must be its positioned parent')
  if (element.scrollLeft !== 0 || element.scrollTop !== 0)
    return unsupported('Scrolled pseudo-element containing blocks require native HTML rendering')
  let scaleX = 1
  let scaleY = 1
  for (let ancestor: HTMLElement | null = element; ancestor; ancestor = ancestor.parentElement) {
    const ancestorStyle = ancestor === element ? parent : readStyle(ancestor)
    const scale = axisScale(ancestorStyle.transform)
    if (
      !scale ||
      !isSupportedIndividualTranslate(ancestorStyle.translate) ||
      !none(ancestorStyle.rotate) ||
      !none(ancestorStyle.scale) ||
      !none(ancestorStyle.perspective) ||
      (ancestorStyle.zoom && !['normal', '1'].includes(ancestorStyle.zoom))
    )
      return unsupported(
        'Transformed pseudo-element containing blocks require native HTML rendering'
      )
    scaleX *= scale.x
    scaleY *= scale.y
    if (![scaleX, scaleY].every(Number.isFinite) || scaleX < 0.0001 || scaleY < 0.0001)
      return unsupported('Invalid pseudo-element ancestor scale')
  }
  const unsupportedEffect = (detail: PseudoEffectDetail): PseudoBoxMeasurement => ({
    status: 'unsupported',
    reason: 'Pseudo-element effects require native HTML rendering',
    detail,
  })
  const translation = axisTranslation(style.transform)
  if (!translation || !none(style.translate) || !none(style.rotate) || !none(style.scale))
    return unsupportedEffect('PSEUDO_TRANSFORM')
  if (!none(style.filter)) return unsupportedEffect('PSEUDO_FILTER')
  if (!none(style.backdropFilter) || !none(style.getPropertyValue('-webkit-backdrop-filter')))
    return unsupportedEffect('PSEUDO_BACKDROP')
  if (!none(style.boxShadow) || !none(style.textShadow)) return unsupportedEffect('PSEUDO_SHADOW')
  if (!none(style.clipPath)) return unsupportedEffect('PSEUDO_CLIP')
  if (!none(style.borderImageSource)) return unsupportedEffect('PSEUDO_BORDER_IMAGE')
  if (!none(style.mixBlendMode)) return unsupportedEffect('PSEUDO_BLEND')
  if (
    style.backgroundBlendMode &&
    style.backgroundBlendMode.split(',').some((value) => value.trim() !== 'normal')
  )
    return unsupportedEffect('PSEUDO_BACKGROUND_BLEND')
  if (!allLayers(style.backgroundAttachment, ['scroll']))
    return unsupportedEffect('PSEUDO_ATTACHMENT')

  if (!none(style.maskImage) || !none(style.getPropertyValue('-webkit-mask-image'))) {
    const detail = ringMaskDetail(style)
    if (detail) {
      return unsupportedEffect(detail)
    }
  }

  const widths = [
    style.borderLeftWidth,
    style.borderRightWidth,
    style.borderTopWidth,
    style.borderBottomWidth,
    style.paddingLeft,
    style.paddingRight,
    style.paddingTop,
    style.paddingBottom,
  ].map((value) => px(value || '0px'))
  if (widths.some((value) => value === undefined))
    return unsupported('Pseudo-element box lengths must resolve to pixels')
  const [
    borderLeft = 0,
    borderRight = 0,
    borderTop = 0,
    borderBottom = 0,
    paddingLeft = 0,
    paddingRight = 0,
    paddingTop = 0,
    paddingBottom = 0,
  ] = widths
  if (
    [style.marginLeft, style.marginRight, style.marginTop, style.marginBottom].some(
      (value) => (px(value || '0px') ?? Number.NaN) !== 0
    )
  )
    return unsupported('Pseudo-element margins require native HTML rendering')
  const cssWidth = px(style.width)
  const cssHeight = px(style.height)
  if (cssWidth === undefined || cssHeight === undefined || cssWidth < 0 || cssHeight < 0)
    return unsupported('Pseudo-element size must resolve to pixels')
  const width =
    cssWidth +
    (style.boxSizing === 'border-box' ? 0 : borderLeft + borderRight + paddingLeft + paddingRight)
  const height =
    cssHeight +
    (style.boxSizing === 'border-box' ? 0 : borderTop + borderBottom + paddingTop + paddingBottom)
  if (width <= 0 || height <= 0) return { status: 'none' }
  const parentRect = element.getBoundingClientRect()
  const parentBorderLeft = px(parent.borderLeftWidth || '0px')
  const parentBorderRight = px(parent.borderRightWidth || '0px')
  const parentBorderTop = px(parent.borderTopWidth || '0px')
  const parentBorderBottom = px(parent.borderBottomWidth || '0px')
  if (
    [parentBorderLeft, parentBorderRight, parentBorderTop, parentBorderBottom].some(
      (value) => value === undefined
    )
  )
    return unsupported('Pseudo-element parent border must resolve to pixels')
  const parentWidth = parentRect.width / scaleX - (parentBorderLeft ?? 0) - (parentBorderRight ?? 0)
  const parentHeight =
    parentRect.height / scaleY - (parentBorderTop ?? 0) - (parentBorderBottom ?? 0)
  if (
    Math.abs(element.clientWidth - parentWidth) > 1 ||
    Math.abs(element.clientHeight - parentHeight) > 1
  )
    return unsupported('Pseudo-element parent scrollbars require native HTML rendering')
  const left = px(style.left)
  const right = px(style.right)
  const top = px(style.top)
  const bottom = px(style.bottom)
  if ((left === undefined && right === undefined) || (top === undefined && bottom === undefined))
    return unsupported('Pseudo-element offsets must resolve to pixels')
  if (
    (left !== undefined &&
      right !== undefined &&
      Math.abs(left + right + width - parentWidth) > 1) ||
    (top !== undefined &&
      bottom !== undefined &&
      Math.abs(top + bottom + height - parentHeight) > 1)
  )
    return unsupported('Over-constrained pseudo-element layout requires native HTML rendering')
  const x =
    parentRect.left +
    ((parentBorderLeft ?? 0) + (left ?? parentWidth - (right ?? 0) - width) + translation.x) *
      scaleX
  const y =
    parentRect.top +
    ((parentBorderTop ?? 0) + (top ?? parentHeight - (bottom ?? 0) - height) + translation.y) *
      scaleY
  if (![x, y, width * scaleX, height * scaleY].every(Number.isFinite))
    return unsupported('Pseudo-element geometry is invalid')
  if (style.backgroundImage.includes('url('))
    return unsupported('Pseudo-element image assets require native HTML rendering')
  const size = style.backgroundSize
  if (
    style.backgroundImage &&
    style.backgroundImage !== 'none' &&
    !allLayers(size, ['auto', 'auto auto', '100% 100%'])
  )
    return unsupported('Pseudo-element background sizing requires native HTML rendering')
  if (
    (borderLeft || borderRight || borderTop || borderBottom) &&
    (!allLayers(style.backgroundClip, ['border-box']) ||
      (style.backgroundImage &&
        style.backgroundImage !== 'none' &&
        !allLayers(style.backgroundOrigin, ['border-box'])))
  )
    return unsupported('Pseudo-element background origin requires native HTML rendering')
  if (
    [
      style.borderTopLeftRadius,
      style.borderTopRightRadius,
      style.borderBottomRightRadius,
      style.borderBottomLeftRadius,
    ].some(
      (value) =>
        value && !/^(?:\d+(?:\.\d+)?(?:px|%)|0)(?:\s+(?:\d+(?:\.\d+)?(?:px|%)|0))?$/.test(value)
    )
  )
    return unsupported('Pseudo-element corner radius requires native HTML rendering')
  const zIndex = style.zIndex === 'auto' || !style.zIndex ? 0 : Number(style.zIndex)
  if (!Number.isInteger(zIndex)) return unsupported('Unsupported pseudo-element stacking order')
  return {
    status: 'ready',
    pseudo,
    rect: { x, y, width: width * scaleX, height: height * scaleY },
    localSize: { width, height },
    scale: { x: scaleX, y: scaleY },
    style,
    opacity,
    zIndex,
  }
}

/** Rasterize only measured pseudo boxes; paintBox reports unsupported CSS rather than omitting it. */
export function paintPseudoBox(
  element: HTMLElement,
  pseudo: PseudoName,
  ratio: number,
  readStyle?: StyleReader
): PaintedPseudo {
  const measured = measurePseudoBox(element, pseudo, readStyle)
  if (measured.status !== 'ready') return measured
  if (!Number.isFinite(ratio) || ratio <= 0)
    return { status: 'unsupported', reason: 'Invalid pseudo-element raster ratio' }
  const { width, height } = measured.localSize
  const targetRatio = ratio * Math.max(measured.scale.x, measured.scale.y)
  let boundedRatio = Math.min(
    targetRatio,
    4096 / width,
    4096 / height,
    Math.sqrt(2_000_000 / (width * height))
  )
  while (Math.ceil(width * boundedRatio) * Math.ceil(height * boundedRatio) > 2_000_000) {
    boundedRatio *= 0.999
  }
  const issues = new Set<string>()
  try {
    const ring = ringMaskDetail(measured.style) === null
    // Draw the unrounded fill first. The mask applies the browser's elliptical
    // outside and inside curves, including its antialiasing, to that fill.
    const style = ring
      ? new Proxy(measured.style, {
          get(target, property) {
            if (
              property === 'borderTopLeftRadius' ||
              property === 'borderTopRightRadius' ||
              property === 'borderBottomRightRadius' ||
              property === 'borderBottomLeftRadius'
            )
              return '0px'
            const value = Reflect.get(target, property, target)
            return typeof value === 'function' ? value.bind(target) : value
          },
        })
      : measured.style
    const bitmap = paintBox(style, width, height, boundedRatio, issues)
    if (issues.size) return { status: 'unsupported', reason: [...issues].join('; ') }
    if (ring) {
      const context = bitmap.getContext('2d')
      if (!context) return { status: 'unsupported', reason: 'Pseudo-element canvas unavailable' }
      // paintBox leaves its clipped path active. Mask on a fresh context state.
      context.resetTransform()
      context.scale(boundedRatio, boundedRatio)
      applyRingMask(context, measured.style, width, height)
    }
    return {
      status: 'ready',
      pseudo,
      rect: measured.rect,
      bitmap,
      opacity: measured.opacity,
      zIndex: measured.zIndex,
    }
  } catch {
    return { status: 'unsupported', reason: 'Pseudo-element rasterization failed' }
  }
}

export interface PseudoContentOptions {
  /** Decoded images keyed by the exact URL extracted from the background layer. */
  images?: ReadonlyMap<string, HTMLImageElement>
  /** Resolve a background URL to a decoded image, or undefined when unavailable. */
  loadImage?: (source: string) => HTMLImageElement | undefined
  /** Report whether an unavailable URL is still loading so the scene can retry. */
  isImageLoading?: (source: string) => boolean
}

export type PseudoContentPlan =
  | { status: 'none' }
  | { status: 'unsupported'; reason: string; detail?: PseudoEffectDetail }
  | {
      status: 'ready'
      kind: 'text' | 'image'
      pseudo: PseudoName
      text?: string
      decoration?: TextDecorationPlan
      source?: string
      image?: HTMLImageElement
      rect: SceneRect
      localSize: { width: number; height: number }
      scale: { x: number; y: number }
      style: CSSStyleDeclaration
      opacity: number
      zIndex: number
    }

export type PaintedPseudoContent =
  | { status: 'none' }
  | { status: 'unsupported'; reason: string; detail?: PseudoEffectDetail }
  | {
      status: 'ready'
      pseudo: PseudoName
      kind: 'text' | 'image'
      text?: string
      source?: string
      rect: SceneRect
      bitmap: HTMLCanvasElement
      opacity: number
      zIndex: number
    }

export type PseudoTextContent =
  { status: 'empty' } | { status: 'text'; text: string } | { status: 'unsupported'; reason: string }

export interface PseudoTextParseLimits {
  maxTextLength: number
  maxEscapes: number
}

const DEFAULT_PSEUDO_TEXT_LIMITS: PseudoTextParseLimits = {
  maxTextLength: 4096,
  maxEscapes: 256,
}

const PSEUDO_TEXT_LIMIT_REASON = 'Pseudo-element content exceeds the safe text limit'
const PSEUDO_ESCAPE_LIMIT_REASON = 'Pseudo-element content escapes exceed the safe limit'
const PSEUDO_COMPLEX_REASON = 'Complex pseudo-element content requires native HTML rendering'
const PSEUDO_TRAILING_REASON =
  'Multiple or nested pseudo-element content strings require native HTML rendering'
const PSEUDO_UNTERMINATED_REASON =
  'Unterminated pseudo-element content requires native HTML rendering'
const PSEUDO_ESCAPES_REASON = 'Complex pseudo-element content escapes require native HTML rendering'
const PSEUDO_LINE_BREAK_REASON =
  'Pseudo-element generated text line breaks require native HTML rendering'

const isCssWhitespace = (character: string): boolean =>
  character === ' ' ||
  character === '\t' ||
  character === '\n' ||
  character === '\f' ||
  character === '\r'

const lineBreakCodePoints = new Set([0x000a, 0x000d, 0x2028, 0x2029])

/**
 * Accept adjacent quoted strings and bounded simple or hex escapes.
 * Counters, attributes, functions, nested quotes and unterminated strings fall back.
 */
export function parsePseudoTextContent(
  content: string,
  limits?: Partial<PseudoTextParseLimits>
): PseudoTextContent {
  const unsupported = (reason: string): PseudoTextContent => ({ status: 'unsupported', reason })
  let maxTextLength = DEFAULT_PSEUDO_TEXT_LIMITS.maxTextLength
  let maxEscapes = DEFAULT_PSEUDO_TEXT_LIMITS.maxEscapes
  if (limits !== undefined) {
    if (!limits || typeof limits !== 'object' || Array.isArray(limits))
      return unsupported(PSEUDO_TEXT_LIMIT_REASON)
    if (limits.maxTextLength !== undefined) {
      if (!Number.isInteger(limits.maxTextLength) || limits.maxTextLength <= 0)
        return unsupported(PSEUDO_TEXT_LIMIT_REASON)
      maxTextLength = limits.maxTextLength
    }
    if (limits.maxEscapes !== undefined) {
      if (!Number.isInteger(limits.maxEscapes) || limits.maxEscapes <= 0)
        return unsupported(PSEUDO_ESCAPE_LIMIT_REASON)
      maxEscapes = limits.maxEscapes
    }
  }
  if (typeof content !== 'string') return unsupported(PSEUDO_COMPLEX_REASON)
  const value = content.trim()
  let index = 0
  let text = ''
  let escapes = 0
  let sawString = false
  const skipCssWhitespace = () => {
    while (index < value.length && isCssWhitespace(value[index] ?? '')) index += 1
  }
  skipCssWhitespace()
  while (index < value.length) {
    const quote = value[index] ?? ''
    if (quote !== '"' && quote !== "'")
      return unsupported(sawString ? PSEUDO_TRAILING_REASON : PSEUDO_COMPLEX_REASON)
    sawString = true
    index += 1
    let closed = false
    while (index < value.length) {
      const character = value[index] ?? ''
      if (character === quote) {
        closed = true
        index += 1
        break
      }
      if (character === '\n' || character === '\r') return unsupported(PSEUDO_COMPLEX_REASON)
      if (character === '\\') {
        escapes += 1
        if (escapes > maxEscapes) return unsupported(PSEUDO_ESCAPE_LIMIT_REASON)
        const next = value[index + 1] ?? ''
        if (next === '\\' || next === '"' || next === "'" || next === '/') {
          text += next
          index += 2
          if (text.length > maxTextLength) return unsupported(PSEUDO_TEXT_LIMIT_REASON)
          continue
        }
        if (/^[0-9a-fA-F]$/.test(next)) {
          let cursor = index + 1
          let hex = ''
          while (
            cursor < value.length &&
            hex.length < 6 &&
            /^[0-9a-fA-F]$/.test(value[cursor] ?? '')
          ) {
            hex += value[cursor]
            cursor += 1
          }
          const codePoint = Number.parseInt(hex, 16)
          // One CSS whitespace after the hex digits is part of the escape, not text.
          if (value[cursor] === '\r' && value[cursor + 1] === '\n') cursor += 2
          else if (cursor < value.length && isCssWhitespace(value[cursor] ?? '')) cursor += 1
          index = cursor
          if (lineBreakCodePoints.has(codePoint)) return unsupported(PSEUDO_LINE_BREAK_REASON)
          if (
            codePoint === 0 ||
            (codePoint >= 0xd800 && codePoint <= 0xdfff) ||
            codePoint > 0x10ffff
          )
            return unsupported(PSEUDO_ESCAPES_REASON)
          text += String.fromCodePoint(codePoint)
          if (text.length > maxTextLength) return unsupported(PSEUDO_TEXT_LIMIT_REASON)
          continue
        }
        return unsupported(PSEUDO_ESCAPES_REASON)
      }
      text += character
      index += 1
      if (text.length > maxTextLength) return unsupported(PSEUDO_TEXT_LIMIT_REASON)
    }
    if (!closed) return unsupported(PSEUDO_UNTERMINATED_REASON)
    skipCssWhitespace()
  }
  if (!sawString) return unsupported(PSEUDO_COMPLEX_REASON)
  return text ? { status: 'text', text } : { status: 'empty' }
}

/** Extract the URL only when the background is a single url() layer. */
export function singlePseudoBackgroundUrl(backgroundImage: string): string | null {
  const layers = splitCss(backgroundImage.trim())
  if (layers.length !== 1) return null
  const source = backgroundUrl(layers[0] ?? '')
  return source ? source : null
}

// paintBackgroundImage matches size keywords exactly, and computed styles serialize them lowercase.
function isSupportedPseudoBackgroundSizeLayer(value: string): boolean {
  const layer = value.trim()
  if (!layer) return true
  if (layer === 'cover' || layer === 'contain') return true
  const tokens = layer.split(/\s+/)
  if (tokens.length < 1 || tokens.length > 2) return false
  return tokens.every((token) => {
    if (token === 'auto') return true
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:px|%)$/i.test(token)) return false
    const amount = Number.parseFloat(token)
    return Number.isFinite(amount) && amount > 0
  })
}

function isSupportedPseudoBackgroundSize(value: string): boolean {
  return splitCss(value).every((layer) => isSupportedPseudoBackgroundSizeLayer(layer))
}

function isSupportedPseudoBackgroundRepeatLayer(value: string): boolean {
  const layer = value.trim().toLowerCase()
  if (!layer) return true
  const tokens = layer.split(/\s+/)
  const modes: readonly string[] = ['repeat', 'no-repeat', 'space', 'round']
  if (tokens.length === 1) {
    const token = tokens[0] ?? ''
    return token === 'repeat-x' || token === 'repeat-y' || modes.includes(token)
  }
  if (tokens.length === 2) return tokens.every((token) => modes.includes(token))
  return false
}

function isSupportedPseudoBackgroundRepeat(value: string): boolean {
  return splitCss(value).every((layer) => isSupportedPseudoBackgroundRepeatLayer(layer))
}

function pseudoStyleWith(
  style: CSSStyleDeclaration,
  overrides: { content?: string; backgroundImage?: string }
): CSSStyleDeclaration {
  return new Proxy(style, {
    get(target, property) {
      if (property === 'content' && overrides.content !== undefined) return overrides.content
      if (property === 'backgroundImage' && overrides.backgroundImage !== undefined)
        return overrides.backgroundImage
      if (property === 'getPropertyValue') {
        return (name: string) => {
          if (name === 'content' && overrides.content !== undefined) return overrides.content
          if (name === 'background-image' && overrides.backgroundImage !== undefined)
            return overrides.backgroundImage
          return target.getPropertyValue(name)
        }
      }
      const result = Reflect.get(target, property, target)
      return typeof result === 'function' ? result.bind(target) : result
    },
  }) as CSSStyleDeclaration
}

function resolvePseudoImage(
  source: string,
  options?: PseudoContentOptions
): HTMLImageElement | undefined {
  try {
    const image = options?.images?.get(source) ?? options?.loadImage?.(source)
    return image && image.naturalWidth > 0 && image.naturalHeight > 0 ? image : undefined
  } catch {
    return undefined
  }
}

/**
 * Plan simple generated text or a single URL background on the measured pseudo
 * box. Geometry reuses measurePseudoBox with the content-bearing or image
 * layer neutralized; every other layout and effect keeps native fallback.
 */
export function measurePseudoContent(
  element: HTMLElement,
  pseudo: PseudoName,
  readStyle: StyleReader = (target, name) => getComputedStyle(target, name),
  options?: PseudoContentOptions
): PseudoContentPlan {
  const unsupported = (reason: string, detail?: PseudoEffectDetail): PseudoContentPlan => ({
    status: 'unsupported',
    reason,
    ...(detail ? { detail } : {}),
  })
  const style = readStyle(element, pseudo)
  if (none(style.content) || style.display === 'none' || style.visibility === 'hidden')
    return { status: 'none' }
  const opacity = style.opacity ? Number(style.opacity) : 1
  if (opacity === 0) return { status: 'none' }
  const parsed = parsePseudoTextContent(style.content ?? '')
  if (parsed.status === 'unsupported') return unsupported(parsed.reason)
  const backgroundImage = style.backgroundImage ?? ''
  const hasUrlLayer = splitCss(backgroundImage).some((layer) => /url\(/.test(layer))
  const source = hasUrlLayer ? singlePseudoBackgroundUrl(backgroundImage) : null
  if (parsed.status === 'empty' && !hasUrlLayer) return { status: 'none' }
  if (!none(style.maskImage) || !none(style.getPropertyValue('-webkit-mask-image')))
    return unsupported('Masked pseudo-element content requires native HTML rendering')
  let image: HTMLImageElement | undefined
  let decoration: TextDecorationPlan | undefined
  if (parsed.status === 'text') {
    if (hasUrlLayer)
      return unsupported(
        'Pseudo-element content with a background image requires native HTML rendering'
      )
    if (parsed.text.includes('\n'))
      return unsupported(
        'Pseudo-element generated text with line breaks requires native HTML rendering'
      )
    const decorationResult = inspectTextDecoration(style)
    if (decorationResult === 'unsupported')
      return unsupported('Decorated pseudo-element generated text requires native HTML rendering')
    decoration = decorationResult ?? undefined
    const fontSize = px(style.fontSize ?? '')
    if (fontSize === undefined || fontSize <= 0 || fontSize > 256)
      return unsupported('Pseudo-element generated text size must resolve to pixels')
    const lineHeight = (style.lineHeight ?? '').trim().toLowerCase()
    if (lineHeight && lineHeight !== 'normal') {
      const lineHeightPx = px(lineHeight)
      if (lineHeightPx === undefined || Math.abs(lineHeightPx - fontSize) > 0.01)
        return unsupported(
          'Pseudo-element generated text line height requires native HTML rendering'
        )
    }
    if (!style.color?.trim())
      return unsupported('Pseudo-element generated text color is unavailable')
  } else {
    if (!source)
      return unsupported('Complex pseudo-element background images require native HTML rendering')
    if (!isSupportedPseudoBackgroundSize(style.backgroundSize ?? ''))
      return unsupported('Pseudo-element background sizing requires native HTML rendering')
    const positions = splitCss(style.backgroundPosition ?? '')
    if (
      positions.some(
        (layer) => layer.trim() && !parseBackgroundPosition(layer.trim(), 100, 100, 10, 10)
      )
    )
      return unsupported('Pseudo-element background position requires native HTML rendering')
    if (!isSupportedPseudoBackgroundRepeat(style.backgroundRepeat ?? ''))
      return unsupported('Pseudo-element background repeat requires native HTML rendering')
    const borders = [
      style.borderLeftWidth,
      style.borderRightWidth,
      style.borderTopWidth,
      style.borderBottomWidth,
    ].map((value) => px(value || '0px'))
    if (borders.some((value) => value === undefined))
      return unsupported('Pseudo-element box lengths must resolve to pixels')
    if (
      borders.some((value) => (value ?? 0) > 0) &&
      (!allLayers(style.backgroundClip, ['border-box']) ||
        !allLayers(style.backgroundOrigin, ['border-box']))
    )
      return unsupported('Pseudo-element background origin requires native HTML rendering')
    image = resolvePseudoImage(source, options)
    if (!image) {
      if (options?.isImageLoading?.(source))
        return unsupported('Pseudo-element background image is loading')
      return unsupported(
        'Pseudo-element background image is not available from the injected asset loader'
      )
    }
  }
  const measured = measurePseudoBox(element, pseudo, (target, name) => {
    const candidate = readStyle(target, name)
    if (target !== element || name !== pseudo) return candidate
    return pseudoStyleWith(
      candidate,
      parsed.status === 'text' ? { content: '""' } : { content: '""', backgroundImage: 'none' }
    )
  })
  if (measured.status === 'none') return { status: 'none' }
  if (measured.status === 'unsupported') return unsupported(measured.reason, measured.detail)
  return {
    status: 'ready',
    kind: parsed.status === 'text' ? 'text' : 'image',
    pseudo,
    ...(parsed.status === 'text' ? { text: parsed.text } : {}),
    ...(decoration ? { decoration } : {}),
    ...(source ? { source } : {}),
    ...(image ? { image } : {}),
    rect: measured.rect,
    localSize: measured.localSize,
    scale: measured.scale,
    style,
    opacity: measured.opacity,
    zIndex: measured.zIndex,
  }
}

function paintPseudoGeneratedText(
  plan: Extract<PseudoContentPlan, { status: 'ready' }>,
  bitmap: HTMLCanvasElement,
  ratio: number
): boolean {
  const text = plan.text
  if (text === undefined) return false
  const context = bitmap.getContext('2d')
  if (!context) return false
  if (typeof context.resetTransform === 'function') {
    context.resetTransform()
    context.scale(ratio, ratio)
  } else if (typeof context.setTransform === 'function') {
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
  }
  const style = plan.style
  const { width, height } = plan.localSize
  const borderLeft = px(style.borderLeftWidth || '0px') ?? 0
  const borderRight = px(style.borderRightWidth || '0px') ?? 0
  const borderTop = px(style.borderTopWidth || '0px') ?? 0
  const borderBottom = px(style.borderBottomWidth || '0px') ?? 0
  const paddingLeft = px(style.paddingLeft || '0px') ?? 0
  const paddingRight = px(style.paddingRight || '0px') ?? 0
  const paddingTop = px(style.paddingTop || '0px') ?? 0
  const paddingBottom = px(style.paddingBottom || '0px') ?? 0
  const contentLeft = borderLeft + paddingLeft
  const contentTop = borderTop + paddingTop
  const contentWidth = width - contentLeft - borderRight - paddingRight
  const contentHeight = height - contentTop - borderBottom - paddingBottom
  if (contentWidth <= 0 || contentHeight <= 0) return false
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  context.fillStyle = style.color
  context.textBaseline = 'alphabetic'
  if ('letterSpacing' in context)
    context.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
  const metrics = context.measureText('Mg')
  const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent
  const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent
  if (!Number.isFinite(ascent) || !Number.isFinite(descent)) return false
  const displayText =
    style.textTransform === 'uppercase'
      ? text.toUpperCase()
      : style.textTransform === 'lowercase'
        ? text.toLowerCase()
        : text
  const textWidth = context.measureText(displayText).width
  if (!Number.isFinite(textWidth) || textWidth > contentWidth) return false
  const align = (style.textAlign || '').trim().toLowerCase()
  const x =
    align === 'center'
      ? contentLeft + (contentWidth - textWidth) / 2
      : align === 'right' || align === 'end'
        ? contentLeft + contentWidth - textWidth
        : contentLeft
  const y = contentTop + ascent
  if (y + descent > contentTop + contentHeight) return false
  const decoration = plan.decoration
  const fontSizePx = px(style.fontSize ?? '')
  if (
    decoration?.lines.includes('line-through') &&
    (fontSizePx === undefined || !Number.isFinite(fontSizePx))
  )
    return false
  const underlineTop = decoration?.lines.includes('underline') ? y + decoration.offset : undefined
  const lineThroughTop =
    decoration?.lines.includes('line-through') && fontSizePx !== undefined
      ? y - fontSizePx * 0.3
      : undefined
  const overlineTop = decoration?.lines.includes('overline') ? y - ascent : undefined
  if (decoration) {
    const reach = decoration.style === 'wavy' ? Math.ceil(decoration.thickness * 1.5) : 0
    const contentBottom = contentTop + contentHeight
    const tops = [underlineTop, lineThroughTop, overlineTop].filter(
      (top): top is number => top !== undefined
    )
    if (
      tops.some(
        (top) => top - reach < contentTop || top + decoration.thickness + reach > contentBottom
      )
    )
      return false
  }
  if (decoration && underlineTop !== undefined) {
    paintDecorationLine(
      context,
      x,
      underlineTop,
      textWidth,
      decoration.thickness,
      decoration.style,
      decoration.color
    )
    context.fillStyle = style.color
  }
  context.fillText(displayText, x, y)
  if (decoration && lineThroughTop !== undefined) {
    paintDecorationLine(
      context,
      x,
      lineThroughTop,
      textWidth,
      decoration.thickness,
      decoration.style,
      decoration.color
    )
  }
  if (decoration && overlineTop !== undefined) {
    paintDecorationLine(
      context,
      x,
      overlineTop,
      textWidth,
      decoration.thickness,
      decoration.style,
      decoration.color
    )
  }
  if (decoration) context.fillStyle = style.color
  return true
}

/** Paint a measured content plan; unsupported plans and overflowing text keep native fallback. */
export function paintPseudoContent(
  element: HTMLElement,
  pseudo: PseudoName,
  ratio: number,
  readStyle?: StyleReader,
  options?: PseudoContentOptions
): PaintedPseudoContent {
  const plan = measurePseudoContent(element, pseudo, readStyle, options)
  if (plan.status !== 'ready') return plan
  if (!Number.isFinite(ratio) || ratio <= 0)
    return { status: 'unsupported', reason: 'Invalid pseudo-element raster ratio' }
  const { width, height } = plan.localSize
  const targetRatio = ratio * Math.max(plan.scale.x, plan.scale.y)
  let boundedRatio = Math.min(
    targetRatio,
    4096 / width,
    4096 / height,
    Math.sqrt(2_000_000 / (width * height))
  )
  while (Math.ceil(width * boundedRatio) * Math.ceil(height * boundedRatio) > 2_000_000) {
    boundedRatio *= 0.999
  }
  const issues = new Set<string>()
  try {
    const images =
      plan.kind === 'image' && plan.source && plan.image
        ? new Map([[plan.source, plan.image]])
        : new Map<string, HTMLImageElement>()
    const bitmap = paintBox(plan.style, width, height, boundedRatio, issues, images)
    if (issues.size) return { status: 'unsupported', reason: [...issues].join('; ') }
    if (plan.kind === 'text' && !paintPseudoGeneratedText(plan, bitmap, boundedRatio))
      return {
        status: 'unsupported',
        reason: 'Pseudo-element generated text exceeds its measured box',
      }
    return {
      status: 'ready',
      pseudo,
      kind: plan.kind,
      ...(plan.text !== undefined ? { text: plan.text } : {}),
      ...(plan.source ? { source: plan.source } : {}),
      rect: plan.rect,
      bitmap,
      opacity: plan.opacity,
      zIndex: plan.zIndex,
    }
  } catch {
    return { status: 'unsupported', reason: 'Pseudo-element content rasterization failed' }
  }
}
