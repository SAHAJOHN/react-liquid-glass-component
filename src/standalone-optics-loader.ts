import type * as StandaloneOpticsRuntimeModule from './standalone-optics-runtime'

export type StandaloneOpticsRuntime = typeof StandaloneOpticsRuntimeModule
export type StandaloneOpticsStatus = 'idle' | 'loading' | 'ready' | 'failed'

const FAILURE_REASON = 'Standalone media optics failed to load; CSS fallback remains active'

let current: StandaloneOpticsRuntime | null = null
let inFlight: Promise<StandaloneOpticsRuntime> | null = null
let status: StandaloneOpticsStatus = 'idle'
let failureReason: string | null = null
const defaultRuntimeLoader = () => import('./standalone-optics-runtime')
let loadRuntimeSource: () => Promise<StandaloneOpticsRuntime> = defaultRuntimeLoader

export function loadStandaloneOpticsRuntime(): Promise<StandaloneOpticsRuntime> {
  if (current) return Promise.resolve(current)
  if (inFlight) return inFlight
  status = 'loading'
  failureReason = null
  const request = loadRuntimeSource().then(
    (runtime) => {
      if (inFlight === request) inFlight = null
      current = runtime
      status = 'ready'
      return runtime
    },
    (error) => {
      if (inFlight === request) inFlight = null
      status = 'failed'
      failureReason = FAILURE_REASON
      throw error
    }
  )
  inFlight = request
  return request
}

export function currentStandaloneOpticsRuntime(): StandaloneOpticsRuntime | null {
  return current
}

export function standaloneOpticsStatus(): StandaloneOpticsStatus {
  return status
}

export function standaloneOpticsFailureReason(): string | null {
  return failureReason
}

export function setStandaloneOpticsRuntimeForTests(
  runtime: StandaloneOpticsRuntime | null
): void {
  current = runtime
  inFlight = null
  status = runtime ? 'ready' : 'idle'
  failureReason = null
  loadRuntimeSource = defaultRuntimeLoader
}

export function setStandaloneOpticsRuntimeLoaderForTests(
  loader: (() => Promise<StandaloneOpticsRuntime>) | null
): void {
  loadRuntimeSource = loader ?? defaultRuntimeLoader
  current = null
  inFlight = null
  status = 'idle'
  failureReason = null
}

export function resetStandaloneOpticsRuntimeForTests(): void {
  current = null
  inFlight = null
  status = 'idle'
  failureReason = null
  loadRuntimeSource = defaultRuntimeLoader
}
