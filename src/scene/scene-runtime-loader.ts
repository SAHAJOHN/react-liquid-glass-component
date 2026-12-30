import type * as DomSceneModule from './dom-scene'
import type * as RendererModule from './renderer'

export interface SceneRuntime {
  createSceneCompiler: typeof DomSceneModule.createSceneCompiler
  createSceneRenderer: typeof RendererModule.createSceneRenderer
  dispose(): void
}

export interface SceneRuntimeLoader {
  load(): Promise<SceneRuntime>
  cancel(): void
  readonly status: 'idle' | 'loading' | 'ready' | 'failed'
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
  loadModules: () => Promise<SceneModules> = loadSharedModules
): SceneRuntimeLoader {
  let status: SceneRuntimeLoader['status'] = 'idle'
  let generation = 0
  let pending: Promise<SceneRuntime> | null = null
  let cached: SceneRuntime | null = null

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

  const cancel = () => {
    generation += 1
    pending = null
    cached?.dispose()
    cached = null
    status = 'idle'
  }

  return {
    load,
    cancel,
    get status() {
      return status
    },
  }
}
