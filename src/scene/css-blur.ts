/** Parse one resolved CSS Gaussian blur in pixels, including CSSOM exponent notation. */
export function parseCssBlur(value: string | undefined): number | null {
  const match = /^blur\(\s*([+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)px\s*\)$/i.exec(
    value?.trim() ?? ''
  )
  if (!match?.[1]) return null
  const sigma = Number(match[1])
  return Number.isFinite(sigma) && sigma >= 0 && sigma <= 64 ? sigma : null
}
