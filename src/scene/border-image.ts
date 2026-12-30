import { backgroundUrl, paintGradient, splitCss } from './paint-box'

export const MAX_BORDER_IMAGE_SIDE = 4096
export const MAX_BORDER_IMAGE_PIXELS = 2_000_000
const MAX_BORDER_IMAGE_TILES = 10000
const MAX_BORDER_IMAGE_SOURCE_LENGTH = 8192

export type BorderImageRepeatMode = 'stretch' | 'repeat' | 'round' | 'space'

export type BorderImageSource =
  | { kind: 'url'; url: string }
  | { kind: 'gradient'; value: string }
  | { kind: 'none' }

export interface BorderImageLengthValue {
  value: number
  unit: 'px' | 'percent'
}

export type BorderImageWidthValue =
  | { kind: 'auto' }
  | { kind: 'length'; value: number; unit: 'px' | 'percent' }
  | { kind: 'multiplier'; value: number }

export type BorderImageOutsetValue =
  | { kind: 'length'; value: number }
  | { kind: 'multiplier'; value: number }

export interface BorderImageEdges<T> {
  top: T
  right: T
  bottom: T
  left: T
}

export interface BorderImagePlan {
  status: 'ready' | 'unsupported' | 'none'
  reason?: string
  source: BorderImageSource
  slice: BorderImageEdges<BorderImageLengthValue> & { fill: boolean }
  width: BorderImageEdges<BorderImageWidthValue>
  outset: BorderImageEdges<BorderImageOutsetValue>
  repeat: { horizontal: BorderImageRepeatMode; vertical: BorderImageRepeatMode }
  borderWidths: BorderImageEdges<number>
}

type Edges<T> = BorderImageEdges<T>

function defaultSlice(): BorderImagePlan['slice'] {
  const all: BorderImageLengthValue = { value: 100, unit: 'percent' }
  return { top: { ...all }, right: { ...all }, bottom: { ...all }, left: { ...all }, fill: false }
}

function defaultWidth(): BorderImageEdges<BorderImageWidthValue> {
  return {
    top: { kind: 'auto' },
    right: { kind: 'auto' },
    bottom: { kind: 'auto' },
    left: { kind: 'auto' },
  }
}

function defaultOutset(): BorderImageEdges<BorderImageOutsetValue> {
  const zero: BorderImageOutsetValue = { kind: 'multiplier', value: 0 }
  return { top: { ...zero }, right: { ...zero }, bottom: { ...zero }, left: { ...zero } }
}

function defaultRepeat(): BorderImagePlan['repeat'] {
  return { horizontal: 'stretch', vertical: 'stretch' }
}

function defaultBorderWidths(): BorderImageEdges<number> {
  return { top: 0, right: 0, bottom: 0, left: 0 }
}

function unsupportedPlan(reason: string, source: BorderImageSource): BorderImagePlan {
  return {
    status: 'unsupported',
    reason,
    source,
    slice: defaultSlice(),
    width: defaultWidth(),
    outset: defaultOutset(),
    repeat: defaultRepeat(),
    borderWidths: defaultBorderWidths(),
  }
}

