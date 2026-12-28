export interface SpringConfig {
  response: number
  dampingRatio: number
}

export interface SpringState {
  value: number
  velocity: number
}

export const SPRING_PRESETS = {
  scrub: { response: 0.15, dampingRatio: 1 },
  settle: { response: 0.5, dampingRatio: 1 },
  idle: { response: 0.4, dampingRatio: 0.85 },
  liftOn: { response: 0.23, dampingRatio: 0.55 },
  liftOff: { response: 0.5, dampingRatio: 0.7 },
} as const satisfies Record<string, SpringConfig>

export function stepSpring(
  state: SpringState,
  target: number,
  dtSeconds: number,
  config: SpringConfig
): SpringState {
  const dt = Math.max(0, Math.min(Number.isFinite(dtSeconds) ? dtSeconds : 0, 0.032))
  if (dt === 0) return state
  const response = Math.max(0.001, config.response)
  const omega = (2 * Math.PI) / response
  const steps = Math.max(1, Math.ceil(dt / 0.004))
  const stepDt = dt / steps
  let { value, velocity } = state
  for (let i = 0; i < steps; i += 1) {
    const acceleration =
      -omega * omega * (value - target) - 2 * config.dampingRatio * omega * velocity
    velocity += acceleration * stepDt
    value += velocity * stepDt
  }
  return { value, velocity }
}
