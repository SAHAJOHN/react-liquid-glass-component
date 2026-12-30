import {
  createsAbsoluteContainingBlock,
  createsFixedContainingBlock,
  normalizedPosition,
  readDirectProperty,
} from './containing-block'

export { createsAbsoluteContainingBlock, createsFixedContainingBlock } from './containing-block'

export interface ContainingBlock3DProof {
  fixed: boolean
  absolute: boolean
  perspectiveRoot: boolean
  reason?: string
}

export interface ContainingBlock3DProofInput {
  root: Element
  /** Outer capture boundary used to prove the root's own fixed/absolute placement. Defaults to root. */
  captureRoot?: Element | null
  /** Defaults to (element) => getComputedStyle(element). */
  readStyle?: (element: Element) => CSSStyleDeclaration
  /** Defaults to reading HTMLElement.offsetParent safely. */
  readOffsetParent?: (element: Element) => Element | null
}

export type PlacementTarget =
  | { kind: 'root'; anchor: Element }
  | { kind: 'inner'; anchor: Element; chain: readonly Element[] }
  | { kind: 'unanchored' }
  | { kind: 'invalid'; reason: string }

export interface FixedAnchorPlacement {
  /** Fixed descendant whose containing block is an inner ancestor. */
  descendant: Element
  /** Nearest fixed containing-block ancestor inside the 3D root. */
  anchor: Element
  /** Ancestor chain from the anchor to the 3D root, inclusive. */
  chain: readonly Element[]
}

export interface ContainingBlockPlacement {
  fixed: PlacementTarget
  absolute: PlacementTarget
  perspectiveRoot: boolean
  /** Every proven inner fixed anchor in traversal order. */
  innerFixedAnchors: readonly FixedAnchorPlacement[]
  /** Fixed descendants that resolve to the viewport instead of an anchor inside the root. */
  unanchoredFixedDescendants: readonly Element[]
  /** True when the 3D root is fixed and resolves to the viewport outside the capture. */
  fixedRootUnanchored: boolean
  reason?: string
}

export interface FixedRootPlacementProofInput extends ContainingBlock3DProofInput {
  /** Proves the capture root shares viewport coordinates. Defaults to false. */
  isViewportHost?: (captureRoot: Element) => boolean
}

export interface FixedRootPlacementProof {
  stable: boolean
  space: 'viewport' | 'fixed-host' | 'unanchored'
  reason?: string
}

const legacyReasons = new WeakMap<ContainingBlockPlacement, string>()
const MAX_DESCENDANT_VISITS = 512
const MAX_OFFSET_PARENT_STEPS = 128
const MAX_ANCHOR_CHAIN_STEPS = 128

const perspectiveOnlyBlockedProperties = [
  'transform',
  'translate',
  'rotate',
  'scale',
  'filter',
  'backdropFilter',
] as const

function hasValue(value: string): boolean {
  const normalized = value.trim().toLowerCase()
  return normalized !== '' && normalized !== 'none'
}

function createsOtherFixedContainingBlock(style: CSSStyleDeclaration): boolean {
  for (const property of perspectiveOnlyBlockedProperties) {
    if (hasValue(readDirectProperty(style, property))) return true
  }
  try {
    if (
      hasValue(readDirectProperty(style, 'backdropFilter')) ||
      hasValue(style.getPropertyValue('-webkit-backdrop-filter')) ||
      hasValue(style.getPropertyValue('backdrop-filter'))
    )
      return true
  } catch {
    // Fall through to the token groups below.
  }
  try {
    const contain = readDirectProperty(style, 'contain').toLowerCase()
    if (contain) {
      const tokens = contain.split(/\s+/).filter(Boolean)
      if (tokens.some((token) => ['paint', 'layout', 'strict', 'content'].includes(token)))
        return true
    }
  } catch {
    // Continue with content-visibility and will-change.
  }
  try {
    const contentVisibility = readDirectProperty(style, 'contentVisibility').toLowerCase()
    if (contentVisibility !== '' && contentVisibility !== 'visible') return true
  } catch {
    // Continue with will-change.
  }
  try {
    const willChange = readDirectProperty(style, 'willChange').toLowerCase()
    if (willChange) {
      const tokens = willChange
        .split(',')
        .map((token) => token.trim())
        .filter(Boolean)
      if (
        tokens.some((token) =>
          [
            'transform',
            'translate',
            'rotate',
            'scale',
            'perspective',
            'filter',
            'backdrop-filter',
            'contain',
          ].includes(token)
        )
      )
        return true
    }
  } catch {
    return false
  }
  return false
}

