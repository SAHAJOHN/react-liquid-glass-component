import { paintImage } from './paint-content'
import { isSupportedIndividualTranslate } from './translate'

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration
type Direction = 1 | -1

export interface QuarterTurnImagePlan {
  /** The unrotated CSS content-box dimensions. */
  width: number
  height: number
  /** 1 is clockwise and -1 is counterclockwise in CSS coordinates. */
  direction: Direction
}

interface InspectOptions {
  element: Element
  style: CSSStyleDeclaration
  root: HTMLElement
  bounds: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
  readStyle: StyleReader
}

const EPSILON = 0.00001
const GEOMETRY_TOLERANCE = 0.05
const MAX_SIDE = 4096
// Allow rounding of each edge after the caller's two-million-pixel ratio cap.
const MAX_PIXELS = 2_010_000
const positioning = /^(?:left|right|top|bottom|center|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:px|%))$/i

function none(value: string | undefined): boolean {
  return !value || value === 'none'
}

function zero(value: string | undefined): boolean {
  if (!value) return true
  return /^0(?:\.0+)?(?:px|%)?$/.test(value.trim())
}

function matrix(value: string | undefined): DOMMatrixReadOnly | null {
  if (!value || value === 'none') return null
  try {
    const result = new DOMMatrixReadOnly(value)
    if (
      !result.is2D ||
      ![result.a, result.b, result.c, result.d, result.e, result.f].every(Number.isFinite)
    )
      return null
    return result
  } catch {
    return null
  }
}

function hasOwnUnsupportedPaint(style: CSSStyleDeclaration): boolean {
  const edges = [
    style.borderTopWidth,
    style.borderRightWidth,
    style.borderBottomWidth,
    style.borderLeftWidth,
    style.paddingTop,
    style.paddingRight,
    style.paddingBottom,
    style.paddingLeft,
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ]
  const transparent = style.backgroundColor
  const position = style.objectPosition.trim().split(/\s+/)
  return (
    edges.some((value) => !zero(value)) ||
    !none(style.backgroundImage) ||
    (!!transparent && transparent !== 'transparent' && transparent !== 'rgba(0, 0, 0, 0)') ||
    !none(style.boxShadow) ||
    !none(style.filter) ||
    !none(style.backdropFilter) ||
    !none(style.getPropertyValue('-webkit-backdrop-filter')) ||
    !none(style.clipPath) ||
    !none(style.getPropertyValue('-webkit-clip-path')) ||
    !none(style.maskImage) ||
    !none(style.getPropertyValue('-webkit-mask-image')) ||
    (!!style.mixBlendMode && style.mixBlendMode !== 'normal') ||
    !none(style.rotate) ||
    !none(style.scale) ||
    !isSupportedIndividualTranslate(style.translate) ||
    (!!style.imageRendering && style.imageRendering !== 'auto') ||
    style.objectFit !== 'fill' ||
    position.length !== 2 ||
    position.some((value) => !positioning.test(value))
  )
}

/**
 * Prove a leaf image's CSS transform is a pure quarter turn that can be
 * rasterized in its measured visual bounds. Unknown or decorated cases must
 * retain the caller's existing native-HTML fallback.
 */
export function inspectQuarterTurnImage({
  element,
  style,
  root,
  bounds,
  readStyle,
}: InspectOptions): QuarterTurnImagePlan | null {
  if (!(element instanceof HTMLImageElement) || !root.contains(element) || element.hasChildNodes())
    return null
  if (hasOwnUnsupportedPaint(style)) return null
  for (const pseudo of ['::before', '::after']) {
    const content = readStyle(element, pseudo).content
    if (content && content !== 'none' && content !== 'normal') return null
  }

  const rotation = matrix(style.transform)
  if (
    !rotation ||
    Math.abs(rotation.a) > EPSILON ||
    Math.abs(rotation.d) > EPSILON ||
    Math.abs(Math.abs(rotation.b) - 1) > EPSILON ||
    Math.abs(rotation.c + rotation.b) > EPSILON
  )
    return null

  for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const ancestorStyle = readStyle(ancestor)
    if (
      !none(ancestorStyle.rotate) ||
      !none(ancestorStyle.scale) ||
      !isSupportedIndividualTranslate(ancestorStyle.translate) ||
      !none(ancestorStyle.perspective) ||
      !none(ancestorStyle.filter) ||
      !none(ancestorStyle.backdropFilter) ||
      !none(ancestorStyle.getPropertyValue('-webkit-backdrop-filter'))
    )
      return null
    if (ancestorStyle.transform && ancestorStyle.transform !== 'none') {
      const parentMatrix = matrix(ancestorStyle.transform)
      if (
        !parentMatrix ||
        Math.abs(parentMatrix.a - 1) > EPSILON ||
        Math.abs(parentMatrix.d - 1) > EPSILON ||
        Math.abs(parentMatrix.b) > EPSILON ||
        Math.abs(parentMatrix.c) > EPSILON
      )
        return null
    }
    if (ancestor === root) break
  }

  const width = Number.parseFloat(style.width)
  const height = Number.parseFloat(style.height)
  if (
    ![width, height, bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    Math.abs(bounds.width - height) > GEOMETRY_TOLERANCE ||
    Math.abs(bounds.height - width) > GEOMETRY_TOLERANCE
  )
    return null
  return { width, height, direction: rotation.b > 0 ? 1 : -1 }
}

interface PaintOptions {
  image: HTMLImageElement
  plan: QuarterTurnImagePlan
  ratio: number
  style: CSSStyleDeclaration
  issues: Set<string>
}

/** Rasterize object-fit in the original box, then rotate its origin-clean bitmap. */
export function paintQuarterTurnImage({
  image,
  plan,
  ratio,
  style,
  issues,
}: PaintOptions): HTMLCanvasElement | null {
  const { width, height, direction } = plan
  if (
    ![width, height, ratio].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    ratio <= 0 ||
    style.objectFit !== 'fill' ||
    (direction !== 1 && direction !== -1)
  )
    return null
  const widthPixels = Math.ceil(width * ratio)
  const heightPixels = Math.ceil(height * ratio)
  if (widthPixels > MAX_SIDE || heightPixels > MAX_SIDE || widthPixels * heightPixels > MAX_PIXELS)
    return null

  const imageIssues = new Set<string>()
  try {
    // paintImage performs the origin-clean check before this result is cached.
    const source = paintImage(image, width, height, ratio, style, imageIssues)
    for (const issue of imageIssues) issues.add(issue)
    if (imageIssues.size) return null
    const result = document.createElement('canvas')
    result.width = source.height
    result.height = source.width
    const context = result.getContext('2d')
    if (!context) return null
    if (direction === 1) {
      context.translate(result.width, 0)
      context.rotate(Math.PI / 2)
    } else {
      context.translate(0, result.height)
      context.rotate(-Math.PI / 2)
    }
    context.drawImage(source, 0, 0)
    return result
  } catch {
    for (const issue of imageIssues) issues.add(issue)
    return null
  }
}
