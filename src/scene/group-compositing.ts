import {
  isSupportedBackdropOps,
  MAX_BACKDROP_FILTER_OPS,
  type BackdropOperation,
  type BackdropOperationKind,
} from './backdrop-filter'
import { planMixBlend, type MixBlendMode } from './mix-blend-plan'
import { DEFAULT_STACKING_ORDER_MAX_NODES } from './stacking-order'
import { planSpriteBlur } from './sprite-blur-pass'
import {
  planLeafTransform,
  transformBounds,
  type SceneTransform2D,
  type TransformPoint,
} from './transform2d'
import type { SceneRect } from './types'

export interface GroupFilterEffect {
  kind: 'filter'
  sigma: number
  ops: readonly BackdropOperation[]
}

export interface GroupBlendEffect {
  kind: 'blend'
  mode: MixBlendMode
}

export interface GroupTransformEffect {
  kind: 'transform'
  /** Effective matrix with the transform origin already wrapped in. */
  matrix: SceneTransform2D
  origin: TransformPoint
  /** Rect fed into the transform. This is the halo-expanded rect when a blur filter is present. */
  sourceBounds: SceneRect
  transformedBounds: SceneRect
}

export type GroupEffectPlan = GroupFilterEffect | GroupBlendEffect | GroupTransformEffect

/**
 * Isolation proof for one group. Every field is a pass flag.
 * `escaping` is true only when no descendant escapes the group.
 * `bounds` covers the rect budget and the node budget together.
 */
export interface GroupIsolationProof {
  stackingContext: boolean
  backdropRootFree: boolean
  shadowFree: boolean
  escaping: boolean
  bounds: boolean
  reason?: string
}

export interface GroupCompositingInput {
  element: HTMLElement
  root: HTMLElement
  space: 'document' | 'viewport'
  /** The element's own border box before group effects. */
  bounds: SceneRect
  rasterScale: number
  /** Defaults to 4096. */
  maxTextureSize?: number
  /** Defaults to 2,000,000 and never exceeds it here. */
  maxPixels?: number
  /** Untransformed border box for transform origin math. Falls back to style size, then `bounds`. */
  localSize?: { width: number; height: number }
  /** Defaults to `getComputedStyle`. The element style is read once per plan. */
  readStyle?: (element: Element) => CSSStyleDeclaration
  createsContext?: (element: Element, style: CSSStyleDeclaration) => boolean
  hasBackdropRootBetween?: (element: Element, root: HTMLElement) => boolean
  containsGlass?: (element: Element) => boolean
  shouldSkip?: (element: Element) => boolean
  /** Element nodes including the element itself. Defaults to 600. */
  maxNodes?: number
  /**
   * Caller-proven isolated backdrop for blend. When omitted, derivation walks
   * ancestors at or below `root`, excluding the element itself.
   */
  isolatedBackdrop?: boolean
  /** Defaults to the element's computed `filter`. */
  filterValue?: string
  /** Defaults to the element's computed `mix-blend-mode`. */
  mixBlendModeValue?: string
  /** Caller-proven 3D containing block owns fixed descendants inside the group. */
  allowFixedDescendants?: boolean
}

export interface GroupCompositingPlan {
  status: 'ready' | 'unsupported'
  effects: readonly GroupEffectPlan[]
  /** Pre-effect source rect. Null unless the plan is ready. */
  sourceBounds: SceneRect | null
  /** Output rect after every effect. Null unless the plan is ready. */
  bounds: SceneRect | null
  rasterScale: number
  isolation: GroupIsolationProof
  reason?: string
}

const DEFAULT_MAX_TEXTURE_SIZE = 4096
const MAX_GROUP_PIXELS = 2_000_000
const MAX_GROUP_SIGMA = 200

const mixBlendModes = new Set<string>([
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
])

const protectedTags = new Set([
  'CANVAS',
  'VIDEO',
  'AUDIO',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'OPTION',
  'BUTTON',
])

const protectedRoles = new Set(['textbox', 'combobox', 'searchbox'])

const ratioLimits: Record<string, number> = {
  saturate: 4,
  brightness: 4,
  contrast: 4,
  grayscale: 1,
  sepia: 1,
  invert: 1,
}

// Mirrors the tokenization and value parsing in `backdrop-filter.ts`.
// The parsed operations are still validated through `isSupportedBackdropOps`.
const filterNumber = '[+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?'