/**
 * True when the element creates a fixed containing block only through a valid
 * perspective value. Such an anchor is inert for 2D capture layout, so fixed
 * descendants inside a projected 3D capture keep proven root coordinates.
 */
export function createsFixedContainingBlockByPerspective(
  style: CSSStyleDeclaration | null | undefined
): boolean {
  if (!style) return false
  try {
    const perspective = readDirectProperty(style, 'perspective').toLowerCase()
    if (!perspective || perspective === 'none') return false
    const distance = Number.parseFloat(perspective)
    if (!Number.isFinite(distance) || distance <= 0) return false
    return !createsOtherFixedContainingBlock(style)
  } catch {
    return false
  }
}

export function proveContainingBlock3DPlacement(
  input: ContainingBlock3DProofInput
): ContainingBlockPlacement {
  const invalidPlacement = (message: string): ContainingBlockPlacement => {
    const placement: ContainingBlockPlacement = {
      fixed: { kind: 'invalid', reason: message },
      absolute: { kind: 'invalid', reason: message },
      perspectiveRoot: false,
      innerFixedAnchors: [],
      unanchoredFixedDescendants: [],
      fixedRootUnanchored: false,
      reason: message,
    }
    legacyReasons.set(placement, message)
    return placement
  }

  try {
    if (!input || typeof input !== 'object') {
      return invalidPlacement('Containing block proof requires a 3D root element')
    }

    const root = input.root as Element | null | undefined
    if (
      !root ||
      typeof root !== 'object' ||
      typeof root.querySelectorAll !== 'function' ||
      !root.children
    ) {
      return invalidPlacement('Containing block proof requires a 3D root element')
    }

    const captureRoot = input.captureRoot ?? root
    const readStyleFn: (element: Element) => CSSStyleDeclaration =
      typeof input.readStyle === 'function'
        ? input.readStyle
        : (element) => getComputedStyle(element)
    const readOffsetParentFn: (element: Element) => Element | null =
      typeof input.readOffsetParent === 'function'
        ? input.readOffsetParent
        : (element) => (element instanceof HTMLElement ? element.offsetParent : null)

    let fixedInvalid: string | undefined
    let fixedUnanchored = false
    let absoluteInvalid: string | undefined
    let absoluteUnanchored = false
    let absoluteInner: { anchor: Element; chain: readonly Element[] } | undefined
    let perspectiveRoot = false
    let legacyReason: string | undefined
    let reason: string | undefined
    let budgetExceeded = false
    let fixedRootUnanchored = false
    const innerFixedAnchors: FixedAnchorPlacement[] = []
    const unanchoredFixedDescendants: Element[] = []

    const setLegacyReason = (message: string) => {
      if (legacyReason === undefined) legacyReason = message
    }
    const setReason = (message: string) => {
      if (reason === undefined) reason = message
    }
    const failFixed = (message: string, kind: 'invalid' | 'unanchored' | 'inner') => {
      setLegacyReason(message)
      if (kind === 'invalid') {
        fixedInvalid ??= message
        setReason(message)
      } else if (kind === 'unanchored') {
        fixedUnanchored = true
        setReason(message)
      }
    }
    const failAbsolute = (message: string, kind: 'invalid' | 'unanchored') => {
      setLegacyReason(message)
      if (kind === 'invalid') {
        absoluteInvalid ??= message
        setReason(message)
      } else {
        absoluteUnanchored = true
        setReason(message)
      }
    }
    const safeReadStyle = (element: Element): CSSStyleDeclaration | null => {
      try {
        const style = readStyleFn(element)
        return style && typeof style === 'object' ? style : null
      } catch {
        return null
      }
    }
    const findNearestAncestor = (
      start: Element | null,
      boundary: Element,
      predicate: (style: CSSStyleDeclaration) => boolean
    ): { found: Element | null; unreadable: boolean } => {
      let current: Element | null = start
      while (current) {
        const ancestorStyle = safeReadStyle(current)
        if (!ancestorStyle) return { found: null, unreadable: true }
        let matches = false
        try {
          matches = predicate(ancestorStyle)
        } catch {
          matches = false
        }
        if (matches) return { found: current, unreadable: false }
        if (current === boundary) break
        let parent: Element | null = null
        try {
          parent = current.parentElement ?? null
        } catch {
          parent = null
        }
        current = parent
      }
      return { found: null, unreadable: false }
    }
    const reachesRoot = (descendant: Element): boolean => {
      let current: Element | null = descendant
      for (let step = 0; step < MAX_OFFSET_PARENT_STEPS; step += 1) {
        if (current === root) return true
        if (!current) return false
        let parent: Element | null = null
        try {
          parent = readOffsetParentFn(current) ?? null
        } catch {
          return false
        }
        if (!parent || parent === current) return false
        let contained = false
        try {
          contained =
            parent === root || (typeof root.contains === 'function' && root.contains(parent))
        } catch {
          return false
        }
        if (!contained) return false
        current = parent
      }
      return current === root
    }
    const anchorChainToRoot = (anchor: Element): readonly Element[] | null => {
      const chain: Element[] = []
      let current: Element | null = anchor
      for (let step = 0; step < MAX_ANCHOR_CHAIN_STEPS; step += 1) {
        if (!current) return null
        if (chain.includes(current)) return null
        chain.push(current)
        if (current === root) return chain
        let parent: Element | null = null
        try {
          parent = current.parentElement ?? null
        } catch {
          return null
        }
        current = parent
      }
      return null
    }

    const rootStyle = safeReadStyle(root)
    if (!rootStyle) {
      failFixed('Containing block styles cannot be read', 'invalid')
      failAbsolute('Containing block styles cannot be read', 'invalid')
      perspectiveRoot = false
    } else {
      perspectiveRoot = createsFixedContainingBlock(rootStyle)
    }

    if (captureRoot !== root) {
      let containsRoot = false
      try {
        containsRoot =
          Boolean(captureRoot) &&
          typeof captureRoot.contains === 'function' &&
          captureRoot.contains(root)
      } catch {
        containsRoot = false
      }
      if (!containsRoot) {
        failFixed('The capture root does not contain the 3D root', 'invalid')
        failAbsolute('The capture root does not contain the 3D root', 'invalid')
      } else if (rootStyle) {
        const rootPosition = normalizedPosition(rootStyle)
        if (rootPosition === 'fixed') {
          const search = findNearestAncestor(
            root.parentElement,
            captureRoot,
            createsFixedContainingBlock
          )
          if (search.unreadable) {
            failFixed('Containing block styles cannot be read', 'invalid')
          } else if (!search.found) {
            fixedRootUnanchored = true
            failFixed(
              'Fixed placement of the 3D root has no containing block inside the capture',
              'unanchored'
            )
          }
        } else if (rootPosition === 'absolute') {
          const search = findNearestAncestor(
            root.parentElement,
            captureRoot,
            createsAbsoluteContainingBlock
          )
          if (search.unreadable) {
            failAbsolute('Containing block styles cannot be read', 'invalid')
          } else if (!search.found) {
            failAbsolute(
              'Absolute placement of the 3D root has no containing block inside the capture',
              'unanchored'
            )
          }
        }
      }
    }

    const stack: Element[] = []
    const pushChildren = (element: Element) => {
      try {
        const children = element.children
        if (!children) return
        for (let index = 0; index < children.length; index += 1) {
          const child = children[index]
          if (child) stack.push(child)
        }
      } catch {
        failFixed('Containing block styles cannot be read', 'invalid')
        failAbsolute('Containing block styles cannot be read', 'invalid')
      }
    }
    pushChildren(root)

    let visits = 0
    while (stack.length > 0) {
      const element = stack.pop() as Element
      visits += 1
      if (visits > MAX_DESCENDANT_VISITS) {
        budgetExceeded = true
        break
      }

      let hiddenAttribute = false
      try {
        hiddenAttribute =
          typeof element.hasAttribute === 'function' ? element.hasAttribute('hidden') : false
      } catch {
        hiddenAttribute = false
      }
      if (hiddenAttribute) continue

      const style = safeReadStyle(element)
      if (!style) {
        failFixed('Containing block styles cannot be read', 'invalid')
        failAbsolute('Containing block styles cannot be read', 'invalid')
        pushChildren(element)
        continue
      }

      if (readDirectProperty(style, 'display').toLowerCase() === 'none') continue

      pushChildren(element)

      const position = normalizedPosition(style)
      if (position === 'fixed') {
        const search = findNearestAncestor(element.parentElement, root, createsFixedContainingBlock)
        if (search.unreadable) {
          failFixed('Containing block styles cannot be read', 'invalid')
        } else if (!search.found) {
          unanchoredFixedDescendants.push(element)
          failFixed('Fixed descendant has no proven containing block', 'unanchored')
        } else if (search.found !== root) {
          failFixed('Fixed descendant is anchored to an inner containing block', 'inner')
        }
        if (!reachesRoot(element)) {
          failFixed('Fixed descendant placement is not measurable in the 3D root', 'invalid')
        } else if (search.found && search.found !== root) {
          const chain = anchorChainToRoot(search.found)
          if (!chain) {
            failFixed('Fixed descendant placement is not measurable in the 3D root', 'invalid')
          } else if (!fixedInvalid && !fixedUnanchored) {
            innerFixedAnchors.push({
              descendant: element,
              anchor: search.found,
              chain,
            })
          }
        }
      } else if (position === 'absolute') {
        const search = findNearestAncestor(
          element.parentElement,
          root,
          createsAbsoluteContainingBlock
        )
        if (search.unreadable) {
          failAbsolute('Containing block styles cannot be read', 'invalid')
        } else if (!search.found) {
          failAbsolute('Absolute descendant is anchored outside the 3D root', 'unanchored')
        }
        if (!reachesRoot(element)) {
          failAbsolute('Absolute descendant placement is not measurable in the 3D root', 'invalid')
        } else if (search.found && search.found !== root && !absoluteInner) {
          const chain = anchorChainToRoot(search.found)
          if (!chain) {
            failAbsolute(
              'Absolute descendant placement is not measurable in the 3D root',
              'invalid'
            )
          } else {
            absoluteInner = { anchor: search.found, chain }
          }
        }
      }
    }

    if (budgetExceeded) {
      fixedInvalid = 'Containing block proof exceeds the node budget'
      absoluteInvalid = 'Containing block proof exceeds the node budget'
      perspectiveRoot = false
      fixedRootUnanchored = false
      innerFixedAnchors.length = 0
      unanchoredFixedDescendants.length = 0
      setLegacyReason('Containing block proof exceeds the node budget')
      setReason('Containing block proof exceeds the node budget')
    }

    const firstInnerAnchor = innerFixedAnchors[0]
    const fixed: PlacementTarget = fixedInvalid
      ? { kind: 'invalid', reason: fixedInvalid }
      : fixedUnanchored
        ? { kind: 'unanchored' }
        : firstInnerAnchor
          ? {
              kind: 'inner',
              anchor: firstInnerAnchor.anchor,
              chain: firstInnerAnchor.chain,
            }
          : { kind: 'root', anchor: root }
    const absolute: PlacementTarget = absoluteInvalid
      ? { kind: 'invalid', reason: absoluteInvalid }
      : absoluteUnanchored
        ? { kind: 'unanchored' }
        : absoluteInner
          ? { kind: 'inner', anchor: absoluteInner.anchor, chain: absoluteInner.chain }
          : { kind: 'root', anchor: root }
    const placement: ContainingBlockPlacement = {
      fixed,
      absolute,
      perspectiveRoot,
      innerFixedAnchors,
      unanchoredFixedDescendants,
      fixedRootUnanchored,
      ...(reason !== undefined ? { reason } : {}),
    }
    if (legacyReason !== undefined) legacyReasons.set(placement, legacyReason)
    return placement
  } catch {
    return invalidPlacement('Containing block proof could not be completed')
  }
}

