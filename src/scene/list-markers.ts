export const MAX_MARKER_SIDE = 4096
export const MAX_MARKER_PIXELS = 2_000_000

export type MarkerKind = 'disc' | 'circle' | 'square' | 'decimal'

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
  if (!['disc', 'circle', 'square', 'decimal'].includes(type))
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
  const kind = type as MarkerKind
  let text = ''
  if (kind === 'decimal') {
    const value = options.value ?? options.index ?? 1
    if (!Number.isSafeInteger(value) || Math.abs(value) > 1_000_000)
      return unsupported('Unsupported decimal marker value')
    text = `${value}.`
  }
  let rect: MarkerRect
  if (options.rect) {
    if (!validRect(options.rect)) return unsupported('Invalid list marker rect')
    rect = { ...options.rect }
  } else if (kind === 'decimal') {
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
