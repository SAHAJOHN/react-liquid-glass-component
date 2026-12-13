import { paintImage } from './paint-content'
import { parseCssBlur } from './css-blur'
import { canPaintSubtreeMask, paintSubtreeMask } from './subtree-mask'
import { isSupportedIndividualTranslate } from './translate'

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

interface LinearMatrix {
  a: number
  b: number
  c: number
  d: number
}

export interface AffineImageWrapperPlan {
  image: HTMLImageElement
  imageStyle: CSSStyleDeclaration
  width: number
  height: number
  imageX: number
  imageY: number
  imageWidth: number
  imageHeight: number
  matrix: LinearMatrix
  minX: number
  minY: number
  outputWidth: number
  outputHeight: number
  clipShape: 'rect' | 'circle'
  maskStyle?: CSSStyleDeclaration
  imageMaskStyle?: CSSStyleDeclaration
}

interface InspectOptions {
  element: Element
  root: HTMLElement
  readStyle: StyleReader
  readRect: (element: Element) => DOMRect
}

interface PaintOptions {
  plan: AffineImageWrapperPlan
  image: HTMLImageElement
  ratio: number
  issues: Set<string>
}

const EPSILON = 0.000001
const TOLERANCE = 0.15
const MAX_SIDE = 4096
const MAX_PIXELS = 2_000_000
const MAX_COMBINED_PIXELS = 3_000_000
const positionPart = /^(?:left|right|top|bottom|center|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:px|%))$/i

function none(value: string | undefined): boolean {
  return !value || value === 'none'
}

function identityAncestorFilter(value: string | undefined): boolean {
  return none(value) || parseCssBlur(value) === 0
}

function zero(value: string | undefined): boolean {
  return !value || /^0(?:\.0+)?(?:px|%)?$/.test(value.trim())
}

function resolvedLength(value: string): number | null {
  if (!/^[+]?(?:\d+(?:\.\d*)?|\.\d+)px$/i.test(value.trim())) return null
  const number = Number.parseFloat(value)
  return Number.isFinite(number) && number > 0 ? number : null
}

function angle(value: string | undefined): number | null {
  if (none(value)) return 0
  const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(deg|rad|grad|turn)$/i.exec(value?.trim() ?? '')
  if (!match?.[1] || !match[2]) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount)) return null
  const unit = match[2].toLowerCase()
  return (
    amount *
    (unit === 'deg'
      ? Math.PI / 180
      : unit === 'grad'
        ? Math.PI / 200
        : unit === 'turn'
          ? 2 * Math.PI
          : 1)
  )
}

function scale(value: string | undefined): [number, number] | null {
  if (none(value)) return [1, 1]
  const values = (value ?? '').trim().split(/\s+/)
  if (values.length > 2 || values.some((part) => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(part)))
    return null
  const x = Number(values[0])
  const y = Number(values[1] ?? values[0])
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null
}

function linearTransform(style: CSSStyleDeclaration): LinearMatrix | null {
  if (
    !none(style.perspective) ||
    style.transformStyle === 'preserve-3d' ||
    !isSupportedIndividualTranslate(style.translate)
  )
    return null
  const rotation = angle(style.rotate)
  const scales = scale(style.scale)
  if (rotation === null || !scales) return null
  let matrix: DOMMatrixReadOnly
  try {
    matrix = new DOMMatrixReadOnly(none(style.transform) ? undefined : style.transform)
  } catch {
    return null
  }
  if (
    !matrix.is2D ||
    ![matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].every(Number.isFinite)
  )
    return null
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)
  const [sx, sy] = scales
  const a = cos * sx * matrix.a - sin * sy * matrix.b
  const b = sin * sx * matrix.a + cos * sy * matrix.b
  const c = cos * sx * matrix.c - sin * sy * matrix.d
  const d = sin * sx * matrix.c + cos * sy * matrix.d
  return [a, b, c, d].every(Number.isFinite) && Math.abs(a * d - b * c) > EPSILON
    ? { a, b, c, d }
    : null
}

function uniformPositiveScale(style: CSSStyleDeclaration): number | null {
  const matrix = linearTransform(style)
  if (
    !matrix ||
    matrix.a <= 0 ||
    Math.abs(matrix.b) >= EPSILON ||
    Math.abs(matrix.c) >= EPSILON ||
    Math.abs(matrix.a - matrix.d) >= EPSILON
  )
    return null
  return matrix.a
}

