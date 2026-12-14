import { afterEach, describe, expect, it, vi } from 'vitest'
import { GLASS_STUDIO_DEFAULTS } from '../studio-props'
import { createWebGpuRenderer } from '../scene/webgpu-renderer'
import type * as Studio from '../scene/webgpu-studio'
import type { GlassScene, SceneFrame, SceneItem } from '../scene/types'

const releaseSprites = vi.hoisted(() => vi.fn())

vi.mock('../scene/webgpu-paint', () => ({
  MAX_GPU_PAINTS: 256,
  createWebGpuPaint: async () => ({
    begin: vi.fn(),
    draw: vi.fn(),
    group: vi.fn(),
    flush: vi.fn(),
    dispose: vi.fn(),
  }),
}))
vi.mock('../scene/webgpu-studio', async (importOriginal) => ({
  ...(await importOriginal<typeof Studio>()),
  createWebGpuStudio: async () => ({
    prepareSprites: (encoder: GPUCommandEncoder, inputs?: Map<HTMLCanvasElement, unknown>) =>
      new Map(Array.from(inputs?.keys() ?? [], (key) => [key, { output: {} }])),
    releaseSprites,
    draw: vi.fn(),
    dispose: vi.fn(),
  }),
}))

const frame: SceneFrame = { width: 800, height: 600, pixelRatio: 1, scrollX: 0, scrollY: 48 }
const pane = { x: 100, y: 50, width: 600, height: 64 }
async function fixture() {
  const output = document.createElement('canvas')
  const source = document.createElement('canvas')
  source.width = 1600
  source.height = 1600
  source.dataset.liquidGlassCanvas = '2d'
  source.dataset.liquidGlassCanvasFormat = 'srgb8'
  const media = {
    kind: 'media',
    source,
    space: 'document',
    opacity: 1,
    fit: 'fill',
    position: [0, 0],
    radius: 0,
    rect: { x: 0, y: 0, width: 800, height: 800 },
  } satisfies SceneItem
  const glass = {
    kind: 'glass',
    space: 'viewport',
    rect: pane,
    opacity: 1,
    radius: 32,
    displacement: [0, 0, 0],
    blur: 3,
    saturation: 1,
    tint: [0, 0, 0, 0],
    studio: { ...GLASS_STUDIO_DEFAULTS, shadowFactor: 0, shapeRoundness: 2 },
  } satisfies SceneItem
  const scene: GlassScene = {
    items: [media, glass],
    background: [1, 1, 1, 1],
    samplingRegion: pane,
  }
  const context = {
    configure: vi.fn(),
    unconfigure: vi.fn(),
    getCurrentTexture: () => ({ createView: () => ({}) }),
  }
  vi.spyOn(output, 'getContext').mockReturnValue(context as unknown as GPUCanvasContext)
  vi.spyOn(source, 'getContext').mockReturnValue({
    getContextAttributes: () => ({ colorSpace: 'srgb', colorType: 'unorm8' }),
  } as unknown as CanvasRenderingContext2D)
  const completions: Array<{ resolve: () => void; reject: (e: Error) => void }> = []
  const queue = {
    copyExternalImageToTexture: vi.fn(),
    submit: vi.fn(),
    onSubmittedWorkDone: () =>
      new Promise<void>((resolve, reject) => completions.push({ resolve, reject })),
  }
  const device = Object.assign(new EventTarget(), {
    lost: new Promise<never>(() => {}),
    limits: { maxTextureDimension2D: 8192 },
    createTexture: vi.fn(({ size }: { size: number[] }) => ({
      width: size[0],
      height: size[1],
      createView: () => ({}),
      destroy: vi.fn(),
    })),
    createCommandEncoder: () => ({
      beginRenderPass: () => ({ setScissorRect: vi.fn(), end: vi.fn() }),
      finish: () => ({}),
    }),
    queue,
    destroy: vi.fn(),
  })
  vi.stubGlobal('GPUTextureUsage', { COPY_DST: 1, TEXTURE_BINDING: 2, RENDER_ATTACHMENT: 4 })
  vi.stubGlobal('navigator', {
    gpu: {
      requestAdapter: async () => ({ requestDevice: async () => device }),
      getPreferredCanvasFormat: () => 'bgra8unorm',
    },
  })
  const lost = vi.fn()
  const renderer = await createWebGpuRenderer(output, lost)
  if (!renderer) throw Error('Renderer setup failed')
  return { scene, frame, media, glass, renderer, context, lost, device, queue, completions }
}

