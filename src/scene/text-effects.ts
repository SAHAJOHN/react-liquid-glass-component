import { paintGradient, splitCss } from './paint-box'
import {
  paintText,
  type TextDecorationLine,
  type TextDecorationPlan,
  type TextDecorationStyle,
  type TextPaintOptions,
} from './paint-content'
import type { SceneRect } from './types'

export type { TextDecorationLine, TextDecorationPlan, TextDecorationStyle } from './paint-content'

interface Insets {
  left: number
  top: number
  right: number
  bottom: number
}

type ShadowSpec = { color: string; x: number; y: number; blur: number }
type StrokeSpec = { color: string; width: number }
export interface SupportedTextEffect {
  kind: 'gradient' | 'shadow' | 'stroke' | 'combined' | 'decoration'
  fill: string
  insets: Insets
  image?: string
  shadow?: ShadowSpec
  shadows?: ShadowSpec[]
  stroke?: StrokeSpec
  decoration?: TextDecorationPlan
}
export type TextEffectInspection = SupportedTextEffect | { kind: 'none' } | { kind: 'unsupported' }

function parseShadow(input: string): ShadowSpec | null {
  const parts = splitCss(input)
  if (parts.length !== 1) return null
  const tokens = parts[0]?.match(/[^\s(]+\([^)]*\)|[^\s]+/g) ?? []
  const lengths = tokens.filter((part) => /^-?(?:\d+\.?\d*|\.\d+)px$/.test(part))
  const colors = tokens.filter((part) => !/^-?(?:\d+\.?\d*|\.\d+)px$/.test(part))
  if (lengths.length < 2 || lengths.length > 3 || colors.length !== 1 || !color(colors[0] ?? ''))
    return null
  const [x = NaN, y = NaN, blur = 0] = lengths.map(Number.parseFloat)
  if (
    ![x, y, blur].every(Number.isFinite) ||
    Math.abs(x) > 128 ||
    Math.abs(y) > 128 ||
    blur < 0 ||
    blur > 64
  )
    return null
  return { color: colors[0] ?? '', x, y, blur }
}

function value(style: CSSStyleDeclaration, name: string): string {
  return style.getPropertyValue(name).trim()
}

function absent(input: string, initial: string): boolean {
  return !input || input === initial
}

function color(input: string): boolean {
  try {
    return !!input && typeof CSS !== 'undefined' && CSS.supports('color', input)
  } catch {
    return false
  }
}

const decorationLines: TextDecorationLine[] = ['underline', 'line-through', 'overline']
const pxLength = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)px$/

/**
 * Recognize only solid, non-skipping decoration lines whose thickness and
 * underline offset are explicit pixels. Returns 'unsupported' for any other
 * decoration present alongside a text effect, so callers keep native fallback
 * instead of painting a line the browser would position or dash differently.
 */
export function inspectTextDecoration(
  style: CSSStyleDeclaration
): TextDecorationPlan | null | 'unsupported' {
  const line = (value(style, 'text-decoration-line') || style.textDecorationLine || '')
    .trim()
    .toLowerCase()
  if (!line || line === 'none') return null
  const tokens = line.split(/\s+/)
  if (
    tokens.includes('none') ||
    tokens.some((token) => !decorationLines.includes(token as TextDecorationLine))
  )
    return 'unsupported'
  const lines = decorationLines.filter((name) => tokens.includes(name))
  const decorationStyle = value(style, 'text-decoration-style').trim().toLowerCase()
  if (decorationStyle && !['solid', 'dotted', 'dashed', 'wavy'].includes(decorationStyle))
    return 'unsupported'
  const resolvedStyle: TextDecorationStyle =
    decorationStyle === 'dotted' || decorationStyle === 'dashed' || decorationStyle === 'wavy'
      ? decorationStyle
      : 'solid'
  const skipInk = (value(style, 'text-decoration-skip-ink') || '').trim().toLowerCase()
  if (skipInk && skipInk !== 'none') return 'unsupported'
  const thicknessRaw = (value(style, 'text-decoration-thickness') || '').trim()
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)px$/.test(thicknessRaw)) return 'unsupported'
  const thickness = Number.parseFloat(thicknessRaw)
  if (!Number.isFinite(thickness) || thickness <= 0 || thickness > 64) return 'unsupported'
  let offset = 0
  if (lines.includes('underline')) {
    const position = (value(style, 'text-underline-position') || '').trim().toLowerCase()
    if (position && position !== 'auto') return 'unsupported'
    const offsetRaw = (value(style, 'text-underline-offset') || '').trim()
    if (!pxLength.test(offsetRaw)) return 'unsupported'
    offset = Number.parseFloat(offsetRaw)
    if (!Number.isFinite(offset) || Math.abs(offset) > 256) return 'unsupported'
  }
  const colorRaw = (value(style, 'text-decoration-color') || '').trim().toLowerCase()
  let resolvedColor = colorRaw
  if (!resolvedColor || resolvedColor === 'currentcolor') {
    resolvedColor = (value(style, 'color') || style.color || '').trim()
    if (!color(resolvedColor)) return 'unsupported'
  } else if (!color(colorRaw)) return 'unsupported'
  return { lines, style: resolvedStyle, color: resolvedColor, thickness, offset }
}