function noExternalPaint(
  style: CSSStyleDeclaration,
  allowMask = false,
  allowCircularRadius = false
): boolean {
  const edges = [
    style.borderTopWidth,
    style.borderRightWidth,
    style.borderBottomWidth,
    style.borderLeftWidth,
    style.paddingTop,
    style.paddingRight,
    style.paddingBottom,
    style.paddingLeft,
  ]
  const radii = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ]
  const corners = [
    'corner-shape',
    'corner-top-left-shape',
    'corner-top-right-shape',
    'corner-bottom-right-shape',
    'corner-bottom-left-shape',
  ]
  const zoom = style.getPropertyValue('zoom').trim()
  const contentVisibility =
    style.contentVisibility || style.getPropertyValue('content-visibility').trim()
  return (
    edges.every(zero) &&
    (allowCircularRadius
      ? radii.every((value) => /^(?:50%)(?:\s+50%)?$/.test(value.trim())) &&
        corners.every((name) =>
          ['', 'round', 'superellipse(1)'].includes(style.getPropertyValue(name).trim())
        )
      : radii.every(zero)) &&
    (!style.backgroundColor ||
      ['transparent', 'rgba(0, 0, 0, 0)'].includes(style.backgroundColor)) &&
    none(style.backgroundImage) &&
    none(style.boxShadow) &&
    none(style.filter) &&
    none(style.backdropFilter) &&
    none(style.getPropertyValue('-webkit-backdrop-filter')) &&
    none(style.clipPath) &&
    none(style.getPropertyValue('-webkit-clip-path')) &&
    (allowMask || none(style.maskImage)) &&
    (allowMask || none(style.getPropertyValue('-webkit-mask-image'))) &&
    none(style.getPropertyValue('mask-border-source')) &&
    none(style.getPropertyValue('-webkit-mask-box-image-source')) &&
    (!style.mixBlendMode || style.mixBlendMode === 'normal') &&
    (!style.outlineStyle || style.outlineStyle === 'none') &&
    (!style.borderImageSource || style.borderImageSource === 'none') &&
    (!contentVisibility || contentVisibility === 'visible') &&
    (!zoom || ['normal', '1', '100%'].includes(zoom))
  )
}

function noGeneratedContent(element: Element, readStyle: StyleReader): boolean {
  return (['::before', '::after'] as const).every((pseudo) => {
    const content = readStyle(element, pseudo).content
    return !content || content === 'none' || content === 'normal'
  })
}

function corners(matrix: LinearMatrix, width: number, height: number) {
  const xs = [0, matrix.a * width, matrix.c * height, matrix.a * width + matrix.c * height]
  const ys = [0, matrix.b * width, matrix.d * height, matrix.b * width + matrix.d * height]
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { minX, minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY }
}

