import type { SceneFrame, SceneItem, SceneOpacityPaint, SceneRect } from './types'
import { MAX_SCENE_CLIPS, packSceneClips, sceneClips, viewportClip } from './clip-stack'
import { compactShader } from '../shader-source'

export const MAX_GPU_PAINTS = 256
const stride = 256
type Group = Extract<SceneItem, { kind: 'opacity-group' }>

const externalSample = compactShader(`
  let pixel = textureSampleBaseClampToEdge(source, sourceSampler, uv);
`)
const textureSample = compactShader(`
  var sourceUV = uv;
  if (paint.viewport.w == 3.0) {
    sourceUV = (uv - paint.colorOrMask.xy) / paint.colorOrMask.zw;
  }
  var pixel = textureSampleLevel(source, sourceSampler, sourceUV, 0.0);
  if (paint.viewport.w == 1.0) {
    pixel = vec4f(paint.colorOrMask.rgb * paint.colorOrMask.a, paint.colorOrMask.a);
  } else if (paint.viewport.w == 2.0) {
    let maskUV = (point - paint.colorOrMask.xy) / paint.colorOrMask.zw;
    if (any(maskUV < vec2f(0.0)) || any(maskUV > vec2f(1.0))) { discard; }
    fade *= textureSampleLevel(mask, sourceSampler, maskUV, 0.0).a;
  }
`)
const shader = (external: boolean) =>
  compactShader(`
struct Paint {
  rect: vec4f,
  colorOrMask: vec4f,
  params: vec4f,
  viewport: vec4f,
  clips: array<vec4f, ${MAX_SCENE_CLIPS}>,
  shapes: array<vec4f, ${MAX_SCENE_CLIPS}>,
  origin: vec2f,
}
@group(0) @binding(0) var<uniform> paint: Paint;
@group(0) @binding(1) var source: ${external ? 'texture_external' : 'texture_2d<f32>'};
@group(0) @binding(2) var sourceSampler: sampler;
${external ? '' : '@group(0) @binding(3) var mask: texture_2d<f32>;'}

struct VertexOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vertex(@builtin(vertex_index) i: u32) -> VertexOut {
  let uv = vec2f(f32(i & 1u), f32(i >> 1u));
  let xy = (paint.rect.xy - paint.origin + uv * paint.rect.zw) / paint.viewport.xy;
  return VertexOut(vec4f(xy.x * 2.0 - 1.0, 1.0 - xy.y * 2.0, 0.0, 1.0), uv);
}

fn coverage(point: vec2f, size: vec2f, shape: vec2f) -> f32 {
  let r = clamp(shape.x, 0.0, min(size.x, size.y) * 0.5);
  let d = abs(point - size * 0.5) - size * 0.5;
  var dist = min(max(d.x, d.y), 0.0) + length(max(d, vec2f(0.0)));
  if (r > 0.0 && d.x > -r && d.y > -r) {
    let corner = d + vec2f(r);
    let n = max(2.0, shape.y);
    dist = pow(pow(corner.x, n) + pow(corner.y, n), 1.0 / n) - r;
  }
  let aa = 0.75 / paint.viewport.z;
  return 1.0 - smoothstep(-aa, aa, dist);
}

@fragment fn fragment(@location(0) uv: vec2f) -> @location(0) vec4f {
  let local = uv * paint.rect.zw;
  let point = local + paint.rect.xy;
  var fade = paint.params.y;
  for (var i = 0u; i < u32(paint.params.w); i++) {
    let c = paint.clips[i];
    fade *= coverage(point - c.xy, c.zw, paint.shapes[i].xy);
  }
  if (paint.params.x >= 0.0) {
    fade *= coverage(local, paint.rect.zw, vec2f(paint.params.x, 2.0));
  }
  ${external ? externalSample : textureSample}
  return vec4f(pixel.rgb * paint.params.z, pixel.a) * fade;
}
`)

