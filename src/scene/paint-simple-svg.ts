type SimpleSvgPaint =
  | { status: 'ready'; bitmap: HTMLCanvasElement; revision: number }
  | { status: 'unsupported' }

type ShapeGeometry =
  | { kind: 'path'; d: string }
  | { kind: 'circle'; cx: number; cy: number; radius: number }

type Paint = {
  color: string
  opacity: number
}

type Shape = {
  geometry: ShapeGeometry
  fill: Paint | null
  stroke:
    | (Paint & {
        width: number
        lineCap: CanvasLineCap
        lineJoin: CanvasLineJoin
        miterLimit: number
        dash: number[]
        dashOffset: number
      })
    | null
  fillRule: CanvasFillRule
}

const unsupported: SimpleSvgPaint = { status: 'unsupported' }
const cached = new WeakMap<
  SVGSVGElement,
  { key: string; bitmap: HTMLCanvasElement; revision: number }
>()
const lengths = new WeakMap<Element, { key: string; value: number }>()
const protectedSelector =
  '[data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable]'
const noEffect = (value: string | undefined) => !value || value === 'none' || value === 'normal'
const zero = (value: string | undefined) => !value || /^0(?:\.0+)?(?:px)?$/.test(value.trim())

function reject(element: SVGSVGElement): SimpleSvgPaint {
  cached.delete(element)
  return unsupported
}

function isEffectivelyAriaHidden(element: SVGSVGElement): boolean {
  for (let current: Element | null = element; current; current = current.parentElement)
    if (current.getAttribute('aria-hidden')?.trim().toLowerCase() === 'true') return true
  return false
}

function numeric(value: string, nonnegative = false): number | null {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?:px)?$/i.test(value.trim())) return null
  const result = Number.parseFloat(value)
  return Number.isFinite(result) && (!nonnegative || result >= 0) ? result : null
}

function opacity(value: string): number | null {
  const result = numeric(value)
  return result !== null && result >= 0 && result <= 1 ? result : null
}

function color(value: string): string | null | undefined {
  const text = value.trim().toLowerCase()
  if (text === 'none') return null
  // Only CSSOM-resolved sRGB colors with bounded components are representable.
  const m =
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0(?:\.\d+)?|1(?:\.0+)?|\.\d+))?\s*\)$/.exec(
      text
    )
  if (!m || Number(m[1]) > 255 || Number(m[2]) > 255 || Number(m[3]) > 255) return undefined
  const alpha = m[4] === undefined ? 1 : Number(m[4])
  return Number.isFinite(alpha) && alpha >= 0 && alpha <= 1 ? text : undefined
}

function effectsAreAbsent(style: CSSStyleDeclaration): boolean {
  const prop = (name: string) => style.getPropertyValue(name).trim()
  const zoom = prop('zoom')
  return (
    noEffect(style.transform) &&
    noEffect(style.translate) &&
    noEffect(style.rotate) &&
    noEffect(style.scale) &&
    noEffect(style.perspective) &&
    style.transformStyle !== 'preserve-3d' &&
    noEffect(style.filter) &&
    noEffect(style.backdropFilter) &&
    noEffect(prop('-webkit-backdrop-filter')) &&
    noEffect(style.clipPath) &&
    noEffect(prop('-webkit-clip-path')) &&
    (!style.clip || style.clip === 'auto') &&
    noEffect(style.maskImage) &&
    noEffect(prop('-webkit-mask-image')) &&
    noEffect(prop('mask-border-source')) &&
    noEffect(prop('-webkit-mask-box-image-source')) &&
    (!style.mixBlendMode || style.mixBlendMode === 'normal') &&
    noEffect(style.boxShadow) &&
    noEffect(style.textShadow) &&
    (!style.outlineStyle || style.outlineStyle === 'none') &&
    (!zoom || ['normal', '1', '100%'].includes(zoom)) &&
    (!style.contentVisibility || style.contentVisibility === 'visible') &&
    noEffect(prop('marker-start')) &&
    noEffect(prop('marker-mid')) &&
    noEffect(prop('marker-end'))
  )
}

