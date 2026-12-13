import { parseCssBlur } from './css-blur'
import { paintText, type TextPaintOptions } from './paint-content'
import { isSupportedIndividualTranslate } from './translate'
import type { SceneRect } from './types'

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

interface TextSegment {
  readonly node: Text
  readonly bounds: DOMRect
  readonly fragments: readonly DOMRect[]
}

interface TextInsets {
  left: number
  top: number
  right: number
  bottom: number
}

export interface BlurredTextInspection {
  readonly status: 'ready'
  readonly node: Text
  readonly segments: readonly TextSegment[]
  readonly style: CSSStyleDeclaration
  readonly bounds: DOMRect
  /** The unblurred bitmap's bounds in viewport CSS pixels, including glyph padding. */
  readonly sourceRect: SceneRect
  readonly insets: TextInsets
  readonly rasterScale: number
  readonly sigma: number
  /** Independent of sigma and absolute viewport position. */
  readonly cacheKey: string
}

export interface CachedBlurredTextBitmap {
  readonly node: Text
  readonly cacheKey: string
  readonly bitmap: HTMLCanvasElement
}

export interface BlurredTextPaint extends CachedBlurredTextBitmap {
  readonly status: 'ready'
  readonly sourceRect: SceneRect
  readonly rasterScale: number
  readonly sigma: number
}

export interface InspectBlurredTextInput {
  readonly element: Element
  readonly root: HTMLElement
  readonly rasterScale: number
  readonly readStyle: StyleReader
  /** Includes protected and native foreground content excluded by the caller. */
  readonly shouldSkip: (element: Element) => boolean
}

const MAX_TEXT_LENGTH = 512
const MAX_BITMAP_DIMENSION = 4096
const MAX_BITMAP_PIXELS = 2_000_000
const interactiveTags = new Set([
  'BUTTON',
  'FORM',
  'INPUT',
  'OPTION',
  'OPTGROUP',
  'SELECT',
  'TEXTAREA',
])

function initial(value: string | undefined, expected: string): boolean {
  return !value || value === expected
}

function transparent(value: string): boolean {
  const color = value.trim().toLowerCase()
  return (
    !color ||
    color === 'transparent' ||
    /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0(?:\.0+)?\s*\)$/.test(color)
  )
}

function translationOnly(style: CSSStyleDeclaration): boolean {
  if (
    !initial(style.rotate, 'none') ||
    !initial(style.scale, 'none') ||
    !initial(style.perspective, 'none') ||
    style.transformStyle === 'preserve-3d' ||
    !isSupportedIndividualTranslate(style.translate)
  )
    return false
  const transform = style.transform?.trim() ?? ''
  if (!transform || transform === 'none') return true
  const match = /^matrix\(([^()]*)\)$/.exec(transform)
  if (!match?.[1]) return false
  const values = match[1].split(',').map((part) => part.trim())
  if (values.length !== 6 || values.some((part) => !part)) return false
  const numbers = values.map(Number)
  return (
    numbers.every(Number.isFinite) &&
    numbers[0] === 1 &&
    numbers[1] === 0 &&
    numbers[2] === 0 &&
    numbers[3] === 1
  )
}

function cssBlur(value: string): number | null {
  const sigma = parseCssBlur(value)
  return sigma !== null && sigma > 0 ? sigma : null
}

function nativeOrProtected(element: Element): boolean {
  return (
    interactiveTags.has(element.tagName) ||
    element.hasAttribute('contenteditable') ||
    element.hasAttribute('data-liquid-glass-ignore') ||
    element.hasAttribute('data-liquid-glass-foreground') ||
    element.hasAttribute('data-liquid-glass-scene-canvas') ||
    element.hasAttribute('popover') ||
    element.hasAttribute('is') ||
    element.hasAttribute('tabindex') ||
    element.localName.includes('-') ||
    Boolean(element.shadowRoot) ||
    (element instanceof HTMLElement && element.isContentEditable) ||
    (element instanceof HTMLAnchorElement && element.hasAttribute('href')) ||
    ['button', 'combobox', 'searchbox', 'textbox'].includes(element.getAttribute('role') ?? '') ||
    (element instanceof HTMLDialogElement && element.open)
  )
}

