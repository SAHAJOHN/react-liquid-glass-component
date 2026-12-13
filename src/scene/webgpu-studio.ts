import type { GlassStudioProps } from '../studio-props'
import type { SceneFrame, SceneGlass, SceneRect } from './types'
import { blurRadius, kernel, studioShift } from './studio-kernel'
import { webGpuStudioShader } from './webgpu-studio-shader'

export type WebGpuStudioGlass = SceneGlass & { studio: GlassStudioProps }

export function pixelBounds(
  rect: SceneRect,
  frame: SceneFrame,
  width: number,
  height: number,
  margin = 0
) {
  const x = Math.max(0, Math.floor(((rect.x - margin) * width) / frame.width))
  const y = Math.max(0, Math.floor(((rect.y - margin) * height) / frame.height))
  const right = Math.min(width, Math.ceil(((rect.x + rect.width + margin) * width) / frame.width))
  const bottom = Math.min(
    height,
    Math.ceil(((rect.y + rect.height + margin) * height) / frame.height)
  )
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) }
}

export function renderTarget(device: GPUDevice, width: number, height: number) {
  const texture = device.createTexture({
    size: [width, height],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
  })
  return { texture, view: texture.createView() }
}

export async function createWebGpuStudio(device: GPUDevice, format: GPUTextureFormat) {
  const module = device.createShaderModule({ code: webGpuStudioShader })
  const pipeline = (entryPoint: string, target: GPUTextureFormat) =>
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'vertexMain' },
      fragment: { module, entryPoint, targets: [{ format: target }] },
    })
  const [horizontal, vertical, surface] = await Promise.all([
    pipeline('horizontal', 'rgba8unorm'),
    pipeline('vertical', 'rgba8unorm'),
    pipeline('fragmentMain', format),
  ])
  const values = new Float32Array(44 + 100 * 4)
  const uniforms = device.createBuffer({
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' })
  let lastRadius = -1
  let pairCount = 0
  let center = 1
  let cached: ReturnType<typeof targets> | undefined
  function targets(input: GPUTextureView, width: number, height: number) {
    const a = renderTarget(device, width, height)
    const b = renderTarget(device, width, height)
    const bind = (pipe: GPURenderPipeline, texture: GPUTextureView, blurred?: GPUTextureView) => {
      const entries: GPUBindGroupEntry[] = [
        { binding: 0, resource: texture },
        { binding: 1, resource: sampler },
        { binding: 2, resource: { buffer: uniforms } },
      ]
      if (blurred) entries.push({ binding: 3, resource: blurred })
      return device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries })
    }
    return {
      input,
      width,
      height,
      a: a.view,
      b: b.view,
      horizontal: bind(horizontal, input),
      vertical: bind(vertical, a.view),
      surface: bind(surface, input, b.view),
      dispose() {
        a.texture.destroy()
        b.texture.destroy()
      },
    }
  }
  let disposed = false
  return {
    draw(
      encoder: GPUCommandEncoder,
      input: GPUTextureView,
      output: GPUTextureView,
      lens: WebGpuStudioGlass,
      rect: SceneRect,
      frame: SceneFrame,
      width: number,
      height: number,
      tile: SceneRect = { x: 0, y: 0, width, height }
    ) {
      if (disposed || !width || !height) return
      if (
        !cached ||
        cached.input !== input ||
        cached.width !== tile.width ||
        cached.height !== tile.height
      ) {
        cached?.dispose()
        cached = targets(input, tile.width, tile.height)
      }
      const s = lens.studio
      const ratio = Math.min(width / frame.width, height / frame.height)
      const radius = blurRadius(s.blurRadius)
      if (lastRadius !== radius) {
        const weights = kernel(radius)
        lastRadius = radius
        pairCount = weights.count
        center = weights.center
        for (let i = 0; i < pairCount; i++) {
          values[44 + i * 4] = weights.pairs[i * 2]!
          values[45 + i * 4] = weights.pairs[i * 2 + 1]!
        }
      }
      const aa = frame.height * 0.001 + 1 / ratio
      const shift = studioShift(s)
      const region = pixelBounds(rect, frame, width, height, shift + radius / ratio + aa + 2)
      if (
        region.x < tile.x ||
        region.y < tile.y ||
        region.x + region.width > tile.x + tile.width ||
        region.y + region.height > tile.y + tile.height
      )
        throw new Error('Incomplete WebGPU optical region')
      const pane = pixelBounds(rect, frame, width, height, aa)
      values.set([frame.width, frame.height, width, height], 0)
      values.set([rect.x, rect.y, rect.width, rect.height], 4)
      values.set(
        [(Math.min(rect.width, rect.height) * 0.5 * s.shapeRadius) / 100, s.shapeRoundness],
        8
      )
      values.set([s.refThickness, s.refDistance, s.refFactor, s.refDispersion], 12)
      values.set([s.refFresnelRange, s.refFresnelHardness / 100, s.refFresnelFactor / 100], 16)
      values.set(
        [s.glareRange, s.glareHardness / 100, s.glareFactor / 100, s.glareConvergence / 100],
        20
      )
      values.set(
        [
          s.glareOppositeFactor / 100,
          ((s.glareAngle + (lens.glareOffset?.current ?? 0)) * Math.PI) / 180,
        ],
        24
      )
      values.set([tile.x, tile.y], 26)
      values.set([s.tint.r / 255, s.tint.g / 255, s.tint.b / 255, s.tint.a], 28)
      values.set(
        [
          (region.x + 0.5) / width,
          (region.y + 0.5) / height,
          (region.x + region.width - 0.5) / width,
          (region.y + region.height - 0.5) / height,
        ],
        32
      )
      values.set(
        [
          frame.devicePixelRatio ?? frame.pixelRatio,
          Math.max(0, Math.min(1, lens.opacity)),
          Math.max(1, Math.min(2, lens.magnification ?? 1)),
          ratio,
        ],
        36
      )
      values.set([s.blurEdge ? 1 : 0, center, pairCount], 40)
      device.queue.writeBuffer(uniforms, 0, values, 0, 44 + pairCount * 4)
      const draw = (
        pipe: GPURenderPipeline,
        binding: GPUBindGroup,
        view: GPUTextureView,
        box: SceneRect
      ) => {
        const pass = encoder.beginRenderPass({
          colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
        })
        pass.setScissorRect(box.x, box.y, box.width, box.height)
        pass.setPipeline(pipe)
        pass.setBindGroup(0, binding)
        pass.draw(3)
        pass.end()
      }
      const blur = { ...region, x: region.x - tile.x, y: region.y - tile.y }
      draw(horizontal, cached.horizontal, cached.a, blur)
      draw(vertical, cached.vertical, cached.b, blur)
      draw(surface, cached.surface, output, pane)
    },
    dispose() {
      if (disposed) return
      disposed = true
      uniforms.destroy()
      cached?.dispose()
      cached = undefined
    },
  }
}
