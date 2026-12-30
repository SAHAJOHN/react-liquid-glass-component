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

const CONTAIN_FIXED_TOKENS = new Set(['paint', 'layout', 'strict', 'content'])
const WILL_CHANGE_FIXED_TOKENS = new Set([
  'transform',
  'translate',
  'rotate',
  'scale',
  'perspective',
  'filter',
  'backdrop-filter',
  'contain',
])
const MAX_DESCENDANT_VISITS = 512
const MAX_OFFSET_PARENT_STEPS = 128

function trimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function readDirectProperty(
  style: CSSStyleDeclaration | null | undefined,
  property: string
): string {
  try {
    if (!style) return ''
    const record = style as unknown as Record<string, unknown>
    return trimmedString(record[property])
  } catch {
    return ''
  }
}

function readCustomProperty(style: CSSStyleDeclaration | null | undefined, name: string): string {
  try {
    if (!style || typeof style.getPropertyValue !== 'function') return ''
    return trimmedString(style.getPropertyValue(name))
  } catch {
    return ''
  }
}

function hasValue(value: string): boolean {
  const normalized = value.trim().toLowerCase()
  return normalized !== '' && normalized !== 'none'
}

function normalizedPosition(style: CSSStyleDeclaration | null | undefined): string {
  return readDirectProperty(style, 'position').toLowerCase()
}

export function createsFixedContainingBlock(style: CSSStyleDeclaration): boolean {
  if (!style) return false

  try {
    const transformLike = ['transform', 'translate', 'rotate', 'scale', 'perspective', 'filter']
    for (const property of transformLike) {
      if (hasValue(readDirectProperty(style, property))) return true
    }
  } catch {
    // Fall through to the remaining groups; each read is already guarded.
  }

  try {
    if (hasValue(readDirectProperty(style, 'backdropFilter'))) return true
    if (hasValue(readCustomProperty(style, 'backdrop-filter'))) return true
    if (hasValue(readCustomProperty(style, '-webkit-backdrop-filter'))) return true
  } catch {
    // Continue with the token-based groups below.
  }

  try {
    const contain = readDirectProperty(style, 'contain').toLowerCase()
    if (contain) {
      const tokens = contain.split(/\s+/).filter(Boolean)
      if (tokens.some((token) => CONTAIN_FIXED_TOKENS.has(token))) return true
    }
  } catch {
    // Continue with the remaining groups below.
  }

  try {
    const contentVisibility = readDirectProperty(style, 'contentVisibility').toLowerCase()
    if (contentVisibility !== '' && contentVisibility !== 'visible') return true
  } catch {
    // Continue with the will-change group below.
  }

  try {
    const willChange = readDirectProperty(style, 'willChange').toLowerCase()
    if (willChange) {
      const tokens = willChange
        .split(',')
        .map((token) => token.trim())
        .filter(Boolean)
      if (tokens.some((token) => WILL_CHANGE_FIXED_TOKENS.has(token))) return true
    }
  } catch {
    return false
  }

  return false
}

export function createsAbsoluteContainingBlock(style: CSSStyleDeclaration): boolean {
  try {
    if (createsFixedContainingBlock(style)) return true
  } catch {
    // Position below is still evaluated defensively.
  }
  const position = normalizedPosition(style)
  return position !== '' && position !== 'static'
}

export function proveContainingBlock3D(input: ContainingBlock3DProofInput): ContainingBlock3DProof {
  let fixed = true
  let absolute = true
  let perspectiveRoot = false
  let reason: string | undefined

  try {
    if (!input || typeof input !== 'object') {
      return {
        fixed: false,
        absolute: false,
        perspectiveRoot: false,
        reason: 'Containing block proof requires a 3D root element',
      }
    }

    const root = input.root as Element | null | undefined
    if (
      !root ||
      typeof root !== 'object' ||
      typeof root.querySelectorAll !== 'function' ||
      !root.children
    ) {
      return {
        fixed: false,
        absolute: false,
        perspectiveRoot: false,
        reason: 'Containing block proof requires a 3D root element',
      }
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

    const setReason = (message: string) => {
      if (reason === undefined) reason = message
    }
    const failFixed = (message: string) => {
      fixed = false
      setReason(message)
    }
    const failAbsolute = (message: string) => {
      absolute = false
      setReason(message)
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

    const rootStyle = safeReadStyle(root)
    if (!rootStyle) {
      failFixed('Containing block styles cannot be read')
      failAbsolute('Containing block styles cannot be read')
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
        failFixed('The capture root does not contain the 3D root')
        failAbsolute('The capture root does not contain the 3D root')
      } else if (rootStyle) {
        const rootPosition = normalizedPosition(rootStyle)
        if (rootPosition === 'fixed') {
          const search = findNearestAncestor(
            root.parentElement,
            captureRoot,
            createsFixedContainingBlock
          )
          if (search.unreadable) {
            failFixed('Containing block styles cannot be read')
          } else if (!search.found) {
            failFixed('Fixed placement of the 3D root has no containing block inside the capture')
          }
        } else if (rootPosition === 'absolute') {
          const search = findNearestAncestor(
            root.parentElement,
            captureRoot,
            createsAbsoluteContainingBlock
          )
          if (search.unreadable) {
            failAbsolute('Containing block styles cannot be read')
          } else if (!search.found) {
            failAbsolute(
              'Absolute placement of the 3D root has no containing block inside the capture'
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
        failFixed('Containing block styles cannot be read')
        failAbsolute('Containing block styles cannot be read')
      }
    }
    pushChildren(root)

    let visits = 0
    let budgetExceeded = false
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
        failFixed('Containing block styles cannot be read')
        failAbsolute('Containing block styles cannot be read')
        pushChildren(element)
        continue
      }

      if (readDirectProperty(style, 'display').toLowerCase() === 'none') continue

      pushChildren(element)

      const position = normalizedPosition(style)
      if (position === 'fixed') {
        const search = findNearestAncestor(element.parentElement, root, createsFixedContainingBlock)
        if (search.unreadable) {
          failFixed('Containing block styles cannot be read')
        } else if (!search.found) {
          failFixed('Fixed descendant has no proven containing block')
        } else if (search.found !== root) {
          failFixed('Fixed descendant is anchored to an inner containing block')
        }
        if (!reachesRoot(element)) {
          failFixed('Fixed descendant placement is not measurable in the 3D root')
        }
      } else if (position === 'absolute') {
        const search = findNearestAncestor(
          element.parentElement,
          root,
          createsAbsoluteContainingBlock
        )
        if (search.unreadable) {
          failAbsolute('Containing block styles cannot be read')
        } else if (!search.found) {
          failAbsolute('Absolute descendant is anchored outside the 3D root')
        }
        if (!reachesRoot(element)) {
          failAbsolute('Absolute descendant placement is not measurable in the 3D root')
        }
      }
    }

    if (budgetExceeded) {
      fixed = false
      absolute = false
      perspectiveRoot = false
      setReason('Containing block proof exceeds the node budget')
    }

    return reason === undefined
      ? { fixed, absolute, perspectiveRoot }
      : { fixed, absolute, perspectiveRoot, reason }
  } catch {
    return {
      fixed: false,
      absolute: false,
      perspectiveRoot: false,
      reason: reason ?? 'Containing block proof could not be completed',
    }
  }
}
