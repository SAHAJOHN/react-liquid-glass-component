export type BackdropSource =
  | { kind: 'image'; element: HTMLImageElement }
  | { kind: 'video'; element: HTMLVideoElement }
  | { kind: 'canvas'; element: HTMLCanvasElement }
  | { kind: 'element'; element: HTMLElement }

/**
 * Mark an img, video or canvas element with `data-liquid-glass-backdrop` to
 * make it the refraction source for standalone glass above it. A generic
 * container can carry the marker when its plain background should be sampled.
 */
export const BACKDROP_ATTRIBUTE = 'data-liquid-glass-backdrop'

export function classifyBackdrop(element: HTMLElement): BackdropSource | null {
  if (element instanceof HTMLImageElement) return { kind: 'image', element }
  if (element instanceof HTMLVideoElement) return { kind: 'video', element }
  if (element instanceof HTMLCanvasElement) return { kind: 'canvas', element }
  if (element instanceof HTMLElement) return { kind: 'element', element }
  return null
}

function isPainted(element: HTMLElement): boolean {
  const style = getComputedStyle(element)
  return (
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    style.visibility !== 'collapse' &&
    Number.parseFloat(style.opacity || '1') > 0
  )
}

function sitsBehind(element: HTMLElement, glass: HTMLElement): boolean {
  if (element.contains(glass)) return true
  if (glass.contains(element)) return false
  return Boolean(element.compareDocumentPosition(glass) & Node.DOCUMENT_POSITION_FOLLOWING)
}

/**
 * Pick the topmost marked backdrop whose painted box contains the glass
 * center. Candidates are checked in document order, so the last match wins
 * deterministically when several marked elements overlap.
 */
export function resolveBackdropSource(glass: HTMLElement): BackdropSource | null {
  if (!glass.isConnected) return null
  const glassRect = glass.getBoundingClientRect()
  const centerX = glassRect.left + glassRect.width / 2
  const centerY = glassRect.top + glassRect.height / 2
  const candidates = Array.from(
    glass.ownerDocument.querySelectorAll<HTMLElement>(`[${BACKDROP_ATTRIBUTE}]`)
  )
  let match: HTMLElement | null = null
  for (const candidate of candidates) {
    if (candidate === glass || !candidate.isConnected || !isPainted(candidate)) continue
    if (!sitsBehind(candidate, glass)) continue
    const rect = candidate.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) continue
    if (centerX < rect.left || centerX > rect.right) continue
    if (centerY < rect.top || centerY > rect.bottom) continue
    match = candidate
  }
  return match ? classifyBackdrop(match) : null
}
