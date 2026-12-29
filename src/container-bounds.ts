import { parseBoxShadows } from './scene/paint-shadow'

export interface ContainerPaintRect {
  x: number
  y: number
  width: number
  height: number
}

export interface ContainerPaintBounds {
  rect: ContainerPaintRect
  source: 'border-box' | 'paint-bounds'
  clipped: boolean
  status: 'ready' | 'unsupported'
  reason?: string
}

export interface RegionSnapshotPlan {
  rect: ContainerPaintRect
  rasterRatio: number
  budgetStatus: 'ready' | 'unsupported'
  reason?: string
}

export const CONTAINER_PAINT_BUDGET = {
  maxWidth: 2048,
  maxHeight: 2048,
  maxPixels: 1_500_000,
  maxNodes: 600,
} as const

export interface ContainerPaintBudget {
  maxWidth: number
  maxHeight: number
  maxPixels: number
  maxNodes: number
}

export interface ContainerBoundsRect {
  left: number
  top: number
  width: number
  height: number
}

export interface ContainerBoundsStyle {
  overflowX?: string
  overflowY?: string
  boxShadow?: string
  textShadow?: string
  outlineStyle?: string
  outlineWidth?: string
  outlineOffset?: string
  color?: string
  transform?: string
  translate?: string
  rotate?: string
  scale?: string
  perspective?: string
  transformStyle?: string
  filter?: string
  backdropFilter?: string
  visibility?: string
  display?: string
  position?: string
  contain?: string
  willChange?: string
  getPropertyValue?: (property: string) => string
}

export interface ContainerBoundsOptions {
  budget?: Partial<ContainerPaintBudget>
  readRect?: (element: Element) => ContainerBoundsRect
  readStyle?: (element: Element) => ContainerBoundsStyle
}

interface Outsets {
  left: number
  top: number
  right: number
  bottom: number
}

interface Matrix2d {
  a: number
  b: number
  c: number
  d: number
}

const IDENTITY: Matrix2d = { a: 1, b: 0, c: 0, d: 1 }
const CLIPPING_OVERFLOW = ['auto', 'clip', 'hidden', 'scroll']
const UNPROVEN_TAGS = ['EMBED', 'IFRAME', 'INPUT', 'OBJECT', 'SELECT', 'TEXTAREA']

function multiply(first: Matrix2d, second: Matrix2d): Matrix2d {
  return {
    a: first.a * second.a + first.c * second.b,
    b: first.b * second.a + first.d * second.b,
    c: first.a * second.c + first.c * second.d,
    d: first.b * second.c + first.d * second.d,
  }
}

function valueOf(value: string | undefined): string {
  return value?.trim().toLowerCase() ?? ''
}

function absent(value: string | undefined): boolean {
  const normalized = valueOf(value)
  return !normalized || normalized === 'none'
}

function splitTokens(value: string): string[] {
  return value.trim().split(/\s+/).filter(Boolean)
}

function parseNumber(token: string): number | null {
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(token.trim())) return null
  const result = Number.parseFloat(token.trim())
  return Number.isFinite(result) ? result : null
}

function parseLengthPx(token: string | undefined): number | null {
  const input = token?.trim().toLowerCase() ?? ''
  if (/^[+-]?0(?:\.0+)?$/.test(input)) return 0
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)px$/.test(input)) return null
  const result = Number.parseFloat(input)
  return Number.isFinite(result) ? result : null
}

function parseAngleRad(token: string): number | null {
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(deg|rad|grad|turn)?$/i.exec(token.trim())
  if (!match?.[1]) return null
  const value = Number.parseFloat(match[1])
  if (!Number.isFinite(value)) return null
  const unit = (match[2] ?? 'deg').toLowerCase()
  if (unit === 'rad') return value
  if (unit === 'grad') return (value * Math.PI) / 200
  if (unit === 'turn') return value * Math.PI * 2
  return (value * Math.PI) / 180
}

