import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  currentStandaloneOpticsRuntime,
  loadStandaloneOpticsRuntime,
  resetStandaloneOpticsRuntimeForTests,
  setStandaloneOpticsRuntimeForTests,
  setStandaloneOpticsRuntimeLoaderForTests,
  standaloneOpticsFailureReason,
  standaloneOpticsStatus,
} from '../standalone-optics-loader'

describe('standalone optics loader', () => {
  beforeEach(() => {
    resetStandaloneOpticsRuntimeForTests()
  })

  afterEach(() => {
    resetStandaloneOpticsRuntimeForTests()
  })

  it('shares one in-flight load across concurrent callers', async () => {
    const first = loadStandaloneOpticsRuntime()
    const second = loadStandaloneOpticsRuntime()
    expect(first).toBe(second)
    expect(standaloneOpticsStatus()).toBe('loading')
    const runtime = await first
    expect(currentStandaloneOpticsRuntime()).toBe(runtime)
    expect(standaloneOpticsStatus()).toBe('ready')
    expect(standaloneOpticsFailureReason()).toBeNull()
    expect(await loadStandaloneOpticsRuntime()).toBe(runtime)
  })

  it('returns an injected runtime immediately', async () => {
    const runtime = {
      createWebGLRefraction: vi.fn(),
      createContainerBackdropPainter: vi.fn(),
    }
    setStandaloneOpticsRuntimeForTests(runtime as never)
    expect(standaloneOpticsStatus()).toBe('ready')
    expect(currentStandaloneOpticsRuntime()).toBe(runtime)
    expect(await loadStandaloneOpticsRuntime()).toBe(runtime)
    resetStandaloneOpticsRuntimeForTests()
    expect(standaloneOpticsStatus()).toBe('idle')
    expect(currentStandaloneOpticsRuntime()).toBeNull()
  })

  it('records failure and retries after the failed request', async () => {
    setStandaloneOpticsRuntimeLoaderForTests(() => Promise.reject(new Error('forced runtime failure')))
    await expect(loadStandaloneOpticsRuntime()).rejects.toThrow('forced runtime failure')
    expect(standaloneOpticsStatus()).toBe('failed')
    expect(standaloneOpticsFailureReason()).toContain('CSS fallback')
    expect(currentStandaloneOpticsRuntime()).toBeNull()
    const runtime = {
      createWebGLRefraction: vi.fn(),
      createContainerBackdropPainter: vi.fn(),
    } as never
    setStandaloneOpticsRuntimeLoaderForTests(() => Promise.resolve(runtime))
    expect(await loadStandaloneOpticsRuntime()).toBe(runtime)
    expect(standaloneOpticsStatus()).toBe('ready')
    expect(currentStandaloneOpticsRuntime()).toBe(runtime)
  })
})