function coordinate(element: Element, style: CSSStyleDeclaration, name: string): number | null {
  const computed = style.getPropertyValue(name).trim()
  const attribute = element.getAttribute(name)?.trim()
  const raw = computed && computed !== 'auto' ? computed : attribute || '0'
  return numeric(raw)
}

function geometry(element: Element, style: CSSStyleDeclaration): ShapeGeometry | null {
  if (
    element.namespaceURI !== 'http://www.w3.org/2000/svg' ||
    element.childNodes.length !== 0 ||
    ['transform', 'filter', 'mask', 'clip-path', 'marker-start', 'marker-mid', 'marker-end'].some(
      (name) => element.hasAttribute(name)
    )
  )
    return null
  if (element.localName === 'path') {
    const attr = element.getAttribute('d')?.trim() ?? ''
    const computed = style.getPropertyValue('d').trim()
    const css = computed ? /^path\(\s*["']([^"']+)["']\s*\)$/i.exec(computed)?.[1] : undefined
    const d = css || attr
    if (
      (computed && !css) ||
      !d ||
      d.length > 20_000 ||
      !/^[MmLlHhVvCcSsQqTtAaZz0-9+\-.,eE\s]+$/.test(d)
    )
      return null
    return { kind: 'path', d }
  }
  if (element.localName === 'circle') {
    const cx = coordinate(element, style, 'cx')
    const cy = coordinate(element, style, 'cy')
    const radius = coordinate(element, style, 'r')
    return cx !== null && cy !== null && radius !== null && radius > 0
      ? { kind: 'circle', cx, cy, radius }
      : null
  }
  return null
}

function dashPattern(
  element: Element,
  style: CSSStyleDeclaration,
  shape: ShapeGeometry
): { dash: number[]; offset: number } | null {
  const raw = style.strokeDasharray?.trim() || 'none'
  const rawOffset = style.strokeDashoffset?.trim() || '0'
  const offset = numeric(rawOffset)
  if (offset === null) return null
  const dash = raw === 'none' ? [] : raw.split(/[\s,]+/).map((value) => numeric(value, true))
  if (dash.some((value) => value === null) || dash.length > 64) return null
  const values: number[] = []
  for (const value of dash) {
    if (value === null) return null
    values.push(value)
  }
  if (values.length && values.every((value) => value === 0)) return null
  const declared = element.getAttribute('pathLength')
  let scale = 1
  if (declared !== null && (values.length || offset !== 0)) {
    const pathLength = numeric(declared, true)
    const getLength = Reflect.get(element, 'getTotalLength')
    if (!pathLength || typeof getLength !== 'function') return null
    const key = JSON.stringify([shape, declared])
    const previous = lengths.get(element)
    const actual: unknown = previous?.key === key ? previous.value : getLength.call(element)
    if (typeof actual !== 'number' || !Number.isFinite(actual) || actual <= 0) return null
    if (previous?.key !== key) lengths.set(element, { key, value: actual })
    scale = actual / pathLength
    if (!Number.isFinite(scale) || scale <= 0) return null
  }
  const scaled = values.map((value) => value * scale)
  const scaledOffset = offset * scale
  return scaled.every(Number.isFinite) && Number.isFinite(scaledOffset)
    ? { dash: scaled, offset: scaledOffset }
    : null
}