function functionMatrix(name: string, args: string[]): Matrix2d | null {
  switch (name) {
    case 'translate': {
      if (args.length < 1 || args.length > 2) return null
      const x = parseLengthPx(args[0])
      const y = args.length === 2 ? parseLengthPx(args[1]) : 0
      if (x === null || y === null) return null
      return { a: 1, b: 0, c: 0, d: 1 }
    }
    case 'translatex': {
      const x = args.length === 1 ? parseLengthPx(args[0]) : null
      return x === null ? null : { a: 1, b: 0, c: 0, d: 1 }
    }
    case 'translatey': {
      const y = args.length === 1 ? parseLengthPx(args[0]) : null
      return y === null ? null : { a: 1, b: 0, c: 0, d: 1 }
    }
    case 'scale': {
      if (args.length < 1 || args.length > 2) return null
      const x = parseNumber(args[0] ?? '')
      const y = args.length === 2 ? parseNumber(args[1] ?? '') : x
      return x === null || y === null ? null : { a: x, b: 0, c: 0, d: y }
    }
    case 'scalex': {
      const x = args.length === 1 ? parseNumber(args[0] ?? '') : null
      return x === null ? null : { a: x, b: 0, c: 0, d: 1 }
    }
    case 'scaley': {
      const y = args.length === 1 ? parseNumber(args[0] ?? '') : null
      return y === null ? null : { a: 1, b: 0, c: 0, d: y }
    }
    case 'rotate':
    case 'rotatez': {
      const angle = args.length === 1 ? parseAngleRad(args[0] ?? '') : null
      if (angle === null) return null
      const cosine = Math.cos(angle)
      const sine = Math.sin(angle)
      return { a: cosine, b: sine, c: -sine, d: cosine }
    }
    case 'skewx': {
      const angle = args.length === 1 ? parseAngleRad(args[0] ?? '') : null
      return angle === null ? null : { a: 1, b: 0, c: Math.tan(angle), d: 1 }
    }
    case 'skewy': {
      const angle = args.length === 1 ? parseAngleRad(args[0] ?? '') : null
      return angle === null ? null : { a: 1, b: Math.tan(angle), c: 0, d: 1 }
    }
    case 'matrix': {
      if (args.length !== 6) return null
      const numbers = args.map(parseNumber)
      if (numbers.some((value) => value === null)) return null
      const [a, b, c, d] = numbers as number[]
      return { a: a ?? 1, b: b ?? 0, c: c ?? 0, d: d ?? 1 }
    }
    default:
      return null
  }
}

function parseTransformList(value: string | undefined): Matrix2d | null {
  const trimmed = value?.trim() ?? ''
  if (!trimmed || trimmed === 'none') return { ...IDENTITY }
  const pattern = /([a-zA-Z][a-zA-Z0-9]*)\(([^()]*)\)/g
  let total: Matrix2d = { ...IDENTITY }
  let lastIndex = 0
  let found = false
  let match: RegExpExecArray | null
  while ((match = pattern.exec(trimmed)) !== null) {
    if (trimmed.slice(lastIndex, match.index).trim()) return null
    found = true
    lastIndex = pattern.lastIndex
    const args = (match[2] ?? '')
      .split(/[\s,]+/)
      .map((token) => token.trim())
      .filter(Boolean)
    const matrix = functionMatrix((match[1] ?? '').toLowerCase(), args)
    if (!matrix) return null
    total = multiply(total, matrix)
  }
  if (!found || trimmed.slice(lastIndex).trim()) return null
  return total
}

function parseTranslateProperty(value: string | undefined): Matrix2d | null {
  if (absent(value)) return { ...IDENTITY }
  const tokens = splitTokens(value ?? '')
  if (tokens.length < 1 || tokens.length > 3 || tokens.some((token) => token.includes('('))) {
    return null
  }
  const lengths = tokens.map((token) => parseLengthPx(token))
  if (lengths.some((length) => length === null)) return null
  if ((lengths[2] ?? 0) !== 0) return null
  return { ...IDENTITY }
}

function parseRotateProperty(value: string | undefined): Matrix2d | null {
  if (absent(value)) return { ...IDENTITY }
  const tokens = splitTokens(value ?? '')
  let angleToken: string | undefined
  if (tokens.length === 1) angleToken = tokens[0]
  else if (tokens.length === 2 && tokens[0]?.toLowerCase() === 'z') angleToken = tokens[1]
  if (!angleToken) return null
  const angle = parseAngleRad(angleToken)
  if (angle === null) return null
  const cosine = Math.cos(angle)
  const sine = Math.sin(angle)
  return { a: cosine, b: sine, c: -sine, d: cosine }
}

