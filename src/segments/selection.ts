export type SegmentOrientation = 'horizontal' | 'vertical'
export type SegmentDirection = 'ltr' | 'rtl'
export type NavigationKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'

export interface SegmentNavigationState {
  index: number
  count: number
  orientation: SegmentOrientation
  direction: SegmentDirection
}

export function indexOfValue(
  values: readonly string[],
  value: string | null | undefined
): number {
  if (value === null || value === undefined) return -1
  return values.indexOf(value)
}

function wrap(value: number, count: number): number {
  return ((value % count) + count) % count
}

export function indexForKey(key: string, state: SegmentNavigationState): number | null {
  const { index, count, orientation, direction } = state
  if (count <= 0) return null
  switch (key) {
    case 'Home':
      return 0
    case 'End':
      return count - 1
    case 'ArrowLeft':
    case 'ArrowRight': {
      if (orientation !== 'horizontal') return null
      const forward = key === 'ArrowRight'
      const delta = forward === (direction === 'ltr') ? 1 : -1
      return wrap(index + delta, count)
    }
    case 'ArrowUp':
    case 'ArrowDown': {
      if (orientation !== 'vertical') return null
      const delta = key === 'ArrowDown' ? 1 : -1
      return wrap(index + delta, count)
    }
    default:
      return null
  }
}
