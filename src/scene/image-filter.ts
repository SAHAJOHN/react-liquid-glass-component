/** A bounded color-only image filter chain whose result is independent of pixel position. */
export type SupportedImageFilter = string

const filterFunctions =
  /^(?:brightness|contrast|saturate|grayscale|sepia|invert|hue-rotate)\([^()]+\)$/i

function canonicalFilter(value: string): string | null {
  const input = value.trim()
  if (!input || input === 'none') return null
  const tokens: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index]
    if (character === '(') depth += 1
    else if (character === ')') depth -= 1
    else if (/\s/.test(character ?? '') && depth === 0) {
      const token = input.slice(start, index).trim()
      if (token) tokens.push(token)
      start = index + 1
    }
  }
  const last = input.slice(start).trim()
  if (last) tokens.push(last)
  if (!tokens.length || tokens.some((token) => !filterFunctions.test(token))) return null
  const normalized: string[] = []
  for (const token of tokens) {
    const match = /^([a-z-]+)\(([^()]+)\)$/i.exec(token)
    if (!match?.[1] || !match[2]) return null
    const name = match[1].toLowerCase()
    const raw = match[2].trim()
    if (name === 'hue-rotate') {
      const angle = /^(-?(?:\d+\.?\d*|\.\d+))(deg|rad|grad|turn)?$/i.exec(raw)
      if (!angle?.[1]) return null
      const amount = Number.parseFloat(angle[1])
      if (!Number.isFinite(amount)) return null
      normalized.push(`${name}(${amount}${angle[2] ? angle[2].toLowerCase() : 'deg'})`)
      continue
    }
    const numeric = /^([+-]?(?:\d+\.?\d*|\.\d+))(%?)$/.exec(raw)
    if (!numeric?.[1]) return null
    const amount = Number.parseFloat(numeric[1]) / (numeric[2] ? 100 : 1)
    if (!Number.isFinite(amount) || amount < 0) return null
    if (['grayscale', 'sepia', 'invert'].includes(name)) {
      if (amount > 1) return null
      normalized.push(`${name}(${Number(amount.toFixed(4))})`)
      continue
    }
    if (['brightness', 'contrast', 'saturate'].includes(name)) {
      if (amount > 10) return null
      normalized.push(`${name}(${Number(amount.toFixed(4))})`)
      continue
    }
    return null
  }
  const result = normalized.join(' ')
  return result === 'brightness(0) invert(1)' ? 'brightness(0) invert(1)' : result
}

export function inspectImageFilter(value: string): SupportedImageFilter | null {
  return canonicalFilter(value)
}

let canvasFilterSupport: boolean | undefined

export function supportsCanvasFilter(): boolean {
  if (canvasFilterSupport !== undefined) return canvasFilterSupport
  try {
    const source = document.createElement('canvas')
    source.width = source.height = 1
    const target = document.createElement('canvas')
    target.width = target.height = 1
    const sourceContext = source.getContext('2d')
    const targetContext = target.getContext('2d') as
      | (CanvasRenderingContext2D & { filter?: string })
      | null
    if (!sourceContext || !targetContext || !('filter' in targetContext)) {
      canvasFilterSupport = false
      return false
    }
    sourceContext.fillStyle = '#ff0000'
    sourceContext.fillRect(0, 0, 1, 1)
    targetContext.filter = 'grayscale(1)'
    if (!targetContext.filter || targetContext.filter === 'none') {
      canvasFilterSupport = false
      return false
    }
    targetContext.drawImage(source, 0, 0)
    const data = targetContext.getImageData(0, 0, 1, 1).data
    canvasFilterSupport = Math.abs((data[0] ?? 0) - (data[2] ?? 0)) < 8 && (data[0] ?? 0) < 200
  } catch {
    canvasFilterSupport = false
  }
  return canvasFilterSupport
}

/**
 * The `brightness(0) invert(1)` chain turns all source colors white while preserving alpha.
 * `source-in` implements that operation without Canvas 2D filter support or
 * reading pixels. An origin-tainted source taints the result; callers must
 * retain their existing origin checks before uploading it to WebGL.
 */
export function paintCanvasFilter(
  source: HTMLCanvasElement,
  filter: string
): HTMLCanvasElement | null {
  if (!source || typeof filter !== 'string') return null
  const canonical = canonicalFilter(filter)
  if (!canonical) return null
  const width = source.width
  const height = source.height
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > 4096 ||
    height > 4096 ||
    width * height > 2_000_000
  )
    return null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return null
    if (canonical === 'brightness(0) invert(1)') {
      context.globalCompositeOperation = 'source-in'
      if (context.globalCompositeOperation !== 'source-in') return null
      context.globalCompositeOperation = 'source-over'
      context.drawImage(source, 0, 0)
      context.globalCompositeOperation = 'source-in'
      context.fillStyle = '#fff'
      context.fillRect(0, 0, width, height)
      return canvas
    }
    const contextWithFilter = context as CanvasRenderingContext2D & { filter?: string }
    if (!('filter' in contextWithFilter) || !supportsCanvasFilter()) return null
    contextWithFilter.filter = canonical
    if (!contextWithFilter.filter || contextWithFilter.filter === 'none') return null
    context.drawImage(source, 0, 0)
    contextWithFilter.filter = 'none'
    return canvas
  } catch {
    return null
  }
}

export function paintImageFilter(
  source: HTMLCanvasElement,
  filter: SupportedImageFilter
): HTMLCanvasElement | null {
  return paintCanvasFilter(source, filter)
}