function filterTokens(value: string): string[] | null {
  const tokens: string[] = []
  let depth = 0
  let current = ''
  for (const character of value) {
    if (character === '(') depth += 1
    else if (character === ')') depth -= 1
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

function ratioValue(raw: string, limit: number): number | null {
  const match = new RegExp(`^(${filterNumber})(%)?$`, 'i').exec(raw.trim())
  if (!match?.[1]) return null
  const amount = Number(match[1]) / (match[2] ? 100 : 1)
  return Number.isFinite(amount) && amount >= 0 && amount <= limit ? amount : null
}

function hueRotateDegrees(raw: string): number | null {
  const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(deg|rad|grad|turn)?$/i.exec(
    raw.trim()
  )
  if (!match?.[1]) return null
  const value = Number(match[1])
  if (!Number.isFinite(value)) return null
  const unit = (match[2] ?? 'deg').toLowerCase()
  const degrees =
    unit === 'rad'
      ? (value * 180) / Math.PI
      : unit === 'grad'
        ? value * 0.9
        : unit === 'turn'
          ? value * 360
          : value
  if (!Number.isFinite(degrees)) return null
  const rounded = Number((((degrees % 360) + 360) % 360).toFixed(4))
  return rounded === 360 ? 0 : rounded
}

/**
 * Parse a bounded group filter chain. Accepts a color-only chain, a blur-only
 * chain, or one leading `blur(...)` followed by up to eight color operations.
 * Blur after a color operation, a duplicate blur, unknown functions and
 * out-of-range values all return null so the caller keeps native rendering.
 */
export function parseGroupFilterChain(
  value: string
): { sigma: number; ops: readonly BackdropOperation[] } | null {
  try {
    if (typeof value !== 'string') return null
    const trimmed = value.trim()
    if (!trimmed || trimmed.toLowerCase() === 'none') return null
    const tokens = filterTokens(trimmed)
    if (!tokens?.length) return null
    let sigma = 0
    let blurSeen = false
    const ops: BackdropOperation[] = []
    for (const [index, token] of tokens.entries()) {
      const match = /^([a-z-]+)\(([^()]*)\)$/i.exec(token)
      const kind = match?.[1]?.toLowerCase()
      const raw = match?.[2]
      if (!kind || raw === undefined) return null
      if (kind === 'blur') {
        if (index !== 0 || blurSeen) return null
        const blur = new RegExp(`^(${filterNumber})px$`, 'i').exec(raw.trim())
        if (!blur?.[1]) return null
        const parsed = Number(blur[1])
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_GROUP_SIGMA) return null
        sigma = parsed
        blurSeen = true
        continue
      }
      if (kind === 'hue-rotate') {
        const amount = hueRotateDegrees(raw)
        if (amount === null) return null
        ops.push({ kind: kind as BackdropOperationKind, amount })
        continue
      }
      const limit = ratioLimits[kind]
      if (limit === undefined) return null
      const amount = ratioValue(raw, limit)
      if (amount === null) return null
      ops.push({ kind: kind as BackdropOperationKind, amount })
    }
    if (ops.length > MAX_BACKDROP_FILTER_OPS || !isSupportedBackdropOps(ops)) return null
    return { sigma, ops }
  } catch {
    return null
  }
}

interface StyleSnapshot {
  filter: string
  mixBlendMode: string
  transform: string
  translate: string
  rotate: string
  scale: string
  transformOrigin: string
  perspective: string
  transformStyle: string
  opacity: string
  width: string
  height: string
}

interface ResolvedLimits {
  rasterScale: number
  maxTextureSize: number
  maxPixels: number
  maxNodes: number
  valid: boolean
  invalidReason: string | null
}

interface ResolvedInput {
  element: Element | null
  root: Element | null
  elementStyle: CSSStyleDeclaration | null
  snapshot: StyleSnapshot
  filterValue: string
  mixBlendModeValue: string
  bounds: SceneRect | null
  spaceValid: boolean
  limits: ResolvedLimits
}

function isElementLike(value: unknown): value is Element {
  if (typeof value !== 'object' || value === null) return false
  const tagName = (value as Record<string, unknown>)['tagName']
  return typeof tagName === 'string' && tagName.length > 0
}

function copyRect(rect: SceneRect | null | undefined): SceneRect | null {
  if (!rect || typeof rect !== 'object') return null
  const { x, y, width, height } = rect
  if (![x, y, width, height].every(Number.isFinite)) return null
  return { x, y, width, height }
}

function resolveLimits(input: GroupCompositingInput | null | undefined): ResolvedLimits {
  const rasterRaw = typeof input?.rasterScale === 'number' ? input.rasterScale : Number.NaN
  const rasterValid = Number.isFinite(rasterRaw) && rasterRaw > 0
  const maxTextureRaw = input?.maxTextureSize ?? DEFAULT_MAX_TEXTURE_SIZE
  const maxTextureValid = Number.isSafeInteger(maxTextureRaw) && maxTextureRaw > 0
  const maxPixelsRaw = input?.maxPixels ?? MAX_GROUP_PIXELS
  const maxPixelsValid =
    typeof maxPixelsRaw === 'number' && Number.isFinite(maxPixelsRaw) && maxPixelsRaw > 0
  const maxNodesRaw = input?.maxNodes ?? DEFAULT_STACKING_ORDER_MAX_NODES
  const maxNodesValid = Number.isSafeInteger(maxNodesRaw) && maxNodesRaw > 0
  const valid = rasterValid && maxTextureValid && maxPixelsValid && maxNodesValid
  const invalidReason = valid
    ? null
    : !rasterValid
      ? 'Invalid raster scale for group compositing'
      : !maxTextureValid
        ? 'Invalid maxTextureSize for group compositing'
        : !maxPixelsValid
          ? 'Invalid maxPixels for group compositing'
          : 'Invalid maxNodes for group compositing'
  return {
    rasterScale: rasterValid ? rasterRaw : 1,
    maxTextureSize: maxTextureValid ? maxTextureRaw : DEFAULT_MAX_TEXTURE_SIZE,
    maxPixels: maxPixelsValid ? Math.min(maxPixelsRaw, MAX_GROUP_PIXELS) : MAX_GROUP_PIXELS,
    maxNodes: maxNodesValid ? maxNodesRaw : DEFAULT_STACKING_ORDER_MAX_NODES,
    valid,
    invalidReason,
  }
}

function safeReadStyle(
  input: GroupCompositingInput | null | undefined,
  element: Element
): CSSStyleDeclaration | null {
  try {
    const reader =
      typeof input?.readStyle === 'function'
        ? input.readStyle
        : (candidate: Element) => getComputedStyle(candidate)
    const style: unknown = reader(element)
    if (!style || typeof style !== 'object') return null
    return style as CSSStyleDeclaration
  } catch {
    return null
  }
}

function snapshotFromStyle(style: CSSStyleDeclaration | null): StyleSnapshot {
  const read = (get: () => string | undefined): string => {
    try {
      return get()?.trim() ?? ''
    } catch {
      return ''
    }
  }
  return {
    filter: read(() => style?.filter),
    mixBlendMode: read(() => style?.mixBlendMode),
    transform: read(() => style?.transform),
    translate: read(() => style?.translate),
    rotate: read(() => style?.rotate),
    scale: read(() => style?.scale),
    transformOrigin: read(() => style?.transformOrigin),
    perspective: read(() => style?.perspective),
    transformStyle: read(() => style?.transformStyle),
    opacity: read(() => style?.opacity),
    width: read(() => style?.width),
    height: read(() => style?.height),
  }
}

function normalize(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function isNoneish(value: string): boolean {
  return value === '' || value === 'none'
}

function opacityLessThanOne(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  const amount = trimmed.endsWith('%') ? Number(trimmed.slice(0, -1)) / 100 : Number(trimmed)
  return Number.isFinite(amount) && amount >= 0 && amount < 1
}

function hasTransformValue(snapshot: StyleSnapshot): boolean {
  return (
    !isNoneish(normalize(snapshot.transform)) ||
    !isNoneish(normalize(snapshot.translate)) ||
    !isNoneish(normalize(snapshot.rotate)) ||
    !isNoneish(normalize(snapshot.scale)) ||
    !isNoneish(normalize(snapshot.perspective)) ||
    normalize(snapshot.transformStyle) === 'preserve-3d'
  )
}

function ownEffectCreatesContext(
  snapshot: StyleSnapshot,
  filterValue: string,
  mixBlendModeValue: string
): boolean {
  const blend = normalize(mixBlendModeValue)
  return (
    !isNoneish(normalize(filterValue)) ||
    (blend !== '' && blend !== 'normal') ||
    hasTransformValue(snapshot) ||
    opacityLessThanOne(snapshot.opacity)
  )
}

function resolveInput(input: GroupCompositingInput | null | undefined): ResolvedInput {
  const element = isElementLike(input?.element) ? input.element : null
  const root = isElementLike(input?.root) ? input.root : null
  const elementStyle = element ? safeReadStyle(input, element) : null
  const snapshot = snapshotFromStyle(elementStyle)
  const filterValue =
    input?.filterValue === undefined
      ? snapshot.filter
      : typeof input.filterValue === 'string'
        ? input.filterValue
        : ''
  const mixBlendModeValue =
    input?.mixBlendModeValue === undefined
      ? snapshot.mixBlendMode
      : typeof input.mixBlendModeValue === 'string'
        ? input.mixBlendModeValue
        : ''
  return {
    element,
    root,
    elementStyle,
    snapshot,
    filterValue,
    mixBlendModeValue,
    bounds: copyRect(input?.bounds),
    spaceValid: input?.space === 'document' || input?.space === 'viewport',
    limits: resolveLimits(input),
  }
}

function safeTag(element: Element): string {
  try {
    return (element.tagName ?? '').toUpperCase()
  } catch {
    return ''
  }
}

function safeHasAttribute(element: Element, name: string): boolean {
  try {
    return typeof element.hasAttribute === 'function' ? element.hasAttribute(name) : false
  } catch {
    return false
  }
}

function safeGetAttribute(element: Element, name: string): string {
  try {
    return typeof element.getAttribute === 'function' ? (element.getAttribute(name) ?? '') : ''
  } catch {
    return ''
  }
}

function safeShadowRoot(element: Element): boolean {
  try {
    return Boolean((element as HTMLElement).shadowRoot)
  } catch {
    return true
  }
}

function safeGetPropertyValue(style: CSSStyleDeclaration, name: string): string {
  try {
    return typeof style.getPropertyValue === 'function'
      ? (style.getPropertyValue(name) ?? '').trim()
      : ''
  } catch {
    return ''
  }
}

function hasBackdropFilterValue(style: CSSStyleDeclaration): boolean {
  try {
    const standard = normalize(style.backdropFilter)
    if (!isNoneish(standard)) return true
    if (!isNoneish(normalize(safeGetPropertyValue(style, '-webkit-backdrop-filter')))) return true
    return !isNoneish(normalize(safeGetPropertyValue(style, 'backdrop-filter')))
  } catch {
    return true
  }
}

function hasMaskValue(style: CSSStyleDeclaration): boolean {
  try {
    if (!isNoneish(normalize(style.maskImage))) return true
    return !isNoneish(normalize(safeGetPropertyValue(style, '-webkit-mask-image')))
  } catch {
    return true
  }
}

function isProtectedDescendant(element: Element, tag: string): boolean {
  if (protectedTags.has(tag)) return true
  if (safeHasAttribute(element, 'contenteditable')) return true
  if (protectedRoles.has(normalize(safeGetAttribute(element, 'role')))) return true
  return (
    safeHasAttribute(element, 'data-liquid-glass-ignore') ||
    safeHasAttribute(element, 'data-liquid-glass-foreground') ||
    safeHasAttribute(element, 'data-liquid-glass-scene')
  )
}

function safePredicate(
  predicate: ((element: Element) => boolean) | undefined,
  element: Element
): boolean | null {
  if (typeof predicate !== 'function') return null
  try {
    return predicate(element) === true
  } catch {
    return null
  }
}

function boundsWithin(rect: SceneRect | null, limits: ResolvedLimits): boolean {
  if (!rect || !limits.valid) return false
  const { x, y, width, height } = rect
  if (![x, y, width, height, x + width, y + height].every(Number.isFinite)) return false
  if (width <= 0 || height <= 0) return false
  const pixelWidth = Math.ceil(width * limits.rasterScale)
  const pixelHeight = Math.ceil(height * limits.rasterScale)
  if (!Number.isSafeInteger(pixelWidth) || !Number.isSafeInteger(pixelHeight)) return false
  return (
    pixelWidth <= limits.maxTextureSize &&
    pixelHeight <= limits.maxTextureSize &&
    pixelWidth * pixelHeight <= limits.maxPixels
  )
}

function failedProof(reason: string): GroupIsolationProof {
  return {
    stackingContext: false,
    backdropRootFree: false,
    shadowFree: false,
    escaping: false,
    bounds: false,
    reason,
  }
}

function buildProof(
  input: GroupCompositingInput | null | undefined,
  resolved: ResolvedInput,
  boundsToCheck: SceneRect | null
): GroupIsolationProof {
  const { element, root, limits, snapshot } = resolved
  if (!element || !root)
    return failedProof('Group compositing requires an element and a capture root')

  const tag = safeTag(element)
  let stackingContext = false
  let stackingReason: string | undefined
  if (element === root) {
    stackingReason = 'Group effects on the capture root are not isolated'
  } else {
    const ownEffect = ownEffectCreatesContext(
      snapshot,
      resolved.filterValue,
      resolved.mixBlendModeValue
    )
    let predicateProved = false
    let predicateFailed = false
    if (typeof input?.createsContext === 'function' && resolved.elementStyle) {
      try {
        predicateProved = input.createsContext(element, resolved.elementStyle) === true
      } catch {
        predicateFailed = true
      }
    } else if (typeof input?.createsContext === 'function') {
      predicateFailed = true
    }
    stackingContext = predicateProved || ownEffect
    if (!stackingContext)
      stackingReason = predicateFailed
        ? `Stacking context cannot be checked for ${tag || 'element'}`
        : 'The element does not establish a stacking context'
  }

  let backdropRootFree = true
  let backdropReason: string | undefined
  if (typeof input?.hasBackdropRootBetween === 'function') {
    let between: boolean | null = null
    try {
      between = input.hasBackdropRootBetween(element, root as HTMLElement) === true
    } catch {
      between = null
    }
    if (between !== false) {
      backdropRootFree = false
      backdropReason =
        between === null
          ? 'A backdrop root between the element and its root cannot be proven absent'
          : 'A backdrop root sits between the element and its root'
    }
  }

  let shadowFree = true
  let shadowReason: string | undefined
  const noteShadow = (reason: string) => {
    shadowFree = false
    if (!shadowReason) shadowReason = reason
  }
  if (safeShadowRoot(element)) noteShadow(`The element ${tag || 'element'} has a shadow root`)
  else if (tag === 'SLOT') noteShadow('The element is a slot')
  else if (tag.includes('-') || safeHasAttribute(element, 'is'))
    noteShadow(`The element ${tag} is a custom element without proven shadow composition`)

  let escaping = true
  let escapingReason: string | undefined
  const noteEscaping = (reason: string) => {
    escaping = false
    if (!escapingReason) escapingReason = reason
  }

  if (isProtectedDescendant(element, tag))
    noteEscaping(`The element ${tag || 'element'} is protected content or live media`)

  const elementGlass = safePredicate(input?.containsGlass, element)
  if (elementGlass === null && typeof input?.containsGlass === 'function')
    noteEscaping('Glass panes inside the group cannot be checked')
  else if (elementGlass) noteEscaping('A glass pane sits inside the group')

  const elementSkipped = safePredicate(input?.shouldSkip, element)
  if (elementSkipped === null && typeof input?.shouldSkip === 'function')
    noteEscaping('Skipped descendants of the group cannot be checked')
  else if (elementSkipped) noteEscaping('The group element itself must be skipped')

  try {
    const active = element.ownerDocument?.activeElement
    if (active && typeof element.contains === 'function' && element.contains(active))
      noteEscaping('The active element sits inside the group')
  } catch {
    noteEscaping('The active element inside the group cannot be checked')
  }

  const maxNodes = limits.maxNodes
  let nodeCount = 1
  let nodeBudgetExceeded = false
  let nodeReason: string | undefined
  const stack: Element[] = []
  try {
    const children = Array.from(element.children ?? [])
    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index]
      if (child) stack.push(child)
    }
  } catch {
    noteEscaping('Descendants of the group cannot be enumerated')
  }

  while (stack.length) {
    const descendant = stack.pop()
    if (!descendant) continue
    nodeCount += 1
    if (nodeCount > maxNodes) {
      nodeBudgetExceeded = true
      nodeReason = `The group subtree exceeds ${maxNodes} element nodes`
      break
    }
    const descendantTag = safeTag(descendant)
    const label = descendantTag || 'descendant'

    if (safeShadowRoot(descendant)) noteShadow(`${label} has a shadow root`)
    else if (descendantTag === 'SLOT') noteShadow('A slot sits inside the group')
    else if (descendantTag.includes('-') || safeHasAttribute(descendant, 'is'))
      noteShadow(`${label} is a custom element without proven shadow composition`)

    const skipped = safePredicate(input?.shouldSkip, descendant)
    if (skipped === null && typeof input?.shouldSkip === 'function')
      noteEscaping('Skipped descendants of the group cannot be checked')
    else if (skipped) noteEscaping(`${label} inside the group must be skipped`)

    const glass = safePredicate(input?.containsGlass, descendant)
    if (glass === null && typeof input?.containsGlass === 'function')
      noteEscaping('Glass panes inside the group cannot be checked')
    else if (glass) noteEscaping('A glass pane sits inside the group')

    if (isProtectedDescendant(descendant, descendantTag))
      noteEscaping(`${label} inside the group is protected content or live media`)

    const descendantStyle = safeReadStyle(input, descendant)
    if (!descendantStyle) {
      noteEscaping(`Styles cannot be read for ${label} inside the group`)
    } else {
      if (hasBackdropFilterValue(descendantStyle)) {
        backdropRootFree = false
        if (!backdropReason) backdropReason = `${label} inside the group has a backdrop filter`
      }
      const descendantBlend = normalize(descendantStyle.mixBlendMode)
      if (descendantBlend !== '' && descendantBlend !== 'normal')
        noteEscaping('A nested mix-blend-mode sits inside the group')
      if (!input?.allowFixedDescendants && normalize(descendantStyle.position) === 'fixed')
        noteEscaping(`${label} inside the group is fixed-positioned`)
      const contentVisibility = normalize(
        descendantStyle.contentVisibility ||
          safeGetPropertyValue(descendantStyle, 'content-visibility')
      )
      if (contentVisibility && contentVisibility !== 'visible')
        noteEscaping(`${label} inside the group uses content-visibility`)
      if (hasMaskValue(descendantStyle))
        noteEscaping(`${label} inside the group uses an unsupported mask`)
    }

    try {
      const children = Array.from(descendant.children ?? [])
      for (let index = children.length - 1; index >= 0; index -= 1) {
        const child = children[index]
        if (child) stack.push(child)
      }
    } catch {
      noteEscaping('Descendants of the group cannot be enumerated')
    }
  }

  const boundsPass = !nodeBudgetExceeded && boundsWithin(boundsToCheck, limits)
  const boundsReason = !boundsPass
    ? (nodeReason ??
      limits.invalidReason ??
      'Group bounds are empty, non-finite or exceed the texture and pixel budgets')
    : undefined
  const reason =
    stackingReason ??
    (!backdropRootFree ? backdropReason : undefined) ??
    (!shadowFree ? shadowReason : undefined) ??
    (!escaping ? escapingReason : undefined) ??
    boundsReason
  const proof: GroupIsolationProof = {
    stackingContext,
    backdropRootFree,
    shadowFree,
    escaping,
    bounds: boundsPass,
  }
  const finalReason = reason ?? (!boundsPass ? boundsReason : undefined)
  if (finalReason) proof.reason = finalReason
  return proof
}

