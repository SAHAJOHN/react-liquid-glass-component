import type { GlassStudioProps } from '../studio-props'

/** Upper bound for the displacement along either axis, in CSS pixels. */
export function studioShift({ refDistance, refFactor, refDispersion }: GlassStudioProps) {
  return (
    1.414213562 *
    1000 *
    refDistance *
    Math.sqrt(Math.max(0, refFactor * refFactor - 1)) *
    (1 + 0.02 * refDispersion)
  )
}

/** Extra apron a demagnifying body lens needs past the pane edge, in CSS pixels. */
export function studioBodyTravel(magnification: number | undefined, width: number, height: number) {
  const mag = Math.max(0.4, Math.min(2, magnification ?? 1))
  if (!(mag < 1)) return 0
  return 0.5 * Math.max(width, height) * (1 / mag - 1)
}

export function blurRadius(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(200, Math.round(value))) : 1
}

/**
 * Kernel radius for a managed pane. The iOS Regular material adds a
 * size-scaled baseline frost; Clear and explicit larger radii stay as authored.
 */
export function effectiveStudioBlurRadius(
  value: number,
  lensProfile: 'studio' | 'ios' | undefined,
  lensMaterial: 'regular' | 'clear' | undefined,
  width: number,
  height: number
) {
  const requested = blurRadius(value)
  if (lensProfile !== 'ios' || lensMaterial === 'clear') return requested
  const minSide = Math.min(width, height)
  const baseline = Math.max(3, Math.min(10, Math.round(minSide * 0.07)))
  return Math.max(requested, baseline)
}

/** Paired taps are identical in the WebGL and WebGPU blur passes. */
export function kernel(radius: number) {
  const weights: number[] = []
  const sigma = radius / 3
  let sum = 0
  for (let index = 0; index <= radius; index += 1) {
    const weight = radius === 0 ? 1 : Math.exp((-0.5 * index * index) / (sigma * sigma))
    weights.push(weight)
    sum += index === 0 ? weight : 2 * weight
  }
  const pairs = new Float32Array(200)
  let count = 0
  for (let index = 1; index <= radius; index += 2) {
    const a = weights[index] ?? 0
    const b = weights[index + 1] ?? 0
    pairs[count * 2] = index + b / (a + b)
    pairs[count * 2 + 1] = (a + b) / sum
    count += 1
  }
  return { center: (weights[0] ?? 1) / sum, pairs, count }
}
