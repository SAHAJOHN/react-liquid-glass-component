import { resolveClipLength } from './clip-shapes'
import { paintGradient, splitCss } from './paint-box'

export const MASK_MAX_SIDE = 4096
export const MASK_MAX_PIXELS = 2_000_000
const MAX_TILES = 10000

export type MaskMode = 'alpha' | 'luminance'
export type MaskComposite = 'add' | 'subtract' | 'intersect' | 'exclude'

export interface MaskLayerSize {
  width: number
  height: number
}

export interface MaskLayerPosition {
  x: number
  y: number
}

export interface MaskLayerRepeat {
  x: boolean
  y: boolean
}

export interface MaskLayer {
  image: string
  mode: MaskMode
  position: MaskLayerPosition
  size: MaskLayerSize
  repeat: MaskLayerRepeat
  composite: MaskComposite
}

export interface MaskLayerPlan {
  layers: MaskLayer[]
  width: number
  height: number
  ratio: number
  status: 'ready' | 'unsupported'
  reason?: string
}

function unsupported(width: number, height: number, ratio: number, reason: string): MaskLayerPlan {
  return { layers: [], width, height, ratio, status: 'unsupported', reason }
}

function dimensionsValid(width: number, height: number, ratio: number): boolean {
  return (
    [width, height, ratio].every(Number.isFinite) &&
    width > 0 &&
    height > 0 &&
    ratio > 0 &&
    Math.ceil(width * ratio) <= MASK_MAX_SIDE &&
    Math.ceil(height * ratio) <= MASK_MAX_SIDE &&
    Math.ceil(width * ratio) * Math.ceil(height * ratio) <= MASK_MAX_PIXELS
  )
}

function maskProperty(style: CSSStyleDeclaration, name: string): string {
  let value = ''
  try {
    value = style.getPropertyValue(name)?.trim().toLowerCase() ?? ''
  } catch {
    value = ''
  }
  if (value) return value
  const camel = name
    .replace(/^-/, '')
    .replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
  const fallback = (style as unknown as Record<string, string | undefined>)[camel]
  return typeof fallback === 'string' ? fallback.trim().toLowerCase() : ''
}

function splitTokens(value: string): string[] | null {
  const tokens: string[] = []
  let depth = 0
  let current = ''
  for (const character of value) {
    if (character === '(') depth += 1
    if (character === ')') depth -= 1
    if (depth < 0) return null
    if (/\s/.test(character) && depth === 0) {
      if (current) tokens.push(current)
      current = ''
      continue
    }
    current += character
  }
  if (depth !== 0) return null
  if (current) tokens.push(current)
  return tokens
}

function balancedParens(value: string): boolean {
  let depth = 0
  let quote = ''
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index] ?? ''
    if (quote) {
      if (character === quote && value[index - 1] !== '\\') quote = ''
      continue
    }
    if (character === '"' || character === "'") quote = character
    else if (character === '(') depth += 1
    else if (character === ')') {
      depth -= 1
      if (depth < 0) return false
    }
  }
  return depth === 0 && !quote
}

function alignedRawValue(
  style: CSSStyleDeclaration,
  standard: string,
  prefixed: string,
  layers: number
): string[] | null {
  const standardValue = maskProperty(style, standard)
  const prefixedValue = maskProperty(style, prefixed)
  if (standardValue && prefixedValue && standardValue !== prefixedValue) return null
  const raw = standardValue || prefixedValue
  if (!raw) return []
  const values = splitCss(raw)
  if (values.length === 1) return Array.from({ length: layers }, () => values[0] ?? '')
  return values.length === layers ? values : null
}

function validCommonProperties(style: CSSStyleDeclaration): boolean {
  const checks: Array<[string, string[]]> = [
    ['mask-origin', ['border-box']],
    ['-webkit-mask-origin', ['border-box']],
    ['mask-clip', ['border-box']],
    ['-webkit-mask-clip', ['border-box']],
    ['mask-border-source', ['none']],
    ['-webkit-mask-box-image-source', ['none']],
  ]
  return checks.every(([name, accepted]) => {
    const value = maskProperty(style, name)
    return !value || accepted.includes(value)
  })
}

function parseMode(token: string): MaskMode | null {
  const value = token.trim().toLowerCase()
  if (value === 'alpha' || value === 'match-source') return 'alpha'
  if (value === 'luminance') return 'luminance'
  return null
}

