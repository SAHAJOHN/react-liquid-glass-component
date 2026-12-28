export type ContainerBackdropStatus = 'ready' | 'loading' | 'unsupported'

export interface ContainerBackdropRegion {
  x: number
  y: number
  width: number
  height: number
}

export interface LinearGradientStop {
  color: string
  positions: number[]
}

export interface LinearGradientSpec {
  angleDeg: number
  stops: LinearGradientStop[]
}

interface ImageEntry {
  image: HTMLImageElement
  state: 'loading' | 'ready' | 'error'
}

export interface ContainerBackdropPainter {
  paint(
    context: CanvasRenderingContext2D,
    region: ContainerBackdropRegion
  ): ContainerBackdropStatus
  dispose(): void
}

function splitTopLevel(input: string, delimiter: ',' | ' '): string[] {
  const parts: string[] = []
  let current = ''
  let depth = 0
  let quote: string | null = null
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index] ?? ''
    if (quote) {
      current += character
      if (character === quote && input[index - 1] !== '\\') quote = null
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      current += character
      continue
    }
    if (character === '(') depth += 1
    if (character === ')') depth = Math.max(0, depth - 1)
    if (depth === 0 && character === delimiter) {
      parts.push(current.trim())
      current = ''
      continue
    }
    if (depth === 0 && delimiter === ' ' && /\s/.test(character)) {
      if (current) parts.push(current.trim())
      current = ''
      continue
    }
    current += character
  }
  if (current.trim()) parts.push(current.trim())
  return parts.filter(Boolean)
}

export function splitCssList(value: string): string[] {
  return splitTopLevel(value, ',')
}

function parseAngle(token: string): number | null {
  const match = /^(-?(?:\d+\.?\d*|\.\d+))(deg|grad|rad|turn)?$/i.exec(token.trim())
  if (!match?.[1]) return null
  const value = Number.parseFloat(match[1])
  if (!Number.isFinite(value)) return null
  const unit = (match[2] ?? 'deg').toLowerCase()
  if (unit === 'grad') return value * 0.9
  if (unit === 'rad') return (value * 180) / Math.PI
  if (unit === 'turn') return value * 360
  return value
}

function directionAngle(
  tokens: readonly string[],
  width: number,
  height: number
): number | null {
  let x = 0
  let y = 0
  for (const token of tokens) {
    const keyword = token.toLowerCase()
    if (keyword === 'left') x = -1
    else if (keyword === 'right') x = 1
    else if (keyword === 'top') y = -1
    else if (keyword === 'bottom') y = 1
    else return null
  }
  if (x === 0 && y === 0) return null
  return (Math.atan2(x * width, -y * height) * 180) / Math.PI
}

function parseStopPosition(token: string): number | null {
  const match = /^(-?(?:\d+\.?\d*|\.\d+))%$/.exec(token.trim())
  if (match?.[1]) {
    const value = Number.parseFloat(match[1])
    return Number.isFinite(value) ? value / 100 : null
  }
  if (/^-?(?:0+(?:\.0*)?|\.0+)$/.test(token.trim())) return 0
  return null
}

