import { describe, expect, it, vi } from 'vitest'
import { createSceneRuntimeLoader } from '../scene/scene-runtime-loader'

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

const asLoadModules = (load: () => Promise<unknown>): LoadModules =>
  load as LoadModules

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
        vi
          .fn()
          .mockRejectedValueOnce(new Error('chunk failed'))
          .mockResolvedValueOnce(modules)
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