function parseScaleProperty(value: string | undefined): Matrix2d | null {
  if (absent(value)) return { ...IDENTITY }
  const tokens = splitTokens(value ?? '')
  if (tokens.length < 1 || tokens.length > 3 || tokens.some((token) => token.includes('('))) {
    return null
  }
  const numbers = tokens.map(parseNumber)
  if (numbers.some((value) => value === null)) return null
  if (numbers.length === 3 && numbers[2] !== 1) return null
  const x = numbers[0] ?? 1
  return { a: x, b: 0, c: 0, d: numbers[1] ?? x }
}

function localMatrix(style: ContainerBoundsStyle): Matrix2d | null {
  let total: Matrix2d = { ...IDENTITY }
  for (const part of [
    parseTranslateProperty(style.translate),
    parseRotateProperty(style.rotate),
    parseScaleProperty(style.scale),
    parseTransformList(style.transform),
  ]) {
    if (!part) return null
    total = multiply(total, part)
  }
  return total
}

function containTokens(style: ContainerBoundsStyle): string[] {
  return splitTokens(style.contain ?? '').map((token) => token.toLowerCase())
}

function containPaint(style: ContainerBoundsStyle): boolean {
  return containTokens(style).some((token) => ['content', 'paint', 'strict'].includes(token))
}

function axisClips(style: ContainerBoundsStyle, axis: 'x' | 'y'): boolean {
  if (containPaint(style)) return true
  return CLIPPING_OVERFLOW.includes(axis === 'x' ? valueOf(style.overflowX) : valueOf(style.overflowY))
}

function rootClipsByOverflow(style: ContainerBoundsStyle): boolean {
  return (
    containPaint(style) ||
    ['clip', 'hidden'].includes(valueOf(style.overflowX)) ||
    ['clip', 'hidden'].includes(valueOf(style.overflowY))
  )
}

function establishesContainingBlock(style: ContainerBoundsStyle): boolean {
  if (containTokens(style).some((token) => ['content', 'layout', 'paint', 'strict'].includes(token))) {
    return true
  }
  if (
    !absent(style.transform) ||
    !absent(style.translate) ||
    !absent(style.rotate) ||
    !absent(style.scale) ||
    !absent(style.filter) ||
    !absent(style.backdropFilter) ||
    !absent(style.perspective)
  ) {
    return true
  }
  return (style.willChange ?? '')
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .some((token) => ['backdrop-filter', 'filter', 'perspective', 'transform'].includes(token))
}

