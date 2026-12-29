import type { SceneColor } from './types'

export function splitCss(value: string, delimiter = ','): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  let quote = ''
  for (let i = 0; i < value.length; i += 1) {
    const character = value[i]
    if (quote) {
      if (character === quote && value[i - 1] !== '\\') quote = ''
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      continue
    }
    if (character === '(') depth += 1
    else if (character === ')') depth -= 1
    else if (character === delimiter && depth === 0) {
      parts.push(value.slice(start, i).trim())
      start = i + 1
    }
  }
  parts.push(value.slice(start).trim())
  return parts
}

export function createColorReader() {
  const cache = new Map<string, SceneColor>()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })
  return (value: string): SceneColor => {
    const cached = cache.get(value)
    if (cached) return cached
    if (!context) throw new Error('Canvas color reader unavailable')
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = '#000'
    context.fillStyle = value
    context.fillRect(0, 0, 1, 1)
    const data = context.getImageData(0, 0, 1, 1).data
    const color: SceneColor = [
      (data[0] ?? 0) / 255,
      (data[1] ?? 0) / 255,
      (data[2] ?? 0) / 255,
      (data[3] ?? 0) / 255,
    ]
    cache.set(value, color)
    return color
  }
}

export function length(value: string, extent: number): number {
  return value.endsWith('%')
    ? (Number.parseFloat(value) * extent) / 100
    : Number.parseFloat(value) || 0
}

type Radius = readonly [number, number]
export function roundedPath(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  radii: readonly Radius[],
  exact = false,
  append = false
) {
  const [tl = [0, 0], tr = [0, 0], br = [0, 0], bl = [0, 0]] = radii
  const factor = Math.min(
    1,
    width / Math.max(1, tl[0] + tr[0]),
    width / Math.max(1, bl[0] + br[0]),
    height / Math.max(1, tl[1] + bl[1]),
    height / Math.max(1, tr[1] + br[1])
  )
  const [a, b, c, d] = [tl, tr, br, bl].map(([x, y]) => [x * factor, y * factor])
  if (!a || !b || !c || !d) return
  const ax = a[0] ?? 0,
    ay = a[1] ?? 0,
    bx = b[0] ?? 0,
    by = b[1] ?? 0
  const cx = c[0] ?? 0,
    cy = c[1] ?? 0,
    dx = d[0] ?? 0,
    dy = d[1] ?? 0
  if (!append) context.beginPath()
  context.moveTo(ax, 0)
  context.lineTo(width - bx, 0)
  if (!exact) context.quadraticCurveTo(width, 0, width, by)
  else if (bx && by) context.ellipse(width - bx, by, bx, by, 0, -Math.PI / 2, 0)
  else context.lineTo(width, 0)
  context.lineTo(width, height - cy)
  if (!exact) context.quadraticCurveTo(width, height, width - cx, height)
  else if (cx && cy) context.ellipse(width - cx, height - cy, cx, cy, 0, 0, Math.PI / 2)
  else context.lineTo(width, height)
  context.lineTo(dx, height)
  if (!exact) context.quadraticCurveTo(0, height, 0, height - dy)
  else if (dx && dy) context.ellipse(dx, height - dy, dx, dy, 0, Math.PI / 2, Math.PI)
  else context.lineTo(0, height)
  context.lineTo(0, ay)
  if (!exact) context.quadraticCurveTo(0, 0, ax, 0)
  else if (ax && ay) context.ellipse(ax, ay, ax, ay, 0, Math.PI, Math.PI * 1.5)
  else context.lineTo(0, 0)
  context.closePath()
}

export function boxRadii(style: CSSStyleDeclaration, width: number, height: number): Radius[] {
  return [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ].map((value) => {
    const [x = '0', y = x] = value.split(/\s+/)
    return [length(x, width), length(y, height)]
  })
}

interface GradientStop {
  color: string
  offset?: number
}
type GradientUnit = 'length' | 'angle'

let colorMixCanvas: HTMLCanvasElement | null = null
let colorMixContext: CanvasRenderingContext2D | null = null

function colorChannels(value: string): [number, number, number, number] | null {
  if (!CSS.supports('color', value)) return null
  try {
    if (!colorMixContext) {
      colorMixCanvas = document.createElement('canvas')
      colorMixCanvas.width = colorMixCanvas.height = 1
      colorMixContext = colorMixCanvas.getContext('2d', { willReadFrequently: true })
    }
    if (!colorMixContext) return null
    colorMixContext.clearRect(0, 0, 1, 1)
    colorMixContext.fillStyle = '#000'
    colorMixContext.fillStyle = value
    colorMixContext.fillRect(0, 0, 1, 1)
    const data = colorMixContext.getImageData(0, 0, 1, 1).data
    return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, (data[3] ?? 0) / 255]
  } catch {
    return null
  }
}

function mixGradientColor(left: string, right: string, amount: number): string | null {
  const a = colorChannels(left)
  const b = colorChannels(right)
  if (!a || !b) return null
  const mix = (x: number, y: number) => Math.round(x + (y - x) * amount)
  return `rgba(${mix(a[0], b[0])}, ${mix(a[1], b[1])}, ${mix(a[2], b[2])}, ${(
    a[3] +
    (b[3] - a[3]) * amount
  ).toFixed(4)})`
}

function gradientPosition(value: string, extent: number, unit: GradientUnit): number | null {
  const numeric = Number.parseFloat(value)
  if (!Number.isFinite(numeric)) return null
  if (unit === 'angle') {
    if (value.endsWith('%')) return numeric / 100
    if (value.endsWith('turn')) return numeric
    if (value.endsWith('rad')) return numeric / (Math.PI * 2)
    if (value.endsWith('grad')) return numeric / 400
    if (value.endsWith('deg')) return numeric / 360
    return null
  }
  if (value.endsWith('%')) return numeric / 100
  if (value.endsWith('px')) return numeric / extent
  return null
}

type CalcValue =
  | { kind: 'number'; value: number }
  | { kind: 'length'; px: number; pct: number }
  | { kind: 'angle'; turns: number }

const calcNumber = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i

/**
 * Evaluate a bounded calc() gradient stop. Lengths stay as a px/percentage
 * pair so mixed expressions such as calc(50% + 10px) resolve against the
 * gradient extent, and unit mismatches reject instead of guessing.
 */