function singleTextLeaf(element: HTMLElement): boolean {
  let found = 0
  for (const child of element.childNodes) {
    if (child instanceof Text) {
      if (child.data.trim()) found += 1
    } else if (child instanceof Element) return false
  }
  if (found !== 1) return false
  try {
    for (const name of ['::before', '::after']) {
      const content = getComputedStyle(element, name).content
      if (content && content !== 'none' && content !== 'normal') return false
    }
  } catch {
    return false
  }
  return true
}

/**
 * Recognize only single-leaf text effects whose entire paint is reproducible in a bounded bitmap.
 * Callers must retain native fallback for `unsupported` and draw a gradient-clipped box only as
 * text, never as an ordinary background. The effect is never inferred from an ancestor.
 */
export function inspectTextEffect(
  element: HTMLElement,
  style: CSSStyleDeclaration
): TextEffectInspection {
  const clip = value(style, 'background-clip') || style.backgroundClip
  const shadow = value(style, 'text-shadow') || style.textShadow
  const widthValue = value(style, '-webkit-text-stroke-width')
  const width = widthValue ? Number.parseFloat(widthValue) : 0
  const hasGradient = clip === 'text'
  const hasShadow = !!shadow && shadow !== 'none'
  const hasStroke = !!widthValue && Number.isFinite(width) && width > 0
  if (!hasGradient && !hasShadow && !hasStroke) {
    return widthValue && (!Number.isFinite(width) || width < 0)
      ? { kind: 'unsupported' }
      : { kind: 'none' }
  }
  if (
    !singleTextLeaf(element) ||
    !absent(value(style, 'text-emphasis-style'), 'none') ||
    !absent(value(style, 'background-attachment'), 'scroll')
  )
    return { kind: 'unsupported' }
  const fill = value(style, '-webkit-text-fill-color') || style.color
  const fontSize = Number.parseFloat(value(style, 'font-size') || style.fontSize)
  if (!Number.isFinite(fontSize) || fontSize <= 0 || fontSize > 256) return { kind: 'unsupported' }
  const decorationResult = inspectTextDecoration(style)
  if (decorationResult === 'unsupported') return { kind: 'unsupported' }
  const decoration = decorationResult ?? undefined
  // Room for glyph overhang as well as subpixel antialiasing. Very unusual
  // fonts can exceed an em, so callers should retain a native fallback for
  // untrusted or explicitly overflowing text.
  const glyphInset = Math.ceil(fontSize + 2)
  let image: string | undefined
  if (hasGradient) {
    image = value(style, 'background-image') || style.backgroundImage
    const bg = value(style, 'background-color') || style.backgroundColor
    if (
      !/^(?:repeating-)?(?:linear|radial|conic)-gradient\(/.test(image) ||
      splitCss(image).length !== 1 ||
      !/^(?:transparent|rgba\(0,\s*0,\s*0,\s*0\))$/.test(fill) ||
      !/^(?:transparent|rgba\(0,\s*0,\s*0,\s*0\))$/.test(bg) ||
      !['', 'auto', 'auto auto'].includes(value(style, 'background-size')) ||
      !['', '0% 0%', '0px 0px'].includes(value(style, 'background-position')) ||
      !['', 'repeat'].includes(value(style, 'background-repeat')) ||
      !['', 'padding-box'].includes(value(style, 'background-origin')) ||
      ['top', 'right', 'bottom', 'left'].some((side) =>
        [value(style, `padding-${side}`), value(style, `border-${side}-width`)].some(
          (part) => !!part && Number.parseFloat(part) !== 0
        )
      )
    )
      return { kind: 'unsupported' }
  } else if (!color(fill)) return { kind: 'unsupported' }

  const shadowSpecs: ShadowSpec[] = []
  if (hasShadow) {
    const parts = splitCss(shadow)
    if (!parts.length || parts.length > 4) return { kind: 'unsupported' }
    for (const part of parts) {
      const parsed = parseShadow(part)
      if (!parsed) return { kind: 'unsupported' }
      shadowSpecs.push(parsed)
    }
  }
  let strokeSpec: StrokeSpec | undefined
  if (hasStroke) {
    const strokeColor = value(style, '-webkit-text-stroke-color')
    if (!/^\d+(?:\.\d+)?px$/.test(widthValue) || width > 32 || !color(strokeColor))
      return { kind: 'unsupported' }
    strokeSpec = { width, color: strokeColor }
  }
  const count = Number(hasGradient) + Number(hasShadow) + Number(hasStroke)
  const kind = count > 1 ? 'combined' : hasGradient ? 'gradient' : hasShadow ? 'shadow' : 'stroke'
  const insets: Insets = {
    left: glyphInset,
    top: glyphInset,
    right: glyphInset,
    bottom: glyphInset,
  }
  for (const shadowSpec of shadowSpecs) {
    const radius = Math.ceil(shadowSpec.blur * 2 + glyphInset)
    insets.left = Math.max(insets.left, radius - shadowSpec.x)
    insets.top = Math.max(insets.top, radius - shadowSpec.y)
    insets.right = Math.max(insets.right, radius + shadowSpec.x)
    insets.bottom = Math.max(insets.bottom, radius + shadowSpec.y)
  }
  if (strokeSpec) {
    const inset = Math.ceil(strokeSpec.width / 2 + glyphInset)
    insets.left = Math.max(insets.left, inset)
    insets.right = Math.max(insets.right, inset)
    insets.top = Math.max(insets.top, inset)
    insets.bottom = Math.max(insets.bottom, inset)
  }
  if (decoration) {
    const reach = decoration.style === 'wavy' ? Math.ceil(decoration.thickness * 1.5) : 0
    if (decoration.lines.includes('underline')) {
      if (decoration.offset > 0)
        insets.bottom = Math.max(
          insets.bottom,
          Math.ceil(decoration.offset + decoration.thickness + 2) + reach
        )
      else if (decoration.offset < 0)
        insets.top = Math.max(insets.top, Math.ceil(-decoration.offset + 2) + reach)
    }
    if (decoration.lines.includes('overline'))
      insets.top = Math.max(insets.top, Math.ceil(fontSize + decoration.thickness + 2) + reach)
    if (decoration.lines.includes('line-through')) {
      insets.top = Math.max(insets.top, reach + Math.ceil(fontSize))
      insets.bottom = Math.max(insets.bottom, reach + Math.ceil(fontSize * 0.4))
    }
  }
  return {
    kind,
    fill,
    insets,
    ...(image ? { image } : {}),
    ...(shadowSpecs.length ? { shadow: shadowSpecs[0], shadows: shadowSpecs } : {}),
    ...(strokeSpec ? { stroke: strokeSpec } : {}),
    ...(decoration ? { decoration } : {}),
  }
}

/**
 * Plain decoration on a proven single text leaf. Ancestor decorations,
 * emphasis and any gradient/shadow/stroke effect keep the existing paths.
 */
export function inspectPlainDecorationEffect(
  element: HTMLElement,
  style: CSSStyleDeclaration,
  readStyle: (element: Element) => CSSStyleDeclaration = (target) =>
    getComputedStyle(target as HTMLElement),
  root?: Element
): SupportedTextEffect | null {
  try {
    if (!singleTextLeaf(element)) return null
    if (
      !absent(value(style, 'text-emphasis-style'), 'none') ||
      !absent(value(style, 'background-attachment'), 'scroll') ||
      (value(style, 'background-clip') || style.backgroundClip) === 'text'
    )
      return null
    const shadow = value(style, 'text-shadow') || style.textShadow
    if (shadow && shadow !== 'none') return null
    const strokeWidth = value(style, '-webkit-text-stroke-width')
    if (strokeWidth && Number.parseFloat(strokeWidth) > 0) return null
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const ancestorStyle = readStyle(ancestor)
      const line = (
        value(ancestorStyle, 'text-decoration-line') ||
        ancestorStyle.textDecorationLine ||
        ''
      )
        .trim()
        .toLowerCase()
      if (line && line !== 'none') return null
      if (root && ancestor === root) break
      if (!root && !ancestor.parentElement) break
    }
    const decoration = inspectTextDecoration(style)
    if (!decoration || decoration === 'unsupported') return null
    const fontSize = Number.parseFloat(value(style, 'font-size') || style.fontSize)
    if (!Number.isFinite(fontSize) || fontSize <= 0 || fontSize > 256) return null
    const fill = value(style, '-webkit-text-fill-color') || style.color
    if (!color(fill)) return null
    const glyphInset = Math.ceil(fontSize + 2)
    const insets: Insets = {
      left: glyphInset,
      top: glyphInset,
      right: glyphInset,
      bottom: glyphInset,
    }
    const reach = decoration.style === 'wavy' ? Math.ceil(decoration.thickness * 1.5) : 0
    if (decoration.lines.includes('underline')) {
      if (decoration.offset > 0)
        insets.bottom = Math.max(
          insets.bottom,
          Math.ceil(decoration.offset + decoration.thickness + 2) + reach
        )
      else if (decoration.offset < 0)
        insets.top = Math.max(insets.top, Math.ceil(-decoration.offset + 2) + reach)
    }
    if (decoration.lines.includes('overline'))
      insets.top = Math.max(insets.top, Math.ceil(fontSize + decoration.thickness + 2) + reach)
    return { kind: 'decoration', fill, insets, decoration }
  } catch {
    return null
  }
}