export function parseLinearGradient(
  layer: string,
  width: number,
  height: number
): LinearGradientSpec | null {
  const match = /^linear-gradient\((.*)\)$/i.exec(layer.trim())
  if (!match?.[1]) return null
  const args = splitCssList(match[1])
  if (args.length < 2) return null
  let angleDeg = 180
  let stopArgs = args
  const first = args[0] ?? ''
  const firstTokens = splitTopLevel(first, ' ')
  if (firstTokens[0]?.toLowerCase() === 'to') {
    const resolved = directionAngle(firstTokens.slice(1), width, height)
    if (resolved === null) return null
    angleDeg = resolved
    stopArgs = args.slice(1)
  } else {
    const angle = parseAngle(first)
    if (angle !== null) {
      angleDeg = angle
      stopArgs = args.slice(1)
    }
  }
  if (stopArgs.length < 1) return null
  const parsed: LinearGradientStop[] = []
  for (const rawStop of stopArgs) {
    const tokens = splitTopLevel(rawStop, ' ')
    const color = tokens.shift()
    if (!color) return null
    const lowerColor = color.toLowerCase()
    const looksLikeColorHint = parseStopPosition(lowerColor) !== null
    if (looksLikeColorHint || lowerColor.startsWith('calc(')) return null
    const positions = tokens.map(parseStopPosition)
    if (positions.some((position) => position === null)) return null
    if (positions.length > 2) return null
    parsed.push({
      color,
      positions: positions as number[],
    })
  }
  if (!parsed.length) return null
  if (!parsed[0]?.positions.length) parsed[0]!.positions.push(0)
  if (!parsed[parsed.length - 1]?.positions.length) {
    parsed[parsed.length - 1]!.positions.push(1)
  }
  for (let index = 0; index < parsed.length; index += 1) {
    const stop = parsed[index]!
    if (stop.positions.length) {
      if (index > 0) {
        const previous = parsed[index - 1]!
        const previousEnd =
          previous.positions[previous.positions.length - 1] ?? 0
        stop.positions = stop.positions.map((position) => Math.max(position, previousEnd))
      }
      continue
    }
    let nextIndex = index + 1
    while (nextIndex < parsed.length && !parsed[nextIndex]?.positions.length) nextIndex += 1
    const previousEnd =
      parsed[index - 1]?.positions[
        (parsed[index - 1]?.positions.length ?? 1) - 1
      ] ?? 0
    const nextStart = parsed[nextIndex]?.positions[0] ?? 1
    const runLength = nextIndex - index + 1
    const position = previousEnd + ((nextStart - previousEnd) * 1) / runLength
    stop.positions.push(position)
  }
  return { angleDeg, stops: parsed }
}

interface ImageLayerSpec {
  url: string
  size: string
  position: string
  repeat: string
}

interface BackgroundSpec {
  color: string
  layers: Array<
    | { kind: 'gradient'; spec: LinearGradientSpec }
    | { kind: 'image'; spec: ImageLayerSpec }
  >
}

function hasVisibleColor(color: string): boolean {
  const normalized = color.trim().toLowerCase()
  if (!normalized || normalized === 'transparent') return false
  const paren = /^(?:rgba|hsla|oklch|lab|lch|color)\((.*)\)$/.exec(normalized)
  if (paren?.[1]) {
    const body = paren[1]
    const slash = body.split('/')
    if (slash.length === 2) {
      const alpha = slash[1]!.trim()
      if (alpha === '0' || alpha === '0%' || alpha === '0.0') return false
    } else {
      const parts = body.split(',')
      const alpha = parts[3]?.trim()
      if (alpha === '0' || alpha === '0%') return false
    }
  }
  return true
}

function parseUrlLayer(layer: string): string | null {
  const match = /^url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)$/i.exec(layer.trim())
  const value = match?.[1] ?? match?.[2] ?? match?.[3]
  if (!value || !value.trim()) return null
  return value.trim()
}