function hasEffects(style: CSSStyleDeclaration, own: boolean): boolean {
  const property = (name: string) => style.getPropertyValue(name).trim()
  const zoom = property('zoom')
  const contentVisibility = style.contentVisibility || property('content-visibility')
  const mask = property('-webkit-mask-image')
  const backdrop = property('-webkit-backdrop-filter')
  const clip = property('-webkit-clip-path')
  const cssClip = style.clip?.trim() ?? ''
  const opacity = Number.parseFloat(style.opacity || '1')
  return (
    !translationOnly(style) ||
    (zoom !== '' && !['normal', '1', '100%'].includes(zoom)) ||
    (contentVisibility !== '' && contentVisibility !== 'visible') ||
    (!own && !initial(style.filter, 'none')) ||
    !initial(style.backdropFilter, 'none') ||
    !initial(backdrop, 'none') ||
    !initial(style.clipPath, 'none') ||
    !initial(clip, 'none') ||
    (cssClip !== '' && cssClip !== 'auto') ||
    !initial(style.maskImage, 'none') ||
    !initial(mask, 'none') ||
    !initial(property('mask-border-source'), 'none') ||
    !initial(property('-webkit-mask-box-image-source'), 'none') ||
    !initial(style.mixBlendMode, 'normal') ||
    !Number.isFinite(opacity) ||
    opacity <= 0 ||
    opacity > 1 ||
    (!own && opacity !== 1)
  )
}

function ownTextOnly(style: CSSStyleDeclaration): boolean {
  const property = (name: string) => style.getPropertyValue(name).trim()
  const borders = [
    style.borderTopWidth,
    style.borderRightWidth,
    style.borderBottomWidth,
    style.borderLeftWidth,
  ]
  const zeroWidth = (value: string) => !value || /^0(?:\.0+)?(?:px)?$/.test(value.trim())
  const wordSpacing = style.wordSpacing?.trim() ?? ''
  const textFill = property('-webkit-text-fill-color')
  const stroke = property('-webkit-text-stroke-width')
  const color = style.color?.trim() ?? ''
  return (
    ['visible', 'unset', ''].includes(style.overflowX ?? '') &&
    ['visible', 'unset', ''].includes(style.overflowY ?? '') &&
    style.display !== 'contents' &&
    style.display !== 'list-item' &&
    style.visibility === 'visible' &&
    (!style.direction || style.direction === 'ltr') &&
    (!style.writingMode || style.writingMode === 'horizontal-tb') &&
    !initial(style.backgroundClip, 'text') &&
    transparent(style.backgroundColor ?? '') &&
    initial(style.backgroundImage, 'none') &&
    initial(style.boxShadow, 'none') &&
    initial(style.textShadow, 'none') &&
    initial(style.outlineStyle, 'none') &&
    initial(style.borderImageSource, 'none') &&
    initial(style.textDecorationLine, 'none') &&
    initial(property('text-emphasis-style'), 'none') &&
    initial(property('font-feature-settings'), 'normal') &&
    initial(property('font-variation-settings'), 'normal') &&
    initial(property('font-variant-ligatures'), 'normal') &&
    initial(property('font-variant-caps'), 'normal') &&
    initial(property('font-variant-numeric'), 'normal') &&
    ['', 'normal', '100%'].includes(property('font-stretch')) &&
    ['', 'auto'].includes(property('font-kerning')) &&
    initial(property('text-rendering'), 'auto') &&
    (!stroke || zeroWidth(stroke)) &&
    borders.every(zeroWidth) &&
    (!wordSpacing || wordSpacing === 'normal' || zeroWidth(wordSpacing)) &&
    (!style.textTransform || ['none', 'uppercase', 'lowercase'].includes(style.textTransform)) &&
    !!color &&
    (!textFill || textFill === 'currentcolor' || textFill === color)
  )
}

