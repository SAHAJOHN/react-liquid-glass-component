import type { SamplingWatch, SceneRect } from './types'

export type SamplingRelation = 'inside' | 'outside' | 'invalid'

export function validSamplingRegion(region: SceneRect | undefined): region is SceneRect {
  return !!(
    region &&
    [region.x, region.y, region.width, region.height].every(Number.isFinite) &&
    region.width > 0 &&
    region.height > 0 &&
    Number.isFinite(region.x + region.width) &&
    Number.isFinite(region.y + region.height)
  )
}

/** Rectangles use viewport CSS pixels; one pixel protects raster boundary coverage. */
export function samplingRelation(rect: SceneRect, region: SceneRect | undefined): SamplingRelation {
  if (
    !validSamplingRegion(region) ||
    ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
    rect.width <= 0 ||
    rect.height <= 0 ||
    ![rect.x + rect.width, rect.y + rect.height].every(Number.isFinite)
  )
    return 'invalid'
  return rect.x + rect.width < region.x - 1 ||
    rect.y + rect.height < region.y - 1 ||
    rect.x > region.x + region.width + 1 ||
    rect.y > region.y + region.height + 1
    ? 'outside'
    : 'inside'
}

/** Outside only when the rectangle misses every valid sampling region. */
export function samplingRelationToRegions(
  rect: SceneRect,
  regions: readonly SceneRect[] | undefined
): SamplingRelation {
  if (!regions?.length) return 'invalid'
  const relations = regions.map((region) => samplingRelation(rect, region))
  if (relations.includes('invalid')) return 'invalid'
  return relations.includes('inside') ? 'inside' : 'outside'
}

/** Native element bounds are viewport-relative, including fixed and transformed elements. */
export function samplingBoundaryChanged(
  host: HTMLElement,
  watches: readonly SamplingWatch[],
  region: SceneRect | undefined,
  regions?: readonly SceneRect[]
): boolean {
  if (!watches.length) return false
  try {
    for (const { element, relation, outsets } of watches) {
      if (!element.isConnected || !host.contains(element)) return true
      const bounds = element.getBoundingClientRect()
      if (
        ![bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isFinite) ||
        bounds.width <= 0 ||
        bounds.height <= 0
      )
        return true
      if (
        outsets !== undefined &&
        (!outsets ||
          ![outsets.top, outsets.right, outsets.bottom, outsets.left].every(
            (value) => Number.isFinite(value) && value >= 0
          ))
      )
        return true
      const left = outsets?.left ?? 0
      const top = outsets?.top ?? 0
      const right = outsets?.right ?? 0
      const bottom = outsets?.bottom ?? 0
      const next = samplingRelationToRegions(
        {
          x: bounds.left - left,
          y: bounds.top - top,
          width: bounds.width + left + right,
          height: bounds.height + top + bottom,
        },
        regions ?? (region ? [region] : undefined)
      )
      if (next === 'invalid' || next !== relation) return true
    }
    return false
  } catch {
    return true
  }
}