function readBackgroundSpec(element: HTMLElement, width: number, height: number): BackgroundSpec | null {
  const style = getComputedStyle(element)
  const color = style.backgroundColor || 'transparent'
  const imageValue = style.backgroundImage || 'none'
  const rawLayers = imageValue === 'none' ? [] : splitCssList(imageValue)
  if (!rawLayers.length && !hasVisibleColor(color)) return null
  const sizes = splitCssList(style.backgroundSize || 'auto')
  const positions = splitCssList(style.backgroundPosition || '50% 50%')
  const repeats = splitCssList(style.backgroundRepeat || 'repeat')
  const layers: BackgroundSpec['layers'] = []
  for (let index = 0; index < rawLayers.length; index += 1) {
    const raw = rawLayers[index]!
    const lower = raw.toLowerCase()
    if (lower.startsWith('linear-gradient(')) {
      const spec = parseLinearGradient(raw, width, height)
      if (!spec) return null
      layers.push({ kind: 'gradient', spec })
      continue
    }
    if (lower.startsWith('url(')) {
      const url = parseUrlLayer(raw)
      if (!url) return null
      const size = sizes[index % Math.max(1, sizes.length)] ?? 'auto'
      const position = positions[index % Math.max(1, positions.length)] ?? '50% 50%'
      const repeat = repeats[index % Math.max(1, repeats.length)] ?? 'repeat'
      if (/\b(?:space|round)\b/i.test(repeat)) return null
      layers.push({ kind: 'image', spec: { url, size, position, repeat } })
      continue
    }
    if (lower === 'none') continue
    return null
  }
  return { color, layers }
}

function parseLength(token: string, basis: number): number | null {
  const trimmed = token.trim().toLowerCase()
  if (trimmed === 'auto') return null
  if (trimmed.endsWith('%')) {
    const value = Number.parseFloat(trimmed)
    return Number.isFinite(value) ? (basis * value) / 100 : null
  }
  const match = /^(-?(?:\d+\.?\d*|\.\d+))px$/.exec(trimmed)
  if (match?.[1]) {
    const value = Number.parseFloat(match[1])
    return Number.isFinite(value) ? value : null
  }
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return Number.parseFloat(trimmed)
  return null
}

function backgroundSize(
  token: string,
  intrinsicWidth: number,
  intrinsicHeight: number,
  boxWidth: number,
  boxHeight: number
): { width: number; height: number } | null {
  const lower = token.trim().toLowerCase()
  const ratio = intrinsicWidth / intrinsicHeight
  if (lower === 'cover' || lower === 'contain') {
    const scale =
      lower === 'cover'
        ? Math.max(boxWidth / intrinsicWidth, boxHeight / intrinsicHeight)
        : Math.min(boxWidth / intrinsicWidth, boxHeight / intrinsicHeight)
    return { width: intrinsicWidth * scale, height: intrinsicHeight * scale }
  }
  const parts = splitTopLevel(lower, ' ')
  if (parts.length === 1) {
    const width = parseLength(parts[0]!, boxWidth)
    if (width === null) return { width: intrinsicWidth, height: intrinsicHeight }
    return { width, height: width / ratio }
  }
  if (parts.length === 2) {
    const width = parseLength(parts[0]!, boxWidth)
    const height = parseLength(parts[1]!, boxHeight)
    if (width !== null && height !== null) return { width, height }
    if (width !== null) return { width, height: width / ratio }
    if (height !== null) return { width: height * ratio, height }
    return { width: intrinsicWidth, height: intrinsicHeight }
  }
  return null
}

interface PositionComponent {
  percent: number
  offset: number
}

function positionComponent(token: string | undefined, axis: 'x' | 'y'): PositionComponent | null {
  const lower = (token ?? 'center').trim().toLowerCase()
  if (lower === 'center') return { percent: 0.5, offset: 0 }
  if (axis === 'x') {
    if (lower === 'left') return { percent: 0, offset: 0 }
    if (lower === 'right') return { percent: 1, offset: 0 }
  } else {
    if (lower === 'top') return { percent: 0, offset: 0 }
    if (lower === 'bottom') return { percent: 1, offset: 0 }
  }
  if (lower.endsWith('%')) {
    const value = Number.parseFloat(lower)
    if (!Number.isFinite(value)) return null
    return { percent: value / 100, offset: 0 }
  }
  const length = parseLength(lower, 0)
  if (length !== null) return { percent: 0, offset: length }
  return null
}