/** Inspect safe text and line breaks without applying blur to the cached source bitmap. */
export function inspectBlurredText({
  element,
  root,
  rasterScale,
  readStyle,
  shouldSkip,
}: InspectBlurredTextInput): BlurredTextInspection | null {
  try {
    if (
      !(element instanceof HTMLElement) ||
      !root.isConnected ||
      !element.isConnected ||
      !root.contains(element) ||
      Boolean(
        element.closest(
          '[data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable], form, button, input, select, textarea, [role="textbox"], [role="combobox"], [role="searchbox"]'
        )
      ) ||
      !Number.isFinite(rasterScale) ||
      rasterScale <= 0 ||
      (document.fullscreenElement &&
        (element.contains(document.fullscreenElement) ||
          document.fullscreenElement.contains(element)))
    )
      return null

    for (let current: Element | null = element; current; current = current.parentElement) {
      if (shouldSkip(current) || nativeOrProtected(current)) return null
      if (hasEffects(readStyle(current), current === element)) return null
      if (current === root) break
      if (!current.parentElement) return null
    }

    const nodes = Array.from(element.childNodes)
    if (nodes.length === 0 || nodes.length % 2 === 0) return null
    const textNodes: Text[] = []
    for (let index = 0; index < nodes.length; index++) {
      const child = nodes[index]
      if (index % 2 === 0) {
        if (!(child instanceof Text)) return null
        textNodes.push(child)
      } else {
        if (!(child instanceof HTMLBRElement) || shouldSkip(child) || nativeOrProtected(child))
          return null
        const childStyle = readStyle(child)
        if (
          childStyle.display !== 'inline' ||
          hasEffects(childStyle, false) ||
          !ownTextOnly(childStyle)
        )
          return null
        for (const pseudo of ['::before', '::after'] as const) {
          const content = readStyle(child, pseudo).content
          if (content && content !== 'none' && content !== 'normal') return null
        }
      }
    }
    const node = textNodes[0]
    if (!node) return null
    if (
      textNodes.some((text) => !text.data.trim()) ||
      textNodes.reduce((total, text) => total + text.data.length, 0) > MAX_TEXT_LENGTH
    )
      return null

    const style = readStyle(element)
    const sigma = cssBlur(style.filter ?? '')
    if (sigma === null || !ownTextOnly(style)) return null
    for (const pseudo of ['::before', '::after'] as const) {
      const content = readStyle(element, pseudo).content
      if (content && content !== 'none' && content !== 'normal') return null
    }

    const fontSize = style.fontSize?.trim() ?? ''
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)px$/.test(fontSize)) return null
    const size = Number.parseFloat(fontSize)
    if (!Number.isFinite(size) || size <= 0 || size > 256) return null
    const inset = Math.ceil(size + 2)
    const insets = { left: inset, top: inset, right: inset, bottom: inset }
    const segments = textNodes.map((text) => {
      const range = document.createRange()
      range.selectNodeContents(text)
      return {
        node: text,
        bounds: range.getBoundingClientRect(),
        fragments: Array.from(range.getClientRects()),
      }
    })
    const left = Math.min(...segments.map((segment) => segment.bounds.left))
    const top = Math.min(...segments.map((segment) => segment.bounds.top))
    const right = Math.max(...segments.map((segment) => segment.bounds.right))
    const bottom = Math.max(...segments.map((segment) => segment.bounds.bottom))
    const bounds = new DOMRect(left, top, right - left, bottom - top)
    const fragments = segments.flatMap((segment) => segment.fragments)
    const width = bounds.width + insets.left + insets.right
    const height = bounds.height + insets.top + insets.bottom
    const sourceRect = { x: bounds.left - inset, y: bounds.top - inset, width, height }
    const bitmapWidth = Math.ceil(width * rasterScale)
    const bitmapHeight = Math.ceil(height * rasterScale)
    if (
      ![
        bounds.left,
        bounds.top,
        bounds.width,
        bounds.height,
        sourceRect.x,
        sourceRect.y,
        sourceRect.width,
        sourceRect.height,
        sourceRect.x + sourceRect.width,
        sourceRect.y + sourceRect.height,
      ].every(Number.isFinite) ||
      bounds.width <= 0 ||
      bounds.height <= 0 ||
      fragments.length === 0 ||
      fragments.length > MAX_TEXT_LENGTH ||
      fragments.some(
        (fragment) =>
          ![
            fragment.left,
            fragment.top,
            fragment.width,
            fragment.height,
            fragment.left + fragment.width,
            fragment.top + fragment.height,
          ].every(Number.isFinite) ||
          fragment.width < 0 ||
          fragment.height < 0
      ) ||
      !Number.isSafeInteger(bitmapWidth) ||
      !Number.isSafeInteger(bitmapHeight) ||
      bitmapWidth <= 0 ||
      bitmapHeight <= 0 ||
      bitmapWidth > MAX_BITMAP_DIMENSION ||
      bitmapHeight > MAX_BITMAP_DIMENSION ||
      bitmapWidth * bitmapHeight > MAX_BITMAP_PIXELS
    )
      return null

    const stable = (value: number) => Number(value.toFixed(3))
    const cacheKey = JSON.stringify([
      segments.map((segment) => [
        segment.node.data,
        stable(segment.bounds.left - bounds.left),
        stable(segment.bounds.top - bounds.top),
        stable(segment.bounds.width),
        stable(segment.bounds.height),
      ]),
      stable(bounds.width),
      stable(bounds.height),
      rasterScale,
      inset,
      element.clientWidth,
      element.clientHeight,
      style.font,
      style.fontFamily,
      style.fontSize,
      style.fontWeight,
      style.fontStyle,
      style.letterSpacing,
      style.lineHeight,
      style.textTransform,
      style.textAlign,
      style.color,
      propertyValue(style, '-webkit-text-fill-color'),
      fragments.map((fragment) => [
        stable(fragment.left - bounds.left),
        stable(fragment.top - bounds.top),
        stable(fragment.width),
        stable(fragment.height),
      ]),
    ])
    return {
      status: 'ready',
      node,
      segments,
      style,
      bounds,
      sourceRect,
      insets,
      rasterScale,
      sigma,
      cacheKey,
    }
  } catch {
    return null
  }
}

