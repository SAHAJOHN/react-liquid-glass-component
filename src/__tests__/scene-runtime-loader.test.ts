import { describe, expect, it, vi } from 'vitest'
import {
  createSceneRuntimeLoader,
  currentScene3DRuntime,
  loadScene3DRuntime,
} from '../scene/scene-runtime-loader'
import type { Scene3DModuleSource } from '../scene/scene-runtime-loader'
import type { Scene3DRuntime } from '../scene/scene-3d-runtime'

type LoadModules = NonNullable<Parameters<typeof createSceneRuntimeLoader>[0]>

function fakeModules() {
  return {
    compilerModule: {
      createSceneCompiler: vi.fn(() => ({ compile: vi.fn(), dispose: vi.fn() })),
    },
    rendererModule: {
      createSceneRenderer: vi.fn(() => null),
    },
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

const asLoadModules = (load: () => Promise<unknown>): LoadModules => load as LoadModules

describe('scene runtime loader', () => {
  it('transitions idle -> loading -> ready and resolves shared factories', async () => {
    const modules = fakeModules()
    const loader = createSceneRuntimeLoader(asLoadModules(() => Promise.resolve(modules)))
    expect(loader.status).toBe('idle')

    const pending = loader.load()
    expect(loader.status).toBe('loading')

    const runtime = await pending
    expect(loader.status).toBe('ready')
    expect(runtime.createSceneCompiler).toBeTypeOf('function')
    expect(runtime.createSceneRenderer).toBeTypeOf('function')

    runtime.createSceneCompiler(() => {}, null, false)
    expect(modules.compilerModule.createSceneCompiler).toHaveBeenCalledOnce()
    runtime.createSceneRenderer(document.createElement('canvas'), false)
    expect(modules.rendererModule.createSceneRenderer).toHaveBeenCalledOnce()
  })

  it('caches the runtime and shares one pending load across calls', async () => {
    const gate = deferred<unknown>()
    const loadModules = vi.fn(() => gate.promise)
    const loader = createSceneRuntimeLoader(asLoadModules(loadModules))

    const first = loader.load()
    const second = loader.load()
    expect(second).toBe(first)
    expect(loadModules).toHaveBeenCalledOnce()

    gate.resolve(fakeModules())
    const runtime = await first
    expect(loader.status).toBe('ready')
    await expect(loader.load()).resolves.toBe(runtime)
    expect(loadModules).toHaveBeenCalledOnce()
  })

  it('resets to idle on cancel before resolve and ignores the stale resolution', async () => {
    const gate = deferred<unknown>()
    const loader = createSceneRuntimeLoader(asLoadModules(() => gate.promise))

    const pending = loader.load()
    expect(loader.status).toBe('loading')
    loader.cancel()
    expect(loader.status).toBe('idle')

    gate.resolve(fakeModules())
    // The original caller still settles, but the loader must not cache it.
    await expect(pending).resolves.toBeTypeOf('object')
    expect(loader.status).toBe('idle')
  })

  it('loads again after cancel and caches only the fresh resolution', async () => {
    const gates = [deferred<unknown>(), deferred<unknown>()]
    const loadModules = vi
      .fn()
      .mockImplementationOnce(() => gates[0]!.promise)
      .mockImplementationOnce(() => gates[1]!.promise)
    const loader = createSceneRuntimeLoader(asLoadModules(loadModules))

    const stale = loader.load()
    loader.cancel()
    const fresh = loader.load()
    expect(loader.status).toBe('loading')

    gates[0]!.resolve(fakeModules())
    await stale
    expect(loader.status).toBe('loading')

    gates[1]!.resolve(fakeModules())
    const runtime = await fresh
    expect(loader.status).toBe('ready')
    await expect(loader.load()).resolves.toBe(runtime)
    expect(loadModules).toHaveBeenCalledTimes(2)
  })

  it('disposes the cached runtime on cancel after ready', async () => {
    const modules = fakeModules()
    const loader = createSceneRuntimeLoader(asLoadModules(() => Promise.resolve(modules)))
    const runtime = await loader.load()
    expect(loader.status).toBe('ready')

    loader.cancel()
    expect(loader.status).toBe('idle')
    expect(() => runtime.createSceneCompiler(() => {}, null, false)).toThrow(
      'Scene runtime was disposed.'
    )
    expect(runtime.createSceneRenderer(document.createElement('canvas'), false)).toBeNull()

    // A later load rebuilds a usable runtime from the same modules.
    const reloaded = await loader.load()
    expect(loader.status).toBe('ready')
    expect(reloaded.createSceneCompiler(() => {}, null, false)).toBeTypeOf('object')
  })

  it('records failed status and rejects when the chunk import fails, then retries', async () => {
    const loader = createSceneRuntimeLoader(
      asLoadModules(() => Promise.reject(new Error('chunk failed')))
    )
    await expect(loader.load()).rejects.toThrow('chunk failed')
    expect(loader.status).toBe('failed')

    const modules = fakeModules()
    const retrying = createSceneRuntimeLoader(
      asLoadModules(
        vi.fn().mockRejectedValueOnce(new Error('chunk failed')).mockResolvedValueOnce(modules)
      )
    )
    await expect(retrying.load()).rejects.toThrow('chunk failed')
    expect(retrying.status).toBe('failed')
    const runtime = await retrying.load()
    expect(retrying.status).toBe('ready')
    expect(runtime.createSceneCompiler(() => {}, null, false)).toBeTypeOf('object')
  })

  it('keeps independent loaders isolated across repeated instances', async () => {
    const first = createSceneRuntimeLoader(asLoadModules(() => Promise.resolve(fakeModules())))
    const second = createSceneRuntimeLoader(asLoadModules(() => Promise.resolve(fakeModules())))
    const firstRuntime = await first.load()
    await second.load()
    expect(first.status).toBe('ready')
    expect(second.status).toBe('ready')

    first.cancel()
    expect(first.status).toBe('idle')
    expect(second.status).toBe('ready')
    expect(() => firstRuntime.createSceneCompiler(() => {}, null, false)).toThrow()
    await expect(second.load()).resolves.toBeTypeOf('object')
  })

  it('loads the real compiler and renderer modules by default', async () => {
    const loader = createSceneRuntimeLoader()
    const runtime = await loader.load()
    expect(loader.status).toBe('ready')
    expect(runtime.createSceneCompiler).toBeTypeOf('function')
    expect(runtime.createSceneRenderer).toBeTypeOf('function')
    expect(() => runtime.dispose()).not.toThrow()
  })
})

function fake3D(): Scene3DRuntime {
  return {} as Scene3DRuntime
}

function fake3DSource() {
  let current: Scene3DRuntime | null = null
  const load = vi.fn(() => Promise.resolve(fake3D()))
  const source: Scene3DModuleSource = {
    load,
    current: () => current,
  }
  return {
    source,
    load,
    setCurrent(value: Scene3DRuntime | null) {
      current = value
    },
  }
}

describe('scene 3D runtime loader', () => {
  it('transitions idle -> loading -> ready and shares one pending load', async () => {
    const gate = deferred<Scene3DRuntime>()
    const source = fake3DSource()
    source.load.mockImplementationOnce(() => gate.promise)
    const loader = createSceneRuntimeLoader(undefined, source.source)
    expect(loader.threeDStatus).toBe('idle')
    expect(loader.current3D()).toBeNull()

    const first = loader.load3D()
    const second = loader.load3D()
    expect(second).toBe(first)
    expect(loader.threeDStatus).toBe('loading')
    expect(source.load).toHaveBeenCalledOnce()

    const runtime = fake3D()
    gate.resolve(runtime)
    await expect(first).resolves.toBe(runtime)
    expect(loader.threeDStatus).toBe('ready')
    expect(loader.current3D()).toBe(runtime)
    await expect(loader.load3D()).resolves.toBe(runtime)
    expect(source.load).toHaveBeenCalledOnce()
  })

  it('adopts an already loaded shared runtime synchronously', async () => {
    const runtime = fake3D()
    const source = fake3DSource()
    source.setCurrent(runtime)
    const loader = createSceneRuntimeLoader(undefined, source.source)
    expect(loader.current3D()).toBe(runtime)
    await expect(loader.load3D()).resolves.toBe(runtime)
    expect(loader.threeDStatus).toBe('ready')
    expect(source.load).not.toHaveBeenCalled()
  })

  it('resets 3D state on cancel and ignores the stale resolution', async () => {
    const gate = deferred<Scene3DRuntime>()
    const source = fake3DSource()
    source.load.mockImplementationOnce(() => gate.promise)
    const loader = createSceneRuntimeLoader(undefined, source.source)
    const pending = loader.load3D()
    expect(loader.threeDStatus).toBe('loading')

    loader.cancel()
    expect(loader.threeDStatus).toBe('idle')
    expect(loader.current3D()).toBeNull()

    const runtime = fake3D()
    gate.resolve(runtime)
    await expect(pending).resolves.toBe(runtime)
    expect(loader.threeDStatus).toBe('idle')
    expect(loader.current3D()).toBeNull()
  })

  it('records failed status and retries after a rejected 3D load', async () => {
    const runtime = fake3D()
    const source = fake3DSource()
    source.load.mockRejectedValueOnce(new Error('3D chunk failed')).mockResolvedValueOnce(runtime)
    const loader = createSceneRuntimeLoader(undefined, source.source)

    await expect(loader.load3D()).rejects.toThrow('3D chunk failed')
    expect(loader.threeDStatus).toBe('failed')
    expect(loader.current3D()).toBeNull()

    await expect(loader.load3D()).resolves.toBe(runtime)
    expect(loader.threeDStatus).toBe('ready')
    expect(loader.current3D()).toBe(runtime)
    expect(source.load).toHaveBeenCalledTimes(2)
  })

  it('keeps 3D state isolated between loaders', async () => {
    const firstSource = fake3DSource()
    const secondSource = fake3DSource()
    const first = createSceneRuntimeLoader(undefined, firstSource.source)
    const second = createSceneRuntimeLoader(undefined, secondSource.source)
    await first.load3D()
    expect(first.threeDStatus).toBe('ready')
    expect(second.threeDStatus).toBe('idle')
    expect(second.current3D()).toBeNull()
    first.cancel()
    expect(first.threeDStatus).toBe('idle')
    expect(second.threeDStatus).toBe('idle')
  })

  it('loads the real 3D runtime once through the default source', async () => {
    const first = loadScene3DRuntime()
    const second = loadScene3DRuntime()
    expect(second).toBe(first)
    const runtime = await first
    expect(runtime.planTransform3D).toBeTypeOf('function')
    expect(currentScene3DRuntime()).toBe(runtime)
    const loader = createSceneRuntimeLoader()
    expect(loader.current3D()).toBe(runtime)
    await expect(loader.load3D()).resolves.toBe(runtime)
    loader.cancel()
  })
})
