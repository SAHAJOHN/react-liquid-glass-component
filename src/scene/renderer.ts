import type {
  GlassScene,
  SceneFrame,
  SceneClip,
  SceneClipGroup,
  SceneFilteredPaint,
  SceneFilteredGroup,
  SceneGlass,
  SceneItem,
  SceneOpacityPaint,
  SceneProjectedPlane,
  SceneRect,
  SceneRenderer,
} from './types'
import { canvasCrop, createCanvasCrop, declaresCanvasFormat, isSrgb8Canvas } from './canvas-crop'
import { createStudioPass } from './studio-pass'
import { createBackdropPass } from './backdrop-pass'
import { createSpriteBlurPass } from './sprite-blur-pass'
import { createGroupFilterPass } from './group-filter-pass'
import { createGroupBlendPass } from './group-blend-pass'
import { createGroupTransformPass } from './group-transform-pass'
import type { ProjectedPlaneClip } from './projected-plane-pass'
import type { Scene3DRuntime } from './scene-3d-runtime'
import { isSupportedBackdropOps } from './backdrop-filter'
import { mixBlendOperation } from './mix-blend-plan'
import { invertTransform2D, isFiniteTransform2D } from './transform2d'
import { proveBackdropSampling } from './backdrop-sampling'
import { samplingRelationToRegions, validSamplingRegion } from './sampling-boundary'
import { studioSdfSource } from './studio-shader'
import { MAX_SCENE_CLIPS, packSceneClips, sceneClips, viewportClip } from './clip-stack'
import { copyLayerSnapshot, planLayerAtlas, type LayerAtlasSlot } from './layered-snapshot'
import { compactShader } from '../shader-source'

const vertexSource = compactShader(`
attribute vec2 a_position;
uniform vec2 u_viewport;
uniform vec4 u_rect;
varying vec2 v_local;
void main() {
  v_local = a_position;
  vec2 position = (u_rect.xy + a_position * u_rect.zw) / u_viewport;
  gl_Position = vec4(position.x * 2.0 - 1.0, 1.0 - position.y * 2.0, 0.0, 1.0);
}
`)

const fragmentSource = compactShader(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_source;
uniform sampler2D u_map;
uniform bool u_hasMap;
uniform bool u_hasGroupMask;
uniform vec4 u_groupMaskRect;
uniform int u_xChannel;
uniform int u_yChannel;
uniform int u_mode;
uniform vec2 u_viewport;
uniform vec2 u_texel;
uniform vec4 u_rect;
uniform vec4 u_color;
uniform vec3 u_displacement;
uniform float u_radius;
uniform float u_blur;
uniform float u_pixelRatio;
uniform float u_opacity;
uniform float u_brightness;
uniform float u_saturation;
uniform float u_magnification;
uniform float u_thickness;
uniform int u_clipCount;
uniform vec4 u_clips[${MAX_SCENE_CLIPS}];
uniform vec2 u_clipShapes[${MAX_SCENE_CLIPS}];
uniform vec4 u_media;
varying vec2 v_local;

${studioSdfSource}

float mapChannel(vec3 value, int channel) {
  if (channel == 0) return value.r;
  if (channel == 1) return value.g;
  return value.b;
}

float roundedCoverage(vec2 point, vec2 size, float requestedRadius, float roundness) {
  float distance = studioSdf(point, size, requestedRadius, roundness);
  float aa = 0.75 / u_pixelRatio;
  return 1.0 - smoothstep(-aa, aa, distance);
}

vec2 safeUv(vec2 uv, vec2 center) {
  vec2 limit = u_texel * 0.5;
  if (any(lessThan(uv, limit)) || any(greaterThan(uv, vec2(1.0) - limit))) {
    return center;
  }
  return uv;
}

vec3 sampleGlass(vec2 uv, vec2 center) {
  uv = safeUv(uv, center);
  vec3 color = texture2D(u_source, uv).rgb;
  if (u_blur <= 0.0) return color;
  vec2 tap = vec2(u_blur) / u_viewport;
  color *= 0.4;
  color += texture2D(u_source, safeUv(uv + vec2(tap.x, 0.0), center)).rgb * 0.15;
  color += texture2D(u_source, safeUv(uv - vec2(tap.x, 0.0), center)).rgb * 0.15;
  color += texture2D(u_source, safeUv(uv + vec2(0.0, tap.y), center)).rgb * 0.15;
  color += texture2D(u_source, safeUv(uv - vec2(0.0, tap.y), center)).rgb * 0.15;
  return color;
}

void main() {
  float clipCoverage = u_opacity;
  for (int i = 0; i < ${MAX_SCENE_CLIPS}; i++) {
    if (i < u_clipCount) {
      vec2 point = u_rect.xy + v_local * u_rect.zw - u_clips[i].xy;
      clipCoverage *= roundedCoverage(point, u_clips[i].zw, u_clipShapes[i].x, u_clipShapes[i].y);
    }
  }
  if (clipCoverage <= 0.0) discard;
  if (u_mode == 0) {
    vec4 pixel = texture2D(u_source, vec2(v_local.x, 1.0 - v_local.y));
    if (u_hasGroupMask) {
      vec2 maskUv = (u_rect.xy + v_local * u_rect.zw - u_groupMaskRect.xy) / u_groupMaskRect.zw;
      if (any(lessThan(maskUv, vec2(0.0))) || any(greaterThan(maskUv, vec2(1.0)))) discard;
      pixel *= texture2D(u_map, vec2(maskUv.x, 1.0 - maskUv.y)).a;
    }
    gl_FragColor = vec4(pixel.rgb * u_brightness, pixel.a) * clipCoverage;
    return;
  }

  vec2 size = u_rect.zw;
  vec2 p = (v_local - 0.5) * size;
  float radius = clamp(u_radius, 0.0, min(size.x, size.y) * 0.5);
  vec2 q = abs(p) - size * 0.5 + radius;
  float distance = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  float aa = 0.75 / u_pixelRatio;
  float coverage = (1.0 - smoothstep(-aa, aa, distance)) * clipCoverage;
  if (coverage <= 0.0) discard;

  if (u_mode == 3) {
    vec2 uv = (v_local - u_media.xy) / u_media.zw;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) discard;
    vec4 pixel = texture2D(u_source, vec2(uv.x, 1.0 - uv.y));
    gl_FragColor = vec4(pixel.rgb * u_brightness, pixel.a) * coverage;
    return;
  }

  if (u_mode == 1) {
    float alpha = u_color.a * coverage;
    gl_FragColor = vec4(u_color.rgb * alpha * u_brightness, alpha);
    return;
  }

  vec2 screen = (u_rect.xy + v_local * size) / u_viewport;
  vec2 center = vec2(screen.x, 1.0 - screen.y);
  vec2 offset;
  if (u_hasMap) {
    vec3 map = texture2D(u_map, vec2(v_local.x, 1.0 - v_local.y)).rgb;
    offset = vec2(mapChannel(map, u_xChannel) - 0.5,
                 0.5 - mapChannel(map, u_yChannel)) / u_viewport;
  } else {
    vec2 normal;
    if (q.x > 0.0 || q.y > 0.0) {
      vec2 corner = max(q, 0.0);
      normal = length(corner) > 0.0 ? normalize(corner) * sign(p) : vec2(0.0);
    } else {
      normal = q.x > q.y ? vec2(sign(p.x), 0.0) : vec2(0.0, sign(p.y));
    }
    float depth = max(12.0, min(size.x, size.y) * 0.25);
    float edge = 1.0 - smoothstep(0.0, depth, max(-distance, 0.0));
    offset = vec2(normal.x, -normal.y) * edge * 0.12 / u_viewport;
  }
  float insideDepth = max(-distance, 0.0);
  // Thickness is the width of the refracting rim, in CSS pixels. A finite
  // profile leaves the plate's interior undistorted unless its body lens is on.
  // Negative thickness keeps the legacy profile for older internal callers.
  if (u_thickness >= 0.0) {
    if (u_thickness == 0.0) offset = vec2(0.0);
    else offset *= 1.0 - smoothstep(0.0, u_thickness, insideDepth);
  }
  // A lens also changes the scale of the scene across its body. The legacy map
  // is nearly flat in the center, so it cannot supply this on its own. Keep
  // optical scaling through the inner region, returning smoothly at the rim.
  float bodyWeight = smoothstep(0.0, min(size.x, size.y) * 0.2, insideDepth);
  float lensScale = (1.0 - 1.0 / u_magnification) * bodyWeight / 180.0;
  offset += vec2(p.x, -p.y) * lensScale / u_viewport;
  // The outside of the rounded pane samples the unmodified scene. Legacy maps
  // can request tens of pixels of travel right at that boundary, producing a
  // visible seam and a folded inner band. Converge smoothly to identity, with
  // travel bounded by the distance to the edge instead of a hard clamp.
  float maxScale = max(abs(u_displacement.r), max(abs(u_displacement.g), abs(u_displacement.b)));
  float travel = length(offset * u_viewport) * maxScale;
  offset *= insideDepth / max(insideDepth + travel, 0.0001);
  vec3 color = sampleGlass(center + offset * u_displacement.r, center);
  if (u_displacement.g != u_displacement.r || u_displacement.b != u_displacement.r) {
    color.g = sampleGlass(center + offset * u_displacement.g, center).g;
    color.b = sampleGlass(center + offset * u_displacement.b, center).b;
  }
  float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luminance), color, u_saturation);
  color = mix(color, u_color.rgb, u_color.a);
  gl_FragColor = vec4(color * coverage, coverage);
}
`)

interface MediaTexture {
  texture: WebGLTexture
  width: number
  height: number
  textureWidth: number
  textureHeight: number
  crop: { x: number; y: number; width: number; height: number } | undefined
  revision: number
  uploadedRevision: number
  time: number
  url: string
  lastFrame: number
  lastErrorCheck: number
  tracksVideoFrames: boolean
  stop: () => void
}

function viewportRect(
  rect: SceneRect,
  space: 'document' | 'viewport',
  frame: SceneFrame
): SceneRect {
  return {
    x: rect.x - (space === 'document' ? frame.scrollX : 0),
    y: rect.y - (space === 'document' ? frame.scrollY : 0),
    width: rect.width,
    height: rect.height,
  }
}

const maxNativeCropPixels = 2_000_000

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Cannot allocate scene shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const reason = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(`Cannot compile scene shader: ${reason}`)
  }
  return shader
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource)
  let fragment: WebGLShader | undefined
  let program: WebGLProgram | null = null
  try {
    fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource)
    program = gl.createProgram()
    if (!program) throw new Error('Cannot allocate scene program')
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Cannot link scene program: ${gl.getProgramInfoLog(program)}`)
    }
    return program
  } catch (error) {
    if (program) gl.deleteProgram(program)
    throw error
  } finally {
    gl.deleteShader(vertex)
    if (fragment) gl.deleteShader(fragment)
  }
}

// The output can survive an effect restart even when the source canvas was
// removed. A canvas is bound to its original context type until it is replaced.
const webgl2Outputs = new WeakSet<HTMLCanvasElement>()

function sceneContext(
  canvas: HTMLCanvasElement,
  preferWebGL2: boolean,
  options?: { alpha?: boolean; preserveDrawingBuffer?: boolean }
): WebGLRenderingContext | null {
  const attributes: WebGLContextAttributes = {
    alpha: options?.alpha ?? false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: options?.preserveDrawingBuffer ?? false,
  }
  if (preferWebGL2 || webgl2Outputs.has(canvas)) {
    try {
      const gl = canvas.getContext('webgl2', attributes)
      if (gl) {
        webgl2Outputs.add(canvas)
        return gl
      }
    } catch {
      // Some WebGL1-only browsers throw for an unsupported context name.
    }
  }
  try {
    return canvas.getContext('webgl', attributes)
  } catch {
    return null
  }
}

function uploadCanvasRegion(
  gl: WebGL2RenderingContext,
  source: HTMLCanvasElement,
  crop: SceneRect,
  resized: boolean
) {
  try {
    // UNPACK_FLIP_Y_WEBGL is enabled. Skips count from the bottom, while
    // canvasCrop and the media UV transform both measure y from the top.
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, crop.x)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, source.height - crop.y - crop.height)
    if (resized) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        crop.width,
        crop.height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source
      )
    } else {
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        crop.width,
        crop.height,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source
      )
    }
  } finally {
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
  }
}