function isProofComplete(proof: GroupIsolationProof): boolean {
  return (
    proof.stackingContext &&
    proof.backdropRootFree &&
    proof.shadowFree &&
    proof.escaping &&
    proof.bounds
  )
}

function safeParent(element: Element): Element | null {
  try {
    return element.parentElement ?? null
  } catch {
    return null
  }
}

function deriveIsolatedBackdrop(
  input: GroupCompositingInput | null | undefined,
  resolved: ResolvedInput
): boolean {
  if (input?.isolatedBackdrop !== undefined) return input.isolatedBackdrop === true
  const { element, root } = resolved
  if (!element) return false
  let current = safeParent(element)
  while (current) {
    const isRoot = root !== null && current === root
    const ancestorStyle = safeReadStyle(input, current)
    let proved = false
    if (typeof input?.createsContext === 'function') {
      if (ancestorStyle) {
        try {
          proved = input.createsContext(current, ancestorStyle) === true
        } catch {
          proved = false
        }
      }
    } else if (ancestorStyle) {
      const ancestorSnapshot = snapshotFromStyle(ancestorStyle)
      proved =
        ownEffectCreatesContext(
          ancestorSnapshot,
          ancestorSnapshot.filter,
          ancestorSnapshot.mixBlendMode
        ) ||
        (isRoot &&
          (() => {
            try {
              return current === current.ownerDocument?.documentElement
            } catch {
              return false
            }
          })())
    }
    if (proved) return true
    if (isRoot) break
    current = safeParent(current)
  }
  return false
}

