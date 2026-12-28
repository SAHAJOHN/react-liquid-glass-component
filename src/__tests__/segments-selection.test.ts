import { describe, expect, it } from 'vitest'
import { indexForKey, indexOfValue, type SegmentNavigationState } from '../segments/selection'

describe('segment selection core', () => {
  it('maps values to indexes and handles missing values', () => {
    const values = ['light', 'bold', 'max']
    expect(indexOfValue(values, 'bold')).toBe(1)
    expect(indexOfValue(values, null)).toBe(-1)
    expect(indexOfValue(values, undefined)).toBe(-1)
    expect(indexOfValue(values, 'missing')).toBe(-1)
  })

  it('wraps forward and backward arrows', () => {
    const base: SegmentNavigationState = {
      index: 2,
      count: 3,
      orientation: 'horizontal',
      direction: 'ltr',
    }
    expect(indexForKey('ArrowRight', base)).toBe(0)
    expect(indexForKey('ArrowLeft', base)).toBe(1)
    expect(indexForKey('ArrowRight', { ...base, index: 0 })).toBe(1)
  })

  it('handles Home and End with one and many items', () => {
    const many: SegmentNavigationState = {
      index: 1,
      count: 4,
      orientation: 'horizontal',
      direction: 'ltr',
    }
    expect(indexForKey('Home', many)).toBe(0)
    expect(indexForKey('End', many)).toBe(3)
    const one = { ...many, index: 0, count: 1 }
    expect(indexForKey('Home', one)).toBe(0)
    expect(indexForKey('End', one)).toBe(0)
    expect(indexForKey('ArrowRight', one)).toBe(0)
  })

  it('flips horizontal arrows under RTL only', () => {
    const rtl: SegmentNavigationState = {
      index: 1,
      count: 3,
      orientation: 'horizontal',
      direction: 'rtl',
    }
    expect(indexForKey('ArrowRight', rtl)).toBe(0)
    expect(indexForKey('ArrowLeft', rtl)).toBe(2)
    const verticalRtl: SegmentNavigationState = {
      index: 1,
      count: 3,
      orientation: 'vertical',
      direction: 'rtl',
    }
    expect(indexForKey('ArrowDown', verticalRtl)).toBe(2)
    expect(indexForKey('ArrowUp', verticalRtl)).toBe(0)
  })

  it('ignores perpendicular arrows and non-navigation keys', () => {
    const state: SegmentNavigationState = {
      index: 1,
      count: 3,
      orientation: 'horizontal',
      direction: 'ltr',
    }
    expect(indexForKey('ArrowUp', state)).toBeNull()
    expect(indexForKey('ArrowDown', state)).toBeNull()
    expect(indexForKey('Enter', state)).toBeNull()
    expect(indexForKey(' ', state)).toBeNull()
    expect(indexForKey('a', state)).toBeNull()
    expect(indexForKey('ArrowRight', { ...state, count: 0 })).toBeNull()
  })
})
