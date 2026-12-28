import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SPRING_PRESETS, stepSpring } from '../segments/spring'
import { useSpring } from '../segments/use-spring'

describe('spring runtime', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextId: number
  const tick = (time: number) =>
    act(() => {
      const pending = [...callbacks.values()]
      callbacks.clear()
      pending.forEach((callback) => callback(time))
    })

  beforeEach(() => {
    callbacks = new Map()
    nextId = 0
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callbacks.set(++nextId, callback)
      return nextId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }))
    const now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('integrates toward the target and stops at epsilon', () => {
    let state = { value: 0, velocity: 0 }
    for (let i = 0; i < 400; i += 1) {
      state = stepSpring(state, 100, 1 / 60, SPRING_PRESETS.idle)
    }
    expect(Math.abs(state.value - 100)).toBeLessThan(0.01)
    expect(Math.abs(state.velocity)).toBeLessThan(0.01)
    expect(stepSpring(state, 100, 0, SPRING_PRESETS.idle)).toBe(state)
    expect(SPRING_PRESETS.scrub).toEqual({ response: 0.15, dampingRatio: 1 })
    expect(SPRING_PRESETS.settle).toEqual({ response: 0.5, dampingRatio: 1 })
    expect(SPRING_PRESETS.liftOn).toEqual({ response: 0.23, dampingRatio: 0.55 })
    expect(SPRING_PRESETS.liftOff).toEqual({ response: 0.5, dampingRatio: 0.7 })
  })

  it('keeps velocity when retargeted mid-flight', () => {
    const moving = { value: 10, velocity: 500 }
    const retargeted = stepSpring(moving, -100, 0.016, SPRING_PRESETS.idle)
    const fromRest = stepSpring({ value: 10, velocity: 0 }, -100, 0.016, SPRING_PRESETS.idle)
    expect(retargeted.velocity).toBeGreaterThan(fromRest.velocity)
    expect(retargeted.value).toBeGreaterThan(fromRest.value)
  })

  it('matches small substeps within tolerance for variable dt', () => {
    const oneBig = stepSpring({ value: 0, velocity: 0 }, 1, 0.032, SPRING_PRESETS.settle)
    let fine = { value: 0, velocity: 0 }
    for (let i = 0; i < 8; i += 1) {
      fine = stepSpring(fine, 1, 0.004, SPRING_PRESETS.settle)
    }
    expect(oneBig.value).toBeCloseTo(fine.value, 4)
    expect(oneBig.velocity).toBeCloseTo(fine.velocity, 4)
  })

  it('snaps under reduced motion and calls onValue', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }))
    const onValue = vi.fn()
    const { result } = renderHook(() =>
      useSpring({ target: 42, config: SPRING_PRESETS.idle, initial: 0, onValue })
    )
    expect(result.current).toBe(42)
    expect(onValue).toHaveBeenCalledWith(42)
    expect(callbacks.size).toBe(0)
  })

  it('cancels rAF on unmount and skips React updates for refOnly', () => {
    const onValue = vi.fn()
    const { result, unmount } = renderHook(() =>
      useSpring({ target: 10, config: SPRING_PRESETS.settle, initial: 0, onValue, refOnly: true })
    )
    expect(result.current).toBe(0)
    expect(callbacks.size).toBe(1)
    tick(16)
    expect(onValue).toHaveBeenCalled()
    expect(result.current).toBe(0)
    expect(callbacks.size).toBe(1)
    const rerenderTarget = vi.fn()
    void rerenderTarget
    unmount()
    expect(callbacks.size).toBe(0)

    const visible = renderHook(() =>
      useSpring({ target: 5, config: SPRING_PRESETS.settle, initial: 0 })
    )
    expect(visible.result.current).toBe(0)
    tick(performance.now() + 16)
    expect(callbacks.size).toBe(1)
    visible.unmount()
    expect(callbacks.size).toBe(0)
  })
})
