import { inspectImageFilter, paintCanvasFilter, supportsCanvasFilter } from './image-filter'

/** Amount is a unitless ratio, except `hue-rotate` whose amount is in degrees. */
export interface SupportedFilterFunction {
  kind: 'brightness' | 'contrast' | 'saturate' | 'grayscale' | 'sepia' | 'invert' | 'hue-rotate'
  amount: number
}

export interface ElementFilterPlan {
  functions: SupportedFilterFunction[]
  filterString: string
  supportsCanvasFilter: boolean
  status: 'ready' | 'unsupported'
}

const supportedKinds = new Set<string>([
  'brightness',
  'contrast',
  'saturate',
  'grayscale',
  'sepia',
  'invert',
  'hue-rotate',
])

function amountInRange(kind: string, amount: number): boolean {
  if (!Number.isFinite(amount)) return false
  if (kind === 'hue-rotate') return true
  if (kind === 'grayscale' || kind === 'sepia' || kind === 'invert')
    return amount >= 0 && amount <= 1
  return amount >= 0 && amount <= 10
}

function unsupportedPlan(canFilter: boolean): ElementFilterPlan {
  return { functions: [], filterString: '', supportsCanvasFilter: canFilter, status: 'unsupported' }
}

function parseCanonicalFunctions(canonical: string): SupportedFilterFunction[] | null {
  const functions: SupportedFilterFunction[] = []
  for (const token of canonical.split(' ')) {
    const match = /^([a-z-]+)\((-?(?:\d+\.?\d*|\.\d+))(deg|rad|grad|turn)?\)$/i.exec(token)
    if (!match?.[1] || !match[2]) return null
    const kind = match[1].toLowerCase()
    if (!supportedKinds.has(kind)) return null
    const value = Number.parseFloat(match[2])
    let amount = value
    if (kind === 'hue-rotate') {
      const unit = (match[3] ?? 'deg').toLowerCase()
      if (unit === 'rad') amount = (value * 180) / Math.PI
      else if (unit === 'grad') amount = value * 0.9
      else if (unit === 'turn') amount = value * 360
      amount = Number(amount.toFixed(4))
    }
    if (!amountInRange(kind, amount)) return null
    functions.push({ kind: kind as SupportedFilterFunction['kind'], amount })
  }
  return functions.length ? functions : null
}

function formatAmount(amount: number): string {
  return String(Number(amount.toFixed(4)))
}

function serializeFunctions(functions: readonly SupportedFilterFunction[]): string {
  return functions
    .map((fn) =>
      fn.kind === 'hue-rotate'
        ? `hue-rotate(${formatAmount(fn.amount)}deg)`
        : `${fn.kind}(${formatAmount(fn.amount)})`
    )
    .join(' ')
}

/**
 * Parses a leaf element filter chain against the same bounds as image filters.
 * The `brightness(0) invert(1)` chain stays ready without Canvas 2D filter
 * support because it paints through the `source-in` path instead.
 */
export function inspectElementFilter(value: string): ElementFilterPlan {
  if (typeof value !== 'string') return unsupportedPlan(false)
  const canFilter = supportsCanvasFilter()
  const canonical = inspectImageFilter(value)
  if (!canonical) return unsupportedPlan(canFilter)
  const functions = parseCanonicalFunctions(canonical)
  if (!functions) return unsupportedPlan(canFilter)
  return {
    functions,
    filterString: canonical,
    supportsCanvasFilter: canFilter,
    status: canFilter || canonical === 'brightness(0) invert(1)' ? 'ready' : 'unsupported',
  }
}

export function paintElementFilter(
  source: HTMLCanvasElement,
  plan: ElementFilterPlan
): HTMLCanvasElement | null {
  if (
    !source ||
    !plan ||
    plan.status !== 'ready' ||
    !Array.isArray(plan.functions) ||
    !plan.functions.length
  )
    return null
  for (const fn of plan.functions) {
    if (!fn || !supportedKinds.has(fn.kind) || !amountInRange(fn.kind, fn.amount)) return null
  }
  return paintCanvasFilter(source, serializeFunctions(plan.functions))
}