function inspectShape(element: Element): Shape | null {
  const style = getComputedStyle(element)
  if (
    style.display === 'none' ||
    style.visibility !== 'visible' ||
    !effectsAreAbsent(style) ||
    (style.vectorEffect && style.vectorEffect !== 'none') ||
    (style.paintOrder && style.paintOrder !== 'normal') ||
    (style.shapeRendering && style.shapeRendering !== 'auto')
  )
    return null
  const shape = geometry(element, style)
  const shapeOpacity = opacity(style.opacity)
  const fillOpacity = opacity(style.fillOpacity)
  const strokeOpacity = opacity(style.strokeOpacity)
  const fillColor = color(style.fill)
  const strokeColor = color(style.stroke)
  if (
    !shape ||
    shapeOpacity === null ||
    fillOpacity === null ||
    strokeOpacity === null ||
    fillColor === undefined ||
    strokeColor === undefined
  )
    return null
  if (shapeOpacity !== 1 && fillColor !== null && strokeColor !== null) return null
  const fillRule =
    style.fillRule === 'evenodd' ? 'evenodd' : style.fillRule === 'nonzero' ? 'nonzero' : null
  if (!fillRule) return null
  const fill = fillColor === null ? null : { color: fillColor, opacity: shapeOpacity * fillOpacity }
  if (strokeColor === null) return { geometry: shape, fill, stroke: null, fillRule }
  const width = numeric(style.strokeWidth, true)
  const miterLimit = numeric(style.strokeMiterlimit, true)
  const cap = style.strokeLinecap
  const join = style.strokeLinejoin
  const pattern = dashPattern(element, style, shape)
  if (
    width === null ||
    miterLimit === null ||
    miterLimit <= 0 ||
    !['butt', 'round', 'square'].includes(cap) ||
    !['miter', 'round', 'bevel'].includes(join) ||
    !pattern
  )
    return null
  return {
    geometry: shape,
    fill,
    stroke: {
      color: strokeColor,
      opacity: shapeOpacity * strokeOpacity,
      width,
      lineCap: cap as CanvasLineCap,
      lineJoin: join as CanvasLineJoin,
      miterLimit,
      dash: pattern.dash,
      dashOffset: pattern.offset,
    },
    fillRule,
  }
}