function isMixBlendMode(value: string): value is MixBlendMode {
  return mixBlendModes.has(value)
}

function parseCssLength(raw: string): number | null {
  const match =
    /^([+]?(?:\d+(?:\.\d*)?|\.\d+))px$/i.exec(raw.trim()) ??
    /^([+]?(?:\d+(?:\.\d*)?|\.\d+))$/.exec(raw.trim())
  if (!match?.[1]) return null
  const amount = Number(match[1])
  return Number.isFinite(amount) && amount > 0 ? amount : null
}

function resolveLocalSize(
  input: GroupCompositingInput | null | undefined,
  resolved: ResolvedInput,
  bounds: SceneRect
): { width: number; height: number } {
  const local = input?.localSize
  if (
    local &&
    Number.isFinite(local.width) &&
    Number.isFinite(local.height) &&
    local.width > 0 &&
    local.height > 0
  )
    return { width: local.width, height: local.height }
  const width = parseCssLength(resolved.snapshot.width)
  const height = parseCssLength(resolved.snapshot.height)
  if (width !== null && height !== null) return { width, height }
  return { width: bounds.width, height: bounds.height }
}

/**
 * Prove isolation for one element subtree. The returned flags are all pass
 * flags. `reason` names the first failed invariant in stacking, backdrop,
 * shadow, escaping, then bounds order.
 */