/** Fit the padded bitmap into the same texture and pixel limits as scene text. */
export function textEffectRasterRatio(
  bounds: DOMRect,
  scaleX: number,
  scaleY: number,
  pixelRatio: number,
  effect: SupportedTextEffect
): number | null {
  const { left, top, right, bottom } = effect.insets
  const width = bounds.width / scaleX + left + right
  const height = bounds.height / scaleY + top + bottom
  if (
    ![bounds.width, bounds.height, scaleX, scaleY, pixelRatio, width, height].every(
      Number.isFinite
    ) ||
    bounds.width <= 0 ||
    bounds.height <= 0 ||
    scaleX <= 0 ||
    scaleY <= 0 ||
    pixelRatio <= 0 ||
    width <= 0 ||
    height <= 0
  )
    return null
  // Rounding the backing dimensions up must not push the bitmap over its limit.
  const maxDimension = 4095
  const maxPixels = 1_995_000
  return Math.min(
    pixelRatio,
    maxDimension / width,
    maxDimension / height,
    Math.sqrt(maxPixels / (width * height))
  )
}

export interface TextEffectGeometry {
  rect: SceneRect
  cacheKey: string
  gradient?: { offsetX: number; offsetY: number; width: number; height: number }
}

/** Measure a bounded effect and a stable bitmap key before performing any canvas allocation. */
export function textEffectGeometry(
  bounds: DOMRect,
  owner: HTMLElement,
  ratio: number,
  scaleX: number,
  scaleY: number,
  effect: SupportedTextEffect
): TextEffectGeometry | null {
  if (
    ![bounds.left, bounds.top, bounds.width, bounds.height, ratio, scaleX, scaleY].every(
      Number.isFinite
    ) ||
    bounds.width <= 0 ||
    bounds.height <= 0 ||
    ratio <= 0 ||
    scaleX <= 0 ||
    scaleY <= 0
  )
    return null
  const inset = effect.insets
  const width = Math.ceil((bounds.width / scaleX + inset.left + inset.right) * ratio)
  const height = Math.ceil((bounds.height / scaleY + inset.top + inset.bottom) * ratio)
  if (width <= 0 || height <= 0 || width > 4096 || height > 4096 || width * height > 2_000_000)
    return null
  let gradient: TextEffectGeometry['gradient']
  if (effect.image) {
    const ownerRect = owner.getBoundingClientRect()
    if (
      ![ownerRect.left, ownerRect.top, ownerRect.width, ownerRect.height].every(Number.isFinite) ||
      ownerRect.width <= 0 ||
      ownerRect.height <= 0
    )
      return null
    gradient = {
      offsetX: (ownerRect.left - bounds.left) / scaleX + inset.left,
      offsetY: (ownerRect.top - bounds.top) / scaleY + inset.top,
      width: ownerRect.width / scaleX,
      height: ownerRect.height / scaleY,
    }
  }
  return {
    rect: {
      x: bounds.left - inset.left * scaleX,
      y: bounds.top - inset.top * scaleY,
      width: bounds.width + (inset.left + inset.right) * scaleX,
      height: bounds.height + (inset.top + inset.bottom) * scaleY,
    },
    cacheKey: `${JSON.stringify(effect)}|${JSON.stringify(gradient)}`,
    ...(gradient ? { gradient } : {}),
  }
}