export async function createWebGpuPaint(device: GPUDevice) {
  const alignment = Math.max(stride, device.limits.minUniformBufferOffsetAlignment)
  const values = new Float32Array((alignment * MAX_GPU_PAINTS) / 4)
  const uniforms = device.createBuffer({
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' })
  const dummy = device.createTexture({
    size: [1, 1],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING,
  })
  const empty = dummy.createView()
  const pipeline = async (external: boolean) => {
    const entries: GPUBindGroupLayoutEntry[] = [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        buffer: { hasDynamicOffset: true, minBindingSize: stride },
      },
      {
        binding: 1,
        visibility: GPUShaderStage.FRAGMENT,
        ...(external ? { externalTexture: {} } : { texture: {} }),
      },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
    ]
    if (!external) entries.push({ binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} })
    const layout = device.createBindGroupLayout({ entries })
    const module = device.createShaderModule({ code: shader(external) })
    const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
    const program = await device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint: 'vertex' },
      fragment: {
        module,
        entryPoint: 'fragment',
        targets: [{ format: 'rgba8unorm', blend: { color: over, alpha: over } }],
      },
      primitive: { topology: 'triangle-strip' },
    })
    return { program, layout }
  }
  const [flat, live] = await Promise.all([pipeline(false), pipeline(true)])
  let frame: SceneFrame
  let tile: SceneRect
  let ratio = 1
  let index = 0
  const fixed = new WeakMap<GPUTextureView, GPUBindGroup>()
  const draw = (
    pass: GPURenderPassEncoder,
    item: SceneOpacityPaint | Group,
    source: GPUTextureView | GPUExternalTexture,
    mask?: GPUTextureView,
    crop?: SceneRect
  ) => {
    if (index >= MAX_GPU_PAINTS) throw new Error('Too many WebGPU paints')
    const grouped = item.kind === 'opacity-group'
    const rect: SceneRect = grouped ? tile : viewportClip(item, frame)
    const clips = sceneClips(item)
    const offset = index++ * alignment
    const k = offset / 4
    values.set([rect.x, rect.y, rect.width, rect.height], k)
    const radius = item.kind === 'media' || item.kind === 'solid' ? item.radius : -1
    values.set(
      [radius, Math.min(1, Math.max(0, item.opacity)), item.brightness ?? 1, clips.length],
      k + 8
    )
    values.set([tile.x, tile.y], k + 48)
    values.set(
      [tile.width, tile.height, ratio, item.kind === 'solid' ? 1 : mask ? 2 : crop ? 3 : 0],
      k + 12
    )
    if (clips.length) {
      const packed = packSceneClips(clips, frame)
      if (!packed) throw new Error('Invalid WebGPU scene clips')
      values.set(packed.rects, k + 16)
      for (let i = 0; i < clips.length; i++) {
        values[k + 32 + 4 * i] = packed.shapes[2 * i]!
        values[k + 33 + 4 * i] = packed.shapes[2 * i + 1]!
      }
    }
    if (item.kind === 'solid') values.set(item.color, k + 4)
    if (item.kind === 'media' && crop) {
      const { width, height } = item.source
      values.set([crop.x / width, crop.y / height, crop.width / width, crop.height / height], k + 4)
    }
    if (grouped && item.mask) {
      const r = viewportClip(item.mask, frame)
      values.set([r.x, r.y, r.width, r.height], k + 4)
    }
    // Imported external textures expire when this frame closes. Reuse only
    // bindings for persistent views without a separate group mask.
    const external = item.kind === 'media' && !crop
    const { program, layout } = external ? live : flat
    const key = !external && !mask ? (source as GPUTextureView) : undefined
    let binding = key && fixed.get(key)
    if (!binding) {
      const entries: GPUBindGroupEntry[] = [
        { binding: 0, resource: { buffer: uniforms, size: stride } },
        { binding: 1, resource: source },
        { binding: 2, resource: sampler },
      ]
      if (!external) entries.push({ binding: 3, resource: mask ?? empty })
      binding = device.createBindGroup({ layout, entries })
      if (key) fixed.set(key, binding)
    }
    pass.setPipeline(program)
    pass.setBindGroup(0, binding, [offset])
    pass.draw(4)
  }
  return {
    begin(
      next: SceneFrame,
      width: number,
      height: number,
      box: SceneRect = { x: 0, y: 0, width, height }
    ) {
      tile = {
        x: (box.x * next.width) / width,
        y: (box.y * next.height) / height,
        width: (box.width * next.width) / width,
        height: (box.height * next.height) / height,
      }
      frame = next
      ratio = Math.min(width / frame.width, height / frame.height)
      index = 0
    },
    draw(
      pass: GPURenderPassEncoder,
      item: SceneOpacityPaint,
      source: GPUTextureView | GPUExternalTexture | null,
      crop?: SceneRect
    ) {
      draw(pass, item, source ?? empty, undefined, crop)
    },
    group(pass: GPURenderPassEncoder, item: Group, source: GPUTextureView, mask?: GPUTextureView) {
      draw(pass, item, source, mask)
    },
    flush() {
      if (index) device.queue.writeBuffer(uniforms, 0, values, 0, (index * alignment) / 4)
    },
    dispose() {
      uniforms.destroy()
      dummy.destroy()
    },
  }
}