/** Synchronous, bounded raster for simple SVG graphics; unsupported paint stays native. */
export function paintSimpleSvg(
  element: SVGSVGElement,
  width: number,
  height: number,
  ratio: number
): SimpleSvgPaint {
  try {
    if (
      !element.isConnected ||
      !isEffectivelyAriaHidden(element) ||
      element.shadowRoot ||
      element.hasAttribute('is') ||
      element.hasAttribute('tabindex') ||
      element.hasAttribute('popover') ||
      element.hasAttribute('role') ||
      element.getAttribute('focusable') === 'true' ||
      element.closest(protectedSelector) ||
      element.querySelector(protectedSelector) ||
      element.childNodes.length === 0 ||
      Array.from(element.childNodes).some((node) => node.nodeType !== Node.ELEMENT_NODE) ||
      ![width, height, ratio].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0 ||
      ratio <= 0 ||
      Math.ceil(width * ratio) > 4096 ||
      Math.ceil(height * ratio) > 4096 ||
      Math.ceil(width * ratio) * Math.ceil(height * ratio) > 2_000_000 ||
      typeof Path2D !== 'function'
    )
      return reject(element)
    const elements = Array.from(element.children)
    if (
      elements.length > 64 ||
      elements.some(
        (child) =>
          child.shadowRoot ||
          child.hasAttribute('is') ||
          child.hasAttribute('tabindex') ||
          child.hasAttribute('popover') ||
          child.hasAttribute('role') ||
          child.getAttribute('focusable') === 'true' ||
          child.localName.includes('-')
      )
    )
      return reject(element)
    const style = getComputedStyle(element)
    if (
      style.visibility !== 'visible' ||
      style.display === 'none' ||
      !effectsAreAbsent(style) ||
      !['hidden', 'clip'].includes(style.overflowX) ||
      !['hidden', 'clip'].includes(style.overflowY) ||
      !['', 'transparent', 'rgba(0, 0, 0, 0)'].includes(style.backgroundColor) ||
      !noEffect(style.backgroundImage) ||
      (style.backgroundBlendMode && style.backgroundBlendMode !== 'normal') ||
      (style.objectFit && style.objectFit !== 'fill') ||
      (style.imageRendering && style.imageRendering !== 'auto') ||
      !noEffect(style.borderImageSource) ||
      ![
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
        style.borderTopLeftRadius,
        style.borderTopRightRadius,
        style.borderBottomRightRadius,
        style.borderBottomLeftRadius,
        style.paddingTop,
        style.paddingRight,
        style.paddingBottom,
        style.paddingLeft,
      ].every(zero)
    )
      return reject(element)
    for (const node of [element, ...elements]) {
      for (const pseudo of ['::before', '::after'] as const) {
        const content = getComputedStyle(node, pseudo).content
        if (content && content !== 'none' && content !== 'normal') return reject(element)
      }
    }
    const viewBox = element
      .getAttribute('viewBox')
      ?.trim()
      .split(/[\s,]+/)
      .map(Number)
    if (!viewBox || viewBox.length !== 4 || !viewBox.every(Number.isFinite)) return reject(element)
    const [minX, minY, sourceWidth, sourceHeight] = viewBox
    if (
      minX === undefined ||
      minY === undefined ||
      !sourceWidth ||
      !sourceHeight ||
      sourceWidth <= 0 ||
      sourceHeight <= 0
    )
      return reject(element)
    const aspect = element.getAttribute('preserveAspectRatio')?.trim()
    if (aspect && aspect !== 'xMidYMid' && aspect !== 'xMidYMid meet') return reject(element)
    const shapes: Shape[] = []
    for (const child of elements) {
      const shape = inspectShape(child)
      if (!shape) return reject(element)
      shapes.push(shape)
    }
    const key = JSON.stringify([width, height, ratio, viewBox, shapes])
    const previous = cached.get(element)
    const pixelWidth = Math.ceil(width * ratio)
    const pixelHeight = Math.ceil(height * ratio)
    if (
      previous?.key === key &&
      previous.bitmap.width === pixelWidth &&
      previous.bitmap.height === pixelHeight
    )
      return { status: 'ready', bitmap: previous.bitmap, revision: previous.revision }

    // Construct every path before touching the previous canvas. A malformed
    // path or unsupported operation must not publish a partial new revision.
    const paths = shapes.map((shape) => {
      const path = shape.geometry.kind === 'path' ? new Path2D(shape.geometry.d) : new Path2D()
      if (shape.geometry.kind === 'circle')
        path.arc(shape.geometry.cx, shape.geometry.cy, shape.geometry.radius, 0, Math.PI * 2)
      return path
    })
    const reusable = previous && previous.revision < Number.MAX_SAFE_INTEGER ? previous : undefined
    const canvas = reusable?.bitmap ?? document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) return reject(element)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    const scale = Math.min(width / sourceWidth, height / sourceHeight)
    const offsetX = (width - sourceWidth * scale) / 2
    const offsetY = (height - sourceHeight * scale) / 2
    context.save()
    try {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, pixelWidth, pixelHeight)
      context.scale(ratio, ratio)
      context.beginPath()
      context.rect(0, 0, width, height)
      context.clip()
      context.translate(offsetX, offsetY)
      context.scale(scale, scale)
      context.translate(-minX, -minY)
      for (const [index, shape] of shapes.entries()) {
        const path = paths[index]
        if (!path) throw new Error('SVG path unavailable')
        if (shape.fill) {
          context.globalAlpha = shape.fill.opacity
          context.fillStyle = shape.fill.color
          context.fill(path, shape.fillRule)
        }
        if (shape.stroke && shape.stroke.width > 0) {
          context.globalAlpha = shape.stroke.opacity
          context.strokeStyle = shape.stroke.color
          context.lineWidth = shape.stroke.width
          context.lineCap = shape.stroke.lineCap
          context.lineJoin = shape.stroke.lineJoin
          context.miterLimit = shape.stroke.miterLimit
          context.setLineDash(shape.stroke.dash)
          context.lineDashOffset = shape.stroke.dashOffset
          context.stroke(path)
        }
      }
    } finally {
      context.restore()
    }
    const revision = reusable ? reusable.revision + 1 : 0
    cached.set(element, { key, bitmap: canvas, revision })
    return { status: 'ready', bitmap: canvas, revision }
  } catch {
    return reject(element)
  }
}