function parseCalcPosition(value: string, extent: number, unit: GradientUnit): number | null {
  const input = value.trim()
  if (input.length > 160 || !/^calc\(/i.test(input) || !input.endsWith(')')) return null
  const inner = input.slice(5, -1)
  type Token = { type: 'number'; value: number; unit: string } | { type: string }
  const tokens: Token[] = []
  let index = 0
  while (index < inner.length) {
    const character = inner[index] ?? ''
    if (/\s/.test(character)) {
      index += 1
      continue
    }
    if ('()+*/-'.includes(character)) {
      tokens.push({ type: character })
      index += 1
      continue
    }
    const number = calcNumber.exec(inner.slice(index))
    if (!number?.[0]) return null
    index += number[0].length
    let tokenUnit = ''
    if (inner[index] === '%') {
      tokenUnit = '%'
      index += 1
    } else {
      const unitMatch = /^[a-z]+/i.exec(inner.slice(index))
      if (unitMatch?.[0]) {
        tokenUnit = unitMatch[0].toLowerCase()
        index += unitMatch[0].length
      }
    }
    if (!['', '%', 'px', 'deg', 'rad', 'grad', 'turn'].includes(tokenUnit)) return null
    tokens.push({ type: 'number', value: Number(number[0]), unit: tokenUnit })
    if (tokens.length > 48) return null
  }
  if (!tokens.length) return null
  let cursor = 0
  const peek = () => tokens[cursor]
  const negated = (value: CalcValue): CalcValue => {
    if (value.kind === 'number') return { kind: 'number', value: -value.value }
    if (value.kind === 'length') return { kind: 'length', px: -value.px, pct: -value.pct }
    return { kind: 'angle', turns: -value.turns }
  }
  const scaled = (value: CalcValue, factor: number): CalcValue | null => {
    if (!Number.isFinite(factor)) return null
    if (value.kind === 'length')
      return { kind: 'length', px: value.px * factor, pct: value.pct * factor }
    if (value.kind === 'angle') return { kind: 'angle', turns: value.turns * factor }
    return { kind: 'number', value: value.value * factor }
  }
  const combine = (left: CalcValue, operator: string, right: CalcValue): CalcValue | null => {
    if (operator === '*' || operator === '/') {
      if (operator === '/' && right.kind === 'number' && right.value === 0) return null
      if (left.kind === 'number' && right.kind === 'number')
        return {
          kind: 'number',
          value: operator === '*' ? left.value * right.value : left.value / right.value,
        }
      if (operator === '/') return right.kind === 'number' ? scaled(left, 1 / right.value) : null
      if (left.kind === 'number') return scaled(right, left.value)
      if (right.kind === 'number') return scaled(left, right.value)
      return null
    }
    let a: CalcValue = left
    let b: CalcValue = right
    if (a.kind === 'number' && a.value === 0 && b.kind !== 'number')
      a = b.kind === 'length' ? { kind: 'length', px: 0, pct: 0 } : { kind: 'angle', turns: 0 }
    if (b.kind === 'number' && b.value === 0 && a.kind !== 'number')
      b = a.kind === 'length' ? { kind: 'length', px: 0, pct: 0 } : { kind: 'angle', turns: 0 }
    if (a.kind !== b.kind) return null
    const sign = operator === '+' ? 1 : -1
    if (a.kind === 'number' && b.kind === 'number')
      return { kind: 'number', value: a.value + sign * b.value }
    if (a.kind === 'length' && b.kind === 'length')
      return { kind: 'length', px: a.px + sign * b.px, pct: a.pct + sign * b.pct }
    if (a.kind === 'angle' && b.kind === 'angle')
      return { kind: 'angle', turns: a.turns + sign * b.turns }
    return null
  }
  const parseFactor = (depth: number): CalcValue | null => {
    if (depth > 16) return null
    const token = peek()
    if (!token) return null
    if (token.type === '-') {
      cursor += 1
      const operand = parseFactor(depth + 1)
      return operand ? negated(operand) : null
    }
    if (token.type === '+') {
      cursor += 1
      return parseFactor(depth + 1)
    }
    if (token.type === '(') {
      cursor += 1
      const value = parseExpression(depth + 1)
      if (!value || peek()?.type !== ')') return null
      cursor += 1
      return value
    }
    if (token.type !== 'number') return null
    cursor += 1
    const numberToken = token as Extract<Token, { type: 'number' }>
    const amount = numberToken.value
    if (!Number.isFinite(amount)) return null
    if (numberToken.unit === '') return { kind: 'number', value: amount }
    if (numberToken.unit === '%') {
      return unit === 'angle'
        ? { kind: 'angle', turns: amount / 100 }
        : { kind: 'length', px: 0, pct: amount }
    }
    if (numberToken.unit === 'px')
      return unit === 'length' ? { kind: 'length', px: amount, pct: 0 } : null
    if (unit !== 'angle') return null
    const turns =
      numberToken.unit === 'deg'
        ? amount / 360
        : numberToken.unit === 'rad'
          ? amount / (Math.PI * 2)
          : numberToken.unit === 'grad'
            ? amount / 400
            : amount
    return { kind: 'angle', turns }
  }
  const parseTerm = (depth: number): CalcValue | null => {
    let left = parseFactor(depth)
    if (!left) return null
    while (peek()?.type === '*' || peek()?.type === '/') {
      const operator = peek()?.type ?? '*'
      cursor += 1
      const right = parseFactor(depth)
      if (!right) return null
      const combined = combine(left, operator, right)
      if (!combined) return null
      left = combined
    }
    return left
  }
  const parseExpression = (depth: number): CalcValue | null => {
    let left = parseTerm(depth)
    if (!left) return null
    while (peek()?.type === '+' || peek()?.type === '-') {
      const operator = peek()?.type ?? '+'
      cursor += 1
      const right = parseTerm(depth)
      if (!right) return null
      const combined = combine(left, operator, right)
      if (!combined) return null
      left = combined
    }
    return left
  }
  const parsed = parseExpression(0)
  if (!parsed || cursor !== tokens.length) return null
  if (parsed.kind === 'number') return parsed.value === 0 ? 0 : null
  if (parsed.kind === 'length') {
    if (unit !== 'length' || !Number.isFinite(parsed.px + parsed.pct) || extent <= 0) return null
    return parsed.px / extent + parsed.pct / 100
  }
  if (unit !== 'angle' || !Number.isFinite(parsed.turns)) return null
  return parsed.turns
}

function stopPositions(part: string): { color: string; positions: string[] } | null {
  let rest = part.trim()
  const positions: string[] = []
  while (positions.length < 2 && rest) {
    let extracted = false
    if (rest.endsWith(')')) {
      let depth = 0
      for (let index = rest.length - 1; index >= 0; index -= 1) {
        const character = rest[index]
        if (character === ')') depth += 1
        else if (character === '(') {
          depth -= 1
          if (depth === 0) {
            const before = rest.slice(0, index)
            if (/(?:^|\s)calc$/i.test(before)) {
              positions.push(rest.slice(before.length - 4))
              rest = before.slice(0, before.length - 4).trim()
              extracted = true
            }
            break
          }
        }
      }
    }
    if (extracted) continue
    const simple = /^(.*?)\s+(-?(?:\d+(?:\.\d*)?|\.\d+)(?:%|px|deg|rad|grad|turn))$/.exec(rest)
    if (!simple?.[1] || !simple[2]) break
    positions.push(simple[2])
    rest = simple[1].trim()
  }
  if (!rest) return null
  positions.reverse()
  return { color: rest, positions }
}

function stops(
  parts: string[],
  extent: number,
  unit: GradientUnit = 'length'
): GradientStop[] | null {
  const result: GradientStop[] = []
  for (const part of parts) {
    const parsedPart = stopPositions(part)
    if (!parsedPart) return null
    const { color, positions } = parsedPart
    if (!CSS.supports('color', color)) return null
    const position = (value: string) => {
      const resolved = /^calc\(/i.test(value.trim())
        ? parseCalcPosition(value, extent, unit)
        : gradientPosition(value, extent, unit)
      return resolved !== null && Number.isFinite(resolved) ? resolved : NaN
    }
    if (!positions.length) result.push({ color })
    for (const value of positions) {
      const offset = position(value)
      if (!Number.isFinite(offset)) return null
      result.push({ color, offset })
    }
  }
  if (result.length < 2) return null
  const first = result[0],
    last = result[result.length - 1]
  if (!first || !last) return null
  first.offset ??= 0
  last.offset ??= 1
  let previous = 0
  for (let i = 1; i < result.length; i += 1) {
    const current = result[i]
    if (!current || current.offset === undefined) continue
    const start = result[previous]?.offset ?? 0
    current.offset = Math.max(start, current.offset)
    for (let j = previous + 1; j < i; j += 1) {
      const pending = result[j]
      if (pending)
        pending.offset = start + ((current.offset - start) * (j - previous)) / (i - previous)
    }
    previous = i
  }
  return result
}

function repeatingStops(parsed: GradientStop[]): GradientStop[] | null {
  const first = parsed[0]
  const last = parsed[parsed.length - 1]
  if (!first || !last) return null
  const firstOffset = first.offset ?? 0
  const lastOffset = last.offset ?? 1
  const period = lastOffset - firstOffset
  if (!Number.isFinite(period) || period <= 0.000001) return null
  if (parsed.some((stop) => !Number.isFinite(stop.offset))) return null
  const minCycle = Math.floor((0 - firstOffset) / period) - 1
  const maxCycle = Math.ceil((1 - firstOffset) / period) + 1
  if (
    !Number.isSafeInteger(minCycle) ||
    !Number.isSafeInteger(maxCycle) ||
    maxCycle - minCycle > 64 ||
    (maxCycle - minCycle + 1) * parsed.length > 2048
  )
    return null
  const expanded: Required<GradientStop>[] = []
  for (let cycle = minCycle; cycle <= maxCycle; cycle += 1) {
    for (const stop of parsed) {
      expanded.push({ color: stop.color, offset: (stop.offset ?? 0) + cycle * period })
    }
  }
  expanded.sort((a, b) => a.offset - b.offset)
  const colorAt = (offset: number): string | null => {
    let previous = expanded[0]
    for (const stop of expanded) {
      if (Math.abs(stop.offset - offset) < 0.000001) return stop.color
      if (stop.offset > offset) {
        if (!previous) return null
        const span = stop.offset - previous.offset
        if (span <= 0) return previous.color
        return mixGradientColor(previous.color, stop.color, (offset - previous.offset) / span)
      }
      previous = stop
    }
    return previous?.color ?? null
  }
  const output: GradientStop[] = []
  if (!expanded.some((stop) => Math.abs(stop.offset) < 0.000001)) {
    const color = colorAt(0)
    if (!color) return null
    output.push({ color, offset: 0 })
  }
  for (const stop of expanded) {
    if (stop.offset < -0.000001 || stop.offset > 1.000001) continue
    output.push({ color: stop.color, offset: Math.max(0, Math.min(1, stop.offset)) })
  }
  if (!expanded.some((stop) => Math.abs(stop.offset - 1) < 0.000001)) {
    const color = colorAt(1)
    if (!color) return null
    output.push({ color, offset: 1 })
  }
  output.sort((a, b) => (a.offset ?? 0) - (b.offset ?? 0))
  return output.length >= 2 ? output : null
}

function parseGradientAngle(token: string | undefined): number | null {
  if (!token) return null
  const match = /^(-?(?:\d+\.?\d*|\.\d+))(deg|rad|turn|grad)$/i.exec(token)
  if (!match?.[1]) return null
  const value = Number.parseFloat(match[1])
  if (!Number.isFinite(value)) return null
  const unit = (match[2] ?? 'deg').toLowerCase()
  if (unit === 'turn') return value * Math.PI * 2
  if (unit === 'grad') return (value * Math.PI) / 200
  if (unit === 'rad') return value
  return (value * Math.PI) / 180
}

function conicGeometry(
  prelude: string,
  width: number,
  height: number
): { angle: number; cx: number; cy: number } | null {
  const tokens = prelude.trim() ? prelude.trim().split(/\s+/) : []
  let index = 0
  let angle = 0
  if (tokens[index] === 'from') {
    const parsed = parseGradientAngle(tokens[index + 1])
    if (parsed === null) return null
    angle = parsed
    index += 2
  }
  let cx = width / 2
  let cy = height / 2
  if (tokens[index] === 'at') {
    index += 1
    const positionTokens = tokens.slice(index)
    if (!positionTokens.length || positionTokens.length > 2) return null
    const valid = (token: string) =>
      /^(?:left|right|top|bottom|center|[+-]?(?:\d+\.?\d*|\.\d+)(?:px|%)|[+-]?0(?:\.0+)?)$/i.test(
        token
      )
    if (positionTokens.some((token) => !valid(token))) return null
    let [x = 'center', y = 'center'] = positionTokens
    if (positionTokens.length === 1 && (x === 'top' || x === 'bottom')) [x, y] = ['center', x]
    else if (x === 'top' || x === 'bottom' || y === 'left' || y === 'right') [x, y] = [y, x]
    if (x === 'top' || x === 'bottom' || y === 'left' || y === 'right') return null
    cx = positionValue(x, width)
    cy = positionValue(y, height)
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null
    index = tokens.length
  }
  if (index !== tokens.length) return null
  return { angle, cx, cy }
}

type RadialGeometry = { cx: number; cy: number; rx: number; ry: number }

/** Parse only the computed radial-gradient syntax that can be drawn faithfully. */
function radialGeometry(prelude: string, width: number, height: number): RadialGeometry | null {
  const at = /(?:^|\s+)at\s+/.exec(prelude)
  const shapeText = (at ? prelude.slice(0, at.index) : prelude).trim()
  const positionText = at ? prelude.slice(at.index + at[0].length).trim() : ''
  if (at && !positionText) return null

  let cx = width / 2
  let cy = height / 2
  if (positionText) {
    const tokens = positionText.split(/\s+/)
    const positionToken =
      /^(?:left|right|top|bottom|center|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:px|%)|[+-]?0(?:\.0+)?)$/i
    if (tokens.length > 2 || tokens.some((token) => !positionToken.test(token))) return null
    let [x = 'center', y = 'center'] = tokens
    if (tokens.length === 1 && (x === 'top' || x === 'bottom')) [x, y] = ['center', x]
    else if (x === 'top' || x === 'bottom' || y === 'left' || y === 'right') [x, y] = [y, x]
    if (x === 'top' || x === 'bottom' || y === 'left' || y === 'right') return null
    cx = positionValue(x, width)
    cy = positionValue(y, height)
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null
  }

  let shape: 'circle' | 'ellipse' | undefined
  let size: 'closest-side' | 'farthest-side' | 'closest-corner' | 'farthest-corner' | undefined
  const lengths: string[] = []
  const lengthToken = /^(?:\d+(?:\.\d*)?|\.\d+)(?:px|%)$|^0(?:\.0+)?$/i
  for (const token of shapeText ? shapeText.split(/\s+/) : []) {
    if (token === 'circle' || token === 'ellipse') {
      if (shape) return null
      shape = token
    } else if (
      token === 'closest-side' ||
      token === 'farthest-side' ||
      token === 'closest-corner' ||
      token === 'farthest-corner'
    ) {
      if (size) return null
      size = token
    } else if (lengthToken.test(token)) lengths.push(token)
    else return null
  }
  if (lengths.length > 2 || (size && lengths.length)) return null
  shape ??= lengths.length === 1 ? 'circle' : 'ellipse'
  if (
    (shape === 'circle' && (lengths.length > 1 || lengths[0]?.endsWith('%'))) ||
    (shape === 'ellipse' && lengths.length === 1)
  )
    return null

  let rx: number
  let ry: number
  if (lengths.length) {
    rx = length(lengths[0] ?? '0', width)
    ry = shape === 'circle' ? rx : length(lengths[1] ?? '0', height)
  } else {
    const closest = size?.startsWith('closest') ?? false
    const side = size?.endsWith('side') ?? false
    const horizontal = [Math.abs(cx), Math.abs(width - cx)]
    const vertical = [Math.abs(cy), Math.abs(height - cy)]
    const dx = closest ? Math.min(...horizontal) : Math.max(...horizontal)
    const dy = closest ? Math.min(...vertical) : Math.max(...vertical)
    if (shape === 'circle')
      rx = ry = side ? (closest ? Math.min(dx, dy) : Math.max(dx, dy)) : Math.hypot(dx, dy)
    else {
      rx = dx * (side ? 1 : Math.SQRT2)
      ry = dy * (side ? 1 : Math.SQRT2)
    }
  }
  if (![cx, cy, rx, ry].every(Number.isFinite) || rx <= 0 || ry <= 0) return null
  return { cx, cy, rx, ry }
}

const gradientColorSpaces = new Set([
  'srgb',
  'srgb-linear',
  'hsl',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'xyz',
  'xyz-d50',
  'xyz-d65',
])

/** Canvas gradients only interpolate in its default space, so named methods fail closed. */
function hasGradientInterpolationMethod(prelude: string): boolean {
  const tokens = splitCss(prelude, ' ')
    .flatMap((token) => token.split(/\s+/))
    .filter(Boolean)
  for (let index = 0; index + 1 < tokens.length; index += 1) {
    if (
      tokens[index]?.toLowerCase() === 'in' &&
      gradientColorSpaces.has(tokens[index + 1]?.toLowerCase() ?? '')
    )
      return true
  }
  return false
}

export function paintGradient(
  context: CanvasRenderingContext2D,
  value: string,
  width: number,
  height: number
): boolean {
  if (![width, height].every(Number.isFinite) || width <= 0 || height <= 0) return false
  const match = /^(repeating-)?(linear|radial|conic)-gradient\((.*)\)$/.exec(value)
  if (!match?.[2] || !match[3]) return false
  const repeating = Boolean(match[1])
  const kind = match[2]
  const parts = splitCss(match[3])
  if (hasGradientInterpolationMethod(parts[0] ?? '')) return false
  let extent = 1
  let gradient: CanvasGradient
  let radial: RadialGeometry | undefined
  context.save()
  if (kind === 'linear') {
    let angle = Math.PI
    const first = parts[0] ?? ''
    if (/^-?[\d.]+(?:deg|rad|turn|grad)$/.test(first)) {
      angle = parseGradientAngle(first) ?? Math.PI
      parts.shift()
    } else if (first.startsWith('to ')) {
      const x = first.includes('right') ? 1 : first.includes('left') ? -1 : 0
      const y = first.includes('bottom') ? 1 : first.includes('top') ? -1 : 0
      if (!x && !y) {
        context.restore()
        return false
      }
      angle = Math.atan2(x * (y ? height : 1), -y * (x ? width : 1))
      parts.shift()
    }
    const x = Math.sin(angle),
      y = -Math.cos(angle)
    extent = Math.abs(width * x) + Math.abs(height * y)
    gradient = context.createLinearGradient(
      width / 2 - (x * extent) / 2,
      height / 2 - (y * extent) / 2,
      width / 2 + (x * extent) / 2,
      height / 2 + (y * extent) / 2
    )
  } else if (kind === 'radial') {
    const first = parts[0] ?? ''
    let prelude = ''
    if (!CSS.supports('color', first.replace(/\s+-?[\d.]+(?:%|px).*$/, ''))) {
      parts.shift()
      prelude = first
    }
    const geometry = radialGeometry(prelude, width, height)
    if (!geometry) {
      context.restore()
      return false
    }
    radial = geometry
    extent = radial.rx
    context.translate(radial.cx, radial.cy)
    context.scale(radial.rx, radial.ry)
    gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1)
  } else {
    const first = parts[0] ?? ''
    let prelude = ''
    if (
      /^(?:from|at)\b/i.test(first.trim()) ||
      !CSS.supports('color', first.replace(/\s+-?[\d.]+(?:%|deg|rad|grad|turn).*$/, ''))
    ) {
      parts.shift()
      prelude = first
    }
    const geometry = conicGeometry(prelude, width, height)
    const createConic = (
      context as CanvasRenderingContext2D & {
        createConicGradient?: (angle: number, x: number, y: number) => CanvasGradient
      }
    ).createConicGradient
    if (!geometry || typeof createConic !== 'function') {
      context.restore()
      return false
    }
    gradient = createConic.call(context, geometry.angle - Math.PI / 2, geometry.cx, geometry.cy)
  }
  const parsed = stops(parts, Math.max(extent, 1), kind === 'conic' ? 'angle' : 'length')
  const resolved = parsed ? (repeating ? repeatingStops(parsed) : parsed) : null
  if (!resolved) {
    context.restore()
    return false
  }
  try {
    for (const stop of resolved)
      gradient.addColorStop(Math.max(0, Math.min(1, stop.offset ?? 0)), stop.color)
    if (radial) {
      // The gradient is evaluated in the active coordinate space. Paint the
      // original box through the inverse transform before restoring the CTM.
      context.fillStyle = gradient
      context.fillRect(
        -radial.cx / radial.rx,
        -radial.cy / radial.ry,
        width / radial.rx,
        height / radial.ry
      )
      context.restore()
    } else {
      context.restore()
      context.fillStyle = gradient
      context.fillRect(0, 0, width, height)
    }
    return true
  } catch {
    context.restore()
    return false
  }
}

