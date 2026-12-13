import { describe, expect, it } from 'vitest'
import { createFrameCadence, promotionBudgetMs } from '../scene/frame-cadence'

const baseline = 1000 / 60

function clock() {
  const cadence = createFrameCadence()
  let time = 0
  cadence.observe(time)
  return {
    cadence,
    tick(delta: number) {
      time += delta
      return cadence.observe(time)
    },
  }
}

describe('frame cadence', () => {
  it.each([30, 60, 75, 90, 120, 144])('learns quantized %i Hz callbacks', (hz) => {
    const { cadence } = clock()
    for (let i = 1; i <= 40; i++) {
      const interval = cadence.observe(Math.round((i * 1000) / hz))
      if (i < 6) expect(interval).toBe(baseline)
      else {
        expect(Math.abs(interval - 1000 / hz)).toBeLessThan(0.15)
        if (hz === 120) expect(promotionBudgetMs(interval)).toBe(4)
      }
    }
  })

  it('ignores isolated bursts and alternating short and long 60 Hz frames', () => {
    const { tick } = clock()
    for (const delta of [16, 17, 16, 17, 16, 8, 8, 8, 8, 8, 42, 19, 20, 16]) {
      expect(tick(delta)).toBe(baseline)
    }
    for (let i = 0; i < 48; i++) expect(tick(i % 2 ? 26 : 7)).toBe(baseline)
  })

  it('does not mistake a cluster of short WebKit frames for a switch to a faster display', () => {
    const { tick } = clock()
    for (const delta of [15, 15, 15, 18, 14, 19, 15, 14, 16, 15, 14, 15, 15, 16, 15]) {
      expect(promotionBudgetMs(tick(delta))).toBe(8)
    }
  })

  it.each([70, 72])('recognizes steady %i Hz delivery near the 60 Hz noise band', (hz) => {
    const { cadence } = clock()
    for (let i = 1; i <= 32; i++) {
      const interval = cadence.observe(Math.round((i * 1000) / hz))
      if (i >= 8) expect(Math.abs(interval - 1000 / hz)).toBeLessThan(0.15)
    }
  })

  it('keeps detecting high cadence despite missed callbacks and duplicate timestamps', () => {
    const { tick } = clock()
    for (let i = 0; i < 32; i++) {
      const interval = tick([8, 9, 8, 41][i % 4]!)
      if (i >= 7) expect(interval).toBeCloseTo(1000 / 120)
      expect(tick(0)).toBe(interval)
    }
  })

  it('relearns faster and slower displays and forgets stale estimates during sustained jitter', () => {
    const { tick } = clock()
    for (const hz of [60, 120, 90, 144, 60, 120]) {
      for (let i = 0; i < 8; i++) tick(1000 / hz)
      expect(tick(1000 / hz)).toBeCloseTo(1000 / hz)
    }
    for (let i = 0; i < 16; i++) tick(i % 2 ? 26 : 7)
    expect(tick(17)).toBe(baseline)
  })

  it.each([NaN, Infinity, -1, 4, 2000])('restarts after a discontinuity at %s ms', (at) => {
    const { cadence, tick } = clock()
    for (let i = 0; i < 8; i++) tick(8)
    expect(tick(8)).toBe(8)
    expect(cadence.observe(at)).toBe(baseline)
    expect(cadence.observe(2010)).toBe(baseline)
    expect(cadence.observe(2018)).toBe(baseline)
  })

  it('keeps observations local to each scene and clears them on visibility loss', () => {
    const a = clock()
    const b = clock()
    for (let i = 0; i < 8; i++) {
      a.tick(8)
      b.tick(11)
    }
    expect(a.tick(8)).toBe(8)
    a.cadence.reset()
    expect(a.tick(8)).toBe(baseline)
    expect(a.tick(8)).toBe(baseline)
    expect(b.tick(11)).toBe(11)
  })

  it('bounds the promotion cost and keeps the original guard at 60 Hz and below', () => {
    for (const interval of [undefined, NaN, Infinity, 0, -1, baseline, 1000 / 30]) {
      expect(promotionBudgetMs(interval)).toBe(8)
    }
    expect(promotionBudgetMs(1000 / 75)).toBe(6.4)
    expect(promotionBudgetMs(1000 / 90)).toBe(5.3)
    expect(promotionBudgetMs(1000 / 120)).toBe(4)
    expect(promotionBudgetMs(1000 / 144)).toBe(3.3)
    expect(promotionBudgetMs(1000 / 240)).toBe(3)
  })
})