/** Produce the bitmap for an already-inspected text effect, or null if painting fails. */
export function paintTextEffect(
  node: Text,
  bounds: DOMRect,
  owner: HTMLElement,
  style: CSSStyleDeclaration,
  ratio: number,
  scaleX: number,
  scaleY: number,
  effect: SupportedTextEffect
): { bitmap: HTMLCanvasElement; rect: SceneRect; cacheKey: string } | null {
  const geometry = textEffectGeometry(bounds, owner, ratio, scaleX, scaleY, effect)
  if (!geometry) return null
  const baseOptions: TextPaintOptions = {
    insets: effect.insets,
    verifyBounds: true,
  }
  const applyGradient = (bitmap: HTMLCanvasElement): boolean => {
    if (!effect.image) return true
    const context = bitmap.getContext('2d')
    const gradient = geometry.gradient
    if (!context || !gradient) return false
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.globalCompositeOperation = 'source-in'
    context.translate(gradient.offsetX, gradient.offsetY)
    return paintGradient(context, effect.image, gradient.width, gradient.height)
  }
  try {
    const shadows = effect.shadows ?? (effect.shadow ? [effect.shadow] : [])
    const decoration = effect.decoration
    if (!effect.image && !effect.stroke && shadows.length === 1 && effect.shadow) {
      const bitmap = paintText(node, bounds, style, ratio, scaleX, scaleY, {
        ...baseOptions,
        fill: effect.fill,
        shadow: effect.shadow,
        ...(decoration ? { decoration } : {}),
      })
      return { bitmap, rect: geometry.rect, cacheKey: geometry.cacheKey }
    }
    if (!effect.image && !shadows.length && effect.stroke) {
      const bitmap = paintText(node, bounds, style, ratio, scaleX, scaleY, {
        ...baseOptions,
        fill: effect.fill,
        stroke: effect.stroke,
        ...(decoration ? { decoration } : {}),
      })
      return { bitmap, rect: geometry.rect, cacheKey: geometry.cacheKey }
    }
    const fillBitmap = paintText(node, bounds, style, ratio, scaleX, scaleY, {
      ...baseOptions,
      fill: effect.image ? '#fff' : effect.fill,
      suppressLegacyDecoration: true,
    })
    if (!applyGradient(fillBitmap)) return null
    if (!shadows.length && !effect.stroke && !decoration)
      return { bitmap: fillBitmap, rect: geometry.rect, cacheKey: geometry.cacheKey }
    const result = document.createElement('canvas')
    result.width = fillBitmap.width
    result.height = fillBitmap.height
    const context = result.getContext('2d')
    if (!context) return null
    for (const shadow of shadows) {
      const shadowBitmap = paintText(node, bounds, style, ratio, scaleX, scaleY, {
        ...baseOptions,
        fill: shadow.color,
        shadow,
        ...(effect.stroke ? { stroke: { color: shadow.color, width: effect.stroke.width } } : {}),
        ...(decoration ? { decoration: { ...decoration, color: shadow.color } } : {}),
      })
      context.drawImage(shadowBitmap, 0, 0)
    }
    context.drawImage(fillBitmap, 0, 0)
    if (decoration) {
      const decorationBitmap = paintText(node, bounds, style, ratio, scaleX, scaleY, {
        ...baseOptions,
        fill: 'rgba(0, 0, 0, 0)',
        decoration,
      })
      context.drawImage(decorationBitmap, 0, 0)
    }
    if (effect.stroke) {
      const strokeBitmap = paintText(node, bounds, style, ratio, scaleX, scaleY, {
        ...baseOptions,
        fill: 'rgba(0, 0, 0, 0)',
        stroke: effect.stroke,
      })
      context.drawImage(strokeBitmap, 0, 0)
    }
    return { bitmap: result, rect: geometry.rect, cacheKey: geometry.cacheKey }
  } catch {
    return null
  }
}
