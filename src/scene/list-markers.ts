export const MAX_MARKER_SIDE = 4096
export const MAX_MARKER_PIXELS = 2_000_000

export type MarkerKind =
  | 'disc'
  | 'circle'
  | 'square'
  | 'decimal'
  | 'decimal-leading-zero'
  | 'alphabetic'
  | 'roman'
  | 'greek'

const ALL_MARKER_KINDS: ReadonlySet<MarkerKind> = new Set([
  'disc',
  'circle',
  'square',
  'decimal',
  'decimal-leading-zero',
  'alphabetic',
  'roman',
  'greek',
])

const TEXT_MARKER_KINDS: ReadonlySet<MarkerKind> = new Set([
  'decimal',
  'decimal-leading-zero',
  'alphabetic',
  'roman',
  'greek',
])

export function isTextMarkerKind(kind: MarkerKind | string | null | undefined): boolean {
  return typeof kind === 'string' && TEXT_MARKER_KINDS.has(kind as MarkerKind)
}

export interface MarkerRect {
  x: number
  y: number
  width: number
  height: number
}

export interface MarkerPaintPlan {
  status: 'ready' | 'unsupported' | 'none'
  reason?: string
  kind: MarkerKind | null
  text: string
  rect: MarkerRect
  color: string
  fontSize: number
  fontFamily: string
}

export interface ListMarkerStyle {
  listStyleType?: string
  listStyleImage?: string
  listStylePosition?: string
  color?: string
  fontSize?: string
  fontFamily?: string
  content?: string
  getPropertyValue?: (name: string) => string
}

export interface MarkerGeometryInput {
  kind: MarkerKind
  fontSize: number
  /** Distance from the list item border top to the first line box top in CSS px. */
  lineTop: number
  /** Computed line box height in CSS px; defaults to 1.125 * fontSize. */
  lineHeight?: number
  /** Engine marker box width in CSS px; clamped to the stable font-derived width. */
  markerWidth?: number
  /** Measured decimal marker advance in CSS px when available. */
  textAdvance?: number
}

export interface MarkerGeometryPlan {
  status: 'ready' | 'unsupported'
  kind: MarkerKind
  rect: MarkerRect
  glyph: number
  lineCenterY: number
  reason?: string
}

const STABLE_MARKER_WIDTH_RATIO = 0.4375
const STABLE_GLYPH_RATIO = 0.3125
const STABLE_GAP_BASE = 5
const STABLE_LINE_HEIGHT_RATIO = 1.125

