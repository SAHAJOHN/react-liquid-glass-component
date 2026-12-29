import type { SceneRect } from './types'

/** Element budget matching the container snapshot limit, including the traversal root. */
export const DEFAULT_SHADOW_TRAVERSAL_MAX_NODES = 600

export type ShadowStyleScope = 'document' | 'shadow'

export type ShadowTraversalUnsupportedReason =
  | 'invalid-input'
  | 'node-budget-exceeded'
  | 'closed-shadow-root-unprovable'
  | 'custom-element-unproven'
  | 'slot-assignment-unprovable'
  | 'duplicate-composed-node'
  | 'host-geometry-unprovable'
  | 'style-unavailable'

/** Minimal geometry the traversal reads. `x`/`y` win over `left`/`top` when both exist. */
export interface ShadowRectLike {
  x?: number
  y?: number
  left?: number
  top?: number
  width: number
  height: number
}

export interface ShadowTraversalInput {
  root: Element
  /** Element nodes visited in the composed tree, including the root. Defaults to 600. */
  maxNodes?: number
  /** Paint styles only. The traversal never requests pseudo-element styles. */
  readStyle?: (element: Element) => CSSStyleDeclaration
  readRect?: (element: Element) => ShadowRectLike
  shouldSkip?: (element: Element) => boolean
}

/** One element in composed-tree order. Light children appear only through slot assignment. */
export interface ShadowComposedNode {
  element: Element
  /** Index in composed traversal order among returned entries. */
  order: number
  depth: number
  styleScope: ShadowStyleScope
  /** Nearest composed shadow host, or `null` outside every shadow tree. */
  host: Element | null
  /** Composed parent. Assigned nodes report their slot. Shadow roots report their host. */
  composedParent: Element | null
  rect: SceneRect | null
  /** Open shadow root when this element is a proven host. */
  shadowRoot: ShadowRoot | null
  /** True only for the assigned node itself, not for its descendants. */
  viaSlot: boolean
  slotName: string
}

export interface ShadowHostPlan {
  root: ShadowRoot
  host: Element
  styleScope: 'shadow'
  status: 'ready'
  order: number
  rect: SceneRect
}

interface ShadowTraversalReadyPlan {
  status: 'ready'
  root: Element
  entries: readonly ShadowComposedNode[]
  hosts: readonly ShadowHostPlan[]
  nodeCount: number
  maxNodes: number
}

interface ShadowTraversalUnsupportedPlan {
  status: 'unsupported'
  root: Element | null
  reason: ShadowTraversalUnsupportedReason
  detail: string
  entries: readonly []
  hosts: readonly []
  nodeCount: number
  maxNodes: number
}

export type ShadowTraversalPlan = ShadowTraversalReadyPlan | ShadowTraversalUnsupportedPlan

export function isShadowTraversalReady(
  plan: ShadowTraversalPlan
): plan is ShadowTraversalReadyPlan {
  return plan.status === 'ready'
}

const omitted = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE'])

interface ShadowContext {
  host: Element
  /** Style scope of the tree containing the host, where assigned light nodes live. */
  hostScope: ShadowStyleScope
  /** Host ancestor composed above this shadow tree, assigned nodes keep it. */
  outerHost: Element | null
}

interface VisitContext {
  depth: number
  styleScope: ShadowStyleScope
  host: Element | null
  composedParent: Element | null
  viaSlot: boolean
  slotName: string
  shadow: ShadowContext | null
}

function normalizeRect(value: ShadowRectLike | null | undefined): SceneRect | null {
  if (!value) return null
  const x = value.x ?? value.left
  const y = value.y ?? value.top
  const rect: SceneRect = {
    x: x ?? Number.NaN,
    y: y ?? Number.NaN,
    width: value.width,
    height: value.height,
  }
  if (
    ![rect.x, rect.y, rect.width, rect.height, rect.x + rect.width, rect.y + rect.height].every(
      Number.isFinite
    ) ||
    rect.width < 0 ||
    rect.height < 0
  )
    return null
  return rect
}

function assignedElementNodes(slot: Element): Node[] | null {
  const candidate = slot as HTMLSlotElement
  if (typeof candidate.assignedNodes !== 'function') return null
  try {
    return Array.from(candidate.assignedNodes({ flatten: false }))
  } catch {
    return null
  }
}

/**
 * Traverse the composed tree under `root` across open shadow roots and slots.
 *
 * Only paint styles and geometry are read. Form values, text content and
 * pseudo-element styles are never inspected, so protected controls stay safe
 * to walk. An unsupported result carries no entries. Callers must keep the
 * existing native fallback for it instead of painting a partial tree.
 */