function parsePosition(
  token: string
): { x: PositionComponent; y: PositionComponent } | null {
  const parts = splitTopLevel(token.trim().toLowerCase(), ' ')
  if (!parts.length) return null
  const horizontal = new Set(['left', 'right'])
  const vertical = new Set(['top', 'bottom'])
  if (parts.length === 1) {
    const value = parts[0]!
    if (vertical.has(value)) {
      const y = positionComponent(value, 'y')
      const x = positionComponent('center', 'x')
      return x && y ? { x, y } : null
    }
    const x = positionComponent(value, 'x')
    const y = positionComponent('center', 'y')
    return x && y ? { x, y } : null
  }
  if (parts.length === 2) {
    let first = parts[0]!
    let second = parts[1]!
    if (vertical.has(first) || horizontal.has(second)) {
      const swap = first
      first = second
      second = swap
    }
    const x = positionComponent(first, 'x')
    const y = positionComponent(second, 'y')
    return x && y ? { x, y } : null
  }
  return null
}

function parseRepeat(token: string): { x: boolean; y: boolean } | null {
  const parts = splitTopLevel(token.trim().toLowerCase(), ' ')
  if (parts.length === 1) {
    const value = parts[0]
    if (value === 'repeat') return { x: true, y: true }
    if (value === 'no-repeat') return { x: false, y: false }
    if (value === 'repeat-x') return { x: true, y: false }
    if (value === 'repeat-y') return { x: false, y: true }
    return null
  }
  if (parts.length === 2) {
    const [xToken, yToken] = parts
    if (!['repeat', 'no-repeat'].includes(xToken ?? '')) return null
    if (!['repeat', 'no-repeat'].includes(yToken ?? '')) return null
    return { x: xToken === 'repeat', y: yToken === 'repeat' }
  }
  return null
}

function drawImageTiled(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  repeat: { x: boolean; y: boolean },
  box: { left: number; top: number; right: number; bottom: number }
): boolean {
  if (width <= 0 || height <= 0) return false
  if (!repeat.x && !repeat.y) {
    context.drawImage(image, x, y, width, height)
    return true
  }
  let startX = x
  let startY = y
  if (repeat.x) {
    while (startX > box.left) startX -= width
  }
  if (repeat.y) {
    while (startY > box.top) startY -= height
  }
  const maxX = repeat.x ? box.right : x + width
  const maxY = repeat.y ? box.bottom : y + height
  let tiles = 0
  for (let tileY = startY; tileY < maxY; tileY += height) {
    for (let tileX = startX; tileX < maxX; tileX += width) {
      tiles += 1
      if (tiles > 10000) return false
      context.drawImage(image, tileX, tileY, width, height)
    }
    if (!repeat.y) break
  }
  return true
}

/**
 * Samples the marked container's own CSS background (solid color, linear
 * gradients and URL images). Descendants, borders, shadows and unsupported
 * layers are left to the CSS fallback; use LiquidGlassScene for arbitrary DOM.
 */