export function proveFixedRootPlacement(
  input: FixedRootPlacementProofInput
): FixedRootPlacementProof {
  const unstable = (reason: string): FixedRootPlacementProof => ({
    stable: false,
    space: 'unanchored',
    reason,
  })
  try {
    if (!input || typeof input !== 'object')
      return unstable('Containing block proof requires a 3D root element')
    const root = input.root as Element | null | undefined
    if (
      !root ||
      typeof root !== 'object' ||
      typeof root.querySelectorAll !== 'function' ||
      !root.children
    )
      return unstable('Containing block proof requires a 3D root element')
    const captureRoot = input.captureRoot ?? root
    const readStyleFn: (element: Element) => CSSStyleDeclaration =
      typeof input.readStyle === 'function'
        ? input.readStyle
        : (element) => getComputedStyle(element)
    const safeReadStyle = (element: Element): CSSStyleDeclaration | null => {
      try {
        const style = readStyleFn(element)
        return style && typeof style === 'object' ? style : null
      } catch {
        return null
      }
    }
    const rootStyle = safeReadStyle(root)
    if (!rootStyle) return unstable('Containing block styles cannot be read')
    if (normalizedPosition(rootStyle) !== 'fixed') {
      return { stable: true, space: 'viewport' }
    }
    if (captureRoot === root) return { stable: true, space: 'fixed-host' }
    let containsRoot = false
    try {
      containsRoot =
        Boolean(captureRoot) &&
        typeof captureRoot.contains === 'function' &&
        captureRoot.contains(root)
    } catch {
      containsRoot = false
    }
    if (!containsRoot) return unstable('The capture root does not contain the 3D root')
    let foundHost = false
    let unreadable = false
    let current: Element | null = root.parentElement
    while (current) {
      const style = safeReadStyle(current)
      if (!style) {
        unreadable = true
        break
      }
      let matches = false
      try {
        matches = createsFixedContainingBlock(style)
      } catch {
        matches = false
      }
      if (matches) {
        foundHost = true
        break
      }
      if (current === captureRoot) break
      let parent: Element | null = null
      try {
        parent = current.parentElement ?? null
      } catch {
        parent = null
      }
      current = parent
    }
    if (unreadable) return unstable('Containing block styles cannot be read')
    if (foundHost) return { stable: true, space: 'fixed-host' }
    let viewportHost = false
    try {
      viewportHost =
        rootStyle !== null &&
        typeof input.isViewportHost === 'function' &&
        input.isViewportHost(captureRoot) === true
    } catch {
      viewportHost = false
    }
    if (viewportHost) return { stable: true, space: 'viewport' }
    return unstable('Fixed placement of the 3D root has no containing block inside the capture')
  } catch {
    return unstable('Containing block proof could not be completed')
  }
}

export function proveContainingBlock3D(input: ContainingBlock3DProofInput): ContainingBlock3DProof {
  const placement = proveContainingBlock3DPlacement(input)
  const fixed = placement.fixed.kind === 'root'
  const absolute = placement.absolute.kind === 'root' || placement.absolute.kind === 'inner'
  const legacyReason = legacyReasons.get(placement)
  return legacyReason === undefined
    ? { fixed, absolute, perspectiveRoot: placement.perspectiveRoot }
    : { fixed, absolute, perspectiveRoot: placement.perspectiveRoot, reason: legacyReason }
}
