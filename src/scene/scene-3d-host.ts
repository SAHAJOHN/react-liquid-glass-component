import type { Scene3DRuntime } from './scene-3d-runtime'

export const PENDING_3D_RUNTIME_ISSUE = '3D runtime is loading'
export const FAILED_3D_RUNTIME_ISSUE =
  '3D runtime failed to load; native HTML rendering remains active'

export interface Scene3DHost {
  current: Scene3DRuntime | null
  failureReason?: string | null
  request(): void
}
