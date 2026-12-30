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

function trimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function readDirectProperty(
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

export function normalizedPosition(style: CSSStyleDeclaration | null | undefined): string {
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
