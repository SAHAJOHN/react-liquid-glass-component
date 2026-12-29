/** Node budget including the stacking context root, matching the snapshot limit. */
export const DEFAULT_STACKING_ORDER_MAX_NODES = 600

export type StackingOrderLayer = 'root' | 'negative' | 'flow' | 'zero' | 'positive'

export type StackingOrderUnsupportedReason =
  | 'invalid-input'
  | 'stacking-context-not-proven'
  | 'invalid-z-index'
  | 'z-index-without-stacking-context'
  | 'escaping-through-clipped-ancestor'
  | 'pseudo-stacking-unproven'
  | 'custom-element-unproven'
  | 'shadow-content-unproven'
  | 'top-layer-content-unproven'
  | 'order-modified-document-order-unproven'
  | 'node-budget-exceeded'
  | 'style-unavailable'
  | 'unsupported-element'

/**
 * One participant of the proven stacking context. Entries that create a
 * stacking context are boundaries. Their descendants belong to that inner
 * context and never appear in this plan.
 */
export interface OrderedPaint {
  element: Element
  layer: StackingOrderLayer
  /** Stacking level inside the context. Flow and auto participants use 0. */
  level: number
  /** Preorder position under the context. The context itself is 0. */
  documentOrder: number
  /** Index in `items` after sorting. */
  order: number
  /** True when the element starts a stacking context or a proven atomic leaf. */
  boundary: boolean
  /** True when a boundary participant reaches this context through non-context ancestors. */
  escapesContext: boolean
  /** Ancestors between the context and this participant, outermost first. Empty unless escaping. */
  intermediates: readonly Element[]
  shadowHost: boolean
}

export interface StackingOrderInput {
  context: Element
  /**
   * The compiler stacking-context predicate. The planner trusts it as the
   * proof oracle for group effects such as opacity, transforms and filters.
   */
  createsContext: (element: Element, style: CSSStyleDeclaration) => boolean
  readStyle?: (element: Element, pseudo?: string | null) => CSSStyleDeclaration
  shouldSkip?: (element: Element) => boolean
  /** Elements visited including the context. Defaults to 600. */
  maxNodes?: number
}

interface StackingOrderProvenPlan {
  proven: true
  context: Element
  items: readonly OrderedPaint[]
  nodeCount: number
  maxNodes: number
}

interface StackingOrderUnprovenPlan {
  proven: false
  context: Element | null
  items: readonly []
  reason: string
  code: StackingOrderUnsupportedReason
  nodeCount: number
  maxNodes: number
}

export type StackingOrderPlan = StackingOrderProvenPlan | StackingOrderUnprovenPlan

export function isStackingOrderProven(plan: StackingOrderPlan): plan is StackingOrderProvenPlan {
  return plan.proven
}

/** Elements in proven paint order, or an empty list when the plan is unproven. */
export function stackingOrderElements(plan: StackingOrderPlan): readonly Element[] {
  return plan.proven ? plan.items.map((item) => item.element) : []
}

const layerRanks: Record<StackingOrderLayer, number> = {
  root: 0,
  negative: 1,
  flow: 2,
  zero: 3,
  positive: 4,
}

type OrderKey = Pick<OrderedPaint, 'layer' | 'level' | 'documentOrder'>

/**
 * CSS paint layer, then stacking level for negative and positive layers,
 * then document order. Equal levels never fall back to registration order.
 */
export function compareOrderedPaint(a: OrderKey, b: OrderKey): number {
  const layer = layerRanks[a.layer] - layerRanks[b.layer]
  if (layer) return layer
  if (a.layer === 'negative' || a.layer === 'positive') {
    const level = a.level - b.level
    if (level) return level
  }
  return a.documentOrder - b.documentOrder
}

const omitted = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE'])

interface Ancestor {
  element: Element
  style: CSSStyleDeclaration
}

type Draft = Omit<OrderedPaint, 'order'>

/**
 * Plan the paint order of the participants of one proven stacking context.
 *
 * Direct and escaping boundary participants are sorted by layer and level.
 * Flow and positioned-auto participants keep document order in their layers.
 * Descendants of a boundary participant are excluded. Any case the order
 * cannot represent returns `proven: false` with no items, so the caller
 * keeps its existing native fallback instead of approximating the order.
 */
