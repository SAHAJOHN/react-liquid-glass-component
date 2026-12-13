import { afterEach, describe, expect, it, vi } from 'vitest'
import { GLASS_STUDIO_DEFAULTS } from '../studio-props'
import { createWebGpuStudio } from '../scene/webgpu-studio'
import type { SceneFrame, SceneGlass } from '../scene/types'

function fixture() {
  vi.stubGlobal('GPUTextureUsage', { TEXTURE_BINDING: 4, RENDER_ATTACHMENT: 8 })
  vi.stubGlobal('GPUBufferUsage', { UNIFORM: 1, COPY_DST: 2 })
  const pass = {
    setPipeline: vi.fn(),
    setBindGroup: vi.fn(),
    setScissorRect: vi.fn(),
    draw: vi.fn(),
    end: vi.fn(),
  }
  const device = {
    createShaderModule: vi.fn(() => ({})),
    createRenderPipelineAsync: vi.fn(async () => ({
      getBindGroupLayout: vi.fn(() => ({})),
    })),
    createBuffer: vi.fn(() => ({ destroy: vi.fn() })),
    createTexture: vi.fn(() => ({ createView: vi.fn(() => ({})), destroy: vi.fn() })),
    createSampler: vi.fn(() => ({})),
    createBindGroup: vi.fn(() => ({})),
    queue: { writeBuffer: vi.fn(), submit: vi.fn() },
  }
  const encoder = {
    beginRenderPass: vi.fn(() => pass),
  }
  const lens = {
    kind: 'glass',
    rect: { x: 10, y: 20, width: 180, height: 64 },
    space: 'viewport',
    opacity: 1,
    radius: 32,
    displacement: [0, 0, 0],
    blur: 3,
    saturation: 1,
    tint: [0, 0, 0, 0],
    studio: { ...GLASS_STUDIO_DEFAULTS, shadowFactor: 0 },
  } satisfies SceneGlass & { studio: typeof GLASS_STUDIO_DEFAULTS }
  const frame: SceneFrame = {
    width: 390,
    height: 844,
    pixelRatio: 1,
    devicePixelRatio: 3,
    scrollX: 0,
    scrollY: 10,
  }
  return { device, encoder, pass, lens, frame }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('WebGPU Studio pass', () => {
  it('blurs in both axes and records one scissored optical draw without submitting', async () => {
    const { device, encoder, pass, lens, frame } = fixture()
    const studio = await createWebGpuStudio(
      device as unknown as GPUDevice,
      'rgba8unorm' as GPUTextureFormat
    )
    const input = {}
    const output = {}
    studio.draw(
      encoder as unknown as GPUCommandEncoder,
      input as GPUTextureView,
      output as GPUTextureView,
      lens,
      lens.rect,
      frame,
      390,
      844
    )
    expect(device.createRenderPipelineAsync).toHaveBeenCalledTimes(3)
    expect(device.queue.writeBuffer).toHaveBeenCalledOnce()
    expect(encoder.beginRenderPass).toHaveBeenLastCalledWith({
      colorAttachments: [
        { view: output, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] },
      ],
    })
    expect(pass.setScissorRect).toHaveBeenLastCalledWith(8, 18, 184, 68)
    expect(pass.draw).toHaveBeenCalledWith(3)
    expect(device.queue.submit).not.toHaveBeenCalled()
    studio.dispose()
    expect(device.createBuffer.mock.results[0]?.value.destroy).toHaveBeenCalledOnce()
    for (const result of device.createTexture.mock.results)
      expect(result.value.destroy).toHaveBeenCalledOnce()
  })

  it('reuses a bind group for the same input view and avoids work after dispose', async () => {
    const { device, encoder, pass, lens, frame } = fixture()
    const studio = await createWebGpuStudio(
      device as unknown as GPUDevice,
      'bgra8unorm' as GPUTextureFormat
    )
    const input = {}
    const output = {}
    const draw = () =>
      studio.draw(
        encoder as unknown as GPUCommandEncoder,
        input as GPUTextureView,
        output as GPUTextureView,
        lens,
        lens.rect,
        frame,
        390,
        844
      )
    draw()
    draw()
    expect(device.createBindGroup).toHaveBeenCalledTimes(3)
    expect(pass.draw).toHaveBeenCalledTimes(6)
    studio.dispose()
    draw()
    expect(pass.draw).toHaveBeenCalledTimes(6)
  })
})
