import { roundedPath, splitCss } from './paint-box'
import type { SceneRect } from './types'

export interface BasicClipShape {
  rect: SceneRect
  radius: number
  notation: 'inset' | 'circle' | 'rect'
}

export type ClipPathKind =
  'none' | 'inset' | 'circle' | 'ellipse' | 'polygon' | 'rect' | 'xywh' | 'path'
export type ClipPathRule = 'nonzero' | 'evenodd'

export interface ClipEllipse {
  cx: number
  cy: number
  rx: number
  ry: number
}

export type ClipCornerRadii = ReadonlyArray<readonly [number, number]>

export type ClipPathSegment =
  | { type: 'move'; x: number; y: number }
  | { type: 'line'; x: number; y: number }
  | { type: 'curve'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { type: 'quadratic'; x1: number; y1: number; x: number; y: number }
  | {
      type: 'arc'
      rx: number
      ry: number
      rotation: number
      largeArc: boolean
      sweep: boolean
      x: number
      y: number
    }
  | { type: 'close' }

export interface ClipPathPlan {
  kind: ClipPathKind
  rect?: SceneRect
  radius?: number
  radii?: ClipCornerRadii
  ellipse?: ClipEllipse
  points?: ReadonlyArray<readonly [number, number]>
  path?: readonly ClipPathSegment[]
  rule?: ClipPathRule
  status: 'ready' | 'unsupported'
  reason?: string
}

const none = (value: string | undefined) => !value || value === 'none' || value === 'auto'

export const CLIP_PATH_MAX_SEGMENTS = 8192
export const CLIP_PATH_MAX_LENGTH = 65536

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

function splitSlashTokens(tokens: readonly string[]): string[] {
  const result: string[] = []
  for (const token of tokens) {
    let depth = 0
    let current = ''
    for (const character of token) {
      if (character === '(') depth += 1
      if (character === ')') depth -= 1
      if (character === '/' && depth === 0) {
        if (current) result.push(current)
        result.push('/')
        current = ''
        continue
      }
      current += character
    }
    if (current) result.push(current)
  }
  return result
}

type LengthValue = { value: number; unit: 'px' | 'number' }

export function resolveClipLength(token: string, percentBase: number, minimum = 0): number | null {
  const source = token.trim()
  if (!source || source.length > 1024) return null
  type LenToken =
    | { kind: 'number'; value: number; unit: 'px' | 'percent' | 'number' }
    | { kind: 'op'; value: string }
    | { kind: 'comma' }
    | { kind: 'func'; value: string }
  const tokens: LenToken[] = []
  let index = 0
  while (index < source.length) {
    const character = source[index] ?? ''
    if (/\s/.test(character)) {
      index += 1
      continue
    }
    if (/[0-9]/.test(character) || (character === '.' && /[0-9]/.test(source[index + 1] ?? ''))) {
      const match = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(source.slice(index))
      if (!match?.[0]) return null
      const value = Number(match[0])
      if (!Number.isFinite(value)) return null
      index += match[0].length
      let unit: 'px' | 'percent' | 'number' = 'number'
      if (source.slice(index).toLowerCase().startsWith('px')) {
        unit = 'px'
        index += 2
      } else if (source[index] === '%') {
        unit = 'percent'
        index += 1
      } else if (index < source.length && /[a-z%]/i.test(source[index] ?? '')) {
        return null
      }
      tokens.push({ kind: 'number', value, unit })
      continue
    }
    if (/[a-z]/i.test(character)) {
      const match = /^[a-z][a-z-]*/i.exec(source.slice(index))
      if (!match?.[0]) return null
      const name = match[0].toLowerCase()
      index += match[0].length
      while (index < source.length && /\s/.test(source[index] ?? '')) index += 1
      if (source[index] !== '(' || !['calc', 'min', 'max', 'clamp'].includes(name)) return null
      tokens.push({ kind: 'func', value: name })
      continue
    }
    if ('()+*/,-'.includes(character)) {
      tokens.push(character === ',' ? { kind: 'comma' } : { kind: 'op', value: character })
      index += 1
      continue
    }
    return null
  }
  if (!tokens.length || tokens.length > 256) return null

  let position = 0
  const peek = () => tokens[position]
  const expectOp = (value: string): boolean => {
    const token = peek()
    if (!token || token.kind !== 'op' || token.value !== value) return false
    position += 1
    return true
  }
  const sameUnit = (a: LengthValue, b: LengthValue): LengthValue['unit'] | null => {
    if (a.unit === b.unit) return a.unit
    if (a.unit === 'number' && a.value === 0) return b.unit
    if (b.unit === 'number' && b.value === 0) return a.unit
    return null
  }

  function parseFactor(depth: number): LengthValue | null {
    if (depth > 16) return null
    const token = peek()
    if (!token) return null
    if (token.kind === 'op' && token.value === '-') {
      position += 1
      const inner = parseFactor(depth + 1)
      return inner ? { value: -inner.value, unit: inner.unit } : null
    }
    if (token.kind === 'op' && token.value === '+') {
      position += 1
      return parseFactor(depth + 1)
    }
    if (token.kind === 'number') {
      position += 1
      if (token.unit === 'percent') {
        if (!Number.isFinite(percentBase)) return null
        return { value: (token.value * percentBase) / 100, unit: 'px' }
      }
      return { value: token.value, unit: token.unit === 'px' ? 'px' : 'number' }
    }
    if (token.kind === 'op' && token.value === '(') {
      position += 1
      const inner = parseExpr(depth + 1)
      if (!inner || !expectOp(')')) return null
      return inner
    }
    if (token.kind === 'func') {
      const name = token.value
      position += 1
      if (!expectOp('(')) return null
      if (name === 'calc') {
        const inner = parseExpr(depth + 1)
        if (!inner || !expectOp(')')) return null
        return inner
      }
      const args: LengthValue[] = []
      for (;;) {
        const arg = parseExpr(depth + 1)
        if (!arg) return null
        args.push(arg)
        const next = peek()
        if (next?.kind === 'comma') {
          position += 1
          continue
        }
        break
      }
      if (!expectOp(')')) return null
      if (name === 'clamp' ? args.length !== 3 : args.length < 1) return null
      const unit: LengthValue['unit'] = args.some((arg) => arg.unit === 'px') ? 'px' : 'number'
      if (args.some((arg) => arg.unit !== unit && !(arg.unit === 'number' && arg.value === 0)))
        return null
      const values = args.map((arg) => arg.value)
      const value =
        name === 'min'
          ? Math.min(...values)
          : name === 'max'
            ? Math.max(...values)
            : Math.max(values[0] ?? 0, Math.min(values[1] ?? 0, values[2] ?? 0))
      return Number.isFinite(value) ? { value, unit } : null
    }
    return null
  }

  function parseTerm(depth: number): LengthValue | null {
    let left = parseFactor(depth)
    if (!left) return null
    for (;;) {
      const token = peek()
      if (!token || token.kind !== 'op' || (token.value !== '*' && token.value !== '/')) return left
      const operator = token.value
      position += 1
      const right = parseFactor(depth)
      if (!right) return null
      if (operator === '*') {
        if (left.unit === 'px' && right.unit === 'px') return null
        left = {
          value: left.value * right.value,
          unit: left.unit === 'px' || right.unit === 'px' ? 'px' : 'number',
        }
      } else {
        if (right.value === 0) return null
        if (right.unit === 'px') {
          if (left.unit !== 'px') return null
          left = { value: left.value / right.value, unit: 'number' }
        } else {
          left = { value: left.value / right.value, unit: left.unit }
        }
      }
      if (!Number.isFinite(left.value)) return null
    }
  }

  function parseExpr(depth: number): LengthValue | null {
    let left = parseTerm(depth)
    if (!left) return null
    for (;;) {
      const token = peek()
      if (!token || token.kind !== 'op' || (token.value !== '+' && token.value !== '-')) return left
      const operator = token.value
      position += 1
      const right = parseTerm(depth)
      if (!right) return null
      const unit = sameUnit(left, right)
      if (!unit) return null
      left = {
        value: operator === '+' ? left.value + right.value : left.value - right.value,
        unit,
      }
      if (!Number.isFinite(left.value)) return null
    }
  }

  const result = parseExpr(0)
  if (!result || position !== tokens.length) return null
  const resolved = result.unit === 'px' ? result.value : result.value === 0 ? 0 : null
  if (resolved === null || !Number.isFinite(resolved) || resolved < minimum) return null
  return resolved === 0 ? 0 : resolved
}

function pxOrPercent(token: string, extent: number, minimum = 0): number | null {
  return resolveClipLength(token, extent, minimum)
}

function positionPair(
  tokens: readonly string[],
  width: number,
  height: number
): { x: number; y: number } | null {
  if (!tokens.length || tokens.length > 2) return null
  const valid = (token: string) =>
    /^(?:left|right|top|bottom|center)$/i.test(token) ||
    resolveClipLength(token, 100, Number.NEGATIVE_INFINITY) !== null
  if (tokens.some((token) => !valid(token))) return null
  let [x = 'center', y = 'center'] = tokens
  if (tokens.length === 1 && (x === 'top' || x === 'bottom')) [x, y] = ['center', x]
  else if (x === 'top' || x === 'bottom' || y === 'left' || y === 'right') {
    const swap = x
    x = y
    y = swap
  }
  if (x === 'top' || x === 'bottom' || y === 'left' || y === 'right') return null
  const resolve = (token: string, extent: number) => {
    if (token === 'left' || token === 'top') return 0
    if (token === 'right' || token === 'bottom') return extent
    if (token === 'center') return extent / 2
    return pxOrPercent(token, extent, Number.NEGATIVE_INFINITY)
  }
  const cx = resolve(x, width)
  const cy = resolve(y, height)
  return cx === null || cy === null ? null : { x: cx, y: cy }
}

function expandFour<T>(values: readonly T[]): readonly [T, T, T, T] | null {
  const [a, b, c, d] = values
  if (a === undefined) return null
  if (values.length === 1) return [a, a, a, a]
  if (b === undefined) return null
  if (values.length === 2) return [a, b, a, b]
  if (values.length === 3) return [a, b, c ?? b, b]
  if (values.length === 4 && d !== undefined) return [a, b, c ?? b, d]
  return null
}

function scaleRadii(
  radii: readonly (readonly [number, number])[],
  width: number,
  height: number
): Array<readonly [number, number]> {
  const [tl = [0, 0], tr = [0, 0], br = [0, 0], bl = [0, 0]] = radii
  const terms = [
    tl[0] + tr[0] > 0 ? width / (tl[0] + tr[0]) : Infinity,
    bl[0] + br[0] > 0 ? width / (bl[0] + br[0]) : Infinity,
    tl[1] + bl[1] > 0 ? height / (tl[1] + bl[1]) : Infinity,
    tr[1] + br[1] > 0 ? height / (tr[1] + br[1]) : Infinity,
  ]
  const factor = Math.min(1, ...terms)
  const safe = Number.isFinite(factor) ? factor : 0
  return [tl, tr, br, bl].map(([x, y]) => [x * safe, y * safe] as const)
}

function parseRoundRadii(
  tokens: readonly string[],
  width: number,
  height: number
): Array<readonly [number, number]> | null {
  const split = splitSlashTokens(tokens)
  const slash = split.indexOf('/')
  if (slash !== -1 && split.indexOf('/', slash + 1) !== -1) return null
  const horizontalTokens = slash === -1 ? split : split.slice(0, slash)
  const verticalTokens = slash === -1 ? horizontalTokens : split.slice(slash + 1)
  if (
    horizontalTokens.length < 1 ||
    horizontalTokens.length > 4 ||
    verticalTokens.length < 1 ||
    verticalTokens.length > 4
  )
    return null
  const horizontalValues = horizontalTokens.map((token) => resolveClipLength(token, width))
  const verticalValues = verticalTokens.map((token) => resolveClipLength(token, height))
  if ([...horizontalValues, ...verticalValues].some((value) => value === null)) return null
  const horizontal = expandFour(horizontalValues as number[])
  const vertical = expandFour(verticalValues as number[])
  if (!horizontal || !vertical) return null
  return horizontal.map((x, index) => [x, vertical[index] ?? x] as const)
}

function unsupportedPlan(kind: ClipPathKind, reason?: string): ClipPathPlan {
  return reason ? { kind, status: 'unsupported', reason } : { kind, status: 'unsupported' }
}

function rectFamilyPlan(
  kind: ClipPathKind,
  rect: SceneRect,
  radii: Array<readonly [number, number]> | null
): ClipPathPlan {
  const plan: ClipPathPlan = { kind, rect, status: 'ready' }
  if (radii) {
    const scaled = scaleRadii(radii, rect.width, rect.height)
    plan.radii = scaled
    const first = scaled[0]
    if (
      first &&
      scaled.every(([x, y]) => x === first[0] && y === first[1]) &&
      first[0] === first[1]
    )
      plan.radius = first[0]
  } else {
    plan.radius = 0
  }
  return plan
}

function parseInset(value: string, width: number, height: number): BasicClipShape | null {
  const match = /^inset\((.*)\)$/i.exec(value.trim())
  if (!match?.[1]) return null
  const tokens = splitTokens(match[1])
  if (!tokens?.length) return null
  const roundIndex = tokens.findIndex((token) => token.toLowerCase() === 'round')
  const insetTokens = roundIndex === -1 ? tokens : tokens.slice(0, roundIndex)
  const radiusTokens = roundIndex === -1 ? [] : tokens.slice(roundIndex + 1)
  if (insetTokens.length < 1 || insetTokens.length > 4) return null
  if (roundIndex !== -1 && (!radiusTokens.length || radiusTokens.length > 4)) return null
  let radius = 0
  if (radiusTokens.length) {
    if (!radiusTokens.every((token) => token.toLowerCase() === radiusTokens[0]?.toLowerCase()))
      return null
    const parsed = pxOrPercent(radiusTokens[0] ?? '0', Math.min(width, height))
    if (parsed === null) return null
    radius = parsed
  }
  const [topToken, rightToken = topToken, bottomToken = topToken, leftToken = rightToken] =
    insetTokens
  const top = topToken ? pxOrPercent(topToken, height) : null
  const right = rightToken ? pxOrPercent(rightToken, width) : null
  const bottom = bottomToken ? pxOrPercent(bottomToken, height) : null
  const left = leftToken ? pxOrPercent(leftToken, width) : null
  if ([top, right, bottom, left].some((value) => value === null)) return null
  const rect: SceneRect = {
    x: left ?? 0,
    y: top ?? 0,
    width: Math.max(0, width - (left ?? 0) - (right ?? 0)),
    height: Math.max(0, height - (top ?? 0) - (bottom ?? 0)),
  }
  return {
    rect,
    radius: Math.max(0, Math.min(radius, rect.width / 2, rect.height / 2)),
    notation: 'inset',
  }
}

function parseCircle(value: string, width: number, height: number): BasicClipShape | null {
  const match = /^circle\((.*)\)$/i.exec(value.trim())
  if (!match?.[1]) return null
  const tokens = splitTokens(match[1])
  if (!tokens) return null
  const atIndex = tokens.indexOf('at')
  const radiusTokens = atIndex === -1 ? tokens : tokens.slice(0, atIndex)
  const positionTokens = atIndex === -1 ? [] : tokens.slice(atIndex + 1)
  if (radiusTokens.length > 1) return null
  const position = positionTokens.length
    ? positionPair(positionTokens, width, height)
    : { x: width / 2, y: height / 2 }
  if (!position) return null
  const token = (radiusTokens[0] ?? 'closest-side').toLowerCase()
  let radius: number | null
  if (token === 'closest-side') {
    radius = Math.min(position.x, width - position.x, position.y, height - position.y)
  } else if (token === 'farthest-side') {
    radius = Math.max(position.x, width - position.x, position.y, height - position.y)
  } else {
    const reference = Math.hypot(width, height) / Math.SQRT2
    const parsed = pxOrPercent(token, reference)
    radius = parsed
  }
  if (radius === null || !Number.isFinite(radius) || radius <= 0) return null
  return {
    rect: {
      x: position.x - radius,
      y: position.y - radius,
      width: radius * 2,
      height: radius * 2,
    },
    radius,
    notation: 'circle',
  }
}

function parseLegacyClip(
  style: CSSStyleDeclaration,
  width: number,
  height: number
): BasicClipShape | null | 'unsupported' {
  const value = style.clip?.trim() ?? ''
  if (none(value) || (style.position !== 'absolute' && style.position !== 'fixed')) return null
  const match = /^rect\((.*)\)$/i.exec(value)
  if (!match?.[1]) return 'unsupported'
  const parts = match[1].split(/\s*,\s*|\s+/).filter(Boolean)
  if (parts.length !== 4) return 'unsupported'
  const resolve = (token: string, auto: number, extent: number) => {
    if (token.toLowerCase() === 'auto') return auto
    return pxOrPercent(token, extent, Number.NEGATIVE_INFINITY)
  }
  const top = resolve(parts[0] ?? 'auto', 0, height)
  const right = resolve(parts[1] ?? 'auto', width, width)
  const bottom = resolve(parts[2] ?? 'auto', height, height)
  const left = resolve(parts[3] ?? 'auto', 0, width)
  if ([top, right, bottom, left].some((item) => item === null)) return 'unsupported'
  return {
    rect: {
      x: left ?? 0,
      y: top ?? 0,
      width: Math.max(0, (right ?? width) - (left ?? 0)),
      height: Math.max(0, (bottom ?? height) - (top ?? 0)),
    },
    radius: 0,
    notation: 'rect',
  }
}

export function isBasicClipCandidate(style: CSSStyleDeclaration): boolean {
  const clipPath = style.clipPath?.trim() ?? ''
  if (clipPath && clipPath !== 'none')
    return /^(?:inset|circle|ellipse|polygon|rect|xywh)\(/i.test(clipPath)
  const clip = style.clip?.trim() ?? ''
  if (none(clip)) return true
  return (style.position === 'absolute' || style.position === 'fixed') && /^rect\(/i.test(clip)
}

export function parseBasicClip(
  style: CSSStyleDeclaration,
  width: number,
  height: number
): BasicClipShape | null | 'unsupported' {
  const clipPath = style.clipPath?.trim() ?? ''
  if (clipPath && clipPath !== 'none') {
    if (/^inset\(/i.test(clipPath)) return parseInset(clipPath, width, height) ?? 'unsupported'
    if (/^circle\(/i.test(clipPath)) return parseCircle(clipPath, width, height) ?? 'unsupported'
    if (/^rect\(/i.test(clipPath) || /^xywh\(/i.test(clipPath)) {
      const plan = parseModernRectPlan(
        clipPath,
        width,
        height,
        /^rect\(/i.test(clipPath) ? 'rect' : 'xywh'
      )
      if (plan.status !== 'ready' || !plan.rect) return 'unsupported'
      if (plan.radii && plan.radius === undefined) return 'unsupported'
      return { rect: plan.rect, radius: plan.radius ?? 0, notation: 'rect' }
    }
    return 'unsupported'
  }
  return parseLegacyClip(style, width, height)
}

export interface ClipPathMaskShape {
  kind: 'ellipse' | 'polygon'
  rule: 'nonzero' | 'evenodd'
  rect: { cx: number; cy: number; rx: number; ry: number } | null
  points: Array<[number, number]> | null
}

function ellipseRadius(token: string, center: number, extent: number): number | null {
  if (token === 'closest-side') return Math.min(center, extent - center)
  if (token === 'farthest-side') return Math.max(center, extent - center)
  return pxOrPercent(token, extent)
}

function parseEllipseGeometry(value: string, width: number, height: number): ClipEllipse | null {
  const match = /^ellipse\((.*)\)$/i.exec(value.trim())
  if (!match?.[1]) return null
  const tokens = splitTokens(match[1])
  if (!tokens) return null
  const atIndex = tokens.findIndex((token) => token.toLowerCase() === 'at')
  const radiusTokens = atIndex === -1 ? tokens : tokens.slice(0, atIndex)
  const positionTokens = atIndex === -1 ? [] : tokens.slice(atIndex + 1)
  if (radiusTokens.length !== 0 && radiusTokens.length !== 2) return null
  const position = positionTokens.length
    ? positionPair(positionTokens, width, height)
    : { x: width / 2, y: height / 2 }
  if (!position) return null
  let rx: number | null
  let ry: number | null
  if (!radiusTokens.length) {
    rx = Math.min(position.x, width - position.x)
    ry = Math.min(position.y, height - position.y)
  } else {
    rx = ellipseRadius((radiusTokens[0] ?? '').toLowerCase(), position.x, width)
    ry = ellipseRadius((radiusTokens[1] ?? '').toLowerCase(), position.y, height)
  }
  if (
    rx === null ||
    ry === null ||
    ![rx, ry, position.x, position.y].every(Number.isFinite) ||
    rx <= 0 ||
    ry <= 0
  )
    return null
  return { cx: position.x, cy: position.y, rx, ry }
}

export function parseClipPathMaskShape(
  style: CSSStyleDeclaration,
  width: number,
  height: number
): ClipPathMaskShape | null | 'unsupported' {
  const clipPath = style.clipPath?.trim() ?? ''
  if (/^ellipse\(/i.test(clipPath)) {
    const geometry = parseEllipseGeometry(clipPath, width, height)
    if (!geometry) return 'unsupported'
    return { kind: 'ellipse', rule: 'nonzero', rect: geometry, points: null }
  }
  if (/^polygon\(/i.test(clipPath)) {
    const plan = parsePolygonPlan(clipPath, width, height)
    if (plan.status !== 'ready' || !plan.points) return 'unsupported'
    return {
      kind: 'polygon',
      rule: plan.rule ?? 'nonzero',
      rect: null,
      points: plan.points.map(([x, y]) => [x, y] as [number, number]),
    }
  }
  return null
}

function canvasBoundsValid(width: number, height: number, ratio: number): boolean {
  return (
    [width, height, ratio].every(Number.isFinite) &&
    width > 0 &&
    height > 0 &&
    ratio > 0 &&
    Math.ceil(width * ratio) <= 4096 &&
    Math.ceil(height * ratio) <= 4096 &&
    Math.ceil(width * ratio) * Math.ceil(height * ratio) <= 2_000_000
  )
}

export function paintClipPathMask(
  shape: ClipPathMaskShape,
  width: number,
  height: number,
  ratio: number
): HTMLCanvasElement | null {
  if (
    ![width, height, ratio].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    ratio <= 0 ||
    Math.ceil(width * ratio) > 4096 ||
    Math.ceil(height * ratio) > 4096 ||
    Math.ceil(width * ratio) * Math.ceil(height * ratio) > 2_000_000
  )
    return null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(width * ratio)
    canvas.height = Math.ceil(height * ratio)
    const context = canvas.getContext('2d')
    if (!context) return null
    if (context.setTransform) context.setTransform(ratio, 0, 0, ratio, 0, 0)
    else context.scale(ratio, ratio)
    context.beginPath()
    if (shape.kind === 'ellipse' && shape.rect) {
      context.ellipse(shape.rect.cx, shape.rect.cy, shape.rect.rx, shape.rect.ry, 0, 0, Math.PI * 2)
    } else if (shape.kind === 'polygon' && shape.points?.length) {
      const [first, ...rest] = shape.points
      if (!first) return null
      context.moveTo(first[0], first[1])
      for (const [x, y] of rest) context.lineTo(x, y)
      context.closePath()
    } else return null
    context.fillStyle = '#000'
    context.fill(shape.rule)
    return canvas
  } catch {
    return null
  }
}

function parsePolygonPlan(value: string, width: number, height: number): ClipPathPlan {
  const match = /^polygon\((.*)\)$/i.exec(value.trim())
  if (!match?.[1]) return unsupportedPlan('polygon', 'Malformed polygon()')
  const parts = splitCss(match[1])
  let rule: ClipPathRule = 'nonzero'
  if (parts[0]?.toLowerCase() === 'nonzero' || parts[0]?.toLowerCase() === 'evenodd') {
    rule = parts.shift()!.toLowerCase() as ClipPathRule
  }
  if (parts.length < 3) return unsupportedPlan('polygon', 'polygon() needs at least three points')
  const points: Array<[number, number]> = []
  for (const part of parts) {
    const tokens = splitTokens(part)
    if (!tokens || tokens.length !== 2) return unsupportedPlan('polygon', 'Malformed polygon point')
    const x = pxOrPercent(tokens[0] ?? '', width, Number.NEGATIVE_INFINITY)
    const y = pxOrPercent(tokens[1] ?? '', height, Number.NEGATIVE_INFINITY)
    if (x === null || y === null) return unsupportedPlan('polygon', 'Malformed polygon point')
    points.push([x, y])
  }
  return { kind: 'polygon', points, rule, status: 'ready' }
}

function parseInsetPlan(value: string, width: number, height: number): ClipPathPlan {
  const match = /^inset\(([\s\S]*)\)$/i.exec(value.trim())
  if (!match?.[1]) return unsupportedPlan('inset', 'Malformed inset()')
  const tokens = splitTokens(match[1])
  if (!tokens?.length) return unsupportedPlan('inset', 'Malformed inset()')
  const roundIndex = tokens.findIndex((token) => token.toLowerCase() === 'round')
  const insetTokens = roundIndex === -1 ? tokens : tokens.slice(0, roundIndex)
  const radiusTokens = roundIndex === -1 ? [] : tokens.slice(roundIndex + 1)
  if (insetTokens.length < 1 || insetTokens.length > 4)
    return unsupportedPlan('inset', 'inset() needs one to four offsets')
  const [topToken, rightToken, bottomToken, leftToken] = expandFour(insetTokens) ?? []
  if (!topToken || !rightToken || !bottomToken || !leftToken)
    return unsupportedPlan('inset', 'Malformed inset()')
  const top = resolveClipLength(topToken, height, Number.NEGATIVE_INFINITY)
  const right = resolveClipLength(rightToken, width, Number.NEGATIVE_INFINITY)
  const bottom = resolveClipLength(bottomToken, height, Number.NEGATIVE_INFINITY)
  const left = resolveClipLength(leftToken, width, Number.NEGATIVE_INFINITY)
  if ([top, right, bottom, left].some((offset) => offset === null))
    return unsupportedPlan('inset', 'Unsupported inset() offset')
  let radii: Array<readonly [number, number]> | null = null
  if (roundIndex !== -1) {
    radii = parseRoundRadii(radiusTokens, width, height)
    if (!radii) return unsupportedPlan('inset', 'Unsupported inset() round radii')
  }
  const rect: SceneRect = {
    x: left ?? 0,
    y: top ?? 0,
    width: Math.max(0, width - (left ?? 0) - (right ?? 0)),
    height: Math.max(0, height - (top ?? 0) - (bottom ?? 0)),
  }
  return rectFamilyPlan('inset', rect, radii)
}

function parseModernRectPlan(
  value: string,
  width: number,
  height: number,
  kind: 'rect' | 'xywh'
): ClipPathPlan {
  const match = new RegExp(`^${kind}\\(([\\s\\S]*)\\)$`, 'i').exec(value.trim())
  if (!match?.[1]) return unsupportedPlan(kind, `Malformed ${kind}()`)
  const tokens: string[] = []
  for (const part of splitCss(match[1])) {
    const partTokens = splitTokens(part)
    if (!partTokens) return unsupportedPlan(kind, `Malformed ${kind}()`)
    tokens.push(...partTokens)
  }
  const roundIndex = tokens.findIndex((token) => token.toLowerCase() === 'round')
  const bodyTokens = roundIndex === -1 ? tokens : tokens.slice(0, roundIndex)
  const radiusTokens = roundIndex === -1 ? [] : tokens.slice(roundIndex + 1)
  if (bodyTokens.length !== 4) return unsupportedPlan(kind, `${kind}() needs four lengths`)
  const bases = kind === 'rect' ? [height, width, height, width] : [width, height, width, height]
  const minimums =
    kind === 'rect'
      ? [
          Number.NEGATIVE_INFINITY,
          Number.NEGATIVE_INFINITY,
          Number.NEGATIVE_INFINITY,
          Number.NEGATIVE_INFINITY,
        ]
      : [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, 0]
  const values = bodyTokens.map((token, index) =>
    resolveClipLength(token, bases[index] ?? 0, minimums[index] ?? 0)
  )
  if (values.some((entry) => entry === null))
    return unsupportedPlan(kind, `Unsupported ${kind}() length`)
  const [a = 0, b = 0, c = 0, d = 0] = values as number[]
  const rect: SceneRect =
    kind === 'rect'
      ? { x: d, y: a, width: Math.max(0, b - d), height: Math.max(0, c - a) }
      : { x: a, y: b, width: c, height: d }
  let radii: Array<readonly [number, number]> | null = null
  if (roundIndex !== -1) {
    radii = parseRoundRadii(radiusTokens, width, height)
    if (!radii) return unsupportedPlan(kind, `Unsupported ${kind}() round radii`)
  }
  return rectFamilyPlan(kind, rect, radii)
}

function parseCirclePlan(value: string, width: number, height: number): ClipPathPlan {
  const shape = parseCircle(value, width, height)
  if (!shape) return unsupportedPlan('circle', 'Unsupported circle()')
  const plan: ClipPathPlan = {
    kind: 'circle',
    rect: shape.rect,
    radius: shape.radius,
    ellipse: {
      cx: shape.rect.x + shape.radius,
      cy: shape.rect.y + shape.radius,
      rx: shape.radius,
      ry: shape.radius,
    },
    status: 'ready',
  }
  return plan
}

function extractCssString(part: string): string | null {
  const value = part.trim()
  const quote = value[0]
  if (quote !== '"' && quote !== "'") return null
  let result = ''
  let index = 1
  while (index < value.length) {
    const character = value[index] ?? ''
    if (character === quote) return value.slice(index + 1).trim() === '' ? result : null
    if (character === '\n' || character === '\r' || character === '\f') return null
    if (character === '\\') {
      index += 1
      if (index >= value.length) return null
      const escaped = value[index] ?? ''
      if (/[0-9a-fA-F]/.test(escaped)) {
        let hex = escaped
        index += 1
        while (index < value.length && hex.length < 6 && /[0-9a-fA-F]/.test(value[index] ?? '')) {
          hex += value[index] ?? ''
          index += 1
        }
        if (/\s/.test(value[index] ?? '')) index += 1
        const code = Number.parseInt(hex, 16)
        result += code === 0 || code > 0x10ffff ? '�' : String.fromCodePoint(code)
        continue
      }
      if (escaped !== '\n') result += escaped
      index += 1
      continue
    }
    result += character
    index += 1
  }
  return null
}

export function parsePathData(data: string): ClipPathSegment[] | null {
  if (!data.trim() || data.length > CLIP_PATH_MAX_LENGTH) return null
  const segments: ClipPathSegment[] = []
  let index = 0
  let currentX = 0
  let currentY = 0
  let startX = 0
  let startY = 0
  let prevCurve: { x: number; y: number } | null = null
  let prevQuad: { x: number; y: number } | null = null
  let active: string | null = null
  let relative = false
  let firstInCommand = true
  const skipSeparators = () => {
    while (index < data.length && /[\s,]/.test(data[index] ?? '')) index += 1
  }
  const readNumber = (): number | null => {
    skipSeparators()
    const match = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(data.slice(index))
    if (!match?.[0]) return null
    const value = Number(match[0])
    if (!Number.isFinite(value)) return null
    index += match[0].length
    return value
  }
  const readFlag = (): boolean | null => {
    skipSeparators()
    const character = data[index]
    if (character !== '0' && character !== '1') return null
    index += 1
    return character === '1'
  }
  const push = (segment: ClipPathSegment): boolean => {
    segments.push(segment)
    return segments.length <= CLIP_PATH_MAX_SEGMENTS
  }
  for (;;) {
    skipSeparators()
    if (index >= data.length) break
    const character = data[index] ?? ''
    if (/[a-zA-Z]/.test(character)) {
      index += 1
      const upper = character.toUpperCase()
      if (!'MLHVCSTQAZ'.includes(upper)) return null
      if (upper === 'Z') {
        if (!push({ type: 'close' })) return null
        currentX = startX
        currentY = startY
        prevCurve = null
        prevQuad = null
        active = null
        firstInCommand = true
        continue
      }
      active = upper
      relative = character >= 'a' && character <= 'z'
      firstInCommand = true
      continue
    }
    if (!active) return null
    const command = active === 'M' && !firstInCommand ? 'L' : active
    const absX = (value: number) => (relative ? currentX + value : value)
    const absY = (value: number) => (relative ? currentY + value : value)
    if (command === 'M' || command === 'L') {
      const x = readNumber()
      const y = readNumber()
      if (x === null || y === null) return null
      currentX = absX(x)
      currentY = absY(y)
      if (command === 'M') {
        startX = currentX
        startY = currentY
        if (!push({ type: 'move', x: currentX, y: currentY })) return null
      } else if (!push({ type: 'line', x: currentX, y: currentY })) {
        return null
      }
      prevCurve = null
      prevQuad = null
    } else if (command === 'H') {
      const x = readNumber()
      if (x === null) return null
      currentX = absX(x)
      if (!push({ type: 'line', x: currentX, y: currentY })) return null
      prevCurve = null
      prevQuad = null
    } else if (command === 'V') {
      const y = readNumber()
      if (y === null) return null
      currentY = absY(y)
      if (!push({ type: 'line', x: currentX, y: currentY })) return null
      prevCurve = null
      prevQuad = null
    } else if (command === 'C') {
      const x1 = readNumber()
      const y1 = readNumber()
      const x2 = readNumber()
      const y2 = readNumber()
      const x = readNumber()
      const y = readNumber()
      if ([x1, y1, x2, y2, x, y].some((value) => value === null)) return null
      const segment: ClipPathSegment = {
        type: 'curve',
        x1: absX(x1 as number),
        y1: absY(y1 as number),
        x2: absX(x2 as number),
        y2: absY(y2 as number),
        x: absX(x as number),
        y: absY(y as number),
      }
      prevCurve = { x: segment.x2, y: segment.y2 }
      prevQuad = null
      currentX = segment.x
      currentY = segment.y
      if (!push(segment)) return null
    } else if (command === 'S') {
      const x2 = readNumber()
      const y2 = readNumber()
      const x = readNumber()
      const y = readNumber()
      if ([x2, y2, x, y].some((value) => value === null)) return null
      const segment: ClipPathSegment = {
        type: 'curve',
        x1: prevCurve ? 2 * currentX - prevCurve.x : currentX,
        y1: prevCurve ? 2 * currentY - prevCurve.y : currentY,
        x2: absX(x2 as number),
        y2: absY(y2 as number),
        x: absX(x as number),
        y: absY(y as number),
      }
      prevCurve = { x: segment.x2, y: segment.y2 }
      prevQuad = null
      currentX = segment.x
      currentY = segment.y
      if (!push(segment)) return null
    } else if (command === 'Q') {
      const x1 = readNumber()
      const y1 = readNumber()
      const x = readNumber()
      const y = readNumber()
      if ([x1, y1, x, y].some((value) => value === null)) return null
      const segment: ClipPathSegment = {
        type: 'quadratic',
        x1: absX(x1 as number),
        y1: absY(y1 as number),
        x: absX(x as number),
        y: absY(y as number),
      }
      prevQuad = { x: segment.x1, y: segment.y1 }
      prevCurve = null
      currentX = segment.x
      currentY = segment.y
      if (!push(segment)) return null
    } else if (command === 'T') {
      const x = readNumber()
      const y = readNumber()
      if (x === null || y === null) return null
      const segment: ClipPathSegment = {
        type: 'quadratic',
        x1: prevQuad ? 2 * currentX - prevQuad.x : currentX,
        y1: prevQuad ? 2 * currentY - prevQuad.y : currentY,
        x: absX(x),
        y: absY(y),
      }
      prevQuad = { x: segment.x1, y: segment.y1 }
      prevCurve = null
      currentX = segment.x
      currentY = segment.y
      if (!push(segment)) return null
    } else if (command === 'A') {
      const rx = readNumber()
      const ry = readNumber()
      const rotation = readNumber()
      const largeArc = readFlag()
      const sweep = readFlag()
      const x = readNumber()
      const y = readNumber()
      if (
        [rx, ry, rotation, x, y].some((value) => value === null) ||
        largeArc === null ||
        sweep === null
      )
        return null
      const segment: ClipPathSegment = {
        type: 'arc',
        rx: Math.abs(rx as number),
        ry: Math.abs(ry as number),
        rotation: rotation as number,
        largeArc: largeArc as boolean,
        sweep: sweep as boolean,
        x: absX(x as number),
        y: absY(y as number),
      }
      prevCurve = null
      prevQuad = null
      currentX = segment.x
      currentY = segment.y
      if (!push(segment)) return null
    } else {
      return null
    }
    firstInCommand = false
  }
  return segments.length ? segments : null
}

function parsePathPlan(value: string): ClipPathPlan {
  const match = /^path\(([\s\S]*)\)$/i.exec(value.trim())
  if (!match?.[1]) return unsupportedPlan('path', 'Malformed path()')
  const parts = splitCss(match[1])
  let rule: ClipPathRule = 'nonzero'
  let stringPart: string | undefined
  if (parts.length === 2) {
    const first = (parts[0] ?? '').toLowerCase()
    if (first !== 'nonzero' && first !== 'evenodd')
      return unsupportedPlan('path', 'Unsupported path() fill rule')
    rule = first as ClipPathRule
    stringPart = parts[1]
  } else if (parts.length === 1) {
    stringPart = parts[0]
  } else {
    return unsupportedPlan('path', 'Malformed path()')
  }
  if (!stringPart) return unsupportedPlan('path', 'Malformed path()')
  const data = extractCssString(stringPart)
  if (data === null) return unsupportedPlan('path', 'path() needs a quoted string')
  const segments = parsePathData(data)
  if (!segments) return unsupportedPlan('path', 'Malformed path data')
  return { kind: 'path', path: segments, rule, status: 'ready' }
}

export function parseClipPathPlan(
  style: CSSStyleDeclaration,
  width: number,
  height: number
): ClipPathPlan {
  if (![width, height].every(Number.isFinite) || width <= 0 || height <= 0)
    return unsupportedPlan('none', 'Invalid reference box')
  const clipPath = style.clipPath?.trim() ?? ''
  if (clipPath && clipPath !== 'none') {
    if (/^inset\(/i.test(clipPath)) return parseInsetPlan(clipPath, width, height)
    if (/^circle\(/i.test(clipPath)) return parseCirclePlan(clipPath, width, height)
    if (/^ellipse\(/i.test(clipPath)) {
      const geometry = parseEllipseGeometry(clipPath, width, height)
      if (!geometry) return unsupportedPlan('ellipse', 'Unsupported ellipse()')
      return {
        kind: 'ellipse',
        rect: {
          x: geometry.cx - geometry.rx,
          y: geometry.cy - geometry.ry,
          width: geometry.rx * 2,
          height: geometry.ry * 2,
        },
        ellipse: geometry,
        rule: 'nonzero',
        status: 'ready',
      }
    }
    if (/^polygon\(/i.test(clipPath)) return parsePolygonPlan(clipPath, width, height)
    if (/^rect\(/i.test(clipPath)) return parseModernRectPlan(clipPath, width, height, 'rect')
    if (/^xywh\(/i.test(clipPath)) return parseModernRectPlan(clipPath, width, height, 'xywh')
    if (/^path\(/i.test(clipPath)) return parsePathPlan(clipPath)
    return unsupportedPlan('none', `Unsupported clip-path: ${clipPath.slice(0, 80)}`)
  }
  const legacy = parseLegacyClip(style, width, height)
  if (legacy === 'unsupported') return unsupportedPlan('rect', 'Unsupported legacy clip rect()')
  if (legacy) return { kind: 'rect', rect: legacy.rect, radius: 0, status: 'ready' }
  return { kind: 'none', status: 'ready' }
}

function createClipCanvas(
  width: number,
  height: number,
  ratio: number
): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * ratio)
  canvas.height = Math.ceil(height * ratio)
  const context = canvas.getContext('2d')
  if (!context) return null
  if (context.setTransform) context.setTransform(ratio, 0, 0, ratio, 0, 0)
  else context.scale(ratio, ratio)
  return { canvas, context }
}

function traceArc(
  context: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  segment: Extract<ClipPathSegment, { type: 'arc' }>
): boolean {
  const { x: endX, y: endY } = segment
  if (endX === fromX && endY === fromY) return true
  const rx0 = Math.abs(segment.rx)
  const ry0 = Math.abs(segment.ry)
  if (rx0 === 0 || ry0 === 0) {
    context.lineTo(endX, endY)
    return true
  }
  if (typeof context.ellipse !== 'function') return false
  const phi = (segment.rotation * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (fromX - endX) / 2
  const dy = (fromY - endY) / 2
  const x1p = cos * dx + sin * dy
  const y1p = -sin * dx + cos * dy
  let rx = rx0
  let ry = ry0
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
  if (lambda > 1) {
    const scale = Math.sqrt(lambda)
    rx *= scale
    ry *= scale
  }
  const numerator = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
  const denominator = rx * rx * y1p * y1p + ry * ry * x1p * x1p
  if (denominator === 0) {
    context.lineTo(endX, endY)
    return true
  }
  const coefficient =
    (segment.largeArc !== segment.sweep ? 1 : -1) * Math.sqrt(Math.max(0, numerator / denominator))
  const cxp = (coefficient * rx * y1p) / ry
  const cyp = (coefficient * -ry * x1p) / rx
  const cx = cos * cxp - sin * cyp + (fromX + endX) / 2
  const cy = sin * cxp + cos * cyp + (fromY + endY) / 2
  const theta1 = Math.atan2((y1p - cyp) / ry, (x1p - cxp) / rx)
  const theta2 = Math.atan2((-y1p - cyp) / ry, (-x1p - cxp) / rx)
  let delta = theta2 - theta1
  while (delta > Math.PI) delta -= Math.PI * 2
  while (delta < -Math.PI) delta += Math.PI * 2
  if (segment.sweep && delta < 0) delta += Math.PI * 2
  if (!segment.sweep && delta > 0) delta -= Math.PI * 2
  context.ellipse(cx, cy, rx, ry, phi, theta1, theta1 + delta, delta < 0)
  return true
}

function tracePathSegments(
  context: CanvasRenderingContext2D,
  segments: readonly ClipPathSegment[]
): boolean {
  let currentX = 0
  let currentY = 0
  let startX = 0
  let startY = 0
  for (const segment of segments) {
    if (segment.type === 'move') {
      context.moveTo(segment.x, segment.y)
      currentX = segment.x
      currentY = segment.y
      startX = currentX
      startY = currentY
    } else if (segment.type === 'line') {
      context.lineTo(segment.x, segment.y)
      currentX = segment.x
      currentY = segment.y
    } else if (segment.type === 'curve') {
      context.bezierCurveTo(segment.x1, segment.y1, segment.x2, segment.y2, segment.x, segment.y)
      currentX = segment.x
      currentY = segment.y
    } else if (segment.type === 'quadratic') {
      context.quadraticCurveTo(segment.x1, segment.y1, segment.x, segment.y)
      currentX = segment.x
      currentY = segment.y
    } else if (segment.type === 'arc') {
      if (!traceArc(context, currentX, currentY, segment)) return false
      currentX = segment.x
      currentY = segment.y
    } else {
      context.closePath()
      currentX = startX
      currentY = startY
    }
  }
  return true
}

export function paintClipPathPlan(
  plan: ClipPathPlan,
  width: number,
  height: number,
  ratio: number
): HTMLCanvasElement | null {
  if (plan.status !== 'ready' || !canvasBoundsValid(width, height, ratio)) return null
  try {
    if (plan.kind === 'none') return null
    if (plan.kind === 'ellipse') {
      if (!plan.ellipse) return null
      return paintClipPathMask(
        { kind: 'ellipse', rule: plan.rule ?? 'nonzero', rect: plan.ellipse, points: null },
        width,
        height,
        ratio
      )
    }
    if (plan.kind === 'polygon') {
      if (!plan.points?.length) return null
      return paintClipPathMask(
        {
          kind: 'polygon',
          rule: plan.rule ?? 'nonzero',
          rect: null,
          points: plan.points.map(([x, y]) => [x, y] as [number, number]),
        },
        width,
        height,
        ratio
      )
    }
    if (plan.kind === 'path') {
      if (!plan.path?.length) return null
      const created = createClipCanvas(width, height, ratio)
      if (!created) return null
      const { canvas, context } = created
      context.beginPath()
      if (!tracePathSegments(context, plan.path)) return null
      context.fillStyle = '#000'
      context.fill(plan.rule ?? 'nonzero')
      return canvas
    }
    if (plan.kind === 'circle') {
      const ellipse = plan.ellipse
      const rect = plan.rect
      const radius = plan.radius
      if (radius === undefined || radius <= 0 || !Number.isFinite(radius)) return null
      const cx = ellipse?.cx ?? (rect ? rect.x + radius : NaN)
      const cy = ellipse?.cy ?? (rect ? rect.y + radius : NaN)
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null
      const created = createClipCanvas(width, height, ratio)
      if (!created) return null
      const { canvas, context } = created
      context.beginPath()
      if (typeof context.ellipse === 'function')
        context.ellipse(cx, cy, radius, radius, 0, 0, Math.PI * 2)
      else context.arc(cx, cy, radius, 0, Math.PI * 2)
      context.fillStyle = '#000'
      context.fill(plan.rule ?? 'nonzero')
      return canvas
    }
    const rect = plan.rect
    if (!rect) return null
    const created = createClipCanvas(width, height, ratio)
    if (!created) return null
    const { canvas, context } = created
    const uniform = plan.radius ?? 0
    const radii: Array<readonly [number, number]> =
      plan.radii && plan.radii.length === 4
        ? [...plan.radii]
        : [
            [uniform, uniform],
            [uniform, uniform],
            [uniform, uniform],
            [uniform, uniform],
          ]
    if (plan.radii && plan.radii.length !== 4) return null
    context.save()
    context.translate(rect.x, rect.y)
    roundedPath(context, rect.width, rect.height, radii, typeof context.ellipse === 'function')
    context.restore()
    context.fillStyle = '#000'
    context.fill(plan.rule ?? 'nonzero')
    return canvas
  } catch {
    return null
  }
}
