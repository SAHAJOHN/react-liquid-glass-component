import { describe, expect, it } from 'vitest'
import { nearestSlotIndex, scrubRatio } from '../segments/pointer'

describe('segment pointer geometry', () => {
  it('finds the nearest slot at boundaries and outside the track', () => {
    const track = { left: 100, width: 300, count: 3 }
    expect(nearestSlotIndex(99, track)).toBe(0)
    expect(nearestSlotIndex(100, track)).toBe(0)
    expect(nearestSlotIndex(199, track)).toBe(0)
    expect(nearestSlotIndex(200, track)).toBe(1)
    expect(nearestSlotIndex(399, track)).toBe(2)
    expect(nearestSlotIndex(600, track)).toBe(2)
  })

  it('returns slot center ratios in step units', () => {
    const track = { left: 0, width: 300, count: 3 }
    expect(scrubRatio(50, track)).toBeCloseTo(0)
    expect(scrubRatio(150, track)).toBeCloseTo(100)
    expect(scrubRatio(250, track)).toBeCloseTo(200)
  })

  it('clamps inside the item centers between the first and last slot', () => {
    const track = { left: 0, width: 300, count: 3 }
    expect(scrubRatio(10, track)).toBeGreaterThan(-10)
    expect(scrubRatio(290, track)).toBeLessThan(210)
    expect(scrubRatio(50, track)).toBeCloseTo(0)
    expect(scrubRatio(250, track)).toBeCloseTo(200)
  })

  it('rubber-bands past both ends monotonically and within maxPx', () => {
    const track = { left: 0, width: 300, count: 3 }
    const band = { maxPx: 12, factor: 0.55 }
    const near = scrubRatio(-20, track, band)
    const far = scrubRatio(-80, track, band)
    const veryFar = scrubRatio(-400, track, band)
    expect(far).toBeLessThan(near)
    expect(veryFar).toBeLessThanOrEqual(far)
    // item width is 100; max rubber is 12px, which is 12% in ratio units.
    expect(veryFar).toBeGreaterThanOrEqual(-12 - 1e-9)
    const rightNear = scrubRatio(320, track, band)
    const rightFar = scrubRatio(480, track, band)
    expect(rightFar).toBeGreaterThan(rightNear)
    expect(rightFar).toBeLessThanOrEqual(212 + 1e-9)
  })

  it('shifts geometry by the padding and ignores zero tracks', () => {
    const track = { left: 100, width: 300, count: 3, paddingPx: 4 }
    expect(nearestSlotIndex(104, track)).toBe(0)
    expect(nearestSlotIndex(103, track)).toBe(0)
    expect(nearestSlotIndex(202, track)).toBe(1)
    expect(scrubRatio(104 + (300 - 8) / 6, track)).toBeCloseTo(0)
    expect(nearestSlotIndex(50, { left: 0, width: 0, count: 3 })).toBe(0)
    expect(scrubRatio(50, { left: 0, width: 100, count: 0 })).toBe(0)
  })
})