/** A successful plan describes the whole clipped image in viewport-aligned coordinates. */
export function inspectAffineImageWrapper({
  element,
  root,
  readStyle,
  readRect,
}: InspectOptions): AffineImageWrapperPlan | null {
  if (
    !(element instanceof HTMLElement) ||
    !root.contains(element) ||
    element.shadowRoot ||
    element.localName.includes('-') ||
    element.hasAttribute('data-liquid-glass-ignore') ||
    element.hasAttribute('data-liquid-glass-foreground') ||
    element.hasAttribute('data-liquid-glass-scene') ||
    element.hasAttribute('popover')
  )
    return null
  const directImage = element instanceof HTMLImageElement
  if (
    !directImage &&
    (element.childNodes.length !== 1 || !(element.firstChild instanceof HTMLImageElement))
  )
    return null
  const image = directImage ? element : element.firstChild
  if (
    !(image instanceof HTMLImageElement) ||
    image.hasChildNodes() ||
    image.shadowRoot ||
    image.hasAttribute('data-liquid-glass-ignore') ||
    image.hasAttribute('data-liquid-glass-foreground')
  )
    return null
  const style = readStyle(element)
  const imageStyle = readStyle(image)
  const hasMask = !none(style.maskImage) || !none(style.getPropertyValue('-webkit-mask-image'))
  const hasImageMask =
    !directImage &&
    (!none(imageStyle.maskImage) || !none(imageStyle.getPropertyValue('-webkit-mask-image')))
  const clipMargin = style.getPropertyValue('overflow-clip-margin').trim()
  const clippedOverflow =
    ['hidden', 'clip'].includes(style.overflowX) && ['hidden', 'clip'].includes(style.overflowY)
  const visibleOverflow = style.overflowX === 'visible' && style.overflowY === 'visible'
  const circular =
    directImage &&
    [
      style.borderTopLeftRadius,
      style.borderTopRightRadius,
      style.borderBottomRightRadius,
      style.borderBottomLeftRadius,
    ].every((value) => /^(?:50%)(?:\s+50%)?$/.test(value.trim()))
  if (
    (!directImage && !hasMask && !clippedOverflow && !visibleOverflow) ||
    (!directImage && clipMargin && !zero(clipMargin)) ||
    !noExternalPaint(style, hasMask, circular) ||
    (circular && hasMask) ||
    (!directImage && !noExternalPaint(imageStyle, hasImageMask)) ||
    !noGeneratedContent(element, readStyle) ||
    !noGeneratedContent(image, readStyle) ||
    (!directImage && !none(imageStyle.transform)) ||
    (!directImage && !none(imageStyle.rotate)) ||
    (!directImage && !none(imageStyle.scale)) ||
    (!directImage && !none(imageStyle.translate)) ||
    imageStyle.position === 'fixed' ||
    imageStyle.position === 'sticky' ||
    (!directImage &&
      imageStyle.position === 'absolute' &&
      style.position === 'static' &&
      none(style.transform) &&
      none(style.translate) &&
      none(style.rotate) &&
      none(style.scale)) ||
    (!directImage && Number.parseFloat(imageStyle.opacity) !== 1) ||
    style.visibility !== 'visible' ||
    imageStyle.visibility !== 'visible' ||
    (imageStyle.imageRendering && imageStyle.imageRendering !== 'auto') ||
    !['fill', 'contain', 'cover', 'none', 'scale-down'].includes(imageStyle.objectFit)
  )
    return null
  const position = imageStyle.objectPosition.trim().split(/\s+/)
  if (position.length !== 2 || position.some((part) => !positionPart.test(part))) return null

  let ancestorScale = 1
  for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const parentStyle = readStyle(ancestor)
    const scale = uniformPositiveScale(parentStyle)
    const zoom = parentStyle.getPropertyValue('zoom').trim()
    const contentVisibility =
      parentStyle.contentVisibility || parentStyle.getPropertyValue('content-visibility').trim()
    if (
      scale === null ||
      !identityAncestorFilter(parentStyle.filter) ||
      !none(parentStyle.backdropFilter) ||
      !none(parentStyle.getPropertyValue('-webkit-backdrop-filter')) ||
      (contentVisibility && contentVisibility !== 'visible') ||
      (zoom && !['normal', '1', '100%'].includes(zoom))
    )
      return null
    ancestorScale *= scale
    if (!Number.isFinite(ancestorScale) || ancestorScale <= 0) return null
    if (ancestor === root) break
    if (!ancestor.parentElement) return null
  }

  const localMatrix = linearTransform(style)
  const matrix = localMatrix && {
    a: localMatrix.a * ancestorScale,
    b: localMatrix.b * ancestorScale,
    c: localMatrix.c * ancestorScale,
    d: localMatrix.d * ancestorScale,
  }
  const width = resolvedLength(style.width)
  const height = resolvedLength(style.height)
  const imageWidth = resolvedLength(imageStyle.width)
  const imageHeight = resolvedLength(imageStyle.height)
  if (!matrix || !width || !height || !imageWidth || !imageHeight) return null
  if (circular && Math.abs(width - height) > EPSILON) return null
  if (hasMask && !canPaintSubtreeMask(style, width, height, 1)) return null
  if (hasImageMask && !canPaintSubtreeMask(imageStyle, imageWidth, imageHeight, 1)) return null
  const bounds = readRect(element)
  const imageBounds = readRect(image)
  if (
    ![
      bounds.left,
      bounds.top,
      bounds.width,
      bounds.height,
      imageBounds.left,
      imageBounds.top,
      imageBounds.width,
      imageBounds.height,
    ].every(Number.isFinite)
  )
    return null
  const outer = corners(matrix, width, height)
  const child = corners(matrix, imageWidth, imageHeight)
  if (
    Math.abs(bounds.width - outer.width) > TOLERANCE ||
    Math.abs(bounds.height - outer.height) > TOLERANCE ||
    Math.abs(imageBounds.width - child.width) > TOLERANCE ||
    Math.abs(imageBounds.height - child.height) > TOLERANCE
  )
    return null
  const relativeX = imageBounds.left - bounds.left - child.minX + outer.minX
  const relativeY = imageBounds.top - bounds.top - child.minY + outer.minY
  const determinant = matrix.a * matrix.d - matrix.b * matrix.c
  const imageX = (matrix.d * relativeX - matrix.c * relativeY) / determinant
  const imageY = (-matrix.b * relativeX + matrix.a * relativeY) / determinant
  if (
    ![imageX, imageY, outer.minX, outer.minY, outer.width, outer.height].every(Number.isFinite) ||
    outer.width <= 0 ||
    outer.height <= 0 ||
    (!directImage &&
      !hasMask &&
      visibleOverflow &&
      (imageX < -EPSILON ||
        imageY < -EPSILON ||
        imageX + imageWidth > width + EPSILON ||
        imageY + imageHeight > height + EPSILON))
  )
    return null
  return {
    image,
    imageStyle,
    width,
    height,
    imageX,
    imageY,
    imageWidth,
    imageHeight,
    matrix,
    minX: outer.minX,
    minY: outer.minY,
    outputWidth: outer.width,
    outputHeight: outer.height,
    clipShape: circular ? 'circle' : 'rect',
    ...(hasMask ? { maskStyle: style } : {}),
    ...(hasImageMask ? { imageMaskStyle: imageStyle } : {}),
  }
}