export function planMarkerGeometry(input: MarkerGeometryInput): MarkerGeometryPlan {
  const unsupportedGeometry = (reason: string): MarkerGeometryPlan => ({
    status: 'unsupported',
    kind: input?.kind ?? 'disc',
    rect: { ...emptyRect },
    glyph: 0,
    lineCenterY: 0,
    reason,
  })
  try {
    if (!input || typeof input !== 'object') return unsupportedGeometry('Invalid marker geometry input')
    const { kind, fontSize, lineTop } = input
    if (!ALL_MARKER_KINDS.has(kind)) return unsupportedGeometry('Unsupported marker geometry kind')
    if (!Number.isFinite(fontSize) || fontSize <= 0 || fontSize > 4096)
      return unsupportedGeometry('Unsupported list marker font size')
    if (!Number.isFinite(lineTop)) return unsupportedGeometry('Invalid list marker line top')
    const lineHeight =
      input.lineHeight !== undefined
        ? input.lineHeight
        : fontSize * STABLE_LINE_HEIGHT_RATIO
    if (!Number.isFinite(lineHeight) || lineHeight <= 0)
      return unsupportedGeometry('Invalid list marker line height')
    if (input.textAdvance !== undefined && (!Number.isFinite(input.textAdvance) || input.textAdvance <= 0))
      return unsupportedGeometry('Invalid list marker text advance')
    const fontMarkerWidth = fontSize * STABLE_MARKER_WIDTH_RATIO
    const markerWidth =
      input.markerWidth !== undefined && Number.isFinite(input.markerWidth) && input.markerWidth > 0
        ? Math.min(input.markerWidth, fontMarkerWidth)
        : fontMarkerWidth
    const glyph = Math.max(1, fontSize * STABLE_GLYPH_RATIO)
    const lineCenterY = lineTop + lineHeight / 2
    let rect: MarkerRect
    if (isTextMarkerKind(kind)) {
      const advance = input.textAdvance ?? markerWidth - fontSize / 4
      if (!(advance > 0)) return unsupportedGeometry('Invalid list marker text advance')
      rect = {
        x: -fontSize / 4 - advance,
        y: lineCenterY - fontSize / 2,
        width: advance,
        height: fontSize,
      }
    } else {
      const gap = STABLE_GAP_BASE + fontSize * STABLE_GLYPH_RATIO
      const centerX = -gap - markerWidth / 2
      const glyphSize = kind === 'circle' ? markerWidth : glyph
      rect = {
        x: centerX - glyphSize / 2,
        y: lineCenterY - glyphSize / 2,
        width: glyphSize,
        height: glyphSize,
      }
    }
    if (!validRect(rect)) return unsupportedGeometry('Invalid list marker rect')
    if (
      rect.width > MAX_MARKER_SIDE ||
      rect.height > MAX_MARKER_SIDE ||
      rect.width * rect.height > MAX_MARKER_PIXELS
    )
      return unsupportedGeometry('List marker rect exceeds safe size')
    return { status: 'ready', kind, rect, glyph, lineCenterY }
  } catch {
    return unsupportedGeometry('List marker geometry could not be planned')
  }
}

export interface ListMarkerOptions {
  rect?: MarkerRect
  index?: number
  value?: number
  color?: string
}

const emptyRect: MarkerRect = { x: 0, y: 0, width: 0, height: 0 }

function unsupported(reason: string): MarkerPaintPlan {
  return {
    status: 'unsupported',
    reason,
    kind: null,
    text: '',
    rect: { ...emptyRect },
    color: '',
    fontSize: 16,
    fontFamily: 'sans-serif',
  }
}

function styleValue(style: ListMarkerStyle, property: keyof ListMarkerStyle, name: string): string {
  const direct = style[property]
  if (typeof direct === 'string' && direct.trim()) return direct.trim()
  if (typeof style.getPropertyValue === 'function') {
    try {
      const value = style.getPropertyValue(name)
      if (value?.trim()) return value.trim()
    } catch {
      return ''
    }
  }
  return typeof direct === 'string' ? direct.trim() : ''
}

function validRect(rect: MarkerRect): boolean {
  return (
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width >= 0 &&
    rect.height >= 0
  )
}

const markerTypes = new Set([
  'disc',
  'circle',
  'square',
  'decimal',
  'decimal-leading-zero',
  'lower-alpha',
  'upper-alpha',
  'lower-latin',
  'upper-latin',
  'lower-greek',
  'lower-roman',
  'upper-roman',
])

const GREEK_LETTERS = [
  'α',
  'β',
  'γ',
  'δ',
  'ε',
  'ζ',
  'η',
  'θ',
  'ι',
  'κ',
  'λ',
  'μ',
  'ν',
  'ξ',
  'ο',
  'π',
  'ρ',
  'σ',
  'τ',
  'υ',
  'φ',
  'χ',
  'ψ',
  'ω',
] as const

function alphabeticText(value: number, uppercase: boolean): string | null {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 10_000) return null
  let remaining = value
  let text = ''
  while (remaining > 0) {
    remaining -= 1
    text = String.fromCharCode(97 + (remaining % 26)) + text
    remaining = Math.floor(remaining / 26)
  }
  return uppercase ? text.toUpperCase() : text
}

function greekText(value: number): string | null {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 10_000) return null
  let remaining = value
  let text = ''
  while (remaining > 0) {
    remaining -= 1
    text = GREEK_LETTERS[remaining % GREEK_LETTERS.length] + text
    remaining = Math.floor(remaining / GREEK_LETTERS.length)
  }
  return text
}