export function backgroundBlendOperation(value: string): GlobalCompositeOperation | null {
  const mode = value.trim().toLowerCase()
  if (!mode || mode === 'normal') return 'source-over'
  const operations: Record<string, GlobalCompositeOperation> = {
    normal: 'source-over',
    multiply: 'multiply',
    screen: 'screen',
    overlay: 'overlay',
    darken: 'darken',
    lighten: 'lighten',
    'color-dodge': 'color-dodge',
    'color-burn': 'color-burn',
    'hard-light': 'hard-light',
    'soft-light': 'soft-light',
    difference: 'difference',
    exclusion: 'exclusion',
    hue: 'hue',
    saturation: 'saturation',
    color: 'color',
    luminosity: 'luminosity',
  }
  return operations[mode] ?? null
}

function backgroundLayerValue(style: CSSStyleDeclaration, index: number, property: string): string {
  const raw =
    style.getPropertyValue(property.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)) ||
    ((style as unknown as Record<string, string | undefined>)[property] ?? '')
  const values = splitCss(raw)
  return values.length ? (values[index % values.length] ?? '') : ''
}

type BackgroundRepeatMode = 'repeat' | 'no-repeat' | 'space' | 'round'

function backgroundRepeatModes(
  value: string
): { x: BackgroundRepeatMode; y: BackgroundRepeatMode } | null {
  const tokens = value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const modes: BackgroundRepeatMode[] = ['repeat', 'no-repeat', 'space', 'round']
  if (tokens.length === 1) {
    const token = tokens[0] ?? ''
    if (token === 'repeat-x') return { x: 'repeat', y: 'no-repeat' }
    if (token === 'repeat-y') return { x: 'no-repeat', y: 'repeat' }
    return modes.includes(token as BackgroundRepeatMode)
      ? { x: token as BackgroundRepeatMode, y: token as BackgroundRepeatMode }
      : null
  }
  if (tokens.length === 2) {
    const [x, y] = tokens
    if (!modes.includes(x as BackgroundRepeatMode) || !modes.includes(y as BackgroundRepeatMode))
      return null
    return { x: x as BackgroundRepeatMode, y: y as BackgroundRepeatMode }
  }
  return null
}

