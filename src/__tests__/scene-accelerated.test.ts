import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GLASS_STUDIO_DEFAULTS } from '../studio-props'
import { accelerateScene } from '../scene/accelerated-scene'
import { createWebGpuRenderer } from '../scene/webgpu-renderer'
import type { GlassScene, SceneFrame, SceneRenderer } from '../scene/types'

vi.mock('../scene/webgpu-renderer', () => ({ createWebGpuRenderer: vi.fn() }))
const load = vi.mocked(createWebGpuRenderer)
const frame: SceneFrame = { width: 800, height: 600, pixelRatio: 1, scrollX: 0, scrollY: 10 }
const marker = '[data-liquid-glass-scene-canvas]'
const rect = { x: 25, y: 25, width: 300, height: 60 }
function scene(): GlassScene {
  const source = document.createElement('canvas')
  source.width = 2000
  source.height = 1000
  return {
    background: [0, 0, 0, 1],
    samplingRegion: rect,
    items: [
      {
        kind: 'media',
        source,
        rect,
        fit: 'fill',
        space: 'viewport',
        position: [0, 0],
        radius: 0,
        opacity: 1,
      },
      {
        kind: 'glass',
        rect,
        space: 'viewport',
        opacity: 1,
        radius: 30,
        displacement: [0, 0, 0],
        saturation: 1,
        tint: [0, 0, 0, 0],
        blur: 3,
        studio: { ...GLASS_STUDIO_DEFAULTS, shadowFactor: 0 },
      },
    ],
  }
}

function fixture() {
  let t = 0
  let cost = 12
  vi.spyOn(performance, 'now').mockImplementation(() => t)
  const host = document.createElement('nav')
  const canvas = document.createElement('canvas')
  canvas.setAttribute('data-liquid-glass-scene-canvas', '')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText =
    'position:absolute;left:-20px;top:-10px;width:800px;height:600px;clip-path:inset(25px 475px 515px 25px round 30px);opacity:1'
  host.append(canvas)
  document.body.append(host)
  const gl = {
    setScene: vi.fn(),
    render: vi.fn(() => {
      t += cost
      return true
    }),
    dispose: vi.fn(),
  } satisfies SceneRenderer
  const gpu = { render: vi.fn(() => true), dispose: vi.fn() }
  load.mockResolvedValue(gpu)
  const invalidate = vi.fn()
  const owner = accelerateScene(canvas, gl, invalidate)
  const initial = scene()
  owner.setScene(initial)
  const draw = (n = 1) => {
    for (let i = 0; i < n; i++) expect(owner.render(frame)).toBe(true)
  }
  const only = (element: HTMLCanvasElement) => {
    expect([...host.querySelectorAll(marker)]).toEqual([element])
    expect(owner.surface ?? canvas).toBe(element)
    expect(element.style.visibility).not.toBe('hidden')
  }
  const warm = async () => {
    draw(4)
    await vi.dynamicImportSettled()
    expect(load).toHaveBeenCalledOnce()
    return load.mock.calls[0]!
  }
  return {
    gl,
    gpu,
    canvas,
    owner,
    initial,
    warm,
    draw,
    only,
    invalidate,
    cost(value: number) {
      cost = value
    },
  }
}