export function planShadowTraversal(input: ShadowTraversalInput): ShadowTraversalPlan {
  const root = input?.root as Element | undefined
  const maxNodes = input?.maxNodes ?? DEFAULT_SHADOW_TRAVERSAL_MAX_NODES
  const unsupported = (
    reason: ShadowTraversalUnsupportedReason,
    detail: string,
    nodeCount: number
  ): ShadowTraversalPlan => ({
    status: 'unsupported',
    root: root && typeof root.tagName === 'string' ? root : null,
    reason,
    detail,
    entries: [],
    hosts: [],
    nodeCount,
    maxNodes,
  })
  if (!root || typeof root.tagName !== 'string')
    return unsupported('invalid-input', 'Shadow traversal root must be an element', 0)
  if (!Number.isSafeInteger(maxNodes) || maxNodes <= 0)
    return unsupported(
      'invalid-input',
      'Shadow traversal node budget must be a positive integer',
      0
    )

  const readStyle = input.readStyle ?? ((element: Element) => getComputedStyle(element))
  const readRect =
    input.readRect ?? ((element: Element) => element.getBoundingClientRect())
  const shouldSkip = input.shouldSkip ?? (() => false)

  const entries: ShadowComposedNode[] = []
  const hosts: ShadowHostPlan[] = []
  const visited = new Set<Element>()
  let nodeCount = 0
  let failure: { reason: ShadowTraversalUnsupportedReason; detail: string } | null = null
  const abort = (reason: ShadowTraversalUnsupportedReason, detail: string) => {
    if (!failure) failure = { reason, detail }
  }

  const safeRect = (element: Element): SceneRect | null => {
    try {
      return normalizeRect(readRect(element))
    } catch {
      return null
    }
  }

  const visit = (element: Element, context: VisitContext) => {
    if (failure) return
    if (omitted.has(element.tagName.toUpperCase()) || shouldSkip(element)) return
    nodeCount += 1
    if (nodeCount > maxNodes) {
      abort('node-budget-exceeded', `Composed tree exceeds ${maxNodes} element nodes`)
      return
    }
    if (visited.has(element)) {
      abort(
        'duplicate-composed-node',
        context.viaSlot
          ? 'One element is assigned through more than one slot position'
          : 'One element appears twice in the composed tree'
      )
      return
    }
    visited.add(element)

    let style: CSSStyleDeclaration
    try {
      style = readStyle(element)
    } catch {
      abort('style-unavailable', `Styles cannot be read for ${element.tagName}`)
      return
    }
    if (!style || style.display === 'none' || element.hasAttribute('hidden')) return

    const rect = safeRect(element)
    const shadowRoot = element.shadowRoot ?? null
    if (shadowRoot && shadowRoot.mode !== 'open') {
      abort('closed-shadow-root-unprovable', 'Only open shadow roots can be traversed')
      return
    }
    const customElement = element.tagName.includes('-') || element.hasAttribute('is')
    if (customElement && !shadowRoot) {
      abort(
        'custom-element-unproven',
        `${element.tagName} has no open shadow root, so a closed shadow root ` +
          'or undefined element cannot be ruled out'
      )
      return
    }

    const order = entries.length
    const ownSlotName =
      element.tagName === 'SLOT' ? (element.getAttribute('name') ?? '') : context.slotName
    entries.push({
      element,
      order,
      depth: context.depth,
      styleScope: context.styleScope,
      host: context.host,
      composedParent: context.composedParent,
      rect,
      shadowRoot,
      viaSlot: context.viaSlot,
      slotName: ownSlotName,
    })

    if (shadowRoot) {
      if (!rect) {
        abort('host-geometry-unprovable', `Host ${element.tagName} geometry cannot be read`)
        return
      }
      if (style.display === 'contents') {
        abort('host-geometry-unprovable', `Host ${element.tagName} has no provable box`)
        return
      }
      hosts.push({
        root: shadowRoot,
        host: element,
        styleScope: 'shadow',
        status: 'ready',
        order,
        rect,
      })
      // Light children render only where a slot assigns them. Walking them
      // here as well would paint unassigned content that browsers hide.
      for (const child of Array.from(shadowRoot.children)) {
        visit(child, {
          depth: context.depth + 1,
          styleScope: 'shadow',
          host: element,
          composedParent: element,
          viaSlot: false,
          slotName: '',
          shadow: { host: element, hostScope: context.styleScope, outerHost: context.host },
        })
        if (failure) return
      }
      return
    }

    const isSlot = element.tagName === 'SLOT'
    if (isSlot && context.shadow) {
      if (!rect) {
        abort('slot-assignment-unprovable', 'Slot geometry cannot be read')
        return
      }
      const assigned = assignedElementNodes(element)
      if (!assigned) {
        abort('slot-assignment-unprovable', 'Slot assignment cannot be read')
        return
      }
      const slotName = element.getAttribute('name') ?? ''
      const assignedElements = assigned.filter((node): node is Element => node.nodeType === 1)
      const targets = assigned.length ? assignedElements : Array.from(element.children)
      for (const target of targets) {
        if (assigned.length) {
          if (target.tagName === 'SLOT') {
            abort('slot-assignment-unprovable', 'Nested slot assignment cannot be flattened safely')
            return
          }
          visit(target, {
            depth: context.depth + 1,
            styleScope: context.shadow.hostScope,
            host: context.shadow.outerHost,
            composedParent: element,
            viaSlot: true,
            slotName,
            shadow: null,
          })
        } else {
          visit(target, {
            depth: context.depth + 1,
            styleScope: 'shadow',
            host: context.shadow.host,
            composedParent: element,
            viaSlot: false,
            slotName,
            shadow: context.shadow,
          })
        }
        if (failure) return
      }
      return
    }

    for (const child of Array.from(element.children)) {
      visit(child, {
        depth: context.depth + 1,
        styleScope: context.styleScope,
        host: context.host,
        composedParent: element,
        viaSlot: false,
        slotName: '',
        shadow: context.shadow,
      })
      if (failure) return
    }
  }

  try {
    visit(root, {
      depth: 0,
      styleScope: 'document',
      host: null,
      composedParent: null,
      viaSlot: false,
      slotName: '',
      shadow: null,
    })
  } catch {
    if (!failure)
      failure = { reason: 'style-unavailable', detail: 'Composed tree cannot be traversed safely' }
  }
  if (failure) return unsupported(failure.reason, failure.detail, nodeCount)
  return { status: 'ready', root, entries, hosts, nodeCount, maxNodes }
}