const MAX_TILE_COUNT = 10000

function backgroundTileLayout(
  mode: BackgroundRepeatMode,
  extent: number,
  tile: number,
  position: number
): { tileSize: number; offsets: number[] } | null {
  if (![extent, tile, position].every(Number.isFinite) || extent <= 0 || tile <= 0) return null
  if (mode === 'no-repeat') return { tileSize: tile, offsets: [position] }
  if (mode === 'repeat') {
    const start = position - Math.ceil(position / tile) * tile
    const count = Math.ceil((extent - start) / tile)
    if (count <= 0 || count > MAX_TILE_COUNT) return null
    return {
      tileSize: tile,
      offsets: Array.from({ length: count }, (_, index) => start + index * tile),
    }
  }
  if (mode === 'space') {
    const count = Math.floor(extent / tile)
    if (count <= 1) return { tileSize: tile, offsets: [position] }
    if (count > MAX_TILE_COUNT) return null
    const gap = (extent - count * tile) / (count - 1)
    return {
      tileSize: tile,
      offsets: Array.from({ length: count }, (_, index) => index * (tile + gap)),
    }
  }
  const count = Math.max(1, Math.round(extent / tile))
  if (count > MAX_TILE_COUNT) return null
  const tileSize = extent / count
  return { tileSize, offsets: Array.from({ length: count }, (_, index) => index * tileSize) }
}