function romanText(value: number, uppercase: boolean): string | null {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 3999) return null
  const pairs: Array<[number, string]> = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ]
  let remaining = value
  let text = ''
  for (const [amount, symbol] of pairs) {
    while (remaining >= amount) {
      text += symbol
      remaining -= amount
    }
  }
  return uppercase ? text.toUpperCase() : text
}

/** Plan one static marker. Custom counters and quoted or external content fail closed. */
export function planListMarker(
  style: ListMarkerStyle,
  options: ListMarkerOptions = {}
): MarkerPaintPlan {
  const type = styleValue(style, 'listStyleType', 'list-style-type').toLowerCase()
  if (!type || type === 'none')
    return {
      status: 'none',
      kind: null,
      text: '',
      rect: options.rect && validRect(options.rect) ? { ...options.rect } : { ...emptyRect },
      color: '',
      fontSize: 16,
      fontFamily: 'sans-serif',
    }
  if (!markerTypes.has(type))
    return unsupported(`Unsupported list style: ${type.slice(0, 40)}`)
  const image = styleValue(style, 'listStyleImage', 'list-style-image')
  if (image && image.toLowerCase() !== 'none')
    return unsupported('External list marker images are unsupported')
  const content = styleValue(style, 'content', 'content')
  if (content && !['none', 'normal'].includes(content.toLowerCase()))
    return unsupported('Custom list marker content is unsupported')
  const position = styleValue(style, 'listStylePosition', 'list-style-position').toLowerCase()
  if (position && position !== 'outside' && position !== 'inside')
    return unsupported(`Unsupported list marker position: ${position.slice(0, 40)}`)
  const color = (options.color ?? styleValue(style, 'color', 'color')).trim()
  if (/var\(|calc\(|env\(|url\(/i.test(color)) return unsupported('Unsupported list marker color')
  const resolvedColor = color || 'rgb(0, 0, 0)'
  const fontSizeValue = styleValue(style, 'fontSize', 'font-size')
  let fontSize = 16
  if (fontSizeValue) {
    if (!/^(?:\d+\.?\d*|\.\d+)(?:px)?$/i.test(fontSizeValue))
      return unsupported('Unsupported list marker font size')
    fontSize = Number.parseFloat(fontSizeValue)
    if (!Number.isFinite(fontSize) || fontSize <= 0 || fontSize > 4096)
      return unsupported('Unsupported list marker font size')
  }
  const fontFamily =
    styleValue(style, 'fontFamily', 'font-family').trim() || 'sans-serif'
  if (/var\(|calc\(|env\(|url\(/i.test(fontFamily))
    return unsupported('Unsupported list marker font family')
  const kind: MarkerKind =
    type === 'lower-alpha' ||
    type === 'upper-alpha' ||
    type === 'lower-latin' ||
    type === 'upper-latin'
      ? 'alphabetic'
      : type === 'lower-greek'
        ? 'greek'
        : type === 'lower-roman' || type === 'upper-roman'
          ? 'roman'
          : (type as MarkerKind)
  const textKind = isTextMarkerKind(kind)
  let text = ''
  if (kind === 'decimal') {
    const value = options.value ?? options.index ?? 1
    if (!Number.isSafeInteger(value) || Math.abs(value) > 1_000_000)
      return unsupported('Unsupported decimal marker value')
    text = `${value}.`
  } else if (kind === 'decimal-leading-zero') {
    const value = options.value ?? options.index ?? 1
    if (!Number.isSafeInteger(value) || Math.abs(value) > 1_000_000)
      return unsupported('Unsupported decimal marker value')
    text = `${value < 0 ? '-' : ''}${String(Math.abs(value)).padStart(2, '0')}.`
  } else if (kind === 'alphabetic') {
    const value = options.value ?? options.index ?? 1
    const converted = alphabeticText(value, type === 'upper-alpha' || type === 'upper-latin')
    if (!converted) return unsupported('Unsupported alphabetic marker value')
    text = `${converted}.`
  } else if (kind === 'greek') {
    const value = options.value ?? options.index ?? 1
    const converted = greekText(value)
    if (!converted) return unsupported('Unsupported greek marker value')
    text = `${converted}.`
  } else if (kind === 'roman') {
    const value = options.value ?? options.index ?? 1
    const converted = romanText(value, type === 'upper-roman')
    if (!converted) return unsupported('Unsupported roman marker value')
    text = `${converted}.`
  }
  let rect: MarkerRect
  if (options.rect) {
    if (!validRect(options.rect)) return unsupported('Invalid list marker rect')
    rect = { ...options.rect }
  } else if (textKind) {
    rect = { x: 0, y: 0, width: Math.max(fontSize, text.length * fontSize * 0.6), height: fontSize }
  } else {
    rect = { x: 0, y: 0, width: fontSize, height: fontSize }
  }
  if (rect.width > MAX_MARKER_SIDE || rect.height > MAX_MARKER_SIDE ||
    rect.width * rect.height > MAX_MARKER_PIXELS)
    return unsupported('List marker rect exceeds safe size')
  return { status: 'ready', kind, text, rect, color: resolvedColor, fontSize, fontFamily }
}

/** Paint a ready marker plan at its rect coordinates. Unsupported plans paint nothing. */
export function paintListMarker(context: CanvasRenderingContext2D, plan: MarkerPaintPlan): boolean {
  if (plan.status !== 'ready' || !plan.kind) return false
  const { x, y, width, height } = plan.rect
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return false
  if (!plan.color) return false
  const centerX = x + width / 2
  const centerY = y + height / 2
  const radius = Math.min(width, height) / 2
  try {
    if (plan.kind === 'disc' || plan.kind === 'circle') {
      context.beginPath()
      if (typeof context.ellipse === 'function')
        context.ellipse(centerX, centerY, radius, radius, 0, 0, Math.PI * 2)
      else context.arc(centerX, centerY, radius, 0, Math.PI * 2)
      if (plan.kind === 'disc') {
        context.fillStyle = plan.color
        context.fill()
      } else {
        const strokeWidth = Math.min(radius, Math.max(1, Math.min(width, height) * 0.125))
        context.strokeStyle = plan.color
        context.lineWidth = strokeWidth
        context.stroke()
      }
      return true
    }
    if (plan.kind === 'square') {
      const side = Math.min(width, height)
      context.fillStyle = plan.color
      context.fillRect(centerX - side / 2, centerY - side / 2, side, side)
      return true
    }
    if (!plan.text) return false
    context.fillStyle = plan.color
    context.font = `${plan.fontSize}px ${plan.fontFamily}`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(plan.text, centerX, centerY)
    return true
  } catch {
    return false
  }
}

/** Allocate a marker sprite for the plan rect, checking pixel bounds before allocation. */
export function createListMarkerCanvas(
  plan: MarkerPaintPlan,
  ratio = 1
): HTMLCanvasElement | null {
  if (plan.status !== 'ready') return null
  if (!Number.isFinite(ratio) || ratio <= 0) return null
  const { width, height } = plan.rect
  if (![width, height].every((value) => Number.isFinite(value) && value > 0)) return null
  const pixelWidth = Math.ceil(width * ratio)
  const pixelHeight = Math.ceil(height * ratio)
  if (
    pixelWidth < 1 ||
    pixelHeight < 1 ||
    pixelWidth > MAX_MARKER_SIDE ||
    pixelHeight > MAX_MARKER_SIDE ||
    pixelWidth * pixelHeight > MAX_MARKER_PIXELS
  )
    return null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = pixelWidth
    canvas.height = pixelHeight
    const context = canvas.getContext('2d')
    if (!context) return null
    context.scale(ratio, ratio)
    context.translate(-plan.rect.x, -plan.rect.y)
    return paintListMarker(context, plan) ? canvas : null
  } catch {
    return null
  }
}
