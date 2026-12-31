import { useEffect, useRef, useState } from 'react'

// Spring parameters are response/damping pairs measured from iOS 26 (see research notes in git history).
export function useSpring(
  targetValue: number,
  response: number,
  dampingRatio: number,
  initialValue = targetValue,
  onValue?: (value: number) => void,
  refOnly = false
) {
  const [value, setValue] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? targetValue
      : initialValue
  )
  const springRef = useRef({
    value: initialValue,
    velocity: 0,
    target: targetValue,
    response,
    dampingRatio,
  })
  const frameRef = useRef<number | null>(null)
  const onValueRef = useRef(onValue)
  const refOnlyRef = useRef(refOnly)

  useEffect(() => {
    onValueRef.current = onValue
    refOnlyRef.current = refOnly
  }, [onValue, refOnly])

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    },
    []
  )

  useEffect(() => {
    const spring = springRef.current
    spring.target = targetValue
    spring.response = response
    spring.dampingRatio = dampingRatio
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spring.value = targetValue
      spring.velocity = 0
      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = null
          onValueRef.current?.(springRef.current.target)
          setValue(springRef.current.target)
        })
      }
      return
    }
    if (frameRef.current !== null) return
    let last = performance.now()
    const tick = (now: number) => {
      const current = springRef.current
      const dt = Math.min((now - last) / 1000, 0.032)
      last = now
      const omega = (2 * Math.PI) / current.response
      const steps = Math.max(1, Math.ceil(dt / 0.004))
      const stepDt = dt / steps
      for (let i = 0; i < steps; i += 1) {
        const acceleration =
          -omega * omega * (current.value - current.target) -
          2 * current.dampingRatio * omega * current.velocity
        current.velocity += acceleration * stepDt
        current.value += current.velocity * stepDt
      }
      if (
        Math.abs(current.value - current.target) < 0.0005 &&
        Math.abs(current.velocity) < 0.0005
      ) {
        current.value = current.target
        current.velocity = 0
        frameRef.current = null
        onValueRef.current?.(current.target)
        setValue(current.target)
        return
      }
      if (onValueRef.current) onValueRef.current(current.value)
      if (!refOnlyRef.current) setValue(current.value)
      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }, [targetValue, response, dampingRatio])

  return value
}