function rectEquals(a: ContainerPaintRect, b: ContainerPaintRect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function expandRect(rect: ContainerPaintRect, outsets: Outsets): ContainerPaintRect {
  return {
    x: rect.x - outsets.left,
    y: rect.y - outsets.top,
    width: rect.width + outsets.left + outsets.right,
    height: rect.height + outsets.top + outsets.bottom,
  }
}

function overBudget(rect: ContainerPaintRect, budget: ContainerPaintBudget): boolean {
  return (
    rect.width > budget.maxWidth ||
    rect.height > budget.maxHeight ||
    rect.width * rect.height > budget.maxPixels
  )
}

function budgetValue(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback
}

function defaultReadStyle(element: Element): ContainerBoundsStyle {
  const view = element.ownerDocument?.defaultView
  const read =
    view?.getComputedStyle?.bind(view) ??
    (typeof getComputedStyle !== 'undefined' ? getComputedStyle : null)
  if (!read) throw new Error('No style reader')
  return read(element)
}

/**
 * Measure the viewport-space union of the container border box and the paint
 * of its descendants. Border boxes already include 2D transforms and scroll
 * offsets; proven shadow and outline extents are grown around them. Anything
 * that cannot be bounded that way falls back to the root border box instead
 * of guessing, except a proven union over budget, which keeps its expanded
 * rect so callers can refuse it rather than clip it silently.
 */
export function measureContainerPaintBounds(
  root: HTMLElement,
  options: ContainerBoundsOptions = {}
): ContainerPaintBounds {
  const budget: ContainerPaintBudget = {
    maxWidth: budgetValue(options.budget?.maxWidth, CONTAINER_PAINT_BUDGET.maxWidth),
    maxHeight: budgetValue(options.budget?.maxHeight, CONTAINER_PAINT_BUDGET.maxHeight),
    maxPixels: budgetValue(options.budget?.maxPixels, CONTAINER_PAINT_BUDGET.maxPixels),
    maxNodes: budgetValue(options.budget?.maxNodes, CONTAINER_PAINT_BUDGET.maxNodes),
  }
  const readRect = options.readRect ?? ((element: Element) => element.getBoundingClientRect())
  const readStyle = options.readStyle ?? defaultReadStyle
  const rectCache = new WeakMap<Element, ContainerBoundsRect | null>()
  const styleCache = new WeakMap<Element, ContainerBoundsStyle | null>()

  const getRect = (element: Element): ContainerBoundsRect | null => {
    if (rectCache.has(element)) return rectCache.get(element) ?? null
    let rect: ContainerBoundsRect | null = null
    try {
      const raw = readRect(element)
      if ([raw.left, raw.top, raw.width, raw.height].every(Number.isFinite)) rect = raw
    } catch {
      rect = null
    }
    rectCache.set(element, rect)
    return rect
  }
  const getStyle = (element: Element): ContainerBoundsStyle | null => {
    if (styleCache.has(element)) return styleCache.get(element) ?? null
    let style: ContainerBoundsStyle | null = null
    try {
      style = readStyle(element)
    } catch {
      style = null
    }
    styleCache.set(element, style)
    return style
  }
  const matrixCache = new WeakMap<Element, Matrix2d | null>()
  const getLocalMatrix = (element: Element): Matrix2d | null => {
    if (matrixCache.has(element)) return matrixCache.get(element) ?? null
    const style = getStyle(element)
    const matrix = style ? localMatrix(style) : null
    matrixCache.set(element, matrix)
    return matrix
  }

  const rawRoot = getRect(root)
  const rootBorder: ContainerPaintRect = {
    x: rawRoot?.left ?? 0,
    y: rawRoot?.top ?? 0,
    width: Math.max(0, rawRoot?.width ?? 0),
    height: Math.max(0, rawRoot?.height ?? 0),
  }
  if (!rawRoot || !(rawRoot.width > 0 && rawRoot.height > 0)) {
    return { rect: rootBorder, source: 'border-box', clipped: false, status: 'unsupported', reason: 'Empty bounds' }
  }

  const rootStyle = getStyle(root)
  const clips = rootStyle ? rootClipsByOverflow(rootStyle) : false
  const unsupported = (reason: string): ContainerPaintBounds => ({
    rect: { ...rootBorder },
    source: 'border-box',
    clipped: clips,
    status: 'unsupported',
    reason,
  })
  if (!rootStyle) return unsupported('No style')

  const chainReason = (element: Element): string | null => {
    for (let current: Element | null = element; current; current = current.parentElement) {
      const style = getStyle(current)
      if (!style) return 'No style'
      const zoom = style.getPropertyValue?.('zoom')?.trim() ?? ''
      if (zoom && !['1', '100%', 'normal'].includes(zoom)) return 'Unproven zoom'
      if (!absent(style.perspective) || valueOf(style.transformStyle) === 'preserve-3d') {
        return 'Unproven 3D transform'
      }
      if (!absent(style.filter)) return 'Unproven filter'
      const backdrop =
        style.backdropFilter?.trim() || style.getPropertyValue?.('-webkit-backdrop-filter')?.trim() || ''
      if (backdrop && backdrop !== 'none') return 'Unproven backdrop filter'
      if (current === root) return null
      if (!current.parentElement) return 'Unproven content'
    }
    return 'Unproven content'
  }

  const chainMatrix = (element: Element): Matrix2d | null => {
    let total: Matrix2d = { ...IDENTITY }
    for (let current: Element | null = element; current; current = current.parentElement) {
      const matrix = getLocalMatrix(current)
      if (!matrix) return null
      total = multiply(matrix, total)
      if (current === root) return total
      if (!current.parentElement) return null
    }
    return null
  }

  const computeOutsets = (
    element: Element,
    style: ContainerBoundsStyle
  ): { outsets: Outsets } | { reason: string } => {
    const outsets: Outsets = { left: 0, top: 0, right: 0, bottom: 0 }
    const outlineStyle = valueOf(style.outlineStyle)
    if (outlineStyle && outlineStyle !== 'none') {
      if (outlineStyle === 'auto') return { reason: 'Unproven outline' }
      const width = parseLengthPx(style.outlineWidth)
      const offset = parseLengthPx(style.outlineOffset)
      if (width === null || offset === null || width < 0) return { reason: 'Unproven outline' }
      const extent = Math.max(0, width + offset) + 2
      outsets.left = extent
      outsets.right = extent
      outsets.top = extent
      outsets.bottom = extent
    }
    for (const value of [style.boxShadow, style.textShadow]) {
      if (!value?.trim() || value.trim().toLowerCase() === 'none') continue
      const parsed = parseBoxShadows(value, style.color ?? '')
      if (parsed.status === 'unsupported') return { reason: 'Unproven shadow' }
      if (parsed.status !== 'ready') continue
      for (const shadow of parsed.layers) {
        if (shadow.inset) continue
        const extent = Math.max(0, shadow.spread) + shadow.blur * 2 + 2
        outsets.left = Math.max(outsets.left, extent - shadow.offsetX)
        outsets.right = Math.max(outsets.right, extent + shadow.offsetX)
        outsets.top = Math.max(outsets.top, extent - shadow.offsetY)
        outsets.bottom = Math.max(outsets.bottom, extent + shadow.offsetY)
      }
    }
    const matrix = chainMatrix(element)
    if (!matrix) return { reason: 'Unproven transform' }
    const values = [outsets.left, outsets.top, outsets.right, outsets.bottom, matrix.a, matrix.b, matrix.c, matrix.d]
    if (!values.every(Number.isFinite)) return { reason: 'Unproven transform' }
    if (matrix.b === 0 && matrix.c === 0) {
      outsets.left *= Math.abs(matrix.a)
      outsets.right *= Math.abs(matrix.a)
      outsets.top *= Math.abs(matrix.d)
      outsets.bottom *= Math.abs(matrix.d)
    } else {
      // A rotated outset can spill along either viewport axis; grow both
      // axes by the full row magnitude so the bound stays a superset.
      const uniform = Math.max(outsets.left, outsets.right, outsets.top, outsets.bottom)
      outsets.left = outsets.right = uniform * (Math.abs(matrix.a) + Math.abs(matrix.c))
      outsets.top = outsets.bottom = uniform * (Math.abs(matrix.b) + Math.abs(matrix.d))
    }
    return { outsets }
  }

  const isProtected = (element: Element): boolean => {
    for (let current: Element | null = element; current; current = current.parentElement) {
      if (current.hasAttribute?.('data-liquid-glass-ignore')) return true
      if (current === root) return false
    }
    return false
  }

  const unprovenElement = (element: Element): string | null => {
    const tag = element.tagName?.toUpperCase() ?? ''
    if (UNPROVEN_TAGS.includes(tag)) return 'Unproven content'
    if (element.shadowRoot) return 'Unproven content'
    if ((element.localName ?? '').includes('-')) return 'Unproven content'
    if (element.hasAttribute?.('popover')) return 'Unproven content'
    if (element.localName === 'dialog' && element.hasAttribute?.('open')) return 'Unproven content'
    if ((element as HTMLElement).isContentEditable === true) return 'Unproven content'
    return null
  }

  if (isProtected(root)) return unsupported('Unproven content')
  const rootUnproven = unprovenElement(root)
  if (rootUnproven) return unsupported(rootUnproven)
  const rootChainReason = chainReason(root)
  if (rootChainReason) return unsupported(rootChainReason)

  let descendants: Element[]
  try {
    descendants = Array.from(root.querySelectorAll('*'))
  } catch {
    return unsupported('Unproven content')
  }
  if (1 + descendants.length > budget.maxNodes) return unsupported('Node budget')

  const rootOutsets = computeOutsets(root, rootStyle)
  if ('reason' in rootOutsets) return unsupported(rootOutsets.reason)

  let union = expandRect(rootBorder, rootOutsets.outsets)
  let clippedApplied = false

  const clipPaintRect = (
    element: Element,
    paint: ContainerPaintRect
  ): { rect: ContainerPaintRect; applied: boolean } => {
    const ancestors: Element[] = []
    for (let current = element.parentElement; current; current = current.parentElement) {
      ancestors.push(current)
      if (current === root) break
    }
    let clipAncestors = ancestors
    const ownStyle = getStyle(element)
    if (valueOf(ownStyle?.position) === 'fixed') {
      // Fixed paint escapes scroll clipping unless an ancestor establishes
      // the containing block that re-anchors it.
      const containing = ancestors.findIndex((ancestor) => {
        const style = getStyle(ancestor)
        return style ? establishesContainingBlock(style) : false
      })
      clipAncestors = containing >= 0 ? ancestors.slice(0, containing + 1) : []
    }
    let { x, y, width, height } = paint
    let applied = false
    for (const ancestor of clipAncestors) {
      const style = getStyle(ancestor)
      const rect = getRect(ancestor)
      if (!style || !rect) continue
      if (axisClips(style, 'x')) {
        const right = Math.min(x + width, rect.left + rect.width)
        const nextX = Math.max(x, rect.left)
        if (nextX > x || right < x + width) applied = true
        x = nextX
        width = right - x
      }
      if (axisClips(style, 'y')) {
        const bottom = Math.min(y + height, rect.top + rect.height)
        const nextY = Math.max(y, rect.top)
        if (nextY > y || bottom < y + height) applied = true
        y = nextY
        height = bottom - y
      }
      if (width <= 0 || height <= 0) break
    }
    return { rect: { x, y, width, height }, applied }
  }

  for (const element of descendants) {
    if (isProtected(element)) continue
    const unproven = unprovenElement(element)
    if (unproven) return unsupported(unproven)
    const style = getStyle(element)
    if (!style) return unsupported('No style')
    const reason = chainReason(element)
    if (reason) return unsupported(reason)
    const rect = getRect(element)
    if (!rect) return unsupported('Invalid bounds')
    if (!(rect.width > 0 && rect.height > 0)) continue
    if (valueOf(style.display) === 'none') continue
    const visibility = valueOf(style.visibility)
    if (visibility === 'hidden' || visibility === 'collapse') continue
    const result = computeOutsets(element, style)
    if ('reason' in result) return unsupported(result.reason)
    const clippedPaint = clipPaintRect(element, expandRect({ x: rect.left, y: rect.top, width: rect.width, height: rect.height }, result.outsets))
    if (clippedPaint.applied) clippedApplied = true
    const paint = clippedPaint.rect
    if (!(paint.width > 0 && paint.height > 0)) continue
    const right = Math.max(union.x + union.width, paint.x + paint.width)
    const bottom = Math.max(union.y + union.height, paint.y + paint.height)
    union = {
      x: Math.min(union.x, paint.x),
      y: Math.min(union.y, paint.y),
      width: right - Math.min(union.x, paint.x),
      height: bottom - Math.min(union.y, paint.y),
    }
  }

  const clipped = clips || clippedApplied
  const source = rectEquals(union, rootBorder) ? 'border-box' : 'paint-bounds'
  if (overBudget(union, budget)) {
    return { rect: union, source, clipped, status: 'unsupported', reason: 'Pixel budget' }
  }
  return { rect: union, source, clipped, status: 'ready' }
}

export function planRegionSnapshot(bounds: ContainerPaintBounds): RegionSnapshotPlan {
  if (bounds.status !== 'ready') {
    return {
      rect: bounds.rect,
      rasterRatio: 1,
      budgetStatus: 'unsupported',
      ...(bounds.reason ? { reason: bounds.reason } : {}),
    }
  }
  if (overBudget(bounds.rect, CONTAINER_PAINT_BUDGET)) {
    return { rect: bounds.rect, rasterRatio: 1, budgetStatus: 'unsupported', reason: 'Pixel budget' }
  }
  return { rect: bounds.rect, rasterRatio: 1, budgetStatus: 'ready' }
}

export const planContainerRegionSnapshot = planRegionSnapshot