export function proveGroupIsolation(input: GroupCompositingInput): GroupIsolationProof {
  try {
    const resolved = resolveInput(input)
    return buildProof(input, resolved, resolved.bounds)
  } catch {
    return failedProof('Group isolation could not be proven')
  }
}

function unsupportedPlan(
  resolved: ResolvedInput,
  reason: string,
  proof?: GroupIsolationProof
): GroupCompositingPlan {
  const plan: GroupCompositingPlan = {
    status: 'unsupported',
    effects: [],
    sourceBounds: null,
    bounds: null,
    rasterScale: resolved.limits.rasterScale,
    isolation: proof ?? failedProof(reason),
    reason,
  }
  return plan
}

function planGroupCompositingInner(input: GroupCompositingInput): GroupCompositingPlan {
  const resolved = resolveInput(input)
  const { element, root, limits, snapshot } = resolved
  if (!element || !root) {
    const reason = 'Group compositing requires an element and a capture root'
    return unsupportedPlan(resolved, reason, failedProof(reason))
  }
  if (!resolved.spaceValid)
    return unsupportedPlan(
      resolved,
      'Invalid coordinate space for group compositing',
      buildProof(input, resolved, resolved.bounds)
    )
  if (!resolved.elementStyle)
    return unsupportedPlan(
      resolved,
      `Styles cannot be read for ${safeTag(element) || 'element'}`,
      buildProof(input, resolved, resolved.bounds)
    )
  if (!limits.valid)
    return unsupportedPlan(
      resolved,
      limits.invalidReason ?? 'Invalid limits for group compositing',
      buildProof(input, resolved, resolved.bounds)
    )

  const bounds = resolved.bounds
  if (!bounds || bounds.width <= 0 || bounds.height <= 0) {
    const proof = buildProof(input, resolved, bounds)
    return unsupportedPlan(
      resolved,
      proof.reason ?? 'Group bounds are empty, non-finite or exceed the texture and pixel budgets',
      proof
    )
  }

  const filterPresent = !isNoneish(normalize(resolved.filterValue))
  const mixBlendNorm = normalize(resolved.mixBlendModeValue)
  const blendPresent = mixBlendNorm !== '' && mixBlendNorm !== 'normal'
  const transformPresent = hasTransformValue(snapshot)
  if (!filterPresent && !blendPresent && !transformPresent) {
    const proof = buildProof(input, resolved, bounds)
    return unsupportedPlan(resolved, 'No group effect present on the element', proof)
  }

  let filterEffect: GroupFilterEffect | undefined
  let filteredBounds: SceneRect = { ...bounds }
  if (filterPresent) {
    const parsed = parseGroupFilterChain(resolved.filterValue)
    if (!parsed)
      return unsupportedPlan(
        resolved,
        `Unsupported group filter '${resolved.filterValue.trim()}'`,
        buildProof(input, resolved, bounds)
      )
    if (parsed.sigma > 0) {
      const blurPlan = planSpriteBlur({
        width: bounds.width,
        height: bounds.height,
        textureWidth: Math.ceil(bounds.width * limits.rasterScale),
        textureHeight: Math.ceil(bounds.height * limits.rasterScale),
        sigma: parsed.sigma,
        rasterScale: limits.rasterScale,
        maxTextureSize: limits.maxTextureSize,
      })
      if (blurPlan.status !== 'ready' || blurPlan.kind !== 'blur')
        return unsupportedPlan(
          resolved,
          blurPlan.status !== 'ready' ? blurPlan.reason : 'Sprite blur target exceeds safe size',
          buildProof(input, resolved, bounds)
        )
      filteredBounds = {
        x: bounds.x - blurPlan.insetX,
        y: bounds.y - blurPlan.insetY,
        width: blurPlan.width,
        height: blurPlan.height,
      }
    }
    filterEffect = { kind: 'filter', sigma: parsed.sigma, ops: parsed.ops }
  }

  let transformEffect: GroupTransformEffect | undefined
  let outputBounds: SceneRect = { ...filteredBounds }
  if (transformPresent) {
    const localSize = resolveLocalSize(input, resolved, bounds)
    const leaf = planLeafTransform({
      style: {
        transform: snapshot.transform,
        translate: snapshot.translate,
        rotate: snapshot.rotate,
        scale: snapshot.scale,
        transformOrigin: snapshot.transformOrigin,
        perspective: snapshot.perspective,
        transformStyle: snapshot.transformStyle,
      },
      localBounds: { x: 0, y: 0, width: localSize.width, height: localSize.height },
    })
    if (leaf.status !== 'ready')
      return unsupportedPlan(
        resolved,
        `Unsupported group transform (${leaf.reason})`,
        buildProof(input, resolved, bounds)
      )
    const hasHalo = filteredBounds.x !== bounds.x || filteredBounds.y !== bounds.y
    let transformed: SceneRect | null
    if (hasHalo) {
      const paintedFiltered = transformBounds(leaf.effectiveMatrix, {
        x: filteredBounds.x - bounds.x,
        y: filteredBounds.y - bounds.y,
        width: filteredBounds.width,
        height: filteredBounds.height,
      })
      transformed = paintedFiltered
        ? {
            x: bounds.x + paintedFiltered.x,
            y: bounds.y + paintedFiltered.y,
            width: paintedFiltered.width,
            height: paintedFiltered.height,
          }
        : null
    } else {
      transformed = {
        x: bounds.x + leaf.paintedBounds.x,
        y: bounds.y + leaf.paintedBounds.y,
        width: leaf.paintedBounds.width,
        height: leaf.paintedBounds.height,
      }
    }
    if (!transformed || !copyRect(transformed))
      return unsupportedPlan(
        resolved,
        'Unsupported group transform (invalid-transform)',
        buildProof(input, resolved, bounds)
      )
    transformEffect = {
      kind: 'transform',
      matrix: leaf.effectiveMatrix,
      origin: { x: leaf.origin.x, y: leaf.origin.y },
      sourceBounds: { ...filteredBounds },
      transformedBounds: { ...transformed },
    }
    outputBounds = transformed
  }

  let blendEffect: GroupBlendEffect | undefined
  if (blendPresent) {
    const isolatedBackdrop = deriveIsolatedBackdrop(input, resolved)
    const bounded = boundsWithin(outputBounds, limits)
    const blendPlan = planMixBlend({
      mode: mixBlendNorm,
      isolation: 'group',
      isolatedBackdrop,
      bounded,
    })
    if (blendPlan.status !== 'ready')
      return unsupportedPlan(
        resolved,
        blendPlan.reason ?? 'Blend requires an isolated backdrop',
        buildProof(input, resolved, outputBounds)
      )
    if (!isMixBlendMode(mixBlendNorm))
      return unsupportedPlan(
        resolved,
        `Unsupported mix-blend-mode '${mixBlendNorm}'`,
        buildProof(input, resolved, outputBounds)
      )
    blendEffect = { kind: 'blend', mode: mixBlendNorm }
  }

  const proof = buildProof(input, resolved, outputBounds)
  if (!isProofComplete(proof))
    return unsupportedPlan(resolved, proof.reason ?? 'Group isolation was not proven', proof)

  const effects: GroupEffectPlan[] = []
  if (filterEffect) effects.push(filterEffect)
  if (blendEffect) effects.push(blendEffect)
  if (transformEffect) effects.push(transformEffect)
  return {
    status: 'ready',
    effects,
    sourceBounds: { ...bounds },
    bounds: { ...outputBounds },
    rasterScale: limits.rasterScale,
    isolation: proof,
  }
}

/**
 * Plan every effect present on one element as one bounded group. A present
 * but unsupported effect, or any failed isolation invariant, returns an
 * unsupported plan with no effects so callers never paint a subset.
 */
export function planGroupCompositing(input: GroupCompositingInput): GroupCompositingPlan {
  try {
    return planGroupCompositingInner(input)
  } catch {
    let rasterScale = 1
    try {
      const raw = (input as GroupCompositingInput | null | undefined)?.rasterScale
      if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) rasterScale = raw
    } catch {
      rasterScale = 1
    }
    return {
      status: 'unsupported',
      effects: [],
      sourceBounds: null,
      bounds: null,
      rasterScale,
      isolation: failedProof('Group compositing could not be proven'),
      reason: 'Group compositing could not be proven',
    }
  }
}