function styleValue(style: CSSStyleDeclaration, property: string, name: string): string {
  const record = style as unknown as Record<string, unknown>
  const direct = record[property]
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

function splitTopLevel(value: string, delimiter: string): string[] | null {
  const parts: string[] = []
  let depth = 0
  let quote = ''
  let start = 0
  for (let i = 0; i < value.length; i += 1) {
    const character = value[i] ?? ''
    if (quote) {
      if (character === quote && value[i - 1] !== '\\') quote = ''
      continue
    }
    if (character === '"' || character === "'") quote = character
    else if (character === '(') depth += 1
    else if (character === ')') {
      depth -= 1
      if (depth < 0) return null
    } else if (character === delimiter && depth === 0) {
      parts.push(value.slice(start, i).trim())
      start = i + 1
    }
  }
  if (depth !== 0 || quote) return null
  parts.push(value.slice(start).trim())
  return parts
}

function whitespaceTokens(value: string): string[] {
  return splitCss(value, ' ').filter(Boolean)
}

function expandEdges<T>(values: readonly T[]): Edges<T> | null {
  if (values.length === 1) {
    const [all] = values
    return all === undefined ? null : { top: all, right: all, bottom: all, left: all }
  }
  if (values.length === 2) {
    const [vertical, horizontal] = values
    return vertical === undefined || horizontal === undefined
      ? null
      : { top: vertical, right: horizontal, bottom: vertical, left: horizontal }
  }
  if (values.length === 3) {
    const [top, horizontal, bottom] = values
    return top === undefined || horizontal === undefined || bottom === undefined
      ? null
      : { top, right: horizontal, bottom, left: horizontal }
  }
  if (values.length === 4) {
    const [top, right, bottom, left] = values
    return top === undefined || right === undefined || bottom === undefined || left === undefined
      ? null
      : { top, right, bottom, left }
  }
  return null
}

const numberToken = /^\+?(?:\d+\.?\d*|\.\d+)$/

function parseSliceToken(token: string): BorderImageLengthValue | null {
  if (numberToken.test(token))
    return { value: Number.parseFloat(token), unit: 'px' }
  const percent = /^(\+?(?:\d+\.?\d*|\.\d+))%$/.exec(token)
  if (percent?.[1]) {
    const value = Number.parseFloat(percent[1])
    return Number.isFinite(value) && value <= 100 ? { value, unit: 'percent' } : null
  }
  const pixels = /^(\+?(?:\d+\.?\d*|\.\d+))px$/i.exec(token)
  if (pixels?.[1]) return { value: Number.parseFloat(pixels[1]), unit: 'px' }
  return null
}

function parseWidthToken(token: string): BorderImageWidthValue | null {
  if (token.toLowerCase() === 'auto') return { kind: 'auto' }
  if (numberToken.test(token)) return { kind: 'multiplier', value: Number.parseFloat(token) }
  const percent = /^(\+?(?:\d+\.?\d*|\.\d+))%$/.exec(token)
  if (percent?.[1]) return { kind: 'length', value: Number.parseFloat(percent[1]), unit: 'percent' }
  const pixels = /^(\+?(?:\d+\.?\d*|\.\d+))px$/i.exec(token)
  if (pixels?.[1]) return { kind: 'length', value: Number.parseFloat(pixels[1]), unit: 'px' }
  return null
}

function parseOutsetToken(token: string): BorderImageOutsetValue | null {
  if (numberToken.test(token)) return { kind: 'multiplier', value: Number.parseFloat(token) }
  const pixels = /^(\+?(?:\d+\.?\d*|\.\d+))px$/i.exec(token)
  if (pixels?.[1]) return { kind: 'length', value: Number.parseFloat(pixels[1]) }
  return null
}

function isRepeatMode(token: string): token is BorderImageRepeatMode {
  return ['stretch', 'repeat', 'round', 'space'].includes(token.toLowerCase())
}

function balanced(value: string): boolean {
  return splitTopLevel(value, '~') !== null
}

function parseSource(value: string): BorderImageSource | 'unsupported' {
  const source = value.trim()
  if (!source || source.toLowerCase() === 'none') return { kind: 'none' }
  if (source.length > MAX_BORDER_IMAGE_SOURCE_LENGTH) return 'unsupported'
  if (/var\(|calc\(|env\(/i.test(source)) return 'unsupported'
  const layers = splitCss(source)
  if (layers.length !== 1) return 'unsupported'
  if (/^url\(/i.test(source)) {
    const url = backgroundUrl(source)
    return url ? { kind: 'url', url } : 'unsupported'
  }
  if (
    /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(source) &&
    source.endsWith(')') &&
    balanced(source)
  )
    return { kind: 'gradient', value: source }
  return 'unsupported'
}

interface ShorthandParts {
  source: string
  sliceTokens: string[]
  widthTokens: string[]
  outsetTokens: string[]
  repeatTokens: string[]
}

function parseShorthand(value: string): ShorthandParts | null {
  const sections = splitTopLevel(value, '/')
  if (!sections || sections.length > 3) return null
  const [sourceSection = '', widthSection, outsetSection] = sections
  const tokens = whitespaceTokens(sourceSection)
  let source = ''
  const sliceTokens: string[] = []
  const repeatTokens: string[] = []
  for (const token of tokens) {
    const isSource =
      /^url\(/i.test(token) || /gradient\(/i.test(token) || token.toLowerCase() === 'none'
    if (!source && isSource) {
      source = token
    } else if (token.toLowerCase() === 'fill' || parseSliceToken(token)) sliceTokens.push(token)
    else if (isRepeatMode(token)) repeatTokens.push(token)
    else return null
  }
  if (!source) return null
  const widthTokens = widthSection === undefined ? [] : whitespaceTokens(widthSection)
  if (widthTokens.some((token) => isRepeatMode(token))) return null
  const outsetTokens: string[] = []
  if (outsetSection !== undefined) {
    for (const token of whitespaceTokens(outsetSection)) {
      if (isRepeatMode(token)) repeatTokens.push(token)
      else outsetTokens.push(token)
    }
  }
  return { source, sliceTokens, widthTokens, outsetTokens, repeatTokens }
}

function parseSliceTokens(tokens: readonly string[]): BorderImagePlan['slice'] | null {
  let fill = false
  const values: BorderImageLengthValue[] = []
  for (const token of tokens) {
    if (token.toLowerCase() === 'fill') {
      if (fill) return null
      fill = true
      continue
    }
    const parsed = parseSliceToken(token)
    if (!parsed || !Number.isFinite(parsed.value) || parsed.value < 0) return null
    values.push(parsed)
  }
  if (!values.length) values.push({ value: 100, unit: 'percent' })
  const edges = expandEdges(values)
  return edges ? { ...edges, fill } : null
}

function parseWidthTokens(
  tokens: readonly string[]
): BorderImageEdges<BorderImageWidthValue> | null {
  const values = tokens.length ? tokens.map(parseWidthToken) : [{ kind: 'auto' as const }]
  if (values.some((value) => value === null)) return null
  return expandEdges(values as BorderImageWidthValue[])
}

function parseOutsetTokens(
  tokens: readonly string[]
): BorderImageEdges<BorderImageOutsetValue> | null {
  const values = tokens.length
    ? tokens.map(parseOutsetToken)
    : [{ kind: 'multiplier' as const, value: 0 }]
  if (values.some((value) => value === null)) return null
  return expandEdges(values as BorderImageOutsetValue[])
}

function parseRepeatTokens(
  tokens: readonly string[]
): { horizontal: BorderImageRepeatMode; vertical: BorderImageRepeatMode } | null {
  if (tokens.length > 2) return null
  const modes = tokens.map((token) => token.toLowerCase())
  if (modes.some((mode) => !isRepeatMode(mode))) return null
  const [first = 'stretch', second = first] = modes
  return {
    horizontal: first as BorderImageRepeatMode,
    vertical: second as BorderImageRepeatMode,
  }
}

function borderWidths(style: CSSStyleDeclaration): BorderImageEdges<number> {
  const read = (property: string, name: string) => {
    const value = Number.parseFloat(styleValue(style, property, name))
    return Number.isFinite(value) && value >= 0 ? value : 0
  }
  return {
    top: read('borderTopWidth', 'border-top-width'),
    right: read('borderRightWidth', 'border-right-width'),
    bottom: read('borderBottomWidth', 'border-bottom-width'),
    left: read('borderLeftWidth', 'border-left-width'),
  }
}

/** Parse computed border-image longhands, falling back to a bounded shorthand. */
export function parseBorderImage(style: CSSStyleDeclaration): BorderImagePlan {
  const widths = borderWidths(style)
  let sourceValue = styleValue(style, 'borderImageSource', 'border-image-source')
  let sliceValue = styleValue(style, 'borderImageSlice', 'border-image-slice')
  let widthValue = styleValue(style, 'borderImageWidth', 'border-image-width')
  let outsetValue = styleValue(style, 'borderImageOutset', 'border-image-outset')
  let repeatValue = styleValue(style, 'borderImageRepeat', 'border-image-repeat')
  if (!sourceValue && !sliceValue && !widthValue && !outsetValue && !repeatValue) {
    const shorthand = styleValue(style, 'borderImage', 'border-image')
    if (shorthand && shorthand.toLowerCase() !== 'none') {
      const parts = parseShorthand(shorthand)
      if (!parts)
        return {
          ...unsupportedPlan('Unsupported border-image shorthand', { kind: 'none' }),
          borderWidths: widths,
        }
      sourceValue = parts.source
      sliceValue = parts.sliceTokens.join(' ')
      widthValue = parts.widthTokens.join(' ')
      outsetValue = parts.outsetTokens.join(' ')
      repeatValue = parts.repeatTokens.join(' ')
    }
  }
  const source = parseSource(sourceValue)
  if (source === 'unsupported')
    return {
      ...unsupportedPlan('Unsupported border-image source', { kind: 'none' }),
      borderWidths: widths,
    }
  if (source.kind === 'none')
    return {
      status: 'none',
      source,
      slice: defaultSlice(),
      width: defaultWidth(),
      outset: defaultOutset(),
      repeat: defaultRepeat(),
      borderWidths: widths,
    }
  const slice = parseSliceTokens(sliceValue ? whitespaceTokens(sliceValue) : [])
  if (!slice)
    return { ...unsupportedPlan('Unsupported border-image slice', source), borderWidths: widths }
  const width = parseWidthTokens(widthValue ? whitespaceTokens(widthValue) : [])
  if (!width)
    return { ...unsupportedPlan('Unsupported border-image width', source), borderWidths: widths }
  const outset = parseOutsetTokens(outsetValue ? whitespaceTokens(outsetValue) : [])
  if (!outset)
    return { ...unsupportedPlan('Unsupported border-image outset', source), borderWidths: widths }
  const repeat = parseRepeatTokens(repeatValue ? whitespaceTokens(repeatValue) : [])
  if (!repeat)
    return { ...unsupportedPlan('Unsupported border-image repeat', source), borderWidths: widths }
  return { status: 'ready', source, slice, width, outset, repeat, borderWidths: widths }
}

function resolveSlice(
  plan: BorderImagePlan,
  sourceWidth: number,
  sourceHeight: number
): Edges<number> | null {
  const resolve = (value: BorderImageLengthValue, extent: number) =>
    value.unit === 'percent' ? (value.value * extent) / 100 : value.value
  let { top, right, bottom, left } = {
    top: resolve(plan.slice.top, sourceHeight),
    right: resolve(plan.slice.right, sourceWidth),
    bottom: resolve(plan.slice.bottom, sourceHeight),
    left: resolve(plan.slice.left, sourceWidth),
  }
  if (![top, right, bottom, left].every((value) => Number.isFinite(value) && value >= 0))
    return null
  if (left + right > sourceWidth) {
    const scale = sourceWidth / (left + right)
    left *= scale
    right *= scale
  }
  if (top + bottom > sourceHeight) {
    const scale = sourceHeight / (top + bottom)
    top *= scale
    bottom *= scale
  }
  return { top, right, bottom, left }
}

function resolveWidths(
  plan: BorderImagePlan,
  boxWidth: number,
  boxHeight: number
): Edges<number> | null {
  const resolve = (
    value: BorderImageWidthValue,
    borderWidth: number,
    extent: number
  ): number => {
    if (value.kind === 'auto') return borderWidth
    if (value.kind === 'multiplier') return value.value * borderWidth
    return value.unit === 'percent' ? (value.value * extent) / 100 : value.value
  }
  const resolved: Edges<number> = {
    top: resolve(plan.width.top, plan.borderWidths.top, boxHeight),
    right: resolve(plan.width.right, plan.borderWidths.right, boxWidth),
    bottom: resolve(plan.width.bottom, plan.borderWidths.bottom, boxHeight),
    left: resolve(plan.width.left, plan.borderWidths.left, boxWidth),
  }
  return [resolved.top, resolved.right, resolved.bottom, resolved.left].every(
    (value) => Number.isFinite(value) && value >= 0
  )
    ? resolved
    : null
}

function resolveOutsets(plan: BorderImagePlan): Edges<number> | null {
  const resolve = (value: BorderImageOutsetValue, borderWidth: number) =>
    value.kind === 'multiplier' ? value.value * borderWidth : value.value
  const resolved: Edges<number> = {
    top: resolve(plan.outset.top, plan.borderWidths.top),
    right: resolve(plan.outset.right, plan.borderWidths.right),
    bottom: resolve(plan.outset.bottom, plan.borderWidths.bottom),
    left: resolve(plan.outset.left, plan.borderWidths.left),
  }
  return [resolved.top, resolved.right, resolved.bottom, resolved.left].every(
    (value) => Number.isFinite(value) && value >= 0
  )
    ? resolved
    : null
}

interface DrawOperation {
  sourceX: number
  sourceY: number
  sourceWidth: number
  sourceHeight: number
  destinationX: number
  destinationY: number
  destinationWidth: number
  destinationHeight: number
}

function tileEdge(
  mode: BorderImageRepeatMode,
  source: { x: number; y: number; width: number; height: number },
  destination: { x: number; y: number; width: number; height: number },
  horizontal: boolean,
  budget: { tiles: number }
): DrawOperation[] | null {
  if (destination.width <= 0 || destination.height <= 0) return []
  if (source.width <= 0 || source.height <= 0) return []
  if (mode === 'stretch') {
    budget.tiles += 1
    if (budget.tiles > MAX_BORDER_IMAGE_TILES) return null
    return [
      {
        sourceX: source.x,
        sourceY: source.y,
        sourceWidth: source.width,
        sourceHeight: source.height,
        destinationX: destination.x,
        destinationY: destination.y,
        destinationWidth: destination.width,
        destinationHeight: destination.height,
      },
    ]
  }
  if (mode !== 'repeat' && mode !== 'round' && mode !== 'space') return null
  const sourceAlong = horizontal ? source.width : source.height
  const sourceCross = horizontal ? source.height : source.width
  const destinationAlong = horizontal ? destination.width : destination.height
  const destinationCross = horizontal ? destination.height : destination.width
  if (sourceAlong <= 0 || sourceCross <= 0 || destinationAlong <= 0 || destinationCross <= 0)
    return null
  const scale = destinationCross / sourceCross
  const tileAlong = sourceAlong * scale
  if (!Number.isFinite(tileAlong) || tileAlong <= 0) return null
  const edgeOperation = (
    sourceX: number,
    sourceY: number,
    sourceWidth: number,
    sourceHeight: number,
    destinationX: number,
    destinationY: number,
    destinationWidth: number,
    destinationHeight: number
  ): DrawOperation => ({
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    destinationX,
    destinationY,
    destinationWidth,
    destinationHeight,
  })
  if (mode === 'space' && Math.floor(destinationAlong / tileAlong) < 2) {
    budget.tiles += 1
    if (budget.tiles > MAX_BORDER_IMAGE_TILES) return null
    return [
      edgeOperation(
        source.x,
        source.y,
        source.width,
        source.height,
        destination.x,
        destination.y,
        destination.width,
        destination.height
      ),
    ]
  }
  if (mode === 'repeat') {
    const count = Math.ceil(destinationAlong / tileAlong)
    budget.tiles += count
    if (!Number.isSafeInteger(count) || budget.tiles > MAX_BORDER_IMAGE_TILES) return null
    const operations: DrawOperation[] = []
    for (let index = 0; index < count; index += 1) {
      const along = index * tileAlong
      const visibleAlong = Math.min(tileAlong, destinationAlong - along)
      if (visibleAlong <= 0) break
      const visibleSource = visibleAlong / scale
      operations.push(
        horizontal
          ? edgeOperation(
              source.x + index * sourceAlong,
              source.y,
              visibleSource,
              source.height,
              destination.x + along,
              destination.y,
              visibleAlong,
              destination.height
            )
          : edgeOperation(
              source.x,
              source.y + index * sourceAlong,
              source.width,
              visibleSource,
              destination.x,
              destination.y + along,
              destination.width,
              visibleAlong
            )
      )
    }
    return operations
  }
  const count =
    mode === 'round'
      ? Math.max(1, Math.round(destinationAlong / tileAlong))
      : Math.floor(destinationAlong / tileAlong)
  if (!Number.isSafeInteger(count) || count <= 0 || budget.tiles + count > MAX_BORDER_IMAGE_TILES)
    return null
  budget.tiles += count
  const size =
    mode === 'round'
      ? destinationAlong / count
      : tileAlong
  const gap = mode === 'space' && count > 1 ? (destinationAlong - count * size) / (count - 1) : 0
  if (![size, gap].every(Number.isFinite) || size <= 0 || gap < 0) return null
  const operations: DrawOperation[] = []
  for (let index = 0; index < count; index += 1) {
    const along = index * (size + gap)
    operations.push(
      horizontal
        ? edgeOperation(
            source.x,
            source.y,
            source.width,
            source.height,
            destination.x + along,
            destination.y,
            size,
            destination.height
          )
        : edgeOperation(
            source.x,
            source.y,
            source.width,
            source.height,
            destination.x,
            destination.y + along,
            destination.width,
            size
          )
    )
  }
  return operations
}

function buildOperations(
  plan: BorderImagePlan,
  sourceWidth: number,
  sourceHeight: number,
  boxWidth: number,
  boxHeight: number
): DrawOperation[] | null {
  const slice = resolveSlice(plan, sourceWidth, sourceHeight)
  const width = resolveWidths(plan, boxWidth, boxHeight)
  const outset = resolveOutsets(plan)
  if (!slice || !width || !outset) return null
  const expandedWidth = boxWidth + outset.left + outset.right
  const expandedHeight = boxHeight + outset.top + outset.bottom
  if (
    ![expandedWidth, expandedHeight].every(
      (value) => Number.isFinite(value) && value > 0 && value <= MAX_BORDER_IMAGE_SIDE
    ) ||
    expandedWidth * expandedHeight > MAX_BORDER_IMAGE_PIXELS
  )
    return null
  if (width.left + width.right > boxWidth || width.top + width.bottom > boxHeight) return null
  const centerSourceWidth = sourceWidth - slice.left - slice.right
  const centerSourceHeight = sourceHeight - slice.top - slice.bottom
  if (centerSourceWidth < 0 || centerSourceHeight < 0) return null
  const centerDestinationWidth = boxWidth - width.left - width.right
  const centerDestinationHeight = boxHeight - width.top - width.bottom
  const budget = { tiles: 0 }
  const operations: DrawOperation[] = []
  const corner = (
    sourceX: number,
    sourceY: number,
    sourceW: number,
    sourceH: number,
    destinationX: number,
    destinationY: number,
    destinationW: number,
    destinationH: number
  ) => {
    if (sourceW <= 0 || sourceH <= 0 || destinationW <= 0 || destinationH <= 0) return
    budget.tiles += 1
    operations.push({
      sourceX,
      sourceY,
      sourceWidth: sourceW,
      sourceHeight: sourceH,
      destinationX,
      destinationY,
      destinationWidth: destinationW,
      destinationHeight: destinationH,
    })
  }
  corner(
    0,
    0,
    slice.left,
    slice.top,
    0 - outset.left,
    0 - outset.top,
    width.left + outset.left,
    width.top + outset.top
  )
  corner(
    sourceWidth - slice.right,
    0,
    slice.right,
    slice.top,
    boxWidth - width.right,
    0 - outset.top,
    width.right + outset.right,
    width.top + outset.top
  )
  corner(
    sourceWidth - slice.right,
    sourceHeight - slice.bottom,
    slice.right,
    slice.bottom,
    boxWidth - width.right,
    boxHeight - width.bottom,
    width.right + outset.right,
    width.bottom + outset.bottom
  )
  corner(
    0,
    sourceHeight - slice.bottom,
    slice.left,
    slice.bottom,
    0 - outset.left,
    boxHeight - width.bottom,
    width.left + outset.left,
    width.bottom + outset.bottom
  )
  const edges: Array<DrawOperation[] | null> = [
    tileEdge(
      plan.repeat.horizontal,
      { x: slice.left, y: 0, width: centerSourceWidth, height: slice.top },
      {
        x: width.left,
        y: 0 - outset.top,
        width: centerDestinationWidth,
        height: width.top + outset.top,
      },
      true,
      budget
    ),
    tileEdge(
      plan.repeat.horizontal,
      {
        x: slice.left,
        y: sourceHeight - slice.bottom,
        width: centerSourceWidth,
        height: slice.bottom,
      },
      {
        x: width.left,
        y: boxHeight - width.bottom,
        width: centerDestinationWidth,
        height: width.bottom + outset.bottom,
      },
      true,
      budget
    ),
    tileEdge(
      plan.repeat.vertical,
      { x: 0, y: slice.top, width: slice.left, height: centerSourceHeight },
      {
        x: 0 - outset.left,
        y: width.top,
        width: width.left + outset.left,
        height: centerDestinationHeight,
      },
      false,
      budget
    ),
    tileEdge(
      plan.repeat.vertical,
      {
        x: sourceWidth - slice.right,
        y: slice.top,
        width: slice.right,
        height: centerSourceHeight,
      },
      {
        x: boxWidth - width.right,
        y: width.top,
        width: width.right + outset.right,
        height: centerDestinationHeight,
      },
      false,
      budget
    ),
  ]
  if (edges.some((edge) => edge === null) || budget.tiles > MAX_BORDER_IMAGE_TILES) return null
  for (const edge of edges) if (edge) operations.push(...edge)
  if (plan.slice.fill && centerSourceWidth > 0 && centerSourceHeight > 0) {
    if (centerDestinationWidth > 0 && centerDestinationHeight > 0) {
      budget.tiles += 1
      if (budget.tiles > MAX_BORDER_IMAGE_TILES) return null
      operations.push({
        sourceX: slice.left,
        sourceY: slice.top,
        sourceWidth: centerSourceWidth,
        sourceHeight: centerSourceHeight,
        destinationX: width.left,
        destinationY: width.top,
        destinationWidth: centerDestinationWidth,
        destinationHeight: centerDestinationHeight,
      })
    }
  }
  if (!operations.length) return null
  return operations.every((operation) =>
    [
      operation.sourceX,
      operation.sourceY,
      operation.sourceWidth,
      operation.sourceHeight,
      operation.destinationX,
      operation.destinationY,
      operation.destinationWidth,
      operation.destinationHeight,
    ].every((value) => Number.isFinite(value))
  )
    ? operations
    : null
}

function gradientSource(value: string, width: number, height: number): HTMLCanvasElement | null {
  const pixelWidth = Math.ceil(width)
  const pixelHeight = Math.ceil(height)
  if (
    pixelWidth < 1 ||
    pixelHeight < 1 ||
    pixelWidth > MAX_BORDER_IMAGE_SIDE ||
    pixelHeight > MAX_BORDER_IMAGE_SIDE ||
    pixelWidth * pixelHeight > MAX_BORDER_IMAGE_PIXELS
  )
    return null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = pixelWidth
    canvas.height = pixelHeight
    const context = canvas.getContext('2d')
    if (!context) return null
    return paintGradient(context, value, pixelWidth, pixelHeight) ? canvas : null
  } catch {
    return null
  }
}

/**
 * Paint a ready plan in border-box coordinates. Outset extends the image area
 * to negative coordinates, so the caller owns any extra canvas margin.
 */
export function paintBorderImage(
  context: CanvasRenderingContext2D,
  plan: BorderImagePlan,
  width: number,
  height: number,
  images: ReadonlyMap<string, HTMLImageElement> = new Map()
): boolean {
  if (plan.status !== 'ready') return false
  if (![width, height].every((value) => Number.isFinite(value) && value > 0)) return false
  let source: HTMLImageElement | HTMLCanvasElement
  let sourceWidth: number
  let sourceHeight: number
  try {
    if (plan.source.kind === 'url') {
      const image = images.get(plan.source.url)
      if (!image) return false
      sourceWidth = image.naturalWidth || image.width
      sourceHeight = image.naturalHeight || image.height
      if (![sourceWidth, sourceHeight].every((value) => Number.isFinite(value) && value > 0))
        return false
      source = image
    } else if (plan.source.kind === 'gradient') {
      const canvas = gradientSource(plan.source.value, width, height)
      if (!canvas) return false
      source = canvas
      sourceWidth = canvas.width
      sourceHeight = canvas.height
    } else return false
  } catch {
    return false
  }
  const operations = buildOperations(plan, sourceWidth, sourceHeight, width, height)
  if (!operations) return false
  try {
    for (const operation of operations) {
      context.drawImage(
        source,
        operation.sourceX,
        operation.sourceY,
        operation.sourceWidth,
        operation.sourceHeight,
        operation.destinationX,
        operation.destinationY,
        operation.destinationWidth,
        operation.destinationHeight
      )
    }
    return true
  } catch {
    return false
  }
}

/** Allocate an outset-expanded canvas, rejecting over-budget sizes before allocation. */
export function createBorderImageCanvas(
  plan: BorderImagePlan,
  width: number,
  height: number,
  ratio: number,
  images: ReadonlyMap<string, HTMLImageElement> = new Map()
): HTMLCanvasElement | null {
  if (plan.status !== 'ready') return null
  if (![width, height, ratio].every((value) => Number.isFinite(value) && value > 0)) return null
  const outset = resolveOutsets(plan)
  if (!outset) return null
  const expandedWidth = width + outset.left + outset.right
  const expandedHeight = height + outset.top + outset.bottom
  const pixelWidth = Math.ceil(expandedWidth * ratio)
  const pixelHeight = Math.ceil(expandedHeight * ratio)
  if (
    pixelWidth < 1 ||
    pixelHeight < 1 ||
    pixelWidth > MAX_BORDER_IMAGE_SIDE ||
    pixelHeight > MAX_BORDER_IMAGE_SIDE ||
    pixelWidth * pixelHeight > MAX_BORDER_IMAGE_PIXELS
  )
    return null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = pixelWidth
    canvas.height = pixelHeight
    const context = canvas.getContext('2d')
    if (!context) return null
    context.scale(ratio, ratio)
    context.translate(outset.left, outset.top)
    if (!paintBorderImage(context, plan, width, height, images)) return null
    context.getImageData(0, 0, 1, 1)
    return canvas
  } catch {
    return null
  }
}
