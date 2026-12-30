import { applyMat3, applyPoint4Raw, isFiniteMat4, multiplyMat4, translationMat4 } from './matrix4'
import { planTransform3D } from './transform3d'
import { createProjectedPlaneCache } from './projected-plane-cache'
import { proveContainingBlock3D } from './containing-block-3d'
import { planeIntersection3D } from './plane-intersection'
import { createProjectedPlanePass } from './projected-plane-pass'
import { translateProjectedPlanePlan } from './projected-plane-plan'

export interface Scene3DRuntime {
  planTransform3D: typeof planTransform3D
  createProjectedPlaneCache: typeof createProjectedPlaneCache
  proveContainingBlock3D: typeof proveContainingBlock3D
  planeIntersection3D: typeof planeIntersection3D
  applyMat3: typeof applyMat3
  applyPoint4Raw: typeof applyPoint4Raw
  isFiniteMat4: typeof isFiniteMat4
  multiplyMat4: typeof multiplyMat4
  translationMat4: typeof translationMat4
  createProjectedPlanePass: typeof createProjectedPlanePass
  translateProjectedPlanePlan: typeof translateProjectedPlanePlan
}

export const scene3DRuntime: Scene3DRuntime = {
  planTransform3D,
  createProjectedPlaneCache,
  proveContainingBlock3D,
  planeIntersection3D,
  applyMat3,
  applyPoint4Raw,
  isFiniteMat4,
  multiplyMat4,
  translationMat4,
  createProjectedPlanePass,
  translateProjectedPlanePlan,
}