function positionOffsetValue(token: string, extent: number): number | null {
  if (/^calc\(/i.test(token)) {
    if (extent <= 0) return null
    const resolved = parseCalcPosition(token, extent, 'length')
    return resolved === null ? null : resolved * extent
  }
  const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(px|%)?$/.exec(token)
  if (!match?.[1]) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount)) return null
  if (match[2] === '%') return (amount / 100) * extent
  if (match[2] === 'px') return amount
  return amount === 0 ? 0 : null
}

/**
 * Resolve a 1-4 value background position against an area and tile size.
 * Percentages resolve against area-minus-tile in every form, matching
 * computed-style serialization such as calc(100% - 10px).
 */
export function parseBackgroundPosition(
  value: string,
  areaWidth: number,
  areaHeight: number,
  tileWidth: number,
  tileHeight: number
): { x: number; y: number } | null {
  if (
    ![areaWidth, areaHeight, tileWidth, tileHeight].every(Number.isFinite) ||
    areaWidth < 0 ||
    areaHeight < 0 ||
    tileWidth < 0 ||
    tileHeight < 0
  )
    return null
  const tokens = splitCss(value.trim().toLowerCase(), ' ').filter(Boolean)
  if (!tokens.length || tokens.length > 4) return null
  if (tokens.length <= 2) {
    let xToken = tokens[0] ?? '0%'
    let yToken = tokens[1] ?? '0%'
    if (tokens.length === 1) {
      if (xToken === 'left' || xToken === 'right') yToken = '50%'
      else if (xToken === 'top' || xToken === 'bottom') [xToken, yToken] = ['50%', xToken]
      else yToken = '50%'
    } else if (xToken === 'top' || xToken === 'bottom' || yToken === 'left' || yToken === 'right') {
      const swap = xToken
      xToken = yToken
      yToken = swap
    }
    const axisValue = (token: string, freeExtent: number): number => {
      if (/^calc\(/i.test(token)) {
        if (freeExtent <= 0) return Number.NaN
        const resolved = parseCalcPosition(token, freeExtent, 'length')
        return resolved === null ? Number.NaN : resolved * freeExtent
      }
      return positionValue(token, freeExtent)
    }
    const x = axisValue(xToken, areaWidth - tileWidth)
    const y = axisValue(yToken, areaHeight - tileHeight)
    return [x, y].every(Number.isFinite) ? { x, y } : null
  }
  let x: { edge: string; offset: number } | null = null
  let y: { edge: string; offset: number } | null = null
  let centers = 0
  for (let index = 0; index < tokens.length;) {
    const token = tokens[index] ?? ''
    if (token === 'center') {
      centers += 1
      index += 1
      continue
    }
    const horizontal = token === 'left' || token === 'right'
    const vertical = token === 'top' || token === 'bottom'
    if (!horizontal && !vertical) return null
    if ((horizontal && x) || (vertical && y)) return null
    let offset = 0
    const next = tokens[index + 1] ?? ''
    const freeExtent = horizontal ? areaWidth - tileWidth : areaHeight - tileHeight
    if (next && positionOffsetValue(next, freeExtent) !== null) {
      offset = positionOffsetValue(next, freeExtent) ?? 0
      index += 1
    }
    if (horizontal) x = { edge: token, offset }
    else y = { edge: token, offset }
    index += 1
  }
  for (let count = 0; count < centers; count += 1) {
    if (!x) x = { edge: 'center', offset: 0 }
    else if (!y) y = { edge: 'center', offset: 0 }
    else return null
  }
  if (!x || !y) return null
  return {
    x:
      x.edge === 'center'
        ? (areaWidth - tileWidth) / 2
        : x.edge === 'left'
          ? x.offset
          : areaWidth - tileWidth - x.offset,
    y:
      y.edge === 'center'
        ? (areaHeight - tileHeight) / 2
        : y.edge === 'top'
          ? y.offset
          : areaHeight - tileHeight - y.offset,
  }
}

function paintGradientLayer(
  context: CanvasRenderingContext2D,
  layer: string,
  style: CSSStyleDeclaration,
  index: number,
  width: number,
  height: number,
  issues: Set<string>
): boolean {
  const size = backgroundLayerValue(style, index, 'backgroundSize') || 'auto'
  const position = backgroundLayerValue(style, index, 'backgroundPosition') || '0% 0%'
  const repeat = backgroundLayerValue(style, index, 'backgroundRepeat') || 'repeat'
  const repeatModes = backgroundRepeatModes(repeat)
  if (!repeatModes) {
    issues.add('Unsupported background repeat requires native HTML rendering')
    return false
  }
  let tileWidth = width
  let tileHeight = height
  const compactSize = size.trim().toLowerCase()
  if (
    compactSize === 'cover' ||
    compactSize === 'contain' ||
    compactSize === 'auto' ||
    compactSize === 'auto auto'
  ) {
    tileWidth = width
    tileHeight = height
  } else {
    const parts = compactSize.split(/\s+/)
    if (parts.length !== 2) return false
    const [x, y] = parts
    if (!x || !y || x === 'auto' || y === 'auto') return false
    tileWidth = length(x, width)
    tileHeight = length(y, height)
  }
  if (![tileWidth, tileHeight].every((value) => Number.isFinite(value) && value > 0)) return false
  const origin = parseBackgroundPosition(position, width, height, tileWidth, tileHeight)
  if (!origin) {
    issues.add('Four-value background-position requires native HTML rendering')
    return false
  }
  const layoutX = backgroundTileLayout(repeatModes.x, width, tileWidth, origin.x)
  const layoutY = backgroundTileLayout(repeatModes.y, height, tileHeight, origin.y)
  if (!layoutX || !layoutY) {
    issues.add('Background tiling exceeds the scene raster budget')
    return false
  }
  if (layoutX.offsets.length * layoutY.offsets.length > MAX_TILE_COUNT) {
    issues.add('Background tiling exceeds the scene raster budget')
    return false
  }
  for (const offsetY of layoutY.offsets) {
    for (const offsetX of layoutX.offsets) {
      context.save()
      context.beginPath()
      context.rect(offsetX, offsetY, layoutX.tileSize, layoutY.tileSize)
      context.clip()
      context.translate(offsetX, offsetY)
      const painted = paintGradient(context, layer, layoutX.tileSize, layoutY.tileSize)
      context.restore()
      if (!painted) return false
    }
  }
  return true
}

export function positionValue(value: string, extent: number): number {
  if (value === 'left' || value === 'top') return 0
  if (value === 'right' || value === 'bottom') return extent
  if (value === 'center') return extent / 2
  return length(value, extent)
}

export function backgroundUrl(value: string): string | null {
  const match = value.match(/^url\((['"]?)(.*?)\1\)$/)
  return match?.[2] ?? null
}

type BorderPoint = readonly [number, number]

interface BorderPaintSide {
  index: number
  size: number
  color: string
  kind: string
}

function clipPolygon(context: CanvasRenderingContext2D, points: readonly BorderPoint[]) {
  context.beginPath()
  const [first, ...rest] = points
  if (!first) return
  context.moveTo(first[0], first[1])
  for (const [x, y] of rest) context.lineTo(x, y)
  context.closePath()
  context.clip()
}

function farBorderPoint(
  outer: BorderPoint,
  inner: BorderPoint,
  beyondOuter: boolean,
  extent: number
): BorderPoint {
  const dx = inner[0] - outer[0]
  const dy = inner[1] - outer[1]
  const dominant = Math.max(Math.abs(dx), Math.abs(dy))
  if (!dominant) return outer
  const distance = (extent + Math.abs(outer[0]) + Math.abs(outer[1]) + 10) / dominant + 1
  return beyondOuter
    ? [outer[0] - dx * distance, outer[1] - dy * distance]
    : [inner[0] + dx * distance, inner[1] + dy * distance]
}

// Territory is the wedge between the two corner miter lines for a side, extended
// beyond the box so rounded corner squares split on the same miter diagonals.
function borderTerritoryPoints(
  index: number,
  width: number,
  height: number,
  widths: readonly number[]
): BorderPoint[] {
  const [top = 0, right = 0, bottom = 0, left = 0] = widths
  const extent = width + height
  const outerTl: BorderPoint = [0, 0]
  const outerTr: BorderPoint = [width, 0]
  const outerBr: BorderPoint = [width, height]
  const outerBl: BorderPoint = [0, height]
  const innerTl: BorderPoint = [left, top]
  const innerTr: BorderPoint = [width - right, top]
  const innerBr: BorderPoint = [width - right, height - bottom]
  const innerBl: BorderPoint = [left, height - bottom]
  if (index === 0)
    return [
      farBorderPoint(outerTl, innerTl, true, extent),
      farBorderPoint(outerTr, innerTr, true, extent),
      farBorderPoint(outerTr, innerTr, false, extent),
      farBorderPoint(outerTl, innerTl, false, extent),
    ]
  if (index === 1)
    return [
      farBorderPoint(outerTr, innerTr, true, extent),
      farBorderPoint(outerTr, innerTr, false, extent),
      farBorderPoint(outerBr, innerBr, false, extent),
      farBorderPoint(outerBr, innerBr, true, extent),
    ]
  if (index === 2)
    return [
      farBorderPoint(outerBl, innerBl, true, extent),
      farBorderPoint(outerBr, innerBr, true, extent),
      farBorderPoint(outerBr, innerBr, false, extent),
      farBorderPoint(outerBl, innerBl, false, extent),
    ]
  return [
    farBorderPoint(outerTl, innerTl, true, extent),
    farBorderPoint(outerTl, innerTl, false, extent),
    farBorderPoint(outerBl, innerBl, false, extent),
    farBorderPoint(outerBl, innerBl, true, extent),
  ]
}

function borderBandPoints(
  index: number,
  width: number,
  height: number,
  size: number,
  from: number,
  to: number,
  far: number
): BorderPoint[] {
  if (index === 0)
    return [
      [-far, size * from],
      [width + far, size * from],
      [width + far, size * to],
      [-far, size * to],
    ]
  if (index === 1)
    return [
      [width - size * to, -far],
      [width - size * from, -far],
      [width - size * from, height + far],
      [width - size * to, height + far],
    ]
  if (index === 2)
    return [
      [-far, height - size * to],
      [width + far, height - size * to],
      [width + far, height - size * from],
      [-far, height - size * from],
    ]
  return [
    [size * from, -far],
    [size * to, -far],
    [size * to, height + far],
    [size * from, height + far],
  ]
}

function borderSegmentPoints(
  index: number,
  width: number,
  height: number,
  start: number,
  end: number,
  far: number
): BorderPoint[] {
  if (index === 0 || index === 2)
    return [
      [start, -far],
      [end, -far],
      [end, height + far],
      [start, height + far],
    ]
  return [
    [-far, start],
    [width + far, start],
    [width + far, end],
    [-far, end],
  ]
}

function borderSegmentCycle(kind: string, size: number): { on: number; cycle: number } | null {
  if (kind === 'dashed') return { on: size * 3, cycle: size * 5 }
  if (kind === 'dotted') return { on: size, cycle: size * 2 }
  return null
}

function traceBorderFrame(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  radii: readonly Radius[],
  widths: readonly number[],
  exact: boolean
) {
  const [top = 0, right = 0, bottom = 0, left = 0] = widths
  const innerRadii = radii.map(
    ([x, y], index) =>
      [
        Math.max(0, x - (index === 0 || index === 3 ? left : right)),
        Math.max(0, y - (index < 2 ? top : bottom)),
      ] satisfies Radius
  )
  context.beginPath()
  roundedPath(context, width, height, radii, exact, true)
  context.save()
  context.translate(left, top)
  roundedPath(
    context,
    Math.max(0, width - left - right),
    Math.max(0, height - top - bottom),
    innerRadii,
    exact,
    true
  )
  context.restore()
}

function paintBorderSides(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  radii: readonly Radius[],
  exact: boolean,
  sides: readonly BorderPaintSide[],
  widths: readonly number[]
) {
  const far = width + height + 10
  for (const side of sides) {
    if (!side.size || side.kind === 'none' || side.kind === 'hidden') continue
    const bands: Array<readonly [number, number]> =
      side.kind === 'double' && side.size >= 3
        ? [
            [0, 1 / 3],
            [2 / 3, 1],
          ]
        : [[0, 1]]
    const segment = borderSegmentCycle(side.kind, side.size)
    const axis = side.index === 0 || side.index === 2 ? width : height
    const segments: Array<readonly [number, number] | null> = []
    if (segment) {
      for (let start = 0; start < axis; start += segment.cycle)
        segments.push([start, Math.min(axis, start + segment.on)])
    } else segments.push(null)
    for (const [from, to] of bands) {
      for (const range of segments) {
        context.save()
        clipPolygon(context, borderTerritoryPoints(side.index, width, height, widths))
        if (from > 0 || to < 1)
          clipPolygon(
            context,
            borderBandPoints(side.index, width, height, side.size, from, to, far)
          )
        if (range)
          clipPolygon(
            context,
            borderSegmentPoints(side.index, width, height, range[0], range[1], far)
          )
        traceBorderFrame(context, width, height, radii, widths, exact)
        context.fillStyle = side.color
        context.fill('evenodd')
        context.restore()
      }
    }
  }
}

export function paintBox(
  style: CSSStyleDeclaration,
  width: number,
  height: number,
  ratio: number,
  issues: Set<string>,
  images: ReadonlyMap<string, HTMLImageElement> = new Map(),
  part: 'all' | 'background' | 'border' = 'all'
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(width * ratio))
  canvas.height = Math.max(1, Math.ceil(height * ratio))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Box canvas unavailable')
  const radii = boxRadii(style, width, height)
  const radiusValues = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ]
  const radius = Number.parseFloat(radiusValues[0] ?? '')
  const cornerShape = style.getPropertyValue('corner-shape').trim()
  const topBorderOnly =
    style.borderTopWidth === '1px' &&
    style.borderTopStyle === 'solid' &&
    style.borderRightWidth === '0px' &&
    style.borderBottomWidth === '0px' &&
    style.borderLeftWidth === '0px' &&
    style.backgroundClip === 'border-box' &&
    style.backgroundImage === 'none' &&
    (!style.borderImageSource || style.borderImageSource === 'none') &&
    (!cornerShape || cornerShape === 'round' || cornerShape === 'superellipse(1)') &&
    radiusValues.every(
      (value) => /^\d+(?:\.\d+)?px$/.test(value) && Number.parseFloat(value) === radius
    ) &&
    Number.isFinite(radius) &&
    radius >= 1 &&
    radius * 2 <= Math.min(width, height)
  const exact = part !== 'all' || topBorderOnly
  if (exact && radii.some(([x, y]) => x > 0 && y > 0) && typeof context.ellipse !== 'function') {
    issues.add('Split rounded box layers require Canvas ellipse')
    return canvas
  }
  context.scale(ratio, ratio)
  if (topBorderOnly) context.save()
  roundedPath(context, width, height, radii, exact)
  context.clip()
  if (part !== 'border') {
    context.fillStyle = style.backgroundColor
    context.fillRect(0, 0, width, height)
    const layers = splitCss(style.backgroundImage)
    for (let index = layers.length - 1; index >= 0; index -= 1) {
      const layer = layers[index]
      if (!layer || layer === 'none') continue
      const blendMode = backgroundLayerValue(style, index, 'backgroundBlendMode') || 'normal'
      const blendOperation = backgroundBlendOperation(blendMode)
      if (!blendOperation) {
        issues.add('Background blending requires native HTML rendering')
        break
      }
      const previousBlend = context.globalCompositeOperation
      context.globalCompositeOperation = blendOperation
      const source = backgroundUrl(layer)
      if (source) {
        const image = images.get(source)
        if (image) paintBackgroundImage(context, image, style, index, width, height, issues)
      } else if (!paintGradientLayer(context, layer, style, index, width, height, issues))
        issues.add(`Unsupported background image: ${layer.slice(0, 80)}`)
      context.globalCompositeOperation = previousBlend
    }
  }
  if (topBorderOnly) context.restore()
  if (part === 'background') return canvas
  if (topBorderOnly) {
    context.beginPath()
    roundedPath(context, width, height, radii, true, true)
    context.save()
    context.translate(0, 1)
    roundedPath(
      context,
      width,
      height - 1,
      radii.map(([x, y], index) => [x, index < 2 ? y - 1 : y]),
      true,
      true
    )
    context.restore()
    context.fillStyle = style.borderTopColor
    context.fill('evenodd')
    return canvas
  }
  const borders = [
    {
      size: Number.parseFloat(style.borderTopWidth) || 0,
      color: style.borderTopColor,
      kind: style.borderTopStyle,
      rect: [0, 0, width, Number.parseFloat(style.borderTopWidth) || 0],
    },
    {
      size: Number.parseFloat(style.borderRightWidth) || 0,
      color: style.borderRightColor,
      kind: style.borderRightStyle,
      rect: [
        width - (Number.parseFloat(style.borderRightWidth) || 0),
        0,
        Number.parseFloat(style.borderRightWidth) || 0,
        height,
      ],
    },
    {
      size: Number.parseFloat(style.borderBottomWidth) || 0,
      color: style.borderBottomColor,
      kind: style.borderBottomStyle,
      rect: [
        0,
        height - (Number.parseFloat(style.borderBottomWidth) || 0),
        width,
        Number.parseFloat(style.borderBottomWidth) || 0,
      ],
    },
    {
      size: Number.parseFloat(style.borderLeftWidth) || 0,
      color: style.borderLeftColor,
      kind: style.borderLeftStyle,
      rect: [0, 0, Number.parseFloat(style.borderLeftWidth) || 0, height],
    },
  ]
  const firstBorder = borders[0]
  const supportedBorderStyles = new Set(['solid', 'dashed', 'dotted', 'double'])
  const hasRadius = radii.some(([x, y]) => x > 0 || y > 0)
  const legacyBorders = () => {
    if (
      borders.some((border) => border.size > 0) &&
      boxRadii(style, width, height).some(([x, y]) => x > 0 || y > 0)
    )
      issues.add('Unequal rounded borders require native HTML rendering')
    for (const border of borders) {
      if (!border.size || border.kind === 'none' || border.kind === 'hidden') continue
      if (border.kind !== 'solid') issues.add(`Unsupported border style: ${border.kind}`)
      const [x = 0, y = 0, w = 0, h = 0] = border.rect
      context.fillStyle = border.color
      context.fillRect(x, y, w, h)
    }
  }
  if (
    firstBorder &&
    firstBorder.size > 0 &&
    firstBorder.kind === 'solid' &&
    borders.every(
      (border) =>
        border.size === firstBorder.size &&
        border.kind === 'solid' &&
        border.color === firstBorder.color
    )
  ) {
    const inset = firstBorder.size / 2
    context.save()
    context.translate(inset, inset)
    const innerRadii = radii.map(
      ([x, y]) =>
        [Math.max(0, x - inset), Math.max(0, y - inset)] satisfies readonly [number, number]
    )
    roundedPath(
      context,
      Math.max(0, width - firstBorder.size),
      Math.max(0, height - firstBorder.size),
      innerRadii,
      exact
    )
    context.lineWidth = firstBorder.size
    context.strokeStyle = firstBorder.color
    context.stroke()
    context.restore()
    return canvas
  }
  const unsupportedCornerShape = Boolean(
    cornerShape && cornerShape !== 'round' && cornerShape !== 'superellipse(1)'
  )
  if (
    firstBorder &&
    !unsupportedCornerShape &&
    firstBorder.size > 0 &&
    supportedBorderStyles.has(firstBorder.kind) &&
    borders.every(
      (border) =>
        border.size === firstBorder.size &&
        border.kind === firstBorder.kind &&
        border.color === firstBorder.color
    )
  ) {
    const strokeRounded = (inset: number, lineWidth: number) => {
      context.save()
      context.translate(inset, inset)
      const innerRadii = radii.map(
        ([x, y]) =>
          [Math.max(0, x - inset), Math.max(0, y - inset)] satisfies readonly [number, number]
      )
      roundedPath(
        context,
        Math.max(0, width - inset * 2),
        Math.max(0, height - inset * 2),
        innerRadii,
        exact
      )
      context.lineWidth = lineWidth
      context.strokeStyle = firstBorder.color
      context.stroke()
      context.restore()
    }
    if (firstBorder.kind === 'double') {
      if (firstBorder.size < 3) strokeRounded(firstBorder.size / 2, firstBorder.size)
      else {
        strokeRounded(firstBorder.size / 6, firstBorder.size / 3)
        strokeRounded((firstBorder.size * 5) / 6, firstBorder.size / 3)
      }
      return canvas
    }
    if (
      (firstBorder.kind === 'dashed' || firstBorder.kind === 'dotted') &&
      typeof context.setLineDash === 'function'
    ) {
      context.save()
      context.translate(firstBorder.size / 2, firstBorder.size / 2)
      const innerRadii = radii.map(
        ([x, y]) =>
          [
            Math.max(0, x - firstBorder.size / 2),
            Math.max(0, y - firstBorder.size / 2),
          ] satisfies readonly [number, number]
      )
      roundedPath(
        context,
        Math.max(0, width - firstBorder.size),
        Math.max(0, height - firstBorder.size),
        innerRadii,
        exact
      )
      context.lineWidth = firstBorder.size
      context.strokeStyle = firstBorder.color
      context.lineCap = firstBorder.kind === 'dotted' ? 'round' : 'butt'
      context.setLineDash(
        firstBorder.kind === 'dotted'
          ? [0.01, firstBorder.size * 2]
          : [firstBorder.size * 3, firstBorder.size * 2]
      )
      context.stroke()
      context.restore()
      return canvas
    }
  }
  const effectiveWidths = borders.map((border) =>
    border.kind === 'none' || border.kind === 'hidden' ? 0 : border.size
  )
  const [effectiveTop = 0, effectiveRight = 0, effectiveBottom = 0, effectiveLeft = 0] =
    effectiveWidths
  const hasEffectiveBorder = effectiveWidths.some((value) => value > 0)
  const unsupportedStyle = borders.some(
    (border) =>
      border.size > 0 &&
      border.kind !== 'none' &&
      border.kind !== 'hidden' &&
      !supportedBorderStyles.has(border.kind)
  )
  const unsupportedCorner = hasRadius && hasEffectiveBorder && unsupportedCornerShape
  const degenerate =
    hasEffectiveBorder &&
    (effectiveLeft + effectiveRight >= width || effectiveTop + effectiveBottom >= height)
  let segmentCount = 0
  borders.forEach((border, index) => {
    const size = effectiveWidths[index] ?? 0
    if (!size) return
    if (border.kind === 'double' && size >= 3) {
      segmentCount += 2
      return
    }
    const segment = borderSegmentCycle(border.kind, size)
    if (segment) {
      const axis = index === 0 || index === 2 ? width : height
      segmentCount += Math.ceil(axis / segment.cycle)
    } else segmentCount += 1
  })
  // A canvas without fill cannot prove the clipped frame, so keep the legacy issue.
  const canPaintSides =
    hasEffectiveBorder &&
    !unsupportedStyle &&
    !unsupportedCorner &&
    !degenerate &&
    segmentCount <= 10000 &&
    typeof context.fill === 'function'
  if (!canPaintSides) {
    legacyBorders()
    return canvas
  }
  paintBorderSides(
    context,
    width,
    height,
    radii,
    exact,
    borders.map((border, index) => ({
      index,
      size: effectiveWidths[index] ?? 0,
      color: border.color,
      kind: border.kind,
    })),
    effectiveWidths
  )
  return canvas
}

function paintBackgroundImage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  style: CSSStyleDeclaration,
  index: number,
  width: number,
  height: number,
  issues: Set<string>
) {
  const layerValue = (value: string) => {
    const values = splitCss(value)
    return values[index % values.length] ?? ''
  }
  const size = layerValue(style.backgroundSize)
  let tileWidth = image.naturalWidth,
    tileHeight = image.naturalHeight
  if (!tileWidth || !tileHeight) return
  if (size === 'cover' || size === 'contain') {
    const scale =
      size === 'cover'
        ? Math.max(width / tileWidth, height / tileHeight)
        : Math.min(width / tileWidth, height / tileHeight)
    tileWidth *= scale
    tileHeight *= scale
  } else if (size !== 'auto' && size !== 'auto auto') {
    const [x = 'auto', y = 'auto'] = size.split(/\s+/)
    if (x !== 'auto') tileWidth = length(x, width)
    if (y !== 'auto') tileHeight = length(y, height)
    if (x === 'auto') tileWidth = (tileHeight * image.naturalWidth) / image.naturalHeight
    if (y === 'auto') tileHeight = (tileWidth * image.naturalHeight) / image.naturalWidth
  }
  if (tileWidth <= 0 || tileHeight <= 0) return
  const origin = parseBackgroundPosition(
    layerValue(style.backgroundPosition) || '0% 0%',
    width,
    height,
    tileWidth,
    tileHeight
  )
  if (!origin) {
    issues.add('Four-value background-position requires native HTML rendering')
    return
  }
  const repeatModes = backgroundRepeatModes(layerValue(style.backgroundRepeat) || 'repeat')
  if (!repeatModes) {
    issues.add('Unsupported background repeat requires native HTML rendering')
    return
  }
  const layoutX = backgroundTileLayout(repeatModes.x, width, tileWidth, origin.x)
  const layoutY = backgroundTileLayout(repeatModes.y, height, tileHeight, origin.y)
  if (!layoutX || !layoutY || layoutX.offsets.length * layoutY.offsets.length > MAX_TILE_COUNT) {
    issues.add('Background tiling exceeds the scene raster budget')
    return
  }
  for (const offsetY of layoutY.offsets) {
    for (const offsetX of layoutX.offsets)
      context.drawImage(image, offsetX, offsetY, layoutX.tileSize, layoutY.tileSize)
  }
}