function parseSize(token: string, width: number, height: number): MaskLayerSize | null {
  const entry = token.trim().toLowerCase()
  if (entry === 'cover' || entry === 'contain') return { width, height }
  const tokens = splitTokens(entry)
  if (!tokens?.length || tokens.length > 2) return null
  const resolveAxis = (value: string | undefined, extent: number): number | null =>
    value === undefined || value === 'auto' ? extent : resolveClipLength(value, extent)
  const tileWidth = resolveAxis(tokens[0], width)
  const tileHeight = resolveAxis(tokens[1], height)
  if (
    tileWidth === null ||
    tileHeight === null ||
    !Number.isFinite(tileWidth) ||
    !Number.isFinite(tileHeight) ||
    tileWidth <= 0 ||
    tileHeight <= 0
  )
    return null
  return { width: tileWidth, height: tileHeight }
}

function parsePosition(
  token: string,
  width: number,
  height: number,
  tile: MaskLayerSize
): MaskLayerPosition | null {
  const tokens = splitTokens(token.trim().toLowerCase())
  if (!tokens?.length || tokens.length > 2) return null
  const valid = (value: string) =>
    /^(?:left|right|top|bottom|center)$/.test(value) ||
    resolveClipLength(value, 100, Number.NEGATIVE_INFINITY) !== null
  if (tokens.some((value) => !valid(value))) return null
  let [x = 'center', y = 'center'] = tokens
  if (tokens.length === 1) {
    if (x === 'top' || x === 'bottom') [x, y] = ['center', x]
    else if (x === 'left' || x === 'right' || x === 'center') y = 'center'
    else y = 'center'
  } else if (x === 'top' || x === 'bottom' || y === 'left' || y === 'right') {
    const swap = x
    x = y
    y = swap
  }
  if (x === 'top' || x === 'bottom' || y === 'left' || y === 'right') return null
  const resolveAxis = (value: string, extent: number, tileExtent: number): number | null => {
    if (value === 'left' || value === 'top') return 0
    if (value === 'right' || value === 'bottom') return extent - tileExtent
    if (value === 'center') return (extent - tileExtent) / 2
    const percent = /^([+-]?(?:\d+\.?\d*|\.\d+))%$/.exec(value)
    if (percent?.[1]) {
      const parsed = Number.parseFloat(percent[1])
      return Number.isFinite(parsed) ? (parsed * (extent - tileExtent)) / 100 : null
    }
    return resolveClipLength(value, extent - tileExtent, Number.NEGATIVE_INFINITY)
  }
  const resolvedX = resolveAxis(x, width, tile.width)
  const resolvedY = resolveAxis(y, height, tile.height)
  return resolvedX === null || resolvedY === null ? null : { x: resolvedX, y: resolvedY }
}

function parseRepeat(token: string): MaskLayerRepeat | null {
  const entry = token.trim().toLowerCase()
  if (entry.includes('(')) return null
  const tokens = entry.split(/\s+/).filter(Boolean)
  if (tokens.length === 1) {
    if (tokens[0] === 'repeat') return { x: true, y: true }
    if (tokens[0] === 'no-repeat') return { x: false, y: false }
    if (tokens[0] === 'repeat-x') return { x: true, y: false }
    if (tokens[0] === 'repeat-y') return { x: false, y: true }
    return null
  }
  if (tokens.length === 2 && tokens.every((value) => value === 'repeat' || value === 'no-repeat'))
    return { x: tokens[0] === 'repeat', y: tokens[1] === 'repeat' }
  return null
}

function normalizeCompositeList(raw: string): MaskComposite[] | null {
  const aliases: Record<string, MaskComposite> = {
    add: 'add',
    subtract: 'subtract',
    intersect: 'intersect',
    exclude: 'exclude',
    'source-over': 'add',
    'source-in': 'intersect',
    'source-out': 'subtract',
    xor: 'exclude',
  }
  const values: MaskComposite[] = []
  for (const entry of splitCss(raw)) {
    const mapped = aliases[entry.trim().toLowerCase()]
    if (!mapped) return null
    values.push(mapped)
  }
  return values.length ? values : null
}

