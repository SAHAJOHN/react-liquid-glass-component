import { useEffect, useRef, useState } from 'react'
import { stepSpring, type SpringConfig, type SpringState } from './spring'

export interface UseSpringOptions {
  target: number
  config: SpringConfig
  initial?: number
  onValue?: (value: number) => void
  /** Skip React state updates and deliver values only through onValue. */
  refOnly?: boolean
}

const EPSILON = 0.0005

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function useSpring({
  target,
  config,
  initial,
  onValue,
  refOnly = false,
}: UseSpringOptions): number {
  const reduced = prefersReducedMotion()
  const startValue = reduced ? target : (initial ?? target)
  const [value, setValue] = useState(startValue)
  const state = useRef<SpringState>({ value: startValue, velocity: 0 })
  const params = useRef<{ target: number; config: SpringConfig }>({ target, config })
  const callback = useRef(onValue)
  const frame = useRef<number | null>(null)

  useEffect(() => {
    callback.current = onValue
  }, [onValue])

  useEffect(
    () => () => {
      if (frame.current !== null) {
        cancelAnimationFrame(frame.current)
        frame.current = null
      }
    },
    []
  )

  const response = config.response
  const dampingRatio = config.dampingRatio

  useEffect(() => {
    params.current = { target, config: { response, dampingRatio } }
    if (prefersReducedMotion()) {
      if (frame.current !== null) {
        cancelAnimationFrame(frame.current)
        frame.current = null
      }
      state.current = { value: target, velocity: 0 }
      callback.current?.(target)
      if (!refOnly) setValue(target)
      return
    }
    if (frame.current !== null) return
    let last = performance.now()
    const tick = (now: number) => {
      frame.current = null
      const next = stepSpring(
        state.current,
        params.current.target,
        (now - last) / 1000,
        params.current.config
      )
      last = now
      const goal = params.current.target
      if (Math.abs(next.value - goal) < EPSILON && Math.abs(next.velocity) < EPSILON) {
        state.current = { value: goal, velocity: 0 }
        callback.current?.(goal)
        if (!refOnly) setValue(goal)
        return
      }
      state.current = next
      callback.current?.(next.value)
      if (!refOnly) setValue(next.value)
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }, [target, response, dampingRatio, refOnly])

  return value
}
