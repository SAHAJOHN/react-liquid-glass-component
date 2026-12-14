import { canvasCrop } from './canvas-crop'
import type { GlassScene, SceneFrame, SceneRect } from './types'
import { viewportClip } from './clip-stack'
import { createWebGpuPaint } from './webgpu-paint'
import { createWebGpuStudio, pixelBounds, renderTarget } from './webgpu-studio'
import { supportedCanvasFrame, createSourceCheck } from './webgpu-media'
import { planWebGpuScene, type WebGpuPaint } from './webgpu-plan'

type Target = ReturnType<typeof renderTarget>

// Keep the viewport pixel grid while allocating only the part that can be
// sampled. Small size changes during a transition can reuse the same targets.
export function paintTile(region: SceneRect, width: number, height: number) {
  const w = Math.min(width, Math.ceil(region.width / 128) * 128)
  const h = Math.min(height, Math.ceil(region.height / 64) * 64)
  return {
    x: Math.min(region.x, width - w),
    y: Math.min(region.y, height - h),
    width: w,
    height: h,
  }
}

export async function createWebGpuRenderer(canvas: HTMLCanvasElement, onLost: () => void) {
  const output = canvas.getContext('webgpu')
  if (!output || !('configure' in output)) return null
  const adapter = await navigator.gpu.requestAdapter()
  if (!adapter) return null
  const device = await adapter.requestDevice()
  const context = output
  let disposed = false
  let lost = false
  const failed = () => {
    if (!disposed && !lost) {
      lost = true
      onLost()
    }
  }
  device.addEventListener('uncapturederror', failed)
  void device.lost.then(failed)
  try {
    const format = navigator.gpu.getPreferredCanvasFormat()
    const [paint, studio] = await Promise.all([
      createWebGpuPaint(device),
      createWebGpuStudio(device, format),
    ])
    const max = device.limits.maxTextureDimension2D
    const allowed = (width: number, height: number) =>
      width > 0 && height > 0 && width <= max && height <= max
    const classify = createSourceCheck()
    const textures = new Map<HTMLCanvasElement, Target & { revision: number | null | undefined }>()
    let backdrop: Target | undefined
    let group: Target | undefined
    let inFlight = 0
    const upload = (bitmap: HTMLCanvasElement, crop?: SceneRect, revision?: number) => {
      const width = crop?.width ?? bitmap.width
      const height = crop?.height ?? bitmap.height
      let target = textures.get(bitmap)
      const size: [number, number] = [width, height]
      if (!target || target.texture.width !== width || target.texture.height !== height) {
        target?.texture.destroy()
        const texture = device.createTexture({
          size,
          format: 'rgba8unorm',
          usage:
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
        })
        target = { texture, view: texture.createView(), revision }
        textures.set(bitmap, target)
      } else if (!crop && target.revision === revision) return target.view
      device.queue.copyExternalImageToTexture(
        { source: bitmap, origin: crop ? [crop.x, crop.y] : [0, 0] },
        { texture: target.texture, premultipliedAlpha: true },
        size
      )
      // Live crops must never be reused as unversioned static bitmaps.
      target.revision = crop ? null : revision
      return target.view
    }

    const tryRender = (scene: GlassScene, frame: SceneFrame) => {
      // With several submissions still queued, hand this frame to WebGL.
      // A delayed GPU must not accumulate an unbounded queue of old scroll positions.
      if (lost || disposed || inFlight >= 3) return false
      const width = Math.round(frame.width * frame.pixelRatio)
      const height = Math.round(frame.height * frame.pixelRatio)
      if (!allowed(width, height)) return false
      const plan = planWebGpuScene(scene, frame, width, height)
      // Keep a complete simple scene on the same surface when the last
      // canvas scrolls past, but never switch for a static scene alone.
      if (!plan || (!plan.sources.size && !canvas.isConnected)) return false
      // Limit additional RGBA textures independently of the WebGL cache.
      let pixels = plan.blurPixels
      if (plan.blurs) {
        for (const { plan: blur } of plan.blurs.values())
          if (!allowed(blur.textureWidth, blur.textureHeight)) return false
      }
      for (const bitmap of plan.bitmaps.keys()) {
        if (!allowed(bitmap.width, bitmap.height) || bitmap.isConnected || plan.sources.has(bitmap))
          return false
        pixels += bitmap.width * bitmap.height
      }
      const copies = new Map<HTMLCanvasElement, SceneRect>()
      for (const [source, rect] of plan.sources) {
        if (!allowed(source.width, source.height)) return false
        const kind = classify(source)
        if (!kind) return false
        if (kind === 'copy') {
          const crop = (rect && canvasCrop(source, rect, [plan.bounds], 3, 2_000_000)) ?? {
            x: 0,
            y: 0,
            width: source.width,
            height: source.height,
          }
          pixels += crop.width * crop.height
          copies.set(source, crop)
        }
      }
      if (pixels > 16_777_216) return false
      const live = new Map<
        HTMLCanvasElement,
        { texture: GPUExternalTexture; crop?: never } | { texture: GPUTextureView; crop: SceneRect }
      >()
      const frames: VideoFrame[] = []
      try {
        for (const source of plan.sources.keys()) {
          const crop = copies.get(source)
          if (crop) {
            live.set(source, { texture: upload(source, crop), crop })
            continue
          }
          const capture = new VideoFrame(source, {
            timestamp: Math.round(performance.now() * 1000),
          })
          frames.push(capture)
          if (!supportedCanvasFrame(source, capture)) return false
          live.set(source, { texture: device.importExternalTexture({ source: capture }) })
        }
        if (!backdrop || canvas.width !== width || canvas.height !== height) {
          canvas.width = width
          canvas.height = height
          context.configure({ device, format, alphaMode: 'opaque' })
        }
        const region = pixelBounds(plan.region, frame, width, height, 2)
        const tile = paintTile(region, width, height)
        if (
          !backdrop ||
          backdrop.texture.width !== tile.width ||
          backdrop.texture.height !== tile.height
        ) {
          backdrop?.texture.destroy()
          group?.texture.destroy()
          group = undefined
          backdrop = renderTarget(device, tile.width, tile.height)
        }
        for (const [key, value] of textures) {
          if (!plan.bitmaps.has(key) && !plan.sources.has(key)) {
            value.texture.destroy()
            textures.delete(key)
          }
        }
        const encoder = device.createCommandEncoder()
        const blurred = studio.prepareSprites(encoder, plan.blurs)
        const begin = (target: Target, clear?: GPUColor) => {
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: target.view,
                loadOp: clear ? 'clear' : 'load',
                storeOp: 'store',
                clearValue: clear ?? [0, 0, 0, 0],
              },
            ],
          })
          pass.setScissorRect(region.x - tile.x, region.y - tile.y, region.width, region.height)
          return pass
        }
        const draw = (pass: GPURenderPassEncoder, item: WebGpuPaint) => {
          if (item.kind === 'media') {
            const media = live.get(item.source)!
            paint.draw(pass, item, media.texture, media.crop)
          } else if (item.kind === 'sprite' && item.blur) {
            const entry = blurred.get(item.bitmap)
            if (!entry) throw new Error('Missing WebGPU sprite blur')
            paint.draw(pass, item, entry.output)
          } else {
            const view =
              item.kind === 'sprite' ? upload(item.bitmap, undefined, item.revision) : null
            paint.draw(pass, item, view)
          }
        }
        paint.begin(frame, width, height, tile)
        let pass = begin(backdrop, scene.background)
        for (const item of plan.paints) {
          if (item.kind === 'opacity-group') {
            pass.end()
            group ??= renderTarget(device, tile.width, tile.height)
            const scratch = begin(group, [0, 0, 0, 0])
            for (const child of item.items) draw(scratch, child)
            scratch.end()
            pass = begin(backdrop)
            paint.group(pass, item, group.view, item.mask ? upload(item.mask.bitmap) : undefined)
          } else draw(pass, item)
        }
        pass.end()
        paint.flush()
        studio.draw(
          encoder,
          backdrop.view,
          context.getCurrentTexture().createView(),
          plan.lens,
          viewportClip(plan.lens, frame),
          frame,
          width,
          height,
          tile
        )
        device.queue.submit([encoder.finish()])
        inFlight++
        void device.queue.onSubmittedWorkDone().then(() => {
          inFlight--
        }, failed)
        return true
      } finally {
        for (const capture of frames) capture.close()
      }
    }
    return {
      render(scene: GlassScene, frame: SceneFrame) {
        const submitted = tryRender(scene, frame)
        // A rejected scene can reconnect or edit a former detached source.
        // Do not carry its filtered pixels across the WebGL handoff.
        if (!submitted) studio.releaseSprites()
        return submitted
      },
      dispose() {
        if (disposed) return
        disposed = true
        context.unconfigure()
        for (const value of textures.values()) value.texture.destroy()
        textures.clear()
        backdrop?.texture.destroy()
        group?.texture.destroy()
        paint.dispose()
        studio.dispose()
        device.destroy()
      },
    }
  } catch (error) {
    disposed = true
    device.destroy()
    throw error
  }
}