export function createContainerBackdropPainter(
  element: HTMLElement,
  onUpdate: () => void
): ContainerBackdropPainter {
  const images = new Map<string, ImageEntry>()
  let disposed = false

  const loadImage = (rawUrl: string): ImageEntry => {
    const doc = element.ownerDocument
    let resolved = rawUrl
    try {
      resolved = new URL(rawUrl, doc.baseURI).href
    } catch {
      // Keep the raw URL; the image error handler reports it as unsupported.
    }
    const existing = images.get(resolved)
    if (existing) return existing
    const image = new Image()
    const entry: ImageEntry = { image, state: 'loading' }
    images.set(resolved, entry)
    try {
      const url = new URL(resolved, doc.baseURI)
      const origin = doc.defaultView?.location?.origin
      if (
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        origin &&
        origin !== 'null' &&
        url.origin !== origin
      ) {
        image.crossOrigin = 'anonymous'
      }
    } catch {
      // Data and blob URLs need no CORS mode.
    }
    image.onload = () => {
      if (entry.state === 'loading') entry.state = 'ready'
      if (!disposed) onUpdate()
    }
    image.onerror = () => {
      entry.state = 'error'
      if (!disposed) onUpdate()
    }
    image.src = resolved
    return entry
  }

  return {
    paint(context, region) {
      if (disposed) return 'unsupported'
      const bounds = element.getBoundingClientRect()
      if (bounds.width <= 0 || bounds.height <= 0) return 'unsupported'
      const spec = readBackgroundSpec(element, bounds.width, bounds.height)
      if (!spec) return 'unsupported'
      for (const layer of spec.layers) {
        if (layer.kind !== 'image') continue
        const entry = loadImage(layer.spec.url)
        if (entry.state === 'error') return 'unsupported'
        if (entry.state === 'loading' || !entry.image.complete || !entry.image.naturalWidth) {
          return 'loading'
        }
      }
      const left = bounds.left - region.x
      const top = bounds.top - region.y
      context.setTransform?.(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, region.width, region.height)
      context.save?.()
      context.beginPath?.()
      context.rect?.(left, top, bounds.width, bounds.height)
      context.clip?.()
      if (hasVisibleColor(spec.color)) {
        context.fillStyle = spec.color
        context.fillRect(left, top, bounds.width, bounds.height)
      }
      const box = {
        left,
        top,
        right: left + bounds.width,
        bottom: top + bounds.height,
      }
      for (let index = spec.layers.length - 1; index >= 0; index -= 1) {
        const layer = spec.layers[index]!
        if (layer.kind === 'gradient') {
          const rad = (layer.spec.angleDeg * Math.PI) / 180
          const dx = Math.sin(rad)
          const dy = -Math.cos(rad)
          const length = Math.abs(bounds.width * dx) + Math.abs(bounds.height * dy)
          const centerX = left + bounds.width / 2
          const centerY = top + bounds.height / 2
          const gradient = context.createLinearGradient(
            centerX - (dx * length) / 2,
            centerY - (dy * length) / 2,
            centerX + (dx * length) / 2,
            centerY + (dy * length) / 2
          )
          for (const stop of layer.spec.stops) {
            for (const position of stop.positions) {
              try {
                gradient.addColorStop(Math.max(0, Math.min(1, position)), stop.color)
              } catch {
                context.restore?.()
                return 'unsupported'
              }
            }
          }
          context.fillStyle = gradient
          context.fillRect(left, top, bounds.width, bounds.height)
          continue
        }
        const entry = images.get(
          (() => {
            try {
              return new URL(layer.spec.url, element.ownerDocument.baseURI).href
            } catch {
              return layer.spec.url
            }
          })()
        )
        if (!entry || entry.state !== 'ready') {
          context.restore?.()
          return entry?.state === 'error' ? 'unsupported' : 'loading'
        }
        const intrinsicWidth = entry.image.naturalWidth
        const intrinsicHeight = entry.image.naturalHeight
        const size = backgroundSize(
          layer.spec.size,
          intrinsicWidth,
          intrinsicHeight,
          bounds.width,
          bounds.height
        )
        const position = parsePosition(layer.spec.position)
        const repeat = parseRepeat(layer.spec.repeat)
        if (!size || !position || !repeat) {
          context.restore?.()
          return 'unsupported'
        }
        const drawWidth = size.width
        const drawHeight = size.height
        const x =
          left +
          (bounds.width - drawWidth) * position.x.percent +
          position.x.offset
        const y =
          top +
          (bounds.height - drawHeight) * position.y.percent +
          position.y.offset
        if (
          !drawImageTiled(
            context,
            entry.image,
            x,
            y,
            drawWidth,
            drawHeight,
            repeat,
            box
          )
        ) {
          context.restore?.()
          return 'unsupported'
        }
      }
      context.restore?.()
      return 'ready'
    },
    dispose() {
      disposed = true
      for (const entry of images.values()) {
        entry.image.onload = null
        entry.image.onerror = null
      }
      images.clear()
    },
  }
}