/** Compose on the GPU and present to the viewport or to the individual pane canvases. */
export function createSceneRenderer(
  canvas: HTMLCanvasElement,
  preferWebGL2 = false,
  output: 'viewport' | 'panes' = 'viewport',
  contextOptions?: { alpha?: boolean; preserveDrawingBuffer?: boolean },
  get3D?: () => Scene3DRuntime | null
): SceneRenderer | null {
  const context = sceneContext(canvas, preferWebGL2, contextOptions)
  if (!context) return null
  let nativeUpload =
    typeof WebGL2RenderingContext !== 'undefined' && context instanceof WebGL2RenderingContext
      ? context
      : null
  const textures = new Set<WebGLTexture>()
  const bitmaps = new Map<
    HTMLCanvasElement,
    { texture: WebGLTexture; width: number; height: number; revision: number | undefined }
  >()
  const unseen = new Map<HTMLCanvasElement, Extract<SceneItem, { kind: 'sprite' }>>()
  // Only unused, immutable compiler bitmaps count toward these limits. The
  // current scene remains pinned even when it exceeds the cache budget.
  const retainedBitmaps = new Map<HTMLCanvasElement, number>()
  const mutableCanvases = new WeakSet<HTMLCanvasElement>()
  const nextBitmaps = new Map<HTMLCanvasElement, number | undefined>()
  const nextMedia = new Set<HTMLVideoElement | HTMLCanvasElement>()
  const canvasUses = new Map<HTMLCanvasElement, { count: number; eligible: boolean }>()
  const clipDepths = new Set<number>()
  const backdropDepths = new Set<number>()
  const maxRetainedBytes = 8 * 1024 * 1024
  const maxRetainedCount = 128
  let retainedBytes = 0
  let lastRevisionErrorCheck = -Infinity
  let uncheckedRevisionUpload = false
  const media = new Map<HTMLVideoElement | HTMLCanvasElement, MediaTexture>()
  const cropCanvases = new Set<HTMLCanvasElement>()
  const nativeCropCanvases = new Set<HTMLCanvasElement>()
  const mediaStaging = createCanvasCrop()
  let layerStaging: { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } | undefined
  let program: WebGLProgram | undefined
  let buffer: WebGLBuffer | null = null
  let framebuffer: WebGLFramebuffer | null = null
  let groupFramebuffer: WebGLFramebuffer | null = null
  const nestedTargets: Array<{
    framebuffer: WebGLFramebuffer
    texture: WebGLTexture
    width: number
    height: number
    backdrop?: {
      snapshot: WebGLTexture
      pass: ReturnType<typeof createBackdropPass>
      pixels: number
    }
    clipComposite?: { framebuffer: WebGLFramebuffer; texture: WebGLTexture; pixels: number }
    projection?: {
      framebuffer: WebGLFramebuffer
      texture: WebGLTexture
      pixels: number
      width: number
      height: number
    }
  }> = []
  let scene: GlassScene | null = null
  let layeredItems: SceneGlass[] = []
  let disposed = false
  let failed = false
  let studioPass: ReturnType<typeof createStudioPass> | undefined
  let backdropPass: ReturnType<typeof createBackdropPass> | undefined
  let spriteBlurPass: ReturnType<typeof createSpriteBlurPass> | undefined
  let groupFilterPass: ReturnType<typeof createGroupFilterPass> | undefined
  let groupBlendPass: ReturnType<typeof createGroupBlendPass> | undefined
  let groupTransformPass: ReturnType<typeof createGroupTransformPass> | undefined
  let projectedPlanePass: ReturnType<Scene3DRuntime['createProjectedPlanePass']> | undefined

  const releaseNestedBackdrop = (target: (typeof nestedTargets)[number]) => {
    if (!target.backdrop) return
    target.backdrop.pass.dispose()
    context.deleteTexture(target.backdrop.snapshot)
    textures.delete(target.backdrop.snapshot)
    delete target.backdrop
  }

  const releaseNestedClipComposite = (target: (typeof nestedTargets)[number]) => {
    if (!target.clipComposite) return
    context.deleteFramebuffer(target.clipComposite.framebuffer)
    context.deleteTexture(target.clipComposite.texture)
    textures.delete(target.clipComposite.texture)
    delete target.clipComposite
  }
  const releaseNestedProjection = (target: (typeof nestedTargets)[number]) => {
    if (!target.projection) return
    context.deleteFramebuffer(target.projection.framebuffer)
    context.deleteTexture(target.projection.texture)
    textures.delete(target.projection.texture)
    delete target.projection
  }
  const dispose = () => {
    if (disposed) return
    disposed = true
    nestedTargets.forEach(releaseNestedBackdrop)
    nestedTargets.forEach(releaseNestedClipComposite)
    nestedTargets.forEach(releaseNestedProjection)
    studioPass?.dispose()
    backdropPass?.dispose()
    spriteBlurPass?.dispose()
    groupFilterPass?.dispose()
    groupBlendPass?.dispose()
    groupTransformPass?.dispose()
    projectedPlanePass?.dispose()
    for (const texture of textures) context.deleteTexture(texture)
    textures.clear()
    bitmaps.clear()
    unseen.clear()
    retainedBitmaps.clear()
    retainedBytes = 0
    for (const entry of media.values()) entry.stop()
    media.clear()
    mediaStaging.release()
    if (layerStaging) {
      layerStaging.canvas.width = 0
      layerStaging.canvas.height = 0
      layerStaging = undefined
    }
    if (framebuffer) context.deleteFramebuffer(framebuffer)
    if (groupFramebuffer) context.deleteFramebuffer(groupFramebuffer)
    nestedTargets.forEach((target) => context.deleteFramebuffer(target.framebuffer))
    nestedTargets.length = 0
    if (buffer) context.deleteBuffer(buffer)
    if (program) context.deleteProgram(program)
    scene = null
    layeredItems = []
  }

  const createTexture = () => {
    const texture = context.createTexture()
    if (!texture) throw new Error('Cannot allocate scene texture')
    textures.add(texture)
    context.activeTexture(context.TEXTURE0)
    context.bindTexture(context.TEXTURE_2D, texture)
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE)
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE)
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR)
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.LINEAR)
    return texture
  }

  try {
    program = createProgram(context)
    const activeProgram = program
    const position = context.getAttribLocation(activeProgram, 'a_position')
    if (position < 0) throw new Error('Missing scene vertex attribute')
    const uniform = (name: string) => {
      const location = context.getUniformLocation(activeProgram, name)
      if (!location) throw new Error(`Missing scene uniform: ${name}`)
      return location
    }
    const uniforms = {
      source: uniform('u_source'),
      map: uniform('u_map'),
      hasMap: uniform('u_hasMap'),
      hasGroupMask: uniform('u_hasGroupMask'),
      groupMaskRect: uniform('u_groupMaskRect'),
      xChannel: uniform('u_xChannel'),
      yChannel: uniform('u_yChannel'),
      mode: uniform('u_mode'),
      viewport: uniform('u_viewport'),
      texel: uniform('u_texel'),
      rect: uniform('u_rect'),
      color: uniform('u_color'),
      displacement: uniform('u_displacement'),
      radius: uniform('u_radius'),
      blur: uniform('u_blur'),
      pixelRatio: uniform('u_pixelRatio'),
      opacity: uniform('u_opacity'),
      brightness: uniform('u_brightness'),
      saturation: uniform('u_saturation'),
      magnification: uniform('u_magnification'),
      thickness: uniform('u_thickness'),
      clipCount: uniform('u_clipCount'),
      clips: uniform('u_clips[0]'),
      clipShapes: uniform('u_clipShapes[0]'),
      media: uniform('u_media'),
    }
    const maxTextureSize: unknown = context.getParameter(context.MAX_TEXTURE_SIZE)
    if (typeof maxTextureSize !== 'number' || maxTextureSize <= 0) {
      throw new Error('Cannot determine scene texture limit')
    }
    buffer = context.createBuffer()
    framebuffer = context.createFramebuffer()
    if (!buffer || !framebuffer) throw new Error('Cannot allocate scene drawing resources')
    const quadBuffer = buffer
    const sceneFramebuffer = framebuffer
    const sceneTexture = createTexture()
    const snapshotTexture = createTexture()
    context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
    context.bufferData(
      context.ARRAY_BUFFER,
      new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
      context.STATIC_DRAW
    )
    context.disable(context.DEPTH_TEST)
    context.disable(context.CULL_FACE)
    context.disable(context.SCISSOR_TEST)
    context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
    context.activeTexture(context.TEXTURE0)
    let targetWidth = 0
    let targetHeight = 0
    let frameNumber = 0
    let groupTexture: WebGLTexture | undefined
    let groupWidth = 0
    let groupHeight = 0
    let layerAtlas: WebGLTexture | undefined
    let layerAtlasWidth = 0
    let layerAtlasHeight = 0
    let layerBatchingDisabled = false
    const nestedPixelBudget = 2_000_000
    let spriteBlurTargetPixels = 0
    const nestedPixels = () =>
      nestedTargets.reduce(
        (total, target) =>
          total +
          target.width * target.height +
          (target.backdrop?.pixels ?? 0) +
          (target.clipComposite?.pixels ?? 0) +
          (target.projection?.pixels ?? 0),
        0
      )
    const activeScratchNeeds: Array<{ backdrop: boolean; clip: boolean } | undefined> = []
    // Only tail depths above the current group are inactive. Keep them warm
    // until a later allocation would otherwise exceed the shared budget.
    const fitNestedBudget = (activeDepth: number, required: () => number) => {
      let pixels = required()
      if (!Number.isSafeInteger(pixels) || pixels < 0) return false
      while (pixels > nestedPixelBudget && nestedTargets.length > activeDepth + 1) {
        const target = nestedTargets.pop()
        if (!target) break
        releaseNestedBackdrop(target)
        releaseNestedClipComposite(target)
        context.deleteFramebuffer(target.framebuffer)
        context.deleteTexture(target.texture)
        textures.delete(target.texture)
        pixels = required()
      }
      const current = nestedTargets[activeDepth]
      const needed = activeScratchNeeds[activeDepth]
      if (pixels > nestedPixelBudget && current && needed) {
        if (!needed.backdrop) releaseNestedBackdrop(current)
        if (!needed.clip) releaseNestedClipComposite(current)
        pixels = required()
      }
      return Number.isSafeInteger(pixels) && pixels <= nestedPixelBudget
    }
    const estimatedBlurPixels = (
      width: number,
      height: number,
      textureWidth: number,
      textureHeight: number,
      sigma: number
    ) => {
      if (sigma === 0) return 0
      const padX = Math.ceil((3 * sigma * textureWidth) / width) + 2
      const padY = Math.ceil((3 * sigma * textureHeight) / height) + 2
      const pixels = (textureWidth + padX * 2) * (textureHeight + padY * 2) * 3 + 32
      return Number.isSafeInteger(pixels) && pixels > 0 ? pixels : Infinity
    }
    const reserveNestedBlur = (pixels: number, inputPixels: number, activeDepth: number) => {
      if (!nestedTargets.length) return true
      if (!fitNestedBudget(activeDepth, () => nestedPixels() + inputPixels + pixels)) return false
      if (
        nestedPixels() + inputPixels + Math.max(spriteBlurTargetPixels, pixels) >
        nestedPixelBudget
      ) {
        spriteBlurPass?.dispose()
        spriteBlurPass = undefined
        spriteBlurTargetPixels = 0
      }
      return true
    }
    const recordBlur = (result: {
      textureWidth: number
      textureHeight: number
      ownership: 'input' | 'pass'
    }) => {
      if (result.ownership === 'pass')
        spriteBlurTargetPixels = result.textureWidth * result.textureHeight * 3 + 32
    }

    const releaseLayerAtlas = () => {
      if (layerAtlas) {
        context.deleteTexture(layerAtlas)
        textures.delete(layerAtlas)
        layerAtlas = undefined
      }
      layerAtlasWidth = 0
      layerAtlasHeight = 0
      if (layerStaging) {
        layerStaging.canvas.width = 0
        layerStaging.canvas.height = 0
        layerStaging = undefined
      }
    }

    const prepareLayerAtlas = () => {
      if (!layerStaging) {
        const staging = document.createElement('canvas')
        const stagingContext = staging.getContext('2d')
        if (!stagingContext) return false
        layerStaging = { canvas: staging, context: stagingContext }
      }
      if (!layerAtlas) layerAtlas = createTexture()
      if (layerAtlasWidth !== targetWidth || layerAtlasHeight !== targetHeight) {
        context.activeTexture(context.TEXTURE0)
        context.bindTexture(context.TEXTURE_2D, layerAtlas)
        context.texImage2D(
          context.TEXTURE_2D,
          0,
          context.RGBA,
          targetWidth,
          targetHeight,
          0,
          context.RGBA,
          context.UNSIGNED_BYTE,
          null
        )
        if (context.getError() !== context.NO_ERROR) return false
        layerAtlasWidth = targetWidth
        layerAtlasHeight = targetHeight
      }
      if (layerStaging.canvas.width !== targetWidth) layerStaging.canvas.width = targetWidth
      if (layerStaging.canvas.height !== targetHeight) layerStaging.canvas.height = targetHeight
      return true
    }

    const ensureGroupTarget = () => {
      groupFramebuffer ??= context.createFramebuffer()
      groupTexture ??= createTexture()
      if (!groupFramebuffer || !groupTexture) return false
      if (groupWidth === targetWidth && groupHeight === targetHeight) return true
      context.activeTexture(context.TEXTURE0)
      context.bindTexture(context.TEXTURE_2D, groupTexture)
      context.texImage2D(
        context.TEXTURE_2D,
        0,
        context.RGBA,
        targetWidth,
        targetHeight,
        0,
        context.RGBA,
        context.UNSIGNED_BYTE,
        null
      )
      context.bindFramebuffer(context.FRAMEBUFFER, groupFramebuffer)
      context.framebufferTexture2D(
        context.FRAMEBUFFER,
        context.COLOR_ATTACHMENT0,
        context.TEXTURE_2D,
        groupTexture,
        0
      )
      if (
        context.checkFramebufferStatus(context.FRAMEBUFFER) !== context.FRAMEBUFFER_COMPLETE ||
        context.getError() !== context.NO_ERROR
      )
        return false
      groupWidth = targetWidth
      groupHeight = targetHeight
      return true
    }

    const resize = (frame: SceneFrame) => {
      // The hook caps DPR at 2 and the backing buffer at two million pixels.
      // Keep the device's texture-size limit as the final allocation boundary.
      const width = Math.max(1, Math.round(frame.width * frame.pixelRatio))
      const height = Math.max(1, Math.round(frame.height * frame.pixelRatio))
      if (width > maxTextureSize || height > maxTextureSize) return false
      if (
        targetWidth === width &&
        targetHeight === height &&
        canvas.width === width &&
        canvas.height === height
      )
        return true
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      context.activeTexture(context.TEXTURE0)
      for (const texture of [sceneTexture, snapshotTexture]) {
        context.bindTexture(context.TEXTURE_2D, texture)
        context.texImage2D(
          context.TEXTURE_2D,
          0,
          context.RGBA,
          width,
          height,
          0,
          context.RGBA,
          context.UNSIGNED_BYTE,
          null
        )
      }
      context.bindFramebuffer(context.FRAMEBUFFER, sceneFramebuffer)
      context.framebufferTexture2D(
        context.FRAMEBUFFER,
        context.COLOR_ATTACHMENT0,
        context.TEXTURE_2D,
        sceneTexture,
        0
      )
      if (
        context.checkFramebufferStatus(context.FRAMEBUFFER) !== context.FRAMEBUFFER_COMPLETE ||
        context.getError() !== context.NO_ERROR
      )
        return false
      targetWidth = width
      targetHeight = height
      return true
    }

    const deleteBitmap = (bitmap: HTMLCanvasElement) => {
      const entry = bitmaps.get(bitmap)
      if (!entry) return
      const bytes = retainedBitmaps.get(bitmap)
      if (bytes !== undefined) {
        retainedBytes -= bytes
        retainedBitmaps.delete(bitmap)
      }
      context.deleteTexture(entry.texture)
      textures.delete(entry.texture)
      bitmaps.delete(bitmap)
    }

    const checkBitmapSize = (bitmap: HTMLCanvasElement) => {
      if (
        bitmap.width <= 0 ||
        bitmap.height <= 0 ||
        bitmap.width > maxTextureSize ||
        bitmap.height > maxTextureSize
      ) {
        throw new Error('Scene bitmap exceeds texture limits')
      }
    }

    const upload = (bitmap: HTMLCanvasElement, revision: number | undefined) => {
      checkBitmapSize(bitmap)
      const existing = bitmaps.get(bitmap)
      if (bitmap.isConnected) mutableCanvases.add(bitmap)
      const reusable = existing && !mutableCanvases.has(bitmap)
      const sameSize =
        reusable && existing.width === bitmap.width && existing.height === bitmap.height
      if (sameSize && existing.revision === revision) return 'unchanged' as const
      if (existing && !reusable) deleteBitmap(bitmap)
      const texture = reusable ? existing.texture : createTexture()
      context.activeTexture(context.TEXTURE0)
      context.bindTexture(context.TEXTURE_2D, texture)
      context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, 1)
      context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1)
      if (sameSize) {
        context.texSubImage2D(
          context.TEXTURE_2D,
          0,
          0,
          0,
          context.RGBA,
          context.UNSIGNED_BYTE,
          bitmap
        )
      } else {
        context.texImage2D(
          context.TEXTURE_2D,
          0,
          context.RGBA,
          context.RGBA,
          context.UNSIGNED_BYTE,
          bitmap
        )
      }
      bitmaps.set(bitmap, { texture, width: bitmap.width, height: bitmap.height, revision })
      return sameSize ? ('updated' as const) : ('allocated' as const)
    }

    const drawSprite = (texture: WebGLTexture, rect: SceneRect) => {
      context.uniform1i(uniforms.mode, 0)
      context.uniform4f(uniforms.rect, rect.x, rect.y, rect.width, rect.height)
      context.activeTexture(context.TEXTURE0)
      context.bindTexture(context.TEXTURE_2D, texture)
      context.drawArrays(context.TRIANGLE_STRIP, 0, 4)
    }

    const renderProjectedPlane = (
      plan: SceneProjectedPlane,
      paint: {
        clip?: SceneClip
        clips?: readonly SceneClip[]
        opacity: number
        space: 'document' | 'viewport'
      },
      frame: SceneFrame,
      texture: WebGLTexture,
      textureWidth: number,
      textureHeight: number,
      destinationFramebuffer: WebGLFramebuffer | null,
      destinationWidth: number,
      destinationHeight: number,
      restore: { width: number; height: number; framebuffer: WebGLFramebuffer | null }
    ): boolean => {
      if (!plan.visibleForBackface) return true
      if (
        !Number.isFinite(paint.opacity) ||
        paint.opacity < 0 ||
        paint.opacity > 1 ||
        !Number.isFinite(frame.width) ||
        !Number.isFinite(frame.height) ||
        frame.width <= 0 ||
        frame.height <= 0
      )
        return false
      const runtime3d = get3D?.() ?? null
      if (!runtime3d) return false
      const shifted =
        paint.space === 'document'
          ? runtime3d.translateProjectedPlanePlan(plan, -frame.scrollX, -frame.scrollY)
          : plan
      if (!shifted) return false
      const clips: ProjectedPlaneClip[] = sceneClips({
        clip: paint.clip,
        clips: paint.clips,
      } as SceneItem).map((clip) => {
        const rect = viewportClip(clip, frame)
        return {
          rect,
          radius: clip.radius,
          ...(clip.roundness !== undefined ? { roundness: clip.roundness } : {}),
        }
      })
      let mask: { texture: WebGLTexture; rect: SceneRect; space: 'local' } | undefined
      if (shifted.mask) {
        const entry = bitmaps.get(shifted.mask.bitmap)
        if (!entry) return false
        mask = { texture: entry.texture, rect: shifted.mask.rect, space: 'local' }
      }
      try {
        projectedPlanePass ??= runtime3d.createProjectedPlanePass(context)
        return projectedPlanePass.render({
          texture,
          sourceRect: shifted.localBounds,
          textureWidth,
          textureHeight,
          inverseHomography: shifted.inverseHomography,
          polygons: shifted.clippedPolygons.map((polygon) => polygon.vertices),
          viewportWidth: frame.width,
          viewportHeight: frame.height,
          destinationFramebuffer,
          destinationWidth,
          destinationHeight,
          opacity: paint.opacity,
          ...(clips.length ? { clips } : {}),
          ...(mask ? { mask } : {}),
          maxTextureSize,
        })
      } finally {
        context.useProgram(activeProgram)
        context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
        context.enableVertexAttribArray(position)
        context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
        context.viewport(0, 0, restore.width, restore.height)
        context.bindFramebuffer(context.FRAMEBUFFER, restore.framebuffer)
        context.blendEquation(context.FUNC_ADD)
        context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
        context.enable(context.BLEND)
        context.disable(context.SCISSOR_TEST)
        context.activeTexture(context.TEXTURE1)
        context.bindTexture(context.TEXTURE_2D, snapshotTexture)
        context.activeTexture(context.TEXTURE0)
        context.bindTexture(context.TEXTURE_2D, snapshotTexture)
      }
    }

    // Present the in-progress scene while it still excludes this pane's own
    // content. A later glass pane still samples that content from the scene
    // framebuffer after the remaining items have been drawn.
    const present = (viewport: SceneRect, region?: SceneRect, texture = sceneTexture) => {
      context.bindFramebuffer(context.FRAMEBUFFER, null)
      context.disable(context.BLEND)
      context.disable(context.SCISSOR_TEST)
      if (region) {
        const scaleX = targetWidth / viewport.width
        const scaleY = targetHeight / viewport.height
        const left = Math.max(0, Math.floor(region.x * scaleX))
        const right = Math.min(targetWidth, Math.ceil((region.x + region.width) * scaleX))
        const top = Math.max(0, Math.floor(region.y * scaleY))
        const bottom = Math.min(targetHeight, Math.ceil((region.y + region.height) * scaleY))
        if (right <= left || bottom <= top) return
        context.enable(context.SCISSOR_TEST)
        context.scissor(left, targetHeight - bottom, right - left, bottom - top)
      }
      context.uniform1i(uniforms.clipCount, 0)
      context.uniform1f(uniforms.opacity, 1)
      context.uniform1f(uniforms.brightness, 1)
      drawSprite(texture, viewport)
      context.disable(context.SCISSOR_TEST)
    }

    const createMedia = (source: HTMLVideoElement | HTMLCanvasElement): MediaTexture => {
      const entry: MediaTexture = {
        texture: createTexture(),
        width: 0,
        height: 0,
        textureWidth: 0,
        textureHeight: 0,
        crop: undefined,
        revision: 0,
        uploadedRevision: -1,
        time: -1,
        url: '',
        lastFrame: -1,
        lastErrorCheck: -Infinity,
        tracksVideoFrames: false,
        stop: () => {},
      }
      if (source instanceof HTMLVideoElement) {
        let callback: number | undefined
        let active = true
        const changed = () => {
          entry.revision += 1
        }
        const watch = () => {
          if (!active || typeof source.requestVideoFrameCallback !== 'function') return
          callback = source.requestVideoFrameCallback(() => {
            changed()
            watch()
          })
        }
        entry.tracksVideoFrames = typeof source.requestVideoFrameCallback === 'function'
        source.addEventListener('loadeddata', changed)
        source.addEventListener('seeked', changed)
        source.addEventListener('pause', changed)
        source.addEventListener('resize', changed)
        watch()
        entry.stop = () => {
          active = false
          if (callback !== undefined) source.cancelVideoFrameCallback(callback)
          source.removeEventListener('loadeddata', changed)
          source.removeEventListener('seeked', changed)
          source.removeEventListener('pause', changed)
          source.removeEventListener('resize', changed)
        }
      }
      media.set(source, entry)
      return entry
    }

    const uploadMedia = (
      source: HTMLVideoElement | HTMLCanvasElement,
      requestedCrop?: { x: number; y: number; width: number; height: number }
    ): MediaTexture | null => {
      const entry = media.get(source) ?? createMedia(source)
      const video = source instanceof HTMLVideoElement ? source : null
      const width = video ? video.videoWidth : source.width
      const height = video ? video.videoHeight : source.height
      if ((video && video.readyState < 2) || !width || !height) return null
      if (width > maxTextureSize || height > maxTextureSize) {
        throw new Error('Scene media exceeds texture limits')
      }
      if (entry.lastFrame === frameNumber) return entry
      let uploadSource: HTMLCanvasElement | HTMLVideoElement = source
      let crop: typeof requestedCrop
      if (requestedCrop && source instanceof HTMLCanvasElement && cropCanvases.has(source)) {
        try {
          if (isSrgb8Canvas(source)) {
            const copy = mediaStaging.copy(source, requestedCrop)
            if (copy) {
              uploadSource = copy
              crop = requestedCrop
            }
          }
        } catch {
          mediaStaging.release()
        }
      }
      const native =
        requestedCrop && source instanceof HTMLCanvasElement && nativeCropCanvases.has(source)
          ? nativeUpload
          : null
      if (native) crop = requestedCrop
      const uploadWidth = crop?.width ?? width
      const uploadHeight = crop?.height ?? height
      const resized = entry.textureWidth !== uploadWidth || entry.textureHeight !== uploadHeight
      const sourceResized = entry.width !== width || entry.height !== height
      const url = video?.currentSrc ?? ''
      const time = video?.currentTime ?? 0
      const changed =
        !video ||
        resized ||
        url !== entry.url ||
        (video.paused && entry.time !== time) ||
        (entry.tracksVideoFrames ? entry.uploadedRevision !== entry.revision : entry.time !== time)
      const now = performance.now()
      const validate =
        (changed && (resized || sourceResized || url !== entry.url)) ||
        now - entry.lastErrorCheck >= 2000
      if (changed) {
        context.activeTexture(context.TEXTURE0)
        context.bindTexture(context.TEXTURE_2D, entry.texture)
        context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, 1)
        context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1)
        if (native && crop && source instanceof HTMLCanvasElement) {
          // Any earlier GL error belongs to another paint and must remain fatal.
          if (validate && context.getError() !== context.NO_ERROR)
            throw new Error('Cannot upload scene media')
          uploadCanvasRegion(native, source, crop, resized)
        } else if (resized || video) {
          // Video sub-image uploads can be rejected even at stable dimensions.
          context.texImage2D(
            context.TEXTURE_2D,
            0,
            context.RGBA,
            context.RGBA,
            context.UNSIGNED_BYTE,
            uploadSource
          )
        } else {
          context.texSubImage2D(
            context.TEXTURE_2D,
            0,
            0,
            0,
            context.RGBA,
            context.UNSIGNED_BYTE,
            uploadSource
          )
        }
      }
      // Stable uploads still throw SecurityError for tainted sources. Poll even
      // after playback stops so an unchecked final upload cannot persist forever.
      if (validate) {
        entry.lastErrorCheck = now
        const error = context.getError()
        if (
          native &&
          (error === context.INVALID_ENUM ||
            error === context.INVALID_VALUE ||
            error === context.INVALID_OPERATION)
        ) {
          // An implementation can reject the DOM-source overload. Retry the
          // current frame at full size and validate that allocation separately.
          nativeUpload = null
          nativeCropCanvases.clear()
          entry.textureWidth = 0
          return uploadMedia(source)
        }
        if (error !== context.NO_ERROR) throw new Error('Cannot upload scene media')
      }
      if (changed) {
        entry.width = width
        entry.height = height
        entry.textureWidth = uploadWidth
        entry.textureHeight = uploadHeight
        entry.crop = crop
        entry.time = time
        entry.url = url
        entry.uploadedRevision = entry.revision
      }
      entry.lastFrame = frameNumber
      return entry
    }

    const setClip = (item: SceneItem, frame: SceneFrame): boolean => {
      context.uniform1f(uniforms.opacity, Math.max(0, Math.min(1, item.opacity)))
      context.uniform1f(uniforms.brightness, item.brightness ?? 1)
      const clips = sceneClips(item)
      if (clips.length > MAX_SCENE_CLIPS) throw new Error('Scene clip stack is too deep')
      context.uniform1i(uniforms.clipCount, clips.length)
      if (!clips.length) {
        context.disable(context.SCISSOR_TEST)
        return true
      }
      const packed = packSceneClips(clips, frame)
      if (!packed) throw new Error('Scene clip stack has invalid geometry')
      const clip = packed.bounds
      const scaleX = targetWidth / frame.width
      const scaleY = targetHeight / frame.height
      const left = Math.max(0, Math.floor(clip.x * scaleX))
      const right = Math.min(targetWidth, Math.ceil((clip.x + clip.width) * scaleX))
      const top = Math.max(0, Math.floor(clip.y * scaleY))
      const bottom = Math.min(targetHeight, Math.ceil((clip.y + clip.height) * scaleY))
      if (right <= left || bottom <= top) return false
      context.enable(context.SCISSOR_TEST)
      context.scissor(left, targetHeight - bottom, right - left, bottom - top)
      context.uniform4fv(uniforms.clips, packed.rects)
      context.uniform2fv(uniforms.clipShapes, packed.shapes)
      return true
    }

    const drawFlat = (
      item: SceneOpacityPaint,
      frame: SceneFrame,
      target: WebGLFramebuffer,
      cropRegions?: readonly SceneRect[],
      cropMargin = 0,
      activeDepth = -1
    ): boolean => {
      const rect = viewportRect(item.rect, item.space, frame)
      if (
        item.opacity <= 0 ||
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.x >= frame.width ||
        rect.y >= frame.height ||
        rect.x + rect.width <= 0 ||
        rect.y + rect.height <= 0
      )
        return true
      if (item.kind === 'sprite' && item.projected) {
        if (item.blur || (item.brightness !== undefined && item.brightness !== 1)) return false
        const entry = bitmaps.get(item.bitmap)
        if (!entry) return false
        return renderProjectedPlane(
          item.projected,
          item,
          frame,
          entry.texture,
          entry.width,
          entry.height,
          target,
          targetWidth,
          targetHeight,
          { width: targetWidth, height: targetHeight, framebuffer: target }
        )
      }
      if (item.kind === 'sprite' && item.blur) {
        const entry = bitmaps.get(item.bitmap)
        if (!entry) return false
        const sourceRect = viewportRect(item.blur.sourceRect, item.space, frame)
        if (
          ![
            sourceRect.x,
            sourceRect.y,
            sourceRect.width,
            sourceRect.height,
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            item.blur.sigma,
            item.blur.rasterScale,
          ].every(Number.isFinite) ||
          sourceRect.width <= 0 ||
          sourceRect.height <= 0 ||
          item.blur.sigma < 0 ||
          item.blur.rasterScale <= 0
        )
          return false
        let blurred: ReturnType<ReturnType<typeof createSpriteBlurPass>['render']> | undefined
        try {
          const pixels = estimatedBlurPixels(
            sourceRect.width,
            sourceRect.height,
            entry.width,
            entry.height,
            item.blur.sigma
          )
          if (!reserveNestedBlur(pixels, entry.width * entry.height, activeDepth)) return false
          spriteBlurPass ??= createSpriteBlurPass(context, position)
          blurred = spriteBlurPass.render({
            texture: entry.texture,
            upload: mutableCanvases.has(item.bitmap) ? undefined : entry,
            textureWidth: entry.width,
            textureHeight: entry.height,
            width: sourceRect.width,
            height: sourceRect.height,
            sigma: item.blur.sigma,
            rasterScale: item.blur.rasterScale,
          })
        } finally {
          // Restore the renderer's shared state even when initialization or the pass fails.
          context.useProgram(activeProgram)
          context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
          context.enableVertexAttribArray(position)
          context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
          context.viewport(0, 0, targetWidth, targetHeight)
          context.bindFramebuffer(context.FRAMEBUFFER, target)
          context.blendEquation(context.FUNC_ADD)
          context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
          context.enable(context.BLEND)
          context.disable(context.SCISSOR_TEST)
          context.activeTexture(context.TEXTURE1)
          context.bindTexture(context.TEXTURE_2D, snapshotTexture)
          context.activeTexture(context.TEXTURE0)
          context.bindTexture(context.TEXTURE_2D, snapshotTexture)
        }
        if (!blurred || blurred.status !== 'ready') return false
        recordBlur(blurred)
        const expanded = {
          x: sourceRect.x - blurred.insetX,
          y: sourceRect.y - blurred.insetY,
          width: blurred.width,
          height: blurred.height,
        }
        if (
          ![expanded.x, expanded.y, expanded.width, expanded.height].every(Number.isFinite) ||
          (['x', 'y', 'width', 'height'] as const).some(
            (key) => Math.abs(expanded[key] - rect[key]) > 0.0001
          )
        )
          return false
        if (!setClip(item, frame)) return true
        drawSprite(blurred.texture, expanded)
        return true
      }
      if (!setClip(item, frame)) return true
      if (item.kind === 'sprite') {
        const texture = bitmaps.get(item.bitmap)?.texture
        if (!texture) return false
        drawSprite(texture, rect)
        return true
      }
      context.uniform4f(uniforms.rect, rect.x, rect.y, rect.width, rect.height)
      context.uniform1f(uniforms.radius, item.radius)
      if (item.kind === 'media') {
        const crop =
          cropRegions &&
          item.source instanceof HTMLCanvasElement &&
          ((cropCanvases.size === 1 && cropCanvases.has(item.source)) ||
            nativeCropCanvases.has(item.source))
            ? canvasCrop(
                item.source,
                rect,
                cropRegions,
                cropMargin,
                nativeCropCanvases.has(item.source) ? maxNativeCropPixels : undefined
              )
            : undefined
        const entry = uploadMedia(item.source, crop)
        if (!entry) return true
        let width = rect.width
        let height = rect.height
        if (item.fit !== 'fill') {
          const scale =
            item.fit === 'cover'
              ? Math.max(rect.width / entry.width, rect.height / entry.height)
              : Math.min(rect.width / entry.width, rect.height / entry.height)
          width = entry.width * scale
          height = entry.height * scale
        }
        context.uniform1i(uniforms.mode, 3)
        if (entry.crop) {
          context.uniform4f(
            uniforms.media,
            entry.crop.x / entry.width,
            entry.crop.y / entry.height,
            entry.crop.width / entry.width,
            entry.crop.height / entry.height
          )
        } else {
          context.uniform4f(
            uniforms.media,
            ((rect.width - width) * item.position[0]) / rect.width,
            ((rect.height - height) * item.position[1]) / rect.height,
            width / rect.width,
            height / rect.height
          )
        }
        context.bindTexture(context.TEXTURE_2D, entry.texture)
      } else {
        context.uniform1i(uniforms.mode, 1)
        context.uniform4f(uniforms.color, ...item.color)
      }
      context.drawArrays(context.TRIANGLE_STRIP, 0, 4)
      return true
    }

    const nestedDepthLimit = 3
    const ensureNestedTarget = (depth: number, width: number, height: number) => {
      if (
        depth >= nestedDepthLimit ||
        !Number.isSafeInteger(width) ||
        !Number.isSafeInteger(height) ||
        width <= 0 ||
        height <= 0 ||
        width > maxTextureSize ||
        height > maxTextureSize
      )
        return null
      const current = nestedTargets[depth]
      if (current && (current.width !== width || current.height !== height)) {
        releaseNestedBackdrop(current)
        releaseNestedClipComposite(current)
        releaseNestedProjection(current)
      }
      const required = () =>
        nestedTargets.reduce(
          (pixels, target, index) =>
            pixels +
            (index === depth ? 0 : target.width * target.height) +
            (target.backdrop?.pixels ?? 0) +
            (target.clipComposite?.pixels ?? 0) +
            (target.projection?.pixels ?? 0),
          width * height
        )
      if (!fitNestedBudget(depth, required)) return null
      if (required() + spriteBlurTargetPixels > nestedPixelBudget) {
        spriteBlurPass?.dispose()
        spriteBlurPass = undefined
        spriteBlurTargetPixels = 0
      }
      let target = nestedTargets[depth]
      if (!target) {
        const framebuffer = context.createFramebuffer()
        if (!framebuffer) return null
        let texture: WebGLTexture
        try {
          texture = createTexture()
        } catch (error) {
          context.deleteFramebuffer(framebuffer)
          throw error
        }
        target = { framebuffer, texture, width: 0, height: 0 }
        nestedTargets[depth] = target
      }
      if (target.width === width && target.height === height) return target
      context.activeTexture(context.TEXTURE0)
      context.bindTexture(context.TEXTURE_2D, target.texture)
      context.texImage2D(
        context.TEXTURE_2D,
        0,
        context.RGBA,
        width,
        height,
        0,
        context.RGBA,
        context.UNSIGNED_BYTE,
        null
      )
      context.bindFramebuffer(context.FRAMEBUFFER, target.framebuffer)
      context.framebufferTexture2D(
        context.FRAMEBUFFER,
        context.COLOR_ATTACHMENT0,
        context.TEXTURE_2D,
        target.texture,
        0
      )
      if (
        context.checkFramebufferStatus(context.FRAMEBUFFER) !== context.FRAMEBUFFER_COMPLETE ||
        context.getError() !== context.NO_ERROR
      )
        return null
      target.width = width
      target.height = height
      return target
    }

    const ensureNestedBackdrop = (
      target: (typeof nestedTargets)[number],
      maskPixels: number,
      activeDepth: number
    ) => {
      // A per-depth snapshot plus two ping-pong targets and up to 32 kernels.
      const extra = target.backdrop ? 0 : target.width * target.height * 3 + 3200
      const required = () => nestedPixels() + extra + maskPixels
      if (!fitNestedBudget(activeDepth, required)) return null
      if (required() + spriteBlurTargetPixels > nestedPixelBudget) {
        spriteBlurPass?.dispose()
        spriteBlurPass = undefined
        spriteBlurTargetPixels = 0
      }
      if (target.backdrop) return target.backdrop
      const snapshot = createTexture()
      try {
        context.activeTexture(context.TEXTURE0)
        context.bindTexture(context.TEXTURE_2D, snapshot)
        context.texImage2D(
          context.TEXTURE_2D,
          0,
          context.RGBA,
          target.width,
          target.height,
          0,
          context.RGBA,
          context.UNSIGNED_BYTE,
          null
        )
        if (context.getError() !== context.NO_ERROR)
          throw new Error('Nested backdrop allocation failed')
        const pass = createBackdropPass(context, snapshot)
        target.backdrop = { snapshot, pass, pixels: extra }
        return target.backdrop
      } catch (error) {
        context.deleteTexture(snapshot)
        textures.delete(snapshot)
        throw error
      }
    }

    const ensureNestedClipComposite = (
      target: (typeof nestedTargets)[number],
      activeDepth: number
    ) => {
      if (target.clipComposite) return target.clipComposite
      const pixels = target.width * target.height
      if (
        !Number.isSafeInteger(pixels) ||
        pixels <= 0 ||
        !fitNestedBudget(activeDepth, () => nestedPixels() + pixels)
      )
        return null
      if (nestedPixels() + pixels + spriteBlurTargetPixels > nestedPixelBudget) {
        spriteBlurPass?.dispose()
        spriteBlurPass = undefined
        spriteBlurTargetPixels = 0
      }
      const framebuffer = context.createFramebuffer()
      if (!framebuffer) return null
      let texture: WebGLTexture | undefined
      try {
        texture = createTexture()
        context.activeTexture(context.TEXTURE0)
        context.bindTexture(context.TEXTURE_2D, texture)
        context.texImage2D(
          context.TEXTURE_2D,
          0,
          context.RGBA,
          target.width,
          target.height,
          0,
          context.RGBA,
          context.UNSIGNED_BYTE,
          null
        )
        context.bindFramebuffer(context.FRAMEBUFFER, framebuffer)
        context.framebufferTexture2D(
          context.FRAMEBUFFER,
          context.COLOR_ATTACHMENT0,
          context.TEXTURE_2D,
          texture,
          0
        )
        if (
          context.checkFramebufferStatus(context.FRAMEBUFFER) !== context.FRAMEBUFFER_COMPLETE ||
          context.getError() !== context.NO_ERROR
        )
          throw new Error('Clip composite allocation failed')
        target.clipComposite = { framebuffer, texture, pixels }
        return target.clipComposite
      } catch {
        context.deleteFramebuffer(framebuffer)
        if (texture) {
          context.deleteTexture(texture)
          textures.delete(texture)
        }
        return null
      }
    }

    const ensureNestedProjection = (
      target: (typeof nestedTargets)[number],
      width: number,
      height: number,
      activeDepth: number
    ) => {
      if (
        !Number.isSafeInteger(width) ||
        !Number.isSafeInteger(height) ||
        width <= 0 ||
        height <= 0 ||
        width > maxTextureSize ||
        height > maxTextureSize
      )
        return null
      if (target.projection?.width === width && target.projection.height === height)
        return target.projection
      releaseNestedProjection(target)
      const pixels = width * height
      if (!Number.isSafeInteger(pixels) || pixels <= 0) return null
      if (!fitNestedBudget(activeDepth, () => nestedPixels() + pixels)) return null
      if (nestedPixels() + pixels + spriteBlurTargetPixels > nestedPixelBudget) {
        spriteBlurPass?.dispose()
        spriteBlurPass = undefined
        spriteBlurTargetPixels = 0
      }
      const framebuffer = context.createFramebuffer()
      if (!framebuffer) return null
      let texture: WebGLTexture | undefined
      try {
        texture = createTexture()
        context.activeTexture(context.TEXTURE0)
        context.bindTexture(context.TEXTURE_2D, texture)
        context.texImage2D(
          context.TEXTURE_2D,
          0,
          context.RGBA,
          width,
          height,
          0,
          context.RGBA,
          context.UNSIGNED_BYTE,
          null
        )
        context.bindFramebuffer(context.FRAMEBUFFER, framebuffer)
        context.framebufferTexture2D(
          context.FRAMEBUFFER,
          context.COLOR_ATTACHMENT0,
          context.TEXTURE_2D,
          texture,
          0
        )
        if (
          context.checkFramebufferStatus(context.FRAMEBUFFER) !== context.FRAMEBUFFER_COMPLETE ||
          context.getError() !== context.NO_ERROR
        )
          throw new Error('Projection target allocation failed')
        target.projection = { framebuffer, texture, pixels, width, height }
        return target.projection
      } catch {
        context.deleteFramebuffer(framebuffer)
        if (texture) {
          context.deleteTexture(texture)
          textures.delete(texture)
        }
        return null
      }
    }

    type FilteredPaint = SceneFilteredPaint
    const rebaseFilteredPaint = (
      item: FilteredPaint,
      frame: SceneFrame,
      origin: SceneRect
    ): FilteredPaint => {
      const shift = (rect: SceneRect, space: 'document' | 'viewport'): SceneRect => {
        const viewport = viewportRect(rect, space, frame)
        return { ...viewport, x: viewport.x - origin.x, y: viewport.y - origin.y }
      }
      const clips: SceneClip[] = sceneClips(item).map((clip) => ({
        ...clip,
        rect: shift(clip.rect, clip.space),
        space: 'viewport',
      }))
      const base = { rect: shift(item.rect, item.space), space: 'viewport' as const, clips }
      if (item.kind === 'filtered-group' || item.kind === 'clip-group')
        return {
          ...item,
          ...base,
          sourceRect: shift(item.sourceRect, item.space),
          items: item.items.map((child) => rebaseFilteredPaint(child, frame, origin)),
        }
      if (item.kind === 'sprite' && item.blur)
        return {
          ...item,
          ...base,
          blur: { ...item.blur, sourceRect: shift(item.blur.sourceRect, item.space) },
        }
      return { ...item, ...base }
    }

    const drawFilteredGroup = (
      item: SceneFilteredGroup,
      frame: SceneFrame,
      parentFramebuffer: WebGLFramebuffer,
      depth: number
    ): boolean => {
      const rect = viewportRect(item.rect, item.space, frame)
      const source = viewportRect(item.sourceRect, item.space, frame)
      if (
        ![
          rect.x,
          rect.y,
          rect.width,
          rect.height,
          source.x,
          source.y,
          source.width,
          source.height,
          item.opacity,
          item.sigma,
          item.rasterScale,
        ].every(Number.isFinite) ||
        rect.width <= 0 ||
        rect.height <= 0 ||
        source.width <= 0 ||
        source.height <= 0 ||
        item.opacity < 0 ||
        item.opacity > 1 ||
        item.sigma < 0 ||
        item.rasterScale <= 0 ||
        (item.filterOps !== undefined &&
          (!item.filterOps.length || !isSupportedBackdropOps(item.filterOps))) ||
        (item.blendMode !== undefined &&
          (item.blendMode === 'normal' || mixBlendOperation(item.blendMode) === null)) ||
        (item.transform !== undefined &&
          (item.sigma > 0 ||
            item.blendMode !== undefined ||
            !item.transform ||
            !isFiniteTransform2D(item.transform.matrix) ||
            invertTransform2D(item.transform.matrix) === null)) ||
        (item.transform3d !== undefined &&
          (item.transform !== undefined ||
            !item.transform3d ||
            !Array.isArray(item.transform3d.inverseHomography) ||
            item.transform3d.inverseHomography.length !== 9 ||
            !item.transform3d.inverseHomography.every(Number.isFinite) ||
            !Array.isArray(item.transform3d.clippedPolygons) ||
            item.transform3d.clippedPolygons.length === 0 ||
            !item.transform3d.localBounds ||
            ![
              item.transform3d.localBounds.x,
              item.transform3d.localBounds.y,
              item.transform3d.localBounds.width,
              item.transform3d.localBounds.height,
            ].every(Number.isFinite) ||
            item.transform3d.localBounds.width <= 0 ||
            item.transform3d.localBounds.height <= 0)) ||
        (item.brightness !== undefined && item.brightness !== 1)
      )
        return false
      if (item.transform3d && !item.transform3d.visibleForBackface) return true
      if (
        item.opacity === 0 ||
        rect.x >= frame.width ||
        rect.y >= frame.height ||
        rect.x + rect.width <= 0 ||
        rect.y + rect.height <= 0
      )
        return true
      const width = Math.ceil(source.width * item.rasterScale)
      const height = Math.ceil(source.height * item.rasterScale)
      const children = item.items.map((child) => rebaseFilteredPaint(child, frame, source))
      if (
        children.some((child) => {
          const childRect = child.rect
          return (
            ![childRect.x, childRect.y, childRect.width, childRect.height].every(Number.isFinite) ||
            childRect.width <= 0 ||
            childRect.height <= 0 ||
            childRect.x < -0.0001 ||
            childRect.y < -0.0001 ||
            childRect.x + childRect.width > source.width + 0.0001 ||
            childRect.y + childRect.height > source.height + 0.0001
          )
        })
      )
        return false
      const parentWidth = targetWidth
      const parentHeight = targetHeight
      let texture: WebGLTexture | undefined
      let textureWidth = width
      let textureHeight = height
      let blendCompleted = false
      let transformCompleted = false
      const expectedTextureRect = item.transform || item.transform3d ? source : rect
      activeScratchNeeds[depth] = {
        backdrop: item.items.some((child) => child.kind === 'backdrop'),
        clip: false,
      }
      try {
        const target = ensureNestedTarget(depth, width, height)
        if (!target) return false
        targetWidth = width
        targetHeight = height
        const localFrame: SceneFrame = {
          ...frame,
          width: source.width,
          height: source.height,
          pixelRatio: item.rasterScale,
          scrollX: 0,
          scrollY: 0,
        }
        context.useProgram(activeProgram)
        context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
        context.enableVertexAttribArray(position)
        context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
        context.uniform2f(uniforms.viewport, localFrame.width, localFrame.height)
        context.uniform2f(uniforms.texel, 1 / width, 1 / height)
        context.uniform1f(
          uniforms.pixelRatio,
          Math.min(width / localFrame.width, height / localFrame.height)
        )
        context.uniform1i(uniforms.hasGroupMask, 0)
        context.viewport(0, 0, width, height)
        context.bindFramebuffer(context.FRAMEBUFFER, target.framebuffer)
        context.disable(context.SCISSOR_TEST)
        context.disable(context.BLEND)
        context.clearColor(0, 0, 0, 0)
        context.clear(context.COLOR_BUFFER_BIT)
        context.activeTexture(context.TEXTURE1)
        context.bindTexture(context.TEXTURE_2D, snapshotTexture)
        context.activeTexture(context.TEXTURE0)
        context.bindTexture(context.TEXTURE_2D, snapshotTexture)
        context.blendEquation(context.FUNC_ADD)
        context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
        context.enable(context.BLEND)
        for (const child of children) {
          if (child.kind === 'filtered-group') {
            if (!drawFilteredGroup(child, localFrame, target.framebuffer, depth + 1)) return false
          } else if (child.kind === 'clip-group') {
            if (!drawClipGroup(child, localFrame, target.framebuffer, depth + 1)) return false
          } else if (child.kind === 'backdrop') {
            const mask = bitmaps.get(child.bitmap)
            if (!mask) return false
            const backdrop = ensureNestedBackdrop(target, mask.width * mask.height, depth)
            if (!backdrop) return false
            if (
              !backdrop.pass.render({
                rect: viewportRect(child.rect, child.space, localFrame),
                frame: localFrame,
                framebuffer: target.framebuffer,
                targetWidth: width,
                targetHeight: height,
                maxTextureSize,
                sigma: child.sigma,
                saturation: child.filterSaturation ?? 1,
                brightness: child.filterBrightness ?? 1,
                ...(child.filterOps ? { filterOps: child.filterOps } : {}),
                mask: mask.texture,
                clips: sceneClips(child),
                radius: child.radius,
                opacity: child.opacity,
                exactStorage: true,
              })
            ) {
              releaseNestedBackdrop(target)
              return false
            }
            context.useProgram(activeProgram)
            context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
            context.enableVertexAttribArray(position)
            context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
            context.viewport(0, 0, width, height)
            context.bindFramebuffer(context.FRAMEBUFFER, target.framebuffer)
            context.blendEquation(context.FUNC_ADD)
            context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
            context.enable(context.BLEND)
            context.disable(context.SCISSOR_TEST)
            context.activeTexture(context.TEXTURE1)
            context.bindTexture(context.TEXTURE_2D, snapshotTexture)
            context.activeTexture(context.TEXTURE0)
            context.bindTexture(context.TEXTURE_2D, snapshotTexture)
          } else if (child.kind === 'sprite' || child.kind === 'solid') {
            if (!drawFlat(child, localFrame, target.framebuffer, undefined, 0, depth)) return false
          } else return false
        }
        let output: SceneRect
        if (item.sigma > 0) {
          const pixels = estimatedBlurPixels(source.width, source.height, width, height, item.sigma)
          if (!reserveNestedBlur(pixels, 0, depth)) return false
          spriteBlurPass ??= createSpriteBlurPass(context, position)
          const result = spriteBlurPass.render({
            texture: target.texture,
            textureWidth: width,
            textureHeight: height,
            width: source.width,
            height: source.height,
            sigma: item.sigma,
            rasterScale: item.rasterScale,
          })
          if (result.status !== 'ready') return false
          recordBlur(result)
          output = {
            x: source.x - result.insetX,
            y: source.y - result.insetY,
            width: result.width,
            height: result.height,
          }
          texture = result.texture
          textureWidth = result.textureWidth
          textureHeight = result.textureHeight
        } else {
          output = { ...source }
          texture = target.texture
        }
        if (
          ![output.x, output.y, output.width, output.height].every(Number.isFinite) ||
          (!(item.transform3d && item.sigma > 0) &&
            (['x', 'y', 'width', 'height'] as const).some(
              (key) => Math.abs(output[key] - expectedTextureRect[key]) > 0.0001
            ))
        )
          return false
        if (item.filterOps?.length) {
          if (!texture) return false
          groupFilterPass ??= createGroupFilterPass(context)
          const filtered = groupFilterPass.render({
            texture,
            width: textureWidth,
            height: textureHeight,
            filterOps: item.filterOps,
          })
          if (!filtered) return false
          texture = filtered
        }
        if (item.transform3d !== undefined) {
          if (!texture) return false
          if (item.blendMode !== undefined) {
            const projection = ensureNestedProjection(target, parentWidth, parentHeight, depth)
            if (!projection) return false
            context.bindFramebuffer(context.FRAMEBUFFER, projection.framebuffer)
            context.viewport(0, 0, parentWidth, parentHeight)
            context.disable(context.BLEND)
            context.disable(context.SCISSOR_TEST)
            context.clearColor(0, 0, 0, 0)
            context.clear(context.COLOR_BUFFER_BIT)
            if (
              !renderProjectedPlane(
                item.transform3d,
                item,
                frame,
                texture,
                textureWidth,
                textureHeight,
                projection.framebuffer,
                parentWidth,
                parentHeight,
                { width: parentWidth, height: parentHeight, framebuffer: parentFramebuffer }
              )
            )
              return false
            groupBlendPass ??= createGroupBlendPass(context)
            const blended = groupBlendPass.render({
              groupTexture: projection.texture,
              groupWidth: parentWidth,
              groupHeight: parentHeight,
              destinationFramebuffer: parentFramebuffer,
              destinationWidth: parentWidth,
              destinationHeight: parentHeight,
              rect: { x: 0, y: 0, width: frame.width, height: frame.height },
              viewportWidth: frame.width,
              viewportHeight: frame.height,
              mode: item.blendMode,
              opacity: 1,
              maxTextureSize,
            })
            if (!blended) return false
            blendCompleted = true
          } else {
            if (
              !renderProjectedPlane(
                item.transform3d,
                item,
                frame,
                texture,
                textureWidth,
                textureHeight,
                parentFramebuffer,
                parentWidth,
                parentHeight,
                { width: parentWidth, height: parentHeight, framebuffer: parentFramebuffer }
              )
            )
              return false
            transformCompleted = true
          }
        }
        if (item.blendMode !== undefined && item.transform3d === undefined) {
          if (!texture) return false
          const clips = sceneClips(item).map((clip) => ({
            ...clip,
            rect: viewportRect(clip.rect, clip.space, frame),
            space: 'viewport' as const,
          }))
          groupBlendPass ??= createGroupBlendPass(context)
          const blended = groupBlendPass.render({
            groupTexture: texture,
            groupWidth: textureWidth,
            groupHeight: textureHeight,
            destinationFramebuffer: parentFramebuffer,
            destinationWidth: parentWidth,
            destinationHeight: parentHeight,
            rect,
            viewportWidth: frame.width,
            viewportHeight: frame.height,
            mode: item.blendMode,
            opacity: item.opacity,
            ...(clips.length ? { clips } : {}),
            maxTextureSize,
          })
          if (!blended) return false
          blendCompleted = true
        }
        if (item.transform !== undefined) {
          if (!texture) return false
          const clips = sceneClips(item).map((clip) => ({
            ...clip,
            rect: viewportRect(clip.rect, clip.space, frame),
            space: 'viewport' as const,
          }))
          groupTransformPass ??= createGroupTransformPass(context)
          const transformed = groupTransformPass.render({
            texture,
            sourceRect: source,
            targetRect: rect,
            matrix: item.transform.matrix,
            destinationFramebuffer: parentFramebuffer,
            destinationWidth: parentWidth,
            destinationHeight: parentHeight,
            viewportWidth: frame.width,
            viewportHeight: frame.height,
            opacity: item.opacity,
            ...(clips.length ? { clips } : {}),
            maxTextureSize,
          })
          if (!transformed) return false
          transformCompleted = true
        }
      } finally {
        activeScratchNeeds[depth] = undefined
        targetWidth = parentWidth
        targetHeight = parentHeight
        context.useProgram(activeProgram)
        context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
        context.enableVertexAttribArray(position)
        context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
        context.uniform2f(uniforms.viewport, frame.width, frame.height)
        context.uniform2f(uniforms.texel, 1 / parentWidth, 1 / parentHeight)
        context.uniform1f(
          uniforms.pixelRatio,
          Math.min(parentWidth / frame.width, parentHeight / frame.height)
        )
        context.uniform1i(uniforms.hasGroupMask, 0)
        context.viewport(0, 0, parentWidth, parentHeight)
        context.bindFramebuffer(context.FRAMEBUFFER, parentFramebuffer)
        context.blendEquation(context.FUNC_ADD)
        context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
        context.enable(context.BLEND)
        context.disable(context.SCISSOR_TEST)
        context.activeTexture(context.TEXTURE1)
        context.bindTexture(context.TEXTURE_2D, snapshotTexture)
        context.activeTexture(context.TEXTURE0)
        context.bindTexture(context.TEXTURE_2D, snapshotTexture)
      }
      if (!texture) return false
      if (blendCompleted || transformCompleted) return true
      if (!setClip(item, frame)) return true
      drawSprite(texture, rect)
      return true
    }

    // Unlike a CSS filter, overflow clipping does not create a backdrop root.
    // Preserve the parent prefix while assembling a transparent child group.
    const drawClipGroup = (
      item: SceneClipGroup,
      frame: SceneFrame,
      parentFramebuffer: WebGLFramebuffer,
      depth: number
    ): boolean => {
      const source = viewportRect(item.sourceRect, item.space, frame)
      const rect = viewportRect(item.rect, item.space, frame)
      const clips = sceneClips(item)
      if (
        clips.length !== 1 ||
        item.opacity !== 1 ||
        (item.brightness !== undefined && item.brightness !== 1) ||
        ![source.x, source.y, source.width, source.height, item.rasterScale].every(
          Number.isFinite
        ) ||
        source.width <= 0 ||
        source.height <= 0 ||
        item.rasterScale <= 0 ||
        (['x', 'y', 'width', 'height'] as const).some(
          (key) => Math.abs(rect[key] - source[key]) > 0.0001
        ) ||
        item.items.some((child) => child.kind === 'clip-group')
      )
        return false
      if (
        source.x >= frame.width ||
        source.y >= frame.height ||
        source.x + source.width <= 0 ||
        source.y + source.height <= 0
      )
        return true
      const parentWidth = targetWidth
      const parentHeight = targetHeight
      const ratioX = parentWidth / frame.width
      const ratioY = parentHeight / frame.height
      const width = Math.ceil(source.width * item.rasterScale)
      const height = Math.ceil(source.height * item.rasterScale)
      const x = Math.round(source.x * ratioX)
      const top = Math.round(source.y * ratioY)
      if (
        ![ratioX, ratioY, width, height, x, top].every(Number.isFinite) ||
        Math.abs(ratioX - item.rasterScale) > 0.0001 ||
        Math.abs(ratioY - item.rasterScale) > 0.0001 ||
        Math.abs(source.x * ratioX - x) > 0.001 ||
        Math.abs(source.y * ratioY - top) > 0.001 ||
        x < 0 ||
        top < 0 ||
        x + width > parentWidth ||
        top + height > parentHeight
      )
        return false
      const children = item.items.map((child) => rebaseFilteredPaint(child, frame, source))
      if (
        children.some((child) => {
          const childRect = child.rect
          const escapes =
            childRect.x < -0.0001 ||
            childRect.y < -0.0001 ||
            childRect.x + childRect.width > source.width + 0.0001 ||
            childRect.y + childRect.height > source.height + 0.0001
          const cropSafe = child.kind === 'solid' || (child.kind === 'sprite' && !child.blur)
          return (
            ![childRect.x, childRect.y, childRect.width, childRect.height].every(Number.isFinite) ||
            childRect.width <= 0 ||
            childRect.height <= 0 ||
            (escapes && !cropSafe)
          )
        })
      )
        return false
      const localClips = clips.map((clip) => {
        const viewport = viewportRect(clip.rect, clip.space, frame)
        return {
          ...clip,
          rect: { ...viewport, x: viewport.x - source.x, y: viewport.y - source.y },
          space: 'viewport' as const,
        }
      })
      const localFrame: SceneFrame = {
        ...frame,
        width: source.width,
        height: source.height,
        pixelRatio: item.rasterScale,
        scrollX: 0,
        scrollY: 0,
      }
      let output: WebGLTexture | undefined
      const needsBackdrop = item.items.some((child) => child.kind === 'backdrop')
      activeScratchNeeds[depth] = { backdrop: needsBackdrop, clip: needsBackdrop }
      try {
        const target = ensureNestedTarget(depth, width, height)
        if (!target) return false
        targetWidth = width
        targetHeight = height
        const restoreLocal = (destination: WebGLFramebuffer) => {
          context.useProgram(activeProgram)
          context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
          context.enableVertexAttribArray(position)
          context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
          context.uniform2f(uniforms.viewport, localFrame.width, localFrame.height)
          context.uniform2f(uniforms.texel, 1 / width, 1 / height)
          context.uniform1f(
            uniforms.pixelRatio,
            Math.min(width / localFrame.width, height / localFrame.height)
          )
          context.uniform1i(uniforms.hasGroupMask, 0)
          context.viewport(0, 0, width, height)
          context.bindFramebuffer(context.FRAMEBUFFER, destination)
          context.blendEquation(context.FUNC_ADD)
          context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
          context.enable(context.BLEND)
          context.disable(context.SCISSOR_TEST)
          context.activeTexture(context.TEXTURE1)
          context.bindTexture(context.TEXTURE_2D, snapshotTexture)
          context.activeTexture(context.TEXTURE0)
          context.bindTexture(context.TEXTURE_2D, snapshotTexture)
        }
        restoreLocal(target.framebuffer)
        context.disable(context.BLEND)
        context.clearColor(0, 0, 0, 0)
        context.clear(context.COLOR_BUFFER_BIT)
        context.enable(context.BLEND)
        for (const child of children) {
          if (child.kind === 'clip-group') return false
          if (child.kind === 'filtered-group') {
            if (!drawFilteredGroup(child, localFrame, target.framebuffer, depth + 1)) return false
            continue
          }
          if (child.kind === 'sprite' || child.kind === 'solid') {
            if (!drawFlat(child, localFrame, target.framebuffer, undefined, 0, depth)) return false
            continue
          }
          if (child.kind !== 'backdrop') return false
          const mask = bitmaps.get(child.bitmap)
          if (!mask) return false
          const composite = ensureNestedClipComposite(target, depth)
          if (!composite) return false
          context.disable(context.SCISSOR_TEST)
          context.bindFramebuffer(context.FRAMEBUFFER, parentFramebuffer)
          context.activeTexture(context.TEXTURE0)
          context.bindTexture(context.TEXTURE_2D, composite.texture)
          context.copyTexSubImage2D(
            context.TEXTURE_2D,
            0,
            0,
            0,
            x,
            parentHeight - top - height,
            width,
            height
          )
          restoreLocal(composite.framebuffer)
          const clipItem = {
            ...item,
            rect: { x: 0, y: 0, width: source.width, height: source.height },
            space: 'viewport' as const,
            clips: localClips,
          }
          if (setClip(clipItem, localFrame)) drawSprite(target.texture, clipItem.rect)
          const backdrop = ensureNestedBackdrop(target, mask.width * mask.height, depth)
          if (
            !backdrop ||
            !backdrop.pass.render({
              rect: viewportRect(child.rect, child.space, localFrame),
              frame: localFrame,
              framebuffer: target.framebuffer,
              sourceFramebuffer: composite.framebuffer,
              foregroundOnly: true,
              foregroundOver: true,
              targetWidth: width,
              targetHeight: height,
              maxTextureSize,
              sigma: child.sigma,
              saturation: child.filterSaturation ?? 1,
              brightness: child.filterBrightness ?? 1,
              ...(child.filterOps ? { filterOps: child.filterOps } : {}),
              mask: mask.texture,
              clips: sceneClips(child),
              radius: child.radius,
              opacity: child.opacity,
              exactStorage: true,
            })
          )
            return false
          restoreLocal(target.framebuffer)
        }
        output = target.texture
      } finally {
        activeScratchNeeds[depth] = undefined
        targetWidth = parentWidth
        targetHeight = parentHeight
        context.useProgram(activeProgram)
        context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
        context.enableVertexAttribArray(position)
        context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
        context.uniform2f(uniforms.viewport, frame.width, frame.height)
        context.uniform2f(uniforms.texel, 1 / parentWidth, 1 / parentHeight)
        context.uniform1f(
          uniforms.pixelRatio,
          Math.min(parentWidth / frame.width, parentHeight / frame.height)
        )
        context.uniform1i(uniforms.hasGroupMask, 0)
        context.viewport(0, 0, parentWidth, parentHeight)
        context.bindFramebuffer(context.FRAMEBUFFER, parentFramebuffer)
        context.blendEquation(context.FUNC_ADD)
        context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
        context.enable(context.BLEND)
        context.disable(context.SCISSOR_TEST)
        context.activeTexture(context.TEXTURE1)
        context.bindTexture(context.TEXTURE_2D, snapshotTexture)
        context.activeTexture(context.TEXTURE0)
        context.bindTexture(context.TEXTURE_2D, snapshotTexture)
      }
      if (!output) return false
      if (!setClip(item, frame)) return true
      drawSprite(output, rect)
      return true
    }

    return {
      setScene(nextScene) {
        if (disposed || failed || context.isContextLost()) {
          throw new Error('Scene renderer is unavailable')
        }
        scene = null
        try {
          unseen.clear()
          const regional =
            validSamplingRegion(nextScene.samplingRegion) && nextScene.renderRegions?.length
          nextBitmaps.clear()
          const addBitmap = (
            bitmap: HTMLCanvasElement,
            revision?: number,
            sprite?: Extract<SceneItem, { kind: 'sprite' }>
          ) => {
            if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0))
              throw new Error('Invalid scene bitmap revision')
            if (nextBitmaps.has(bitmap) && nextBitmaps.get(bitmap) !== revision)
              throw new Error('Conflicting scene bitmap revisions')
            // Only new, unversioned, single-placement snapshots can wait.
            // Masks, revisions and shared canvases retain eager validation.
            if (
              regional &&
              sprite &&
              revision === undefined &&
              !bitmaps.has(bitmap) &&
              !nextBitmaps.has(bitmap) &&
              !bitmap.isConnected &&
              !mutableCanvases.has(bitmap)
            ) {
              checkBitmapSize(bitmap)
              unseen.set(bitmap, sprite)
            } else unseen.delete(bitmap)
            nextBitmaps.set(bitmap, revision)
          }
          nextMedia.clear()
          canvasUses.clear()
          const nextLayeredItems: SceneGlass[] = []
          let requiredNestedDepth = 0
          clipDepths.clear()
          backdropDepths.clear()
          const collect = (item: SceneItem, nested = false, depth = 0): void => {
            if (item.kind === 'filtered-group' || item.kind === 'clip-group') {
              requiredNestedDepth = Math.max(requiredNestedDepth, depth + 1)
              if (item.kind === 'filtered-group' && item.transform3d?.mask)
                addBitmap(item.transform3d.mask.bitmap)
              if (item.kind === 'clip-group') clipDepths.add(depth)
              for (const child of item.items) collect(child, true, depth + 1)
              return
            }
            if (item.kind === 'backdrop' && nested && depth > 0) backdropDepths.add(depth - 1)
            if (item.kind === 'opacity-group') {
              if (item.mask) addBitmap(item.mask.bitmap)
              for (const child of item.items) collect(child, true)
              return
            }
            if (item.kind === 'sprite') {
              addBitmap(item.bitmap, item.revision, nested || item.blur ? undefined : item)
              if (item.projected?.mask) addBitmap(item.projected.mask.bitmap)
            } else if (item.kind === 'backdrop') addBitmap(item.bitmap)
            if (item.kind === 'media') {
              nextMedia.add(item.source)
              if (item.source instanceof HTMLCanvasElement) {
                const previous = canvasUses.get(item.source)
                canvasUses.set(item.source, {
                  count: (previous?.count ?? 0) + 1,
                  eligible: !nested && item.fit === 'fill',
                })
              }
            }
            if (item.kind === 'glass') {
              if (item.map) addBitmap(item.map.bitmap)
              if (!nested && item.nativeLayer && item.studio && item.opacity > 0)
                nextLayeredItems.push(item)
            }
          }
          for (const item of nextScene.items) collect(item)
          cropCanvases.clear()
          nativeCropCanvases.clear()
          for (const [source, use] of canvasUses) {
            if (use.count !== 1 || !use.eligible) continue
            if (declaresCanvasFormat(source)) cropCanvases.add(source)
            else if (nativeUpload) nativeCropCanvases.add(source)
          }
          nestedTargets.forEach((target, depth) => {
            if (!clipDepths.has(depth)) releaseNestedClipComposite(target)
            if (!backdropDepths.has(depth)) releaseNestedBackdrop(target)
          })
          while (nestedTargets.length > requiredNestedDepth) {
            const target = nestedTargets.pop()
            if (!target) continue
            releaseNestedBackdrop(target)
            releaseNestedClipComposite(target)
            context.deleteFramebuffer(target.framebuffer)
            context.deleteTexture(target.texture)
            textures.delete(target.texture)
          }
          if (mediaStaging.source && !nextMedia.has(mediaStaging.source)) mediaStaging.release()
          // Application canvases are dynamic. Never retain a snapshot texture
          // for a canvas while that same element is a live media source.
          for (const source of nextMedia) {
            if (source instanceof HTMLCanvasElement) {
              mutableCanvases.add(source)
              unseen.delete(source)
              deleteBitmap(source)
            }
          }
          for (const bitmap of nextBitmaps.keys()) {
            const bytes = retainedBitmaps.get(bitmap)
            if (bytes === undefined) continue
            retainedBytes -= bytes
            retainedBitmaps.delete(bitmap)
          }
          for (const [bitmap, entry] of bitmaps) {
            if (nextBitmaps.has(bitmap)) continue
            if (bitmap.isConnected) mutableCanvases.add(bitmap)
            if (
              mutableCanvases.has(bitmap) ||
              bitmap.width !== entry.width ||
              bitmap.height !== entry.height
            ) {
              deleteBitmap(bitmap)
              continue
            }
            if (retainedBitmaps.has(bitmap)) continue
            const bytes = entry.width * entry.height * 4
            retainedBitmaps.set(bitmap, bytes)
            retainedBytes += bytes
          }
          while (retainedBytes > maxRetainedBytes || retainedBitmaps.size > maxRetainedCount) {
            const oldest = retainedBitmaps.keys().next().value
            if (!oldest) break
            deleteBitmap(oldest)
          }
          let allocatedBitmaps = false
          let updatedBitmaps = false
          for (const [bitmap, revision] of nextBitmaps) {
            if (unseen.has(bitmap)) continue
            const result = upload(bitmap, revision)
            if (result === 'allocated') allocatedBitmaps = true
            else if (result === 'updated') updatedBitmaps = true
          }
          if (updatedBitmaps) uncheckedRevisionUpload = true
          const now = performance.now()
          if (
            allocatedBitmaps ||
            (uncheckedRevisionUpload && now - lastRevisionErrorCheck >= 2000)
          ) {
            lastRevisionErrorCheck = now
            uncheckedRevisionUpload = false
            if (context.getError() !== context.NO_ERROR)
              throw new Error('Cannot upload scene bitmaps')
          }
          for (const source of nextMedia) {
            if (!media.has(source)) createMedia(source)
          }
          for (const [source, entry] of media) {
            if (nextMedia.has(source)) continue
            entry.stop()
            context.deleteTexture(entry.texture)
            textures.delete(entry.texture)
            media.delete(source)
          }
          scene = nextScene
          layeredItems = nextLayeredItems
          if (!layeredItems.length) releaseLayerAtlas()
        } catch (error) {
          failed = true
          throw error
        }
      },
      render(frame) {
        if (
          disposed ||
          failed ||
          !scene ||
          context.isContextLost() ||
          frame.width <= 0 ||
          frame.height <= 0 ||
          frame.pixelRatio <= 0
        )
          return false
        try {
          if (uncheckedRevisionUpload && performance.now() - lastRevisionErrorCheck >= 2000) {
            lastRevisionErrorCheck = performance.now()
            uncheckedRevisionUpload = false
            if (context.getError() !== context.NO_ERROR) {
              failed = true
              return false
            }
          }
          if (!resize(frame)) {
            failed = true
            return false
          }
          // Capture visible pane snapshots into a GPU atlas. This keeps the
          // scene framebuffer authoritative for subsequent panes while
          // requiring only one WebGL-to-2D copy for all panes in the frame.
          // Large/fragmented viewports retain the original per-pane path.
          const layerRects =
            !layerBatchingDisabled && layeredItems.length > 1
              ? layeredItems.map((item) => viewportRect(item.rect, item.space, frame))
              : []
          const plan =
            layerRects.length > 1
              ? planLayerAtlas(layerRects, frame, targetWidth, targetHeight)
              : null
          let batchLayers = false
          if (plan && !layerBatchingDisabled) {
            try {
              batchLayers = prepareLayerAtlas()
            } catch {
              // An unavailable 2D staging context or allocation must not
              // prevent the existing per-pane rendering path from working.
              batchLayers = false
            }
            if (!batchLayers) {
              // Do not repeat a failed allocation on every animation frame.
              layerBatchingDisabled = true
              releaseLayerAtlas()
            }
          }
          let layerSlots:
            Map<SceneGlass, { slot: LayerAtlasSlot; rect: SceneRect; copied: boolean }> | undefined
          if (batchLayers && plan) {
            layerSlots = new Map()
            for (let index = 0; index < layeredItems.length; index += 1) {
              const item = layeredItems[index]
              const slot = plan[index]
              const rect = layerRects[index]
              if (item && slot && rect) layerSlots.set(item, { slot, rect, copied: false })
            }
          }
          frameNumber += 1
          context.useProgram(activeProgram)
          context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
          context.enableVertexAttribArray(position)
          context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
          context.activeTexture(context.TEXTURE0)
          context.uniform1i(uniforms.source, 0)
          context.uniform1i(uniforms.map, 1)
          context.uniform1i(uniforms.hasGroupMask, 0)
          context.uniform2f(uniforms.viewport, frame.width, frame.height)
          context.uniform2f(uniforms.texel, 1 / targetWidth, 1 / targetHeight)
          context.uniform1f(
            uniforms.pixelRatio,
            Math.min(targetWidth / frame.width, targetHeight / frame.height)
          )
          context.viewport(0, 0, targetWidth, targetHeight)
          context.bindFramebuffer(context.FRAMEBUFFER, sceneFramebuffer)
          context.disable(context.SCISSOR_TEST)
          context.disable(context.BLEND)
          context.clearColor(...scene.background)
          context.clear(context.COLOR_BUFFER_BIT)
          // The previous presentation sampled sceneTexture. Rebind a safe source
          // before drawing into that texture, including when the first item is solid.
          context.activeTexture(context.TEXTURE1)
          context.bindTexture(context.TEXTURE_2D, snapshotTexture)
          context.activeTexture(context.TEXTURE0)
          context.bindTexture(context.TEXTURE_2D, snapshotTexture)
          const viewport = { x: 0, y: 0, width: frame.width, height: frame.height }
          context.enable(context.BLEND)
          const backdropProof = scene.samplingRegion
            ? proveBackdropSampling({
                items: scene.items,
                frame,
                samplingRegion: scene.samplingRegion,
                ...(scene.samplingRegions ? { samplingRegions: scene.samplingRegions } : {}),
                targetWidth,
                targetHeight,
              })
            : null

          // Prefer this frame's proven dependencies over the compiler's wider
          // capture window. Invalid regions or shadowed Studio panes keep the
          // existing conservative path because their paint can extend farther.
          const renderRegions = backdropProof?.sourceRegions ?? scene.renderRegions
          const cullOutsideRegions = Boolean(
            validSamplingRegion(scene.samplingRegion) &&
            renderRegions?.length &&
            renderRegions.every(validSamplingRegion) &&
            Number.isFinite(frame.height) &&
            Number.isFinite(frame.pixelRatio) &&
            !scene.items.some((item) => {
              const paints = item.kind === 'opacity-group' ? item.items : [item]
              return paints.some(
                (paint) => paint.kind === 'glass' && paint.studio && paint.studio.shadowFactor !== 0
              )
            })
          )
          // A Studio pane's antialiased boundary can extend slightly beyond
          // its rectangle. The extra margin also covers backing-buffer rounding.
          const regionMargin = Math.max(1, frame.height * 0.001 + 1 / frame.pixelRatio)
          const outside = (rect: SceneRect) =>
            cullOutsideRegions &&
            samplingRelationToRegions(
              {
                x: rect.x - regionMargin,
                y: rect.y - regionMargin,
                width: rect.width + regionMargin * 2,
                height: rect.height + regionMargin * 2,
              },
              renderRegions
            ) === 'outside'
          if (unseen.size) {
            const count = unseen.size
            for (const [bitmap, sprite] of unseen) {
              if (outside(viewportRect(sprite.rect, sprite.space, frame))) continue
              upload(bitmap, undefined)
              unseen.delete(bitmap)
            }
            if (unseen.size < count && context.getError() !== context.NO_ERROR)
              throw new Error('Cannot upload visible scene bitmaps')
          }

          for (const item of scene.items) {
            // A glass surface inside an opacity group must be composited with
            // the rest of that group before it can be presented. Never expose
            // a partially composed layer for a grouped pane.
            if (
              item.kind === 'opacity-group' &&
              item.items.some((child) => child.kind === 'glass' && child.nativeLayer)
            )
              return false
            const rect = viewportRect(item.rect, item.space, frame)
            const groupBoundsSafe =
              item.kind !== 'opacity-group' ||
              item.items.every((child) => {
                const outer = item.rect
                const inner = child.rect
                return (
                  child.space === item.space &&
                  [
                    outer.x,
                    outer.y,
                    outer.width,
                    outer.height,
                    inner.x,
                    inner.y,
                    inner.width,
                    inner.height,
                  ].every(Number.isFinite) &&
                  outer.width > 0 &&
                  outer.height > 0 &&
                  inner.width > 0 &&
                  inner.height > 0 &&
                  inner.x >= outer.x &&
                  inner.y >= outer.y &&
                  inner.x + inner.width <= outer.x + outer.width &&
                  inner.y + inner.height <= outer.y + outer.height
                )
              })
            if (groupBoundsSafe && outside(rect)) continue
            if (
              item.kind === 'glass' &&
              item.studio &&
              item.opacity > 0 &&
              rect.width > 0 &&
              rect.height > 0
            ) {
              const shadow =
                item.studio.shadowFactor > 0
                  ? item.studio.shadowExpand * 6 +
                    Math.max(
                      Math.abs(item.studio.shadowPosition.x),
                      Math.abs(item.studio.shadowPosition.y)
                    )
                  : 0
              const padding = shadow + frame.height * 0.001 + 2
              if (
                rect.x - padding >= frame.width ||
                rect.y - padding >= frame.height ||
                rect.x + rect.width + padding <= 0 ||
                rect.y + rect.height + padding <= 0
              )
                continue
              studioPass ??= createStudioPass(context, snapshotTexture)
              if (
                !studioPass.render(
                  { ...item, studio: item.studio },
                  rect,
                  frame,
                  sceneFramebuffer,
                  targetWidth,
                  targetHeight
                )
              )
                return false
              // Studio uses separate surface/blur programs. Restore the shared
              // quad state before ordinary content or the final presentation.
              context.useProgram(activeProgram)
              context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
              context.enableVertexAttribArray(position)
              context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
              context.viewport(0, 0, targetWidth, targetHeight)
              context.bindFramebuffer(context.FRAMEBUFFER, sceneFramebuffer)
              context.blendEquation(context.FUNC_ADD)
              context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
              context.enable(context.BLEND)
              if (item.nativeLayer) {
                const atlas = layerSlots?.get(item)
                if (batchLayers && atlas && layerAtlas) {
                  const { slot } = atlas
                  try {
                    context.activeTexture(context.TEXTURE0)
                    context.bindTexture(context.TEXTURE_2D, layerAtlas)
                    context.copyTexSubImage2D(
                      context.TEXTURE_2D,
                      0,
                      slot.atlasX,
                      targetHeight - slot.atlasY - slot.height,
                      slot.sourceX,
                      targetHeight - slot.sourceY - slot.height,
                      slot.width,
                      slot.height
                    )
                  } catch {
                    layerBatchingDisabled = true
                    releaseLayerAtlas()
                    return this.render(frame)
                  }
                  atlas.copied = true
                  context.bindTexture(context.TEXTURE_2D, snapshotTexture)
                } else {
                  present(viewport, rect)
                  if (!copyLayerSnapshot(canvas, item.nativeLayer, rect, frame, item.studio))
                    return false
                  context.bindFramebuffer(context.FRAMEBUFFER, sceneFramebuffer)
                  // sceneTexture is attached to this framebuffer: it must not
                  // remain bound for sampling while subsequent items are drawn.
                  context.activeTexture(context.TEXTURE0)
                  context.bindTexture(context.TEXTURE_2D, snapshotTexture)
                  context.blendEquation(context.FUNC_ADD)
                  context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
                  context.enable(context.BLEND)
                }
              }
              continue
            }
            if (
              item.opacity <= 0 ||
              rect.width <= 0 ||
              rect.height <= 0 ||
              rect.x >= frame.width ||
              rect.y >= frame.height ||
              rect.x + rect.width <= 0 ||
              rect.y + rect.height <= 0
            )
              continue
            if (item.kind === 'backdrop') {
              if (backdropProof && !backdropProof.needed.has(item)) continue
              const mask = bitmaps.get(item.bitmap)?.texture
              if (!mask) return false
              backdropPass ??= createBackdropPass(context, snapshotTexture)
              if (
                !backdropPass.render({
                  rect,
                  frame,
                  framebuffer: sceneFramebuffer,
                  targetWidth,
                  targetHeight,
                  maxTextureSize,
                  sigma: item.sigma,
                  saturation: item.filterSaturation ?? 1,
                  brightness: item.filterBrightness ?? 1,
                  ...(item.filterOps ? { filterOps: item.filterOps } : {}),
                  mask,
                  clips: sceneClips(item),
                  radius: item.radius,
                  opacity: item.opacity,
                  allowPartial: Boolean(backdropProof),
                  outputRegion: backdropProof?.outputRegions.get(item),
                })
              )
                return false
              context.useProgram(activeProgram)
              context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
              context.enableVertexAttribArray(position)
              context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
              context.viewport(0, 0, targetWidth, targetHeight)
              context.bindFramebuffer(context.FRAMEBUFFER, sceneFramebuffer)
              context.blendEquation(context.FUNC_ADD)
              context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
              context.enable(context.BLEND)
              context.activeTexture(context.TEXTURE0)
              continue
            }
            if (item.kind === 'opacity-group') {
              // A Studio lens reads the already painted scene outside this
              // group. Its composited result is faded exactly once with the
              // controls drawn into the same transparent target.
              const first = item.items[0]
              if (
                (first?.kind === 'glass' || first?.kind === 'backdrop') &&
                scene.background[3] !== 1
              )
                return false
              if (!ensureGroupTarget() || !groupFramebuffer || !groupTexture) return false
              // Group bounds include every child paint. Clear a small padded
              // rectangle when that invariant is known, otherwise retain the
              // conservative full-frame clear. Padding covers the Studio SDF
              // fringe and bilinear samples at the cleared texture boundary.
              const scaleX = targetWidth / frame.width
              const scaleY = targetHeight / frame.height
              const ratio = Math.min(scaleX, scaleY)
              const padding = frame.height * 0.001 + 3 / ratio
              const bounded =
                groupBoundsSafe &&
                [rect.x, rect.y, rect.width, rect.height, scaleX, scaleY, padding].every(
                  Number.isFinite
                ) &&
                scaleX > 0 &&
                scaleY > 0 &&
                rect.width > 0 &&
                rect.height > 0
              const groupBounds = bounded
                ? {
                    left: Math.max(0, Math.floor((rect.x - padding) * scaleX)),
                    right: Math.min(
                      targetWidth,
                      Math.ceil((rect.x + rect.width + padding) * scaleX)
                    ),
                    top: Math.max(0, Math.floor((rect.y - padding) * scaleY)),
                    bottom: Math.min(
                      targetHeight,
                      Math.ceil((rect.y + rect.height + padding) * scaleY)
                    ),
                  }
                : undefined
              context.bindFramebuffer(context.FRAMEBUFFER, groupFramebuffer)
              if (
                groupBounds &&
                groupBounds.right > groupBounds.left &&
                groupBounds.bottom > groupBounds.top
              ) {
                context.enable(context.SCISSOR_TEST)
                context.scissor(
                  groupBounds.left,
                  targetHeight - groupBounds.bottom,
                  groupBounds.right - groupBounds.left,
                  groupBounds.bottom - groupBounds.top
                )
              } else context.disable(context.SCISSOR_TEST)
              context.clearColor(0, 0, 0, 0)
              context.clear(context.COLOR_BUFFER_BIT)
              // The group texture is attached to the active framebuffer. It
              // must not remain bound as a source while painting its children.
              context.activeTexture(context.TEXTURE0)
              context.bindTexture(context.TEXTURE_2D, snapshotTexture)
              for (const [index, child] of item.items.entries()) {
                if (child.kind === 'glass') {
                  if (index !== 0 || !child.studio || child.studio.shadowFactor !== 0) return false
                  const childRect = viewportRect(child.rect, child.space, frame)
                  studioPass ??= createStudioPass(context, snapshotTexture)
                  if (
                    !studioPass.render(
                      { ...child, studio: child.studio },
                      childRect,
                      frame,
                      groupFramebuffer,
                      targetWidth,
                      targetHeight,
                      sceneFramebuffer
                    )
                  )
                    return false
                  context.useProgram(activeProgram)
                  context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
                  context.enableVertexAttribArray(position)
                  context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
                  context.viewport(0, 0, targetWidth, targetHeight)
                  context.bindFramebuffer(context.FRAMEBUFFER, groupFramebuffer)
                  context.blendEquation(context.FUNC_ADD)
                  context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
                  context.enable(context.BLEND)
                  context.activeTexture(context.TEXTURE0)
                } else if (child.kind === 'backdrop') {
                  if (index !== 0) return false
                  if (backdropProof && !backdropProof.needed.has(child)) continue
                  const mask = bitmaps.get(child.bitmap)?.texture
                  if (!mask) return false
                  backdropPass ??= createBackdropPass(context, snapshotTexture)
                  if (
                    !backdropPass.render({
                      rect: viewportRect(child.rect, child.space, frame),
                      frame,
                      framebuffer: groupFramebuffer,
                      sourceFramebuffer: sceneFramebuffer,
                      foregroundOnly: true,
                      targetWidth,
                      targetHeight,
                      maxTextureSize,
                      sigma: child.sigma,
                      saturation: child.filterSaturation ?? 1,
                      brightness: child.filterBrightness ?? 1,
                      ...(child.filterOps ? { filterOps: child.filterOps } : {}),
                      mask,
                      clips: sceneClips(child),
                      radius: child.radius,
                      opacity: child.opacity,
                      allowPartial: Boolean(backdropProof),
                      outputRegion: backdropProof?.outputRegions.get(child),
                    })
                  )
                    return false
                  context.useProgram(activeProgram)
                  context.bindBuffer(context.ARRAY_BUFFER, quadBuffer)
                  context.enableVertexAttribArray(position)
                  context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0)
                  context.viewport(0, 0, targetWidth, targetHeight)
                  context.bindFramebuffer(context.FRAMEBUFFER, groupFramebuffer)
                  context.blendEquation(context.FUNC_ADD)
                  context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA)
                  context.enable(context.BLEND)
                  context.activeTexture(context.TEXTURE0)
                } else if (!drawFlat(child, frame, groupFramebuffer)) return false
              }
              context.bindFramebuffer(context.FRAMEBUFFER, sceneFramebuffer)
              if (setClip(item, frame)) {
                if (item.mask) {
                  const mask = bitmaps.get(item.mask.bitmap)?.texture
                  if (!mask) return false
                  const maskRect = viewportRect(item.mask.rect, item.mask.space, frame)
                  if (maskRect.width <= 0 || maskRect.height <= 0) return false
                  context.activeTexture(context.TEXTURE1)
                  context.bindTexture(context.TEXTURE_2D, mask)
                  context.uniform4f(
                    uniforms.groupMaskRect,
                    maskRect.x,
                    maskRect.y,
                    maskRect.width,
                    maskRect.height
                  )
                  context.uniform1i(uniforms.hasGroupMask, 1)
                }
                if (groupBounds) {
                  const clips = sceneClips(item)
                  const packed = clips.length ? packSceneClips(clips, frame) : undefined
                  if (clips.length && !packed)
                    throw new Error('Scene clip stack has invalid geometry')
                  const bounds = packed?.bounds
                  const left = Math.max(
                    groupBounds.left,
                    bounds ? Math.floor(bounds.x * scaleX) : 0
                  )
                  const right = Math.min(
                    groupBounds.right,
                    bounds ? Math.ceil((bounds.x + bounds.width) * scaleX) : targetWidth
                  )
                  const top = Math.max(groupBounds.top, bounds ? Math.floor(bounds.y * scaleY) : 0)
                  const bottom = Math.min(
                    groupBounds.bottom,
                    bounds ? Math.ceil((bounds.y + bounds.height) * scaleY) : targetHeight
                  )
                  if (right > left && bottom > top) {
                    context.enable(context.SCISSOR_TEST)
                    context.scissor(left, targetHeight - bottom, right - left, bottom - top)
                    drawSprite(groupTexture, viewport)
                  }
                } else drawSprite(groupTexture, viewport)
                if (item.mask) context.uniform1i(uniforms.hasGroupMask, 0)
              }
              continue
            }
            if (item.kind === 'filtered-group') {
              if (!drawFilteredGroup(item, frame, sceneFramebuffer, 0)) return false
              continue
            }
            if (item.kind === 'clip-group') return false
            if (item.kind === 'sprite' || item.kind === 'media' || item.kind === 'solid') {
              if (
                !drawFlat(
                  item,
                  frame,
                  sceneFramebuffer,
                  backdropProof && cullOutsideRegions ? backdropProof.sourceRegions : undefined,
                  regionMargin + 3
                )
              )
                return false
              continue
            }
            // Native snapshots currently support the Studio glass path only.
            // A legacy displacement pane must not retain a stale snapshot.
            if (item.nativeLayer) return false
            if (!setClip(item, frame)) continue
            context.uniform4f(uniforms.rect, rect.x, rect.y, rect.width, rect.height)
            context.uniform1f(uniforms.radius, item.radius)
            {
              // Copy only the glass sampling area on the GPU. The attached scene
              // texture is never sampled while that framebuffer is being drawn.
              // The shader keeps refraction samples within the rounded pane.
              // Only blur taps and bilinear filtering need pixels beyond it.
              const apron = Math.max(0, item.blur) + 2
              const scaleX = targetWidth / frame.width
              const scaleY = targetHeight / frame.height
              const left = Math.max(0, Math.floor((rect.x - apron) * scaleX))
              const right = Math.min(targetWidth, Math.ceil((rect.x + rect.width + apron) * scaleX))
              const top = Math.max(0, Math.floor((rect.y - apron) * scaleY))
              const bottom = Math.min(
                targetHeight,
                Math.ceil((rect.y + rect.height + apron) * scaleY)
              )
              const copyY = targetHeight - bottom
              context.activeTexture(context.TEXTURE0)
              context.bindTexture(context.TEXTURE_2D, snapshotTexture)
              context.copyTexSubImage2D(
                context.TEXTURE_2D,
                0,
                left,
                copyY,
                left,
                copyY,
                right - left,
                bottom - top
              )
              context.uniform1i(uniforms.mode, 2)
              context.uniform1i(uniforms.hasMap, item.map ? 1 : 0)
              if (item.map) {
                const mapTexture = bitmaps.get(item.map.bitmap)?.texture
                if (!mapTexture) return false
                context.activeTexture(context.TEXTURE1)
                context.bindTexture(context.TEXTURE_2D, mapTexture)
                context.activeTexture(context.TEXTURE0)
                context.uniform1i(uniforms.xChannel, item.map.xChannel)
                context.uniform1i(uniforms.yChannel, item.map.yChannel)
              }
              context.uniform3f(uniforms.displacement, ...item.displacement)
              context.uniform1f(uniforms.blur, Math.max(0, item.blur))
              context.uniform1f(uniforms.saturation, Math.max(0, item.saturation))
              const magnification = item.magnification ?? 1
              context.uniform1f(
                uniforms.magnification,
                Number.isFinite(magnification) ? Math.max(0.4, Math.min(2, magnification)) : 1
              )
              const thickness = item.thickness
              context.uniform1f(
                uniforms.thickness,
                thickness === undefined
                  ? -1
                  : Math.min(
                      80,
                      rect.width * 0.5,
                      rect.height * 0.5,
                      Math.max(0, Number.isFinite(thickness) ? thickness : 20)
                    )
              )
              context.uniform4f(uniforms.color, ...item.tint)
            }
            context.drawArrays(context.TRIANGLE_STRIP, 0, 4)
          }

          if (batchLayers && layerAtlas && layerStaging) {
            try {
              // WebGL reports copy errors through its error flag, not as JS
              // exceptions. Check once for the whole batch so bad atlas data
              // cannot be published as a successful frame.
              if (context.getError() !== context.NO_ERROR)
                throw new Error('Cannot copy layer atlas')
              let usedWidth = 0
              let usedHeight = 0
              for (const entry of layerSlots?.values() ?? []) {
                if (!entry.copied) continue
                usedWidth = Math.max(usedWidth, entry.slot.atlasX + entry.slot.width)
                usedHeight = Math.max(usedHeight, entry.slot.atlasY + entry.slot.height)
              }
              if (usedWidth && usedHeight) {
                present(
                  viewport,
                  {
                    x: 0,
                    y: 0,
                    width: (usedWidth * frame.width) / targetWidth,
                    height: (usedHeight * frame.height) / targetHeight,
                  },
                  layerAtlas
                )
                layerStaging.context.drawImage(
                  canvas,
                  0,
                  0,
                  usedWidth,
                  usedHeight,
                  0,
                  0,
                  usedWidth,
                  usedHeight
                )
              }
              for (const [item, entry] of layerSlots ?? []) {
                if (!entry.copied || !item.nativeLayer || !item.studio) continue
                if (
                  !copyLayerSnapshot(
                    layerStaging.canvas,
                    item.nativeLayer,
                    entry.rect,
                    frame,
                    item.studio,
                    {
                      x: entry.slot.atlasX - entry.slot.sourceX,
                      y: entry.slot.atlasY - entry.slot.sourceY,
                    }
                  )
                )
                  throw new Error('Cannot present layer atlas')
              }
            } catch {
              layerBatchingDisabled = true
              releaseLayerAtlas()
              return this.render(frame)
            }
          }
          // Attached panes already received their snapshots. Avoid a final
          // full-screen draw to the hidden source on every scroll frame.
          if (output === 'panes') return !context.isContextLost()
          // Only the final copy is clipped. The scene texture stays complete for
          // overlapping lenses, and the full-screen quad keeps identical UVs.
          const regions = backdropProof?.sourceRegions
          present(viewport, !layeredItems.length && regions?.length === 1 ? regions[0] : undefined)
          return !context.isContextLost()
        } catch {
          failed = true
          return false
        }
      },
      dispose,
    }
  } catch {
    dispose()
    return null
  }
}
