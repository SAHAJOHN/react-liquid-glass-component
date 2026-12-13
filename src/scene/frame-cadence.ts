const defaultInterval = 1000 / 60

/** Use only the callbacks already requested by this scene. Six similar
 * intervals out of eight tolerate dropped frames without mistaking alternating
 * short and long WebKit callbacks for a high refresh rate. */
export function createFrameCadence() {
  const samples = new Float64Array(8)
  let previous: number | undefined
  let cursor = 0
  let unmatched = 0
  let interval = defaultInterval

  function reset() {
    previous = undefined
    samples.fill(0)
    cursor = unmatched = 0
    interval = defaultInterval
  }

  function observe(timestamp: number): number {
    if (!Number.isFinite(timestamp) || timestamp < 0) {
      reset()
      return interval
    }
    const delta = previous === undefined ? 0 : timestamp - previous
    if (delta < 0 || delta >= 100) reset()
    previous = timestamp
    if (delta < 2 || delta >= 100) return interval

    samples[cursor] = delta
    cursor = (cursor + 1) % samples.length
    let count = 0
    let sum = 0
    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i]!
      if (Math.abs(sample - delta) <= 1.5) {
        count++
        sum += sample
      }
    }
    if (count >= 6) {
      unmatched = 0
      const mean = sum / count
      // WebKit can interleave a run of 14–15 ms frames with slower ones at
      // 60 Hz. Require a full window near that boundary before speeding up.
      const noiseFloor = count === samples.length ? defaultInterval - 2 : 14
      interval = mean >= noiseFloor && mean <= 18 ? defaultInterval : mean
    } else if (++unmatched >= samples.length) interval = defaultInterval
    return interval
  }

  return { observe, reset }
}

/** Reserve roughly half of each interval for other work. Round to a tenth
 * so the 8/9 ms pattern at 120 Hz consistently counts a 4 ms render. */
export function promotionBudgetMs(interval = defaultInterval): number {
  if (!Number.isFinite(interval) || interval <= 0) return 8
  return Math.max(3, Math.min(8, Math.round((interval / defaultInterval) * 80) / 10))
}