/** Rasterize the image in its local clip and apply the wrapper's 2D transform. */
export function paintAffineImageWrapper({
  plan,
  image,
  ratio,
  issues,
}: PaintOptions): HTMLCanvasElement | null {
  if (!Number.isFinite(ratio) || ratio <= 0) return null
  const rasterSizes = [
    [Math.ceil(plan.outputWidth * ratio), Math.ceil(plan.outputHeight * ratio)],
    [Math.ceil(plan.imageWidth * ratio), Math.ceil(plan.imageHeight * ratio)],
    ...(plan.maskStyle
      ? [
          [Math.ceil(plan.width * ratio), Math.ceil(plan.height * ratio)],
          [Math.ceil(plan.width * ratio), Math.ceil(plan.height * ratio)],
        ]
      : []),
    ...(plan.imageMaskStyle
      ? [
          [Math.ceil(plan.imageWidth * ratio), Math.ceil(plan.imageHeight * ratio)],
          [Math.ceil(plan.imageWidth * ratio), Math.ceil(plan.imageHeight * ratio)],
        ]
      : []),
  ]
  if (
    rasterSizes.some(
      ([width, height]) =>
        !width || !height || width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS
    ) ||
    rasterSizes.reduce((total, [width = 0, height = 0]) => total + width * height, 0) >
      MAX_COMBINED_PIXELS
  )
    return null
  try {
    const sourceIssues = new Set<string>()
    let source = paintImage(
      image,
      plan.imageWidth,
      plan.imageHeight,
      ratio,
      plan.imageStyle,
      sourceIssues,
      { exactClip: plan.clipShape === 'circle' }
    )
    sourceIssues.forEach((issue) => issues.add(issue))
    if (sourceIssues.size) return null
    if (plan.imageMaskStyle) {
      const imageMask = paintSubtreeMask(
        plan.imageMaskStyle,
        plan.imageWidth,
        plan.imageHeight,
        ratio
      )
      if (!imageMask) return null
      const maskedImage = document.createElement('canvas')
      maskedImage.width = Math.ceil(plan.imageWidth * ratio)
      maskedImage.height = Math.ceil(plan.imageHeight * ratio)
      const imageContext = maskedImage.getContext('2d')
      if (!imageContext) return null
      imageContext.setTransform(ratio, 0, 0, ratio, 0, 0)
      imageContext.drawImage(source, 0, 0, plan.imageWidth, plan.imageHeight)
      imageContext.globalCompositeOperation = 'destination-in'
      imageContext.drawImage(imageMask, 0, 0, plan.imageWidth, plan.imageHeight)
      source = maskedImage
    }
    let paintSource = source
    if (plan.maskStyle) {
      const mask = paintSubtreeMask(plan.maskStyle, plan.width, plan.height, ratio)
      if (!mask) return null
      const masked = document.createElement('canvas')
      masked.width = Math.ceil(plan.width * ratio)
      masked.height = Math.ceil(plan.height * ratio)
      const maskContext = masked.getContext('2d')
      if (!maskContext) return null
      maskContext.setTransform(ratio, 0, 0, ratio, 0, 0)
      maskContext.drawImage(source, plan.imageX, plan.imageY, plan.imageWidth, plan.imageHeight)
      maskContext.globalCompositeOperation = 'destination-in'
      maskContext.drawImage(mask, 0, 0, plan.width, plan.height)
      paintSource = masked
    }
    const output = document.createElement('canvas')
    output.width = Math.ceil(plan.outputWidth * ratio)
    output.height = Math.ceil(plan.outputHeight * ratio)
    const context = output.getContext('2d')
    if (!context) return null
    const { a, b, c, d } = plan.matrix
    context.setTransform(
      a * ratio,
      b * ratio,
      c * ratio,
      d * ratio,
      -plan.minX * ratio,
      -plan.minY * ratio
    )
    context.beginPath()
    context.rect(0, 0, plan.width, plan.height)
    context.clip()
    if (plan.maskStyle) context.drawImage(paintSource, 0, 0, plan.width, plan.height)
    else context.drawImage(paintSource, plan.imageX, plan.imageY, plan.imageWidth, plan.imageHeight)
    return output
  } catch {
    return null
  }
}
