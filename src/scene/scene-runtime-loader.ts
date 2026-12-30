import type * as DomSceneModule from './dom-scene'
import type * as RendererModule from './renderer'
import type { Scene3DRuntime } from './scene-3d-runtime'

export interface SceneRuntime {
  createSceneCompiler: typeof DomSceneModule.createSceneCompiler
  createSceneRenderer: typeof RendererModule.createSceneRenderer
  dispose(): void
}

export type SceneRuntimeStatus = 'idle' | 'loading' | 'ready' | 'failed'

export interface Scene3DModuleSource {
  load(): Promise<Scene3DRuntime>
  current(): Scene3DRuntime | null
}

export interface SceneRuntimeLoader {
  load(): Promise<SceneRuntime>
  load3D(): Promise<Scene3DRuntime>
  current3D(): Scene3DRuntime | null
  cancel(): void
  readonly status: SceneRuntimeStatus
  readonly threeDStatus: SceneRuntimeStatus
}

interface SceneModules {
  compilerModule: typeof DomSceneModule
  rendererModule: typeof RendererModule
}

/**
 * Loads the heavy scene compiler and renderer chunks. The factories are read
 * through the module namespace on every call so a resolved chunk always
 * reflects the current module bindings, and the shared module promise lets
 * concurrent scenes reuse one chunk load.
 */
const loadRuntimeModules = async (): Promise<SceneModules> => {
  const [compilerModule, rendererModule] = await Promise.all([
    import('./dom-scene'),
    import('./renderer'),
  ])
  return { compilerModule, rendererModule }
}

let sharedModules: Promise<SceneModules> | null = null

const loadSharedModules = (): Promise<SceneModules> => {
  sharedModules ??= loadRuntimeModules().catch((error: unknown) => {
    // A failed chunk load must stay retryable by a later mount.
    sharedModules = null
    throw error
  })
  return sharedModules
}

let shared3DPromise: Promise<Scene3DRuntime> | null = null
let shared3DRuntime: Scene3DRuntime | null = null

export function currentScene3DRuntime(): Scene3DRuntime | null {
  return shared3DRuntime
}

export function loadScene3DRuntime(): Promise<Scene3DRuntime> {
  if (shared3DRuntime) return Promise.resolve(shared3DRuntime)
  shared3DPromise ??= import('./scene-3d-runtime').then(
    (module) => {
      shared3DRuntime = module.scene3DRuntime
      shared3DPromise = null
      return shared3DRuntime
    },
    (error: unknown) => {
      shared3DPromise = null
      throw error
    }
  )
  return shared3DPromise
}

const default3DSource: Scene3DModuleSource = {
  load: loadScene3DRuntime,
  current: currentScene3DRuntime,
}

function createRuntime(modules: SceneModules): SceneRuntime {
  let current: SceneModules | null = modules
  return {
    createSceneCompiler: (...args) => {
      if (!current) throw new Error('Scene runtime was disposed.')
      return current.compilerModule.createSceneCompiler(...args)
    },
    createSceneRenderer: (...args) => current?.rendererModule.createSceneRenderer(...args) ?? null,
    dispose: () => {
      current = null
    },
  }
}

/**
 * Creates a per-scene loader. `cancel()` invalidates any pending resolution:
 * the in-flight promise still settles for its original caller, but the loader
 * never caches it or reports `ready`, and `status` returns to `idle`.
 * `dispose()` on a resolved runtime only drops this loader's namespace
 * references; the loaded chunks themselves stay reusable by other loaders.
 */
export function createSceneRuntimeLoader(
  loadModules: () => Promise<SceneModules> = loadSharedModules,
  threeD: Scene3DModuleSource = default3DSource
): SceneRuntimeLoader {
  let status: SceneRuntimeStatus = 'idle'
  let generation = 0
  let pending: Promise<SceneRuntime> | null = null
  let cached: SceneRuntime | null = null
  let threeDStatus: SceneRuntimeStatus = 'idle'
  let generation3D = 0
  let pending3D: Promise<Scene3DRuntime> | null = null
  let cached3D: Scene3DRuntime | null = null

  const load = (): Promise<SceneRuntime> => {
    if (cached) return Promise.resolve(cached)
    if (pending) return pending
    status = 'loading'
    const ticket = generation
    pending = loadModules().then(
      (modules) => {
        const runtime = createRuntime(modules)
        if (ticket === generation) {
          cached = runtime
          status = 'ready'
          pending = null
        }
        return runtime
      },
      (error: unknown) => {
        if (ticket === generation) {
          status = 'failed'
          pending = null
        }
        throw error
      }
    )
    return pending
  }

  const load3D = (): Promise<Scene3DRuntime> => {
    if (cached3D) return Promise.resolve(cached3D)
    const available = threeD.current()
    if (available) {
      cached3D = available
      threeDStatus = 'ready'
      return Promise.resolve(available)
    }
    if (pending3D) return pending3D
    threeDStatus = 'loading'
    const ticket = generation3D
    pending3D = threeD.load().then(
      (runtime) => {
        if (ticket === generation3D) {
          cached3D = runtime
          threeDStatus = 'ready'
          pending3D = null
        }
        return runtime
      },
      (error: unknown) => {
        if (ticket === generation3D) {
          threeDStatus = 'failed'
          pending3D = null
        }
        throw error
      }
    )
    return pending3D
  }

  const cancel = () => {
    generation += 1
    pending = null
    cached?.dispose()
    cached = null
    status = 'idle'
    generation3D += 1
    pending3D = null
    cached3D = null
    threeDStatus = 'idle'
  }

  return {
    load,
    load3D,
    current3D: () => cached3D ?? threeD.current(),
    cancel,
    get status() {
      return status
    },
    get threeDStatus() {
      return threeDStatus
    },
  }
}