afterEach(() => {
  releaseSprites.mockClear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('WebGPU frame submission', () => {
  it('expires filtered snapshots when a bitmap becomes live during a WebGL handoff', async () => {
    const { scene, media, glass, renderer } = await fixture()
    const bitmap = Object.assign(document.createElement('canvas'), { width: 600, height: 64 })
    const label: SceneItem = {
      kind: 'sprite',
      bitmap,
      rect: { x: 92, y: 42, width: 616, height: 80 },
      space: 'viewport',
      opacity: 0.5,
      blur: { kind: 'gaussian', sourceRect: pane, sigma: 2, rasterScale: 1 },
    }
    const draw = () => renderer.render({ ...scene, items: [media, label, glass] }, frame)
    expect(draw()).toBe(true)
    expect(releaseSprites).not.toHaveBeenCalled()
    document.body.append(bitmap)
    expect(draw()).toBe(false)
    bitmap.remove()
    expect(releaseSprites).toHaveBeenCalledOnce()
    expect(draw()).toBe(true)
    renderer.dispose()
  })
  it.each(['standalone', 'grouped'])(
    'refreshes a %s SVG canvas only when its pixel revision changes',
    async (mode) => {
      const { scene, renderer, queue, media, glass } = await fixture()
      const bitmap = document.createElement('canvas')
      const render = (revision: number) => {
        const icon = {
          kind: 'sprite',
          rect: pane,
          space: 'viewport',
          opacity: 1,
          bitmap,
          revision,
        } satisfies SceneItem
        const item: SceneItem =
          mode === 'grouped'
            ? { kind: 'opacity-group', rect: pane, space: 'viewport', opacity: 0.5, items: [icon] }
            : icon
        return renderer.render({ ...scene, items: [media, item, glass] }, frame)
      }
      const copies = () =>
        queue.copyExternalImageToTexture.mock.calls.filter(([src]) => src.source === bitmap)
      expect(render(0)).toBe(true)
      expect(render(0)).toBe(true)
      expect(copies()).toHaveLength(1)
      expect(render(1)).toBe(true)
      expect(copies()).toHaveLength(2)
      renderer.dispose()
    }
  )
  it('bounds outstanding work and resumes with new pixels when the queue drains', async () => {
    const { scene, renderer, queue, completions } = await fixture()
    for (let i = 0; i < 3; i++) expect(renderer.render(scene, frame)).toBe(true)
    expect(renderer.render(scene, frame)).toBe(false)
    expect(releaseSprites).toHaveBeenCalledOnce()
    expect(queue.submit).toHaveBeenCalledTimes(3)
    expect(queue.copyExternalImageToTexture).toHaveBeenCalledTimes(3)
    completions[0]!.resolve()
    await Promise.resolve()
    expect(renderer.render(scene, { ...frame, scrollY: 128 })).toBe(true)
    expect(queue.submit).toHaveBeenCalledTimes(4)
    const calls = queue.copyExternalImageToTexture.mock.calls
    expect(calls).toHaveLength(4)
    expect(calls[3]![0].origin[1]).toBeGreaterThan(calls[0]![0].origin[1])
    renderer.dispose()
  })
  it('fails closed before uploading if any source lacks a format assertion', async () => {
    const { scene, media, glass, renderer, queue } = await fixture()
    const source = document.createElement('canvas')
    source.dataset.liquidGlassCanvas = '2d'
    const probe = vi.spyOn(source, 'getContext')
    expect(renderer.render({ ...scene, items: [media, { ...media, source }, glass] }, frame)).toBe(
      false
    )
    expect(probe).not.toHaveBeenCalled()
    expect(queue.copyExternalImageToTexture).not.toHaveBeenCalled()
    expect(queue.submit).not.toHaveBeenCalled()
    renderer.dispose()
  })
  it('invalidates once on queue loss and releases all cached textures on disposal', async () => {
    const { scene, renderer, device, context, completions, lost } = await fixture()
    expect(renderer.render(scene, frame)).toBe(true)
    completions[0]!.reject(new Error('GPU disconnected'))
    await Promise.resolve()
    device.dispatchEvent(new Event('uncapturederror'))
    expect(lost).toHaveBeenCalledOnce()
    expect(renderer.render(scene, frame)).toBe(false)
    renderer.dispose()
    renderer.dispose()
    expect(device.destroy).toHaveBeenCalledOnce()
    expect(context.unconfigure).toHaveBeenCalledOnce()
    for (const item of device.createTexture.mock.results)
      expect(item.value.destroy).toHaveBeenCalledOnce()
  })
})