beforeEach(() => {
  vi.stubGlobal('navigator', { gpu: {} })
  vi.stubGlobal('VideoFrame', class {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  load.mockReset()
  document.body.replaceChildren()
})

describe('accelerated scene owner', () => {
  it('promotes a sustained 5 ms draw at 120 Hz across projected scenes but not at 60 Hz', async () => {
    const f = fixture()
    f.cost(5)
    for (let i = 0; i < 8; i++) f.owner.render({ ...frame, frameIntervalMs: 1000 / 60 })
    await vi.dynamicImportSettled()
    expect(load).not.toHaveBeenCalled()
    const fast = { ...frame, frameIntervalMs: 1000 / 120 }
    for (let i = 0; i < 3; i++) {
      f.owner.setScene({ ...f.initial })
      expect(f.owner.render(fast)).toBe(true)
    }
    await vi.dynamicImportSettled()
    expect(load).not.toHaveBeenCalled()
    expect(f.owner.render(fast)).toBe(true)
    await vi.dynamicImportSettled()
    expect(load).toHaveBeenCalledOnce()
    f.only(f.canvas)
    expect(f.owner.render(fast)).toBe(true)
    expect(f.gpu.render).toHaveBeenCalledWith(f.initial, fast)
  })
  it('breaks the promotion streak on failure, fast work or an unrelated scene', async () => {
    const f = fixture()
    const fast = { ...frame, frameIntervalMs: 1000 / 120 }
    const drawThree = () => {
      f.cost(6)
      for (let i = 0; i < 3; i++) f.owner.render(fast)
    }
    drawThree()
    f.gl.render.mockReturnValueOnce(false)
    expect(f.owner.render(fast)).toBe(false)
    drawThree()
    f.cost(2)
    f.owner.render(fast)
    drawThree()
    f.owner.setScene({ ...f.initial, items: [] })
    f.owner.render(fast)
    f.owner.setScene(f.initial)
    drawThree()
    await vi.dynamicImportSettled()
    expect(load).not.toHaveBeenCalled()
    f.owner.render(fast)
    await vi.dynamicImportSettled()
    expect(load).toHaveBeenCalledOnce()
  })
  it('keeps fast frames, small sources and isolated stalls on WebGL', async () => {
    const f = fixture()
    f.draw(3)
    f.cost(1)
    f.draw(9)
    f.cost(20)
    const media = f.initial.items[0]!
    if (media.kind !== 'media') throw Error('Fixture is missing a canvas')
    media.source.width = 200
    f.draw(5)
    await vi.dynamicImportSettled()
    expect(load).not.toHaveBeenCalled()
    f.only(f.canvas)
  })
  it('leaves WebGL unchanged when WebGPU or VideoFrame is unavailable', () => {
    vi.stubGlobal('navigator', {})
    const f = fixture()
    expect(f.owner).toBe(f.gl)
    vi.stubGlobal('navigator', { gpu: {} })
    vi.stubGlobal('VideoFrame', undefined)
    expect(accelerateScene(f.canvas, f.gl, f.invalidate)).toBe(f.gl)
  })
  it('switches only on a successful submission and synchronizes clip, offsets and size', async () => {
    const f = fixture()
    const [surface] = await f.warm()
    f.only(f.canvas)
    expect(f.gl.render).toHaveBeenCalledTimes(4)
    f.gpu.render.mockReturnValueOnce(false)
    f.draw()
    f.only(f.canvas)
    f.draw()
    f.only(surface)
    expect(surface.hasAttribute('aria-hidden')).toBe(true)
    expect(f.canvas.style.visibility).toBe('hidden')
    f.canvas.style.top = '-50px'
    f.canvas.style.width = '801px'
    f.canvas.style.clipPath = 'inset(32px)'
    f.draw()
    expect(surface.style.top).toBe('-50px')
    expect(surface.style.width).toBe('801px')
    expect(surface.style.clipPath).toBe('inset(32px)')
    f.owner.dispose()
    f.owner.dispose()
    f.only(f.canvas)
    expect(f.gl.dispose).toHaveBeenCalledOnce()
    expect(f.gpu.dispose).toHaveBeenCalledOnce()
    expect(f.owner.render(frame)).toBe(false)
  })
  it('resubmits current geometry to WebGL only when the scene becomes ineligible', async () => {
    const f = fixture()
    const [surface] = await f.warm()
    f.draw()
    const replacement = scene()
    f.owner.setScene(replacement)
    f.draw()
    expect(f.gl.setScene).toHaveBeenCalledOnce()
    f.gpu.render.mockReturnValueOnce(false)
    f.draw()
    f.only(f.canvas)
    expect(f.gl.setScene).toHaveBeenLastCalledWith(replacement)
    expect(f.gl.render).toHaveBeenLastCalledWith(frame)
    f.draw()
    f.only(surface)
    expect(f.gpu.dispose).not.toHaveBeenCalled()
  })
  it.each(['device loss', 'capture failure'])(
    'recovers the latest scene after %s',
    async (mode) => {
      const f = fixture()
      const [surface, lost] = await f.warm()
      f.draw()
      f.only(surface)
      const replacement = scene()
      f.owner.setScene(replacement)
      if (mode === 'device loss') {
        lost()
        expect(f.invalidate).toHaveBeenCalledOnce()
      } else
        f.gpu.render.mockImplementationOnce(() => {
          throw Error('Frame import rejected')
        })
      f.draw(6)
      f.only(f.canvas)
      expect(f.gl.setScene).toHaveBeenLastCalledWith(replacement)
      expect(f.gpu.dispose).toHaveBeenCalledOnce()
      expect(load).toHaveBeenCalledOnce()
    }
  )
  it('releases a late initialization without presenting after unmount', async () => {
    const f = fixture()
    let resolve!: (v: typeof f.gpu) => void
    load.mockReturnValueOnce(
      new Promise((r) => {
        resolve = r
      })
    )
    f.draw(4)
    await vi.dynamicImportSettled()
    expect(load).toHaveBeenCalledOnce()
    f.draw()
    expect(f.gl.render).toHaveBeenCalledTimes(5)
    f.owner.dispose()
    resolve(f.gpu)
    await Promise.resolve()
    expect(f.gpu.dispose).toHaveBeenCalledOnce()
    expect(f.gpu.render).not.toHaveBeenCalled()
    f.only(f.canvas)
  })
  it('does not retry a rejected adapter in the render loop', async () => {
    const f = fixture()
    load.mockRejectedValueOnce(new Error('Device unavailable'))
    await f.warm()
    f.draw(8)
    f.only(f.canvas)
    expect(load).toHaveBeenCalledOnce()
  })
})