export function planStackingOrder(input: StackingOrderInput): StackingOrderPlan {
  const context = input?.context as Element | undefined
  const maxNodes = input?.maxNodes ?? DEFAULT_STACKING_ORDER_MAX_NODES
  let nodeCount = 0
  const unproven = (
    code: StackingOrderUnsupportedReason,
    reason: string
  ): StackingOrderPlan => ({
    proven: false,
    context: context && typeof context.tagName === 'string' ? context : null,
    items: [],
    reason,
    code,
    nodeCount,
    maxNodes,
  })
  if (!context || typeof context.tagName !== 'string')
    return unproven('invalid-input', 'Stacking context must be an element')
  if (typeof input?.createsContext !== 'function')
    return unproven('invalid-input', 'Stacking context predicate is required')
  if (!Number.isSafeInteger(maxNodes) || maxNodes <= 0)
    return unproven('invalid-input', 'Stacking order node budget must be a positive integer')
  if (!(context instanceof HTMLElement) && !(context instanceof SVGSVGElement))
    return unproven('unsupported-element', 'Stacking context must be an HTML or SVG root element')

  const readStyle =
    input.readStyle ??
    ((element: Element, pseudo?: string | null) => getComputedStyle(element, pseudo ?? undefined))
  const shouldSkip = input.shouldSkip ?? (() => false)
  const createsContext = input.createsContext

  let failure: { code: StackingOrderUnsupportedReason; reason: string } | null = null
  const abort = (code: StackingOrderUnsupportedReason, reason: string) => {
    if (!failure) failure = { code, reason }
  }
  const pendingFailure = (): { code: StackingOrderUnsupportedReason; reason: string } | null =>
    failure

  const read = (element: Element, pseudo?: string): CSSStyleDeclaration | null => {
    try {
      return readStyle(element, pseudo)
    } catch {
      abort('style-unavailable', `Styles cannot be read for ${element.tagName}`)
      return null
    }
  }
  const creates = (element: Element, style: CSSStyleDeclaration): boolean | null => {
    try {
      return createsContext(element, style)
    } catch {
      abort('style-unavailable', `Stacking context cannot be checked for ${element.tagName}`)
      return null
    }
  }

  const contextStyle = read(context)
  const readFailure = pendingFailure()
  if (readFailure) return unproven(readFailure.code, readFailure.reason)
  if (!contextStyle) return unproven('style-unavailable', 'Stacking context styles cannot be read')
  const contextCreates = creates(context, contextStyle)
  const contextFailure = pendingFailure()
  if (contextFailure) return unproven(contextFailure.code, contextFailure.reason)
  if (!contextCreates)
    return unproven(
      'stacking-context-not-proven',
      'The supplied element does not establish a stacking context'
    )
  if (context.shadowRoot)
    return unproven(
      'shadow-content-unproven',
      'A stacking context root with a shadow root needs composed-tree entries first'
    )
  if (context.tagName.includes('-') || context.hasAttribute('is'))
    return unproven(
      'custom-element-unproven',
      'A custom-element stacking context without an open shadow root cannot be proven'
    )

  const drafts: Draft[] = [
    {
      element: context,
      layer: 'root',
      level: 0,
      documentOrder: 0,
      boundary: true,
      escapesContext: false,
      intermediates: [],
      shadowHost: false,
    },
  ]
  nodeCount = 1
  let nextOrder = 1

  const transparentIntermediate = (style: CSSStyleDeclaration): boolean => {
    try {
      const webkitMask = style.getPropertyValue('-webkit-mask-image').trim()
      return (
        ['visible', 'unset', ''].includes(style.overflowX) &&
        ['visible', 'unset', ''].includes(style.overflowY) &&
        (!style.clipPath || style.clipPath === 'none') &&
        (!style.maskImage || style.maskImage === 'none') &&
        (!style.mixBlendMode || style.mixBlendMode === 'normal') &&
        (!webkitMask || webkitMask === 'none')
      )
    } catch {
      return false
    }
  }

  const hasEscapingPseudo = (element: Element): boolean => {
    if (
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement
    )
      return false
    for (const pseudo of ['::before', '::after'] as const) {
      const style = read(element, pseudo)
      if (failure) return false
      if (!style) return false
      const content = style.content?.trim()
      if (!content || content === 'none' || content === 'normal') continue
      const zIndex = style.zIndex?.trim()
      if (!zIndex || zIndex === 'auto') continue
      if (!/^-?\d+$/.test(zIndex)) return true
      const level = Number(zIndex)
      if (Number.isSafeInteger(level) && level !== 0) return true
    }
    return false
  }

  const visit = (
    element: Element,
    intermediates: readonly Ancestor[],
    parentStyle: CSSStyleDeclaration
  ) => {
    if (failure) return
    if (omitted.has(element.tagName.toUpperCase()) || shouldSkip(element)) return
    nodeCount += 1
    if (nodeCount > maxNodes) {
      abort('node-budget-exceeded', `Stacking subtree exceeds ${maxNodes} element nodes`)
      return
    }
    const documentOrder = nextOrder++
    if (!(element instanceof HTMLElement) && !(element instanceof SVGSVGElement)) return

    const style = read(element)
    if (failure) return
    if (!style) return
    const displayContents = style.display === 'contents'
    if (style.display === 'none' || element.hasAttribute('hidden')) return

    if (
      (element.tagName === 'DIALOG' && element.hasAttribute('open')) ||
      element.hasAttribute('popover')
    ) {
      abort(
        'top-layer-content-unproven',
        `Top layer content ${element.tagName} escapes stacking order`
      )
      return
    }

    const svgRoot = element instanceof SVGSVGElement
    const shadowRoot = svgRoot ? null : (element.shadowRoot ?? null)
    if (shadowRoot && element.childElementCount > 0) {
      abort(
        'shadow-content-unproven',
        `Slotted light content of ${element.tagName} participates outside this traversal`
      )
      return
    }
    if (displayContents && shadowRoot) {
      abort('shadow-content-unproven', `Shadow host ${element.tagName} has no provable box`)
      return
    }
    if (displayContents && svgRoot) {
      abort('unsupported-element', 'An SVG root with display contents cannot be ordered atomically')
      return
    }
    if (
      !svgRoot &&
      !shadowRoot &&
      (element.tagName.includes('-') || element.hasAttribute('is'))
    ) {
      abort(
        'custom-element-unproven',
        `${element.tagName} has no open shadow root, so its internal stacking cannot be proven`
      )
      return
    }

    const parentDisplay = parentStyle.display
    const flexOrGridItem = parentDisplay.includes('flex') || parentDisplay.includes('grid')
    const positioned = style.position !== 'static'
    const rawZ = style.zIndex?.trim() ?? ''
    let level = 0
    if ((positioned || flexOrGridItem) && rawZ && rawZ !== 'auto') {
      if (!/^-?\d+$/.test(rawZ) || !Number.isSafeInteger(Number(rawZ))) {
        abort('invalid-z-index', `${element.tagName} has an unproven z-index '${rawZ}'`)
        return
      }
      level = Number(rawZ)
    }

    if (flexOrGridItem) {
      const rawOrder = style.order?.trim()
      if (rawOrder && rawOrder !== 'normal' && Number(rawOrder) !== 0) {
        abort(
          'order-modified-document-order-unproven',
          `${element.tagName} order changes flex or grid paint order`
        )
        return
      }
    }

    const boundaryContext = creates(element, style)
    if (failure) return
    if (boundaryContext === null) return
    // A contents box has no paint of its own, so its children keep
    // participating in this context instead of stopping at the element.
    const boundary = !displayContents && (boundaryContext || Boolean(shadowRoot) || svgRoot)
    if (level !== 0 && !boundary) {
      abort(
        'z-index-without-stacking-context',
        `${element.tagName} has z-index ${level} without a stacking context`
      )
      return
    }

    const escapes = boundary && intermediates.length > 0
    if (escapes && intermediates.some((ancestor) => !transparentIntermediate(ancestor.style))) {
      abort(
        'escaping-through-clipped-ancestor',
        `${element.tagName} escapes through an ancestor that clips or groups its paint`
      )
      return
    }

    if (!boundary && hasEscapingPseudo(element)) {
      abort(
        'pseudo-stacking-unproven',
        `${element.tagName} has generated content with an escaping z-index`
      )
      return
    }
    if (failure) return

    if (!displayContents) {
      const layer: StackingOrderLayer = boundary
        ? level < 0
          ? 'negative'
          : level > 0
            ? 'positive'
            : 'zero'
        : positioned
          ? 'zero'
          : 'flow'
      drafts.push({
        element,
        layer,
        level: boundary ? level : 0,
        documentOrder,
        boundary,
        escapesContext: escapes,
        intermediates: escapes ? intermediates.map((ancestor) => ancestor.element) : [],
        shadowHost: Boolean(shadowRoot),
      })
    }
    if (boundary) return

    const childIntermediates = [...intermediates, { element, style }]
    for (const child of Array.from(element.children)) {
      visit(child, childIntermediates, style)
      if (failure) return
    }
  }

  for (const child of Array.from(context.children)) {
    visit(child, [], contextStyle)
    const childFailure = pendingFailure()
    if (childFailure) return unproven(childFailure.code, childFailure.reason)
  }
  const finalFailure = pendingFailure()
  if (finalFailure) return unproven(finalFailure.code, finalFailure.reason)

  const items = [...drafts].sort(compareOrderedPaint).map((draft, order) => ({ ...draft, order }))
  return { proven: true, context, items, nodeCount, maxNodes }
}