function propertyValue(style: CSSStyleDeclaration, name: string): string {
  return style.getPropertyValue(name).trim()
}

/** Paint or reuse the unblurred source. The caller must invalidate cached fonts on font changes. */
export function paintBlurredText(
  plan: BlurredTextInspection,
  cached?: CachedBlurredTextBitmap
): BlurredTextPaint | null {
  const { node, segments, style, rasterScale, insets, sourceRect, sigma, cacheKey } = plan
  const width = Math.ceil(sourceRect.width * rasterScale)
  const height = Math.ceil(sourceRect.height * rasterScale)
  try {
    let bitmap = cached?.node === node && cached.cacheKey === cacheKey ? cached.bitmap : undefined
    if (!bitmap) {
      const context = document.createElement('canvas').getContext('2d')
      if (!context) return null
      context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      const metrics = context.measureText('Mg')
      const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent
      if (!Number.isFinite(ascent) || ascent <= 0) return null
      const letterSpacing = style.letterSpacing?.trim() ?? ''
      if (
        letterSpacing &&
        letterSpacing !== 'normal' &&
        letterSpacing !== '0px' &&
        !('letterSpacing' in context)
      )
        return null
      const options: TextPaintOptions = { insets, verifyBounds: true }
      if (segments.length === 1) {
        const segment = segments[0]
        if (!segment) return null
        bitmap = paintText(segment.node, segment.bounds, style, rasterScale, 1, 1, options)
      } else {
        bitmap = document.createElement('canvas')
        bitmap.width = width
        bitmap.height = height
        const target = bitmap.getContext('2d')
        if (!target) return null
        for (const segment of segments) {
          const part = paintText(segment.node, segment.bounds, style, rasterScale, 1, 1, options)
          target.drawImage(
            part,
            (segment.bounds.left - insets.left - sourceRect.x) * rasterScale,
            (segment.bounds.top - insets.top - sourceRect.y) * rasterScale
          )
        }
      }
    }
    if (bitmap.width !== width || bitmap.height !== height) return null
    return { status: 'ready', node, cacheKey, bitmap, sourceRect, rasterScale, sigma }
  } catch {
    return null
  }
}