function parseComposites(style: CSSStyleDeclaration, layers: number): MaskComposite[] | null {
  const standard = maskProperty(style, 'mask-composite')
  const prefixed = maskProperty(style, '-webkit-mask-composite')
  let list: MaskComposite[] | null = null
  if (standard && prefixed) {
    const standardList = normalizeCompositeList(standard)
    const prefixedList = normalizeCompositeList(prefixed)
    if (!standardList || !prefixedList) return null
    const same =
      standard === prefixed ||
      (standardList.length === prefixedList.length &&
        standardList.every((value, index) => value === prefixedList[index]))
    if (!same) return null
    list = standardList
  } else if (standard || prefixed) {
    list = normalizeCompositeList(standard || prefixed)
    if (!list) return null
  }
  if (!list) return Array.from({ length: layers }, () => 'add' as MaskComposite)
  if (list.length === layers) return list[0] === 'add' ? list : null
  if (layers > 1 && list.length === layers - 1) return ['add', ...list]
  if (list.length === 1) {
    if (layers === 1) return list[0] === 'add' ? ['add'] : null
    return ['add', ...Array.from({ length: layers - 1 }, () => list[0] as MaskComposite)]
  }
  return null
}

export function parseMaskLayers(
  style: CSSStyleDeclaration,
  width: number,
  height: number,
  ratio: number
): MaskLayerPlan {
  if (!dimensionsValid(width, height, ratio))
    return unsupported(width, height, ratio, 'Mask size exceeds the raster budget')
  const standardImage = maskProperty(style, 'mask-image')
  const prefixedImage = maskProperty(style, '-webkit-mask-image')
  if (standardImage && prefixedImage && standardImage !== prefixedImage)
    return unsupported(width, height, ratio, 'Conflicting standard and prefixed mask images')
  const image = standardImage || prefixedImage
  if (!image || image === 'none')
    return unsupported(width, height, ratio, 'No supported mask image')
  const images = splitCss(image)
  if (
    !images.length ||
    !images.every(
      (layer) =>
        /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(layer) &&
        balancedParens(layer) &&
        !/\burl\s*\(/i.test(layer) &&
        !/\bvar\s*\(/i.test(layer) &&
        !/currentcolor/i.test(layer)
    )
  )
    return unsupported(width, height, ratio, 'Unsupported mask image')
  if (!validCommonProperties(style))
    return unsupported(width, height, ratio, 'Unsupported mask origin, clip or border source')
  const count = images.length
  const modeTokens = alignedRawValue(style, 'mask-mode', '-webkit-mask-mode', count)
  const sizeTokens = alignedRawValue(style, 'mask-size', '-webkit-mask-size', count)
  const positionTokens = alignedRawValue(style, 'mask-position', '-webkit-mask-position', count)
  const repeatTokens = alignedRawValue(style, 'mask-repeat', '-webkit-mask-repeat', count)
  if (!modeTokens || !sizeTokens || !positionTokens || !repeatTokens)
    return unsupported(width, height, ratio, 'Mismatched mask layer lists')
  const composites = parseComposites(style, count)
  if (!composites) return unsupported(width, height, ratio, 'Unsupported mask composite')
  const layers: MaskLayer[] = []
  for (let index = 0; index < count; index += 1) {
    const mode = parseMode(modeTokens[index] ?? 'alpha')
    const size = parseSize(sizeTokens[index] ?? 'auto', width, height)
    const repeat = parseRepeat(repeatTokens[index] ?? 'repeat')
    if (!mode || !size || !repeat)
      return unsupported(width, height, ratio, 'Unsupported mask layer value')
    const position = parsePosition(positionTokens[index] ?? '0% 0%', width, height, size)
    if (!position) return unsupported(width, height, ratio, 'Unsupported mask position')
    layers.push({
      image: images[index] ?? '',
      mode,
      position,
      size,
      repeat,
      composite: composites[index] ?? 'add',
    })
  }
  return { layers, width, height, ratio, status: 'ready' }
}

const compositeOperations: Record<MaskComposite, GlobalCompositeOperation> = {
  add: 'source-over',
  subtract: 'destination-out',
  intersect: 'destination-in',
  exclude: 'xor',
}

function tileRange(
  extent: number,
  position: number,
  tile: number,
  repeated: boolean
): { start: number; count: number } | null {
  if (!Number.isFinite(tile) || tile <= 0) return null
  const start = repeated ? position - Math.ceil(position / tile) * tile : position
  const count = repeated ? Math.ceil((extent - start) / tile) : 1
  if (!Number.isFinite(start) || !Number.isFinite(count) || count < 1) return null
  return { start, count }
}

export function paintMaskLayers(plan: MaskLayerPlan): HTMLCanvasElement | null {
  if (plan.status !== 'ready' || !plan.layers.length) return null
  const { width, height, ratio } = plan
  if (!dimensionsValid(width, height, ratio)) return null
  const pixelWidth = Math.ceil(width * ratio)
  const pixelHeight = Math.ceil(height * ratio)
  for (const layer of plan.layers) {
    if (
      !layer.image ||
      !Number.isFinite(layer.size.width) ||
      !Number.isFinite(layer.size.height) ||
      layer.size.width <= 0 ||
      layer.size.height <= 0 ||
      !Number.isFinite(layer.position.x) ||
      !Number.isFinite(layer.position.y) ||
      (layer.mode !== 'alpha' && layer.mode !== 'luminance') ||
      !(layer.composite in compositeOperations)
    )
      return null
    const columns = tileRange(width, layer.position.x, layer.size.width, layer.repeat.x)
    const rows = tileRange(height, layer.position.y, layer.size.height, layer.repeat.y)
    if (!columns || !rows || columns.count * rows.count > MAX_TILES) return null
  }
  try {
    const output = document.createElement('canvas')
    output.width = pixelWidth
    output.height = pixelHeight
    const outputContext = output.getContext('2d')
    if (!outputContext) return null
    for (let layerIndex = 0; layerIndex < plan.layers.length; layerIndex += 1) {
      const layer = plan.layers[layerIndex]
      if (!layer) return null
      const temporary = document.createElement('canvas')
      temporary.width = pixelWidth
      temporary.height = pixelHeight
      const context = temporary.getContext('2d')
      if (!context) return null
      if (context.setTransform) context.setTransform(ratio, 0, 0, ratio, 0, 0)
      else if (context.scale) context.scale(ratio, ratio)
      const columns = tileRange(width, layer.position.x, layer.size.width, layer.repeat.x)
      const rows = tileRange(height, layer.position.y, layer.size.height, layer.repeat.y)
      if (!columns || !rows) return null
      for (let row = 0; row < rows.count; row += 1) {
        for (let column = 0; column < columns.count; column += 1) {
          const offsetX = columns.start + column * layer.size.width
          const offsetY = rows.start + row * layer.size.height
          context.save()
          context.beginPath()
          context.rect(offsetX, offsetY, layer.size.width, layer.size.height)
          context.clip()
          context.translate(offsetX, offsetY)
          const painted = paintGradient(context, layer.image, layer.size.width, layer.size.height)
          context.restore()
          if (!painted) return null
        }
      }
      if (layer.mode === 'luminance') {
        if (
          typeof context.getImageData !== 'function' ||
          typeof context.putImageData !== 'function'
        )
          return null
        const imageData = context.getImageData(0, 0, pixelWidth, pixelHeight)
        const data = imageData?.data
        if (!data || data.length < pixelWidth * pixelHeight * 4) return null
        for (let pixel = 0; pixel < pixelWidth * pixelHeight; pixel += 1) {
          const offset = pixel * 4
          const luminance =
            0.2126 * (data[offset] ?? 0) +
            0.7152 * (data[offset + 1] ?? 0) +
            0.0722 * (data[offset + 2] ?? 0)
          const alpha = data[offset + 3] ?? 0
          data[offset] = 0
          data[offset + 1] = 0
          data[offset + 2] = 0
          data[offset + 3] = Math.round((luminance * alpha) / 255)
        }
        context.putImageData(imageData, 0, 0)
      }
      const operation = layerIndex === 0 ? 'source-over' : compositeOperations[layer.composite]
      outputContext.globalCompositeOperation = operation
      if (outputContext.setTransform) outputContext.setTransform(1, 0, 0, 1, 0, 0)
      outputContext.drawImage(temporary, 0, 0)
    }
    outputContext.globalCompositeOperation = 'source-over'
    return output
  } catch {
    return null
  }
}

export function paintMaskLayersFromStyle(
  style: CSSStyleDeclaration,
  width: number,
  height: number,
  ratio: number
): HTMLCanvasElement | null {
  return paintMaskLayers(parseMaskLayers(style, width, height, ratio))
}
