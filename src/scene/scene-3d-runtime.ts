import { applyMat3, applyPoint4Raw, isFiniteMat4, multiplyMat4, translationMat4 } from './matrix4'
import { planTransform3D } from './transform3d'
import { createProjectedPlaneCache } from './projected-plane-cache'
import {
  createsFixedContainingBlockByPerspective,
  proveContainingBlock3D,
  proveContainingBlock3DPlacement,
  proveFixedRootPlacement,
} from './containing-block-3d'
import { planeIntersection3D } from './plane-intersection'
import { slicePlanes } from './plane-slicing'
import { createProjectedPlanePass } from './projected-plane-pass'
import { planProjectedPlaneFragment, translateProjectedPlanePlan } from './projected-plane-plan'

export interface Scene3DRuntime {
  planTransform3D: typeof planTransform3D
  createProjectedPlaneCache: typeof createProjectedPlaneCache
  proveContainingBlock3D: typeof proveContainingBlock3D
  proveContainingBlock3DPlacement: typeof proveContainingBlock3DPlacement
  proveFixedRootPlacement: typeof proveFixedRootPlacement
  createsFixedContainingBlockByPerspective: typeof createsFixedContainingBlockByPerspective
  planeIntersection3D: typeof planeIntersection3D
  slicePlanes: typeof slicePlanes
  planProjectedPlaneFragment: typeof planProjectedPlaneFragment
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
  proveContainingBlock3DPlacement,
  proveFixedRootPlacement,
  createsFixedContainingBlockByPerspective,
  planeIntersection3D,
  slicePlanes,
  planProjectedPlaneFragment,
  applyMat3,
  applyPoint4Raw,
  isFiniteMat4,
  multiplyMat4,
  translationMat4,
  createProjectedPlanePass,
  translateProjectedPlanePlan,
}
