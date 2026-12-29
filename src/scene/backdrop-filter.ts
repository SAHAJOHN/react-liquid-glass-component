/** Backdrop operations implemented in order by the WebGL backdrop pass. */
export interface BackdropFilter {
  sigma: number
  saturation: number
  brightness: number
}

// CSS computed filter values are serialized as px and numbers/percentages.
// Keep the bounds finite and conservative for GPU arithmetic; unknown syntax
// must stay on the native rendering path.
const number = '[+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?'
const filter = new RegExp(
  `^blur\\(\\s*(${number})px\\s*\\)(?:\\s+saturate\\(\\s*(${number})(%)?\\s*\\))?(?:\\s+brightness\\(\\s*(${number})(%)?\\s*\\))?$`,
  'i'
)

export function parseBackdropFilter(value: string): BackdropFilter | null {
  const match = filter.exec(value.trim())
  if (!match?.[1]) return null
  const sigma = Number(match[1])
  const saturation = match[2] === undefined ? 1 : Number(match[2]) / (match[3] ? 100 : 1)
  const brightness = match[4] === undefined ? 1 : Number(match[4]) / (match[5] ? 100 : 1)
  if (
    ![sigma, saturation, brightness].every(Number.isFinite) ||
    sigma < 0 ||
    sigma > 200 ||
    saturation < 0 ||
    saturation > 4 ||
    brightness < 0 ||
    brightness > 4
  )
    return null
  return { sigma, saturation, brightness }
}

export type BackdropOperationKind =
  | 'saturate'
  | 'brightness'
  | 'contrast'
  | 'grayscale'
  | 'sepia'
  | 'invert'
  | 'hue-rotate'

/** Color operation after the blur, in written order. `hue-rotate` amount is degrees in `[0, 360)`. */
export interface BackdropOperation {
  kind: BackdropOperationKind
  amount: number
}

export interface BackdropFilterChain {
  sigma: number
  ops: readonly BackdropOperation[]
}

export const MAX_BACKDROP_FILTER_OPS = 8

const boundedKinds: Record<string, number> = {
  saturate: 4,
  brightness: 4,
  contrast: 4,
  grayscale: 1,
  sepia: 1,
  invert: 1,
}

/** Bounds shared by the parser and the WebGL pass for one ordered operation. */
export function isSupportedBackdropOperation(
  operation: BackdropOperation | undefined
): operation is BackdropOperation {
  if (!operation || typeof operation !== 'object') return false
  const { kind, amount } = operation
  if (!Number.isFinite(amount)) return false
  if (kind === 'hue-rotate') return amount >= 0 && amount < 360
  const limit = boundedKinds[kind]
  return limit !== undefined && amount >= 0 && amount <= limit
}

export function isSupportedBackdropOps(
  ops: readonly BackdropOperation[] | undefined
): ops is readonly BackdropOperation[] {
  return (
    Array.isArray(ops) &&
    ops.length <= MAX_BACKDROP_FILTER_OPS &&
    ops.every((operation) => isSupportedBackdropOperation(operation))
  )
}

/** Split a filter value on top-level whitespace so `blur( 12px )` stays one token. */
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
  const match = new RegExp(`^([+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?)(%)?$`, 'i').exec(
    raw.trim()
  )
  if (!match?.[1]) return null
  const amount = Number(match[1]) / (match[2] ? 100 : 1)
  return Number.isFinite(amount) && amount >= 0 && amount <= limit ? amount : null
}

function hueRotateDegrees(raw: string): number | null {
  const match =
    /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(deg|rad|grad|turn)?$/i.exec(raw.trim())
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
 * Parse a bounded ordered chain: one leading `blur(...)` followed by up to
 * eight color operations in written order. Anything outside that subset
 * returns `null` so the caller keeps the native rendering path.
 */
export function parseBackdropFilterChain(value: string): BackdropFilterChain | null {
  if (typeof value !== 'string') return null
  const tokens = filterTokens(value.trim())
  if (!tokens?.length || tokens.length > MAX_BACKDROP_FILTER_OPS + 1) return null
  let sigma: number | null = null
  const ops: BackdropOperation[] = []
  for (const [index, token] of tokens.entries()) {
    const match = /^([a-z-]+)\(([^()]*)\)$/i.exec(token)
    const raw = match?.[2]
    if (!match?.[1] || raw === undefined) return null
    const kind = match[1].toLowerCase()
    if (kind === 'blur') {
      if (index !== 0 || sigma !== null) return null
      const blur = new RegExp(`^([+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?)px$`, 'i').exec(
        raw.trim()
      )
      if (!blur?.[1]) return null
      const parsed = Number(blur[1])
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 200) return null
      sigma = parsed
      continue
    }
    if (sigma === null) return null
    if (kind === 'hue-rotate') {
      const amount = hueRotateDegrees(raw)
      if (amount === null) return null
      ops.push({ kind: kind as BackdropOperationKind, amount })
      continue
    }
    const limit = boundedKinds[kind]
    if (limit === undefined) return null
    const amount = ratioValue(raw, limit)
    if (amount === null) return null
    ops.push({ kind: kind as BackdropOperationKind, amount })
  }
  if (sigma === null) return null
  return { sigma, ops }
}
