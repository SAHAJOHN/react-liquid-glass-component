import type { GlassStudioProps } from '../studio-props'
import type { SceneFrame, SceneGlass, SceneRect } from './types'
import { effectiveStudioBlurRadius, kernel, studioBodyTravel, studioShift } from './studio-kernel'
import { spriteBlurTaps } from './sprite-blur-pass'
import type { WebGpuBlur } from './webgpu-plan'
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

export function renderTarget(device: GPUDevice, width: number, height: number, copy = false) {
  const texture = device.createTexture({
    size: [width, height],
    format: 'rgba8unorm',
    usage:
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.RENDER_ATTACHMENT |
      (copy ? GPUTextureUsage.COPY_DST : 0),
  })
  return { texture, view: texture.createView() }
}

function drawPass(
  encoder: GPUCommandEncoder,
  pipe: GPURenderPipeline,
  binding: GPUBindGroup,
  view: GPUTextureView,
  box: SceneRect
) {
  const pass = encoder.beginRenderPass({
    colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
  })
  pass.setScissorRect(box.x, box.y, box.width, box.height)
  pass.setPipeline(pipe)
  pass.setBindGroup(0, binding)
  pass.draw(3)
  pass.end()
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
  const buffer = () =>
    device.createBuffer({
      size: values.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
  const uniforms = buffer()
  const sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' })
  let lastRadius = -1
  let pairCount = 0
  let center = 1
  let cached: ReturnType<typeof targets> | undefined
  const bind = (
    pipe: GPURenderPipeline,
    texture: GPUTextureView,
    params: GPUBuffer,
    blurred?: GPUTextureView
  ) => {
    const entries: GPUBindGroupEntry[] = [
      { binding: 0, resource: texture },
      { binding: 1, resource: sampler },
      { binding: 2, resource: { buffer: params } },
    ]
    if (blurred) entries.push({ binding: 3, resource: blurred })
    return device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries })
  }
  function targets(input: GPUTextureView, width: number, height: number) {
    const a = renderTarget(device, width, height)
    const b = renderTarget(device, width, height)
    return {
      input,
      width,
      height,
      a: a.view,
      b: b.view,
      horizontal: bind(horizontal, input, uniforms),
      vertical: bind(vertical, a.view, uniforms),
      surface: bind(surface, input, uniforms, b.view),
      dispose() {
        a.texture.destroy()
        b.texture.destroy()
      },
    }
  }
  function filterSprite(encoder: GPUCommandEncoder, bitmap: HTMLCanvasElement, key: WebGpuBlur) {
    const { plan } = key
    const { textureWidth: width, textureHeight: height, sigmaX, sigmaY } = plan
    // Newly allocated texels outside the copied image are transparent.
    // The final pass may overwrite the padded input once the first pass ends.
    const padded = renderTarget(device, width, height, true)
    const scratch = renderTarget(device, width, height)
    const x = buffer()
    const y = buffer()
    const dispose = () => {
      padded.texture.destroy()
      scratch.texture.destroy()
      x.destroy()
      y.destroy()
    }
    try {
      device.queue.copyExternalImageToTexture(
        { source: bitmap },
        {
          texture: padded.texture,
          origin: [plan.insetPixelsX, plan.insetPixelsY],
          premultipliedAlpha: true,
        },
        [plan.contentWidth, plan.contentHeight]
      )
      // Keep independent uniforms for each axis and the subsequent lens pass.
      const params = new Float32Array(values.length)
      params.set([width, height], 2)
      params.set([0.5 / width, 0.5 / height, 1 - 0.5 / width, 1 - 0.5 / height], 32)
      const write = (target: GPUBuffer, sigma: number) => {
        const weights = spriteBlurTaps(sigma)
        params.set([weights.center, weights.count], 41)
        for (let i = 0; i < weights.count; i++) {
          params[44 + i * 4] = weights.pairs[i * 2]!
          params[45 + i * 4] = weights.pairs[i * 2 + 1]!
        }
        device.queue.writeBuffer(target, 0, params, 0, 44 + weights.count * 4)
      }
      write(x, sigmaX)
      write(y, sigmaY)
      const box = { x: 0, y: 0, width, height }
      drawPass(encoder, horizontal, bind(horizontal, padded.view, x), scratch.view, box)
      drawPass(encoder, vertical, bind(vertical, scratch.view, y), padded.view, box)
      return { key, output: padded.view, dispose }
    } catch (error) {
      dispose()
      throw error
    }
  }
  const sprites = new Map<HTMLCanvasElement, ReturnType<typeof filterSprite>>()
  function releaseSprites() {
    if (!sprites.size) return
    for (const entry of sprites.values()) entry.dispose()
    sprites.clear()
  }
  let disposed = false
  return {
    releaseSprites,
    prepareSprites(encoder: GPUCommandEncoder, blurs?: ReadonlyMap<HTMLCanvasElement, WebGpuBlur>) {
      // Release every stale target before allocating any replacement. Screen
      // position, clips and opacity are applied later by the paint pass.
      for (const [bitmap, entry] of sprites) {
        const next = blurs?.get(bitmap)
        const { key } = entry
        if (
          next &&
          next.revision === key.revision &&
          next.plan.contentWidth === key.plan.contentWidth &&
          next.plan.contentHeight === key.plan.contentHeight &&
          next.plan.sigmaX === key.plan.sigmaX &&
          next.plan.sigmaY === key.plan.sigmaY
        )
          continue
        entry.dispose()
        sprites.delete(bitmap)
      }
      if (!disposed && blurs) {
        for (const [bitmap, key] of blurs) {
          if (!sprites.has(bitmap)) sprites.set(bitmap, filterSprite(encoder, bitmap, key))
        }
      }
      return sprites
    },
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
      const radius = effectiveStudioBlurRadius(
        s.blurRadius,
        lens.lensProfile,
        lens.lensMaterial,
        lens.rect.width,
        lens.rect.height
      )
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
      const region = pixelBounds(
        rect,
        frame,
        width,
        height,
        shift +
          studioBodyTravel(lens.magnification, rect.width, rect.height) +
          radius / ratio +
          aa +
          2
      )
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
          Math.max(0.4, Math.min(2, lens.magnification ?? 1)),
          ratio,
        ],
        36
      )
      const iosFlag = lens.lensProfile === 'ios' ? (lens.lensMaterial === 'clear' ? 2 : 1) : 0
      values.set([s.blurEdge ? 1 : 0, center, pairCount, iosFlag], 40)
      device.queue.writeBuffer(uniforms, 0, values, 0, 44 + pairCount * 4)
      const blur = { ...region, x: region.x - tile.x, y: region.y - tile.y }
      drawPass(encoder, horizontal, cached.horizontal, cached.a, blur)
      drawPass(encoder, vertical, cached.vertical, cached.b, blur)
      drawPass(encoder, surface, cached.surface, output, pane)
    },
    dispose() {
      if (disposed) return
      disposed = true
      uniforms.destroy()
      releaseSprites()
      cached?.dispose()
      cached = undefined
    },
  }
}
