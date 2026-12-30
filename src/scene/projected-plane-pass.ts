import { MAX_SCENE_CLIPS } from './clip-stack'
import { studioSdfSource } from './studio-shader'
import { compactShader } from '../shader-source'
import type { SceneRect } from './types'

export interface ProjectedPlaneClip {
  rect: SceneRect
  radius: number
  roundness?: number
}

export interface ProjectedPlaneMask {
  texture: WebGLTexture
  rect: SceneRect
  /** Rect coordinates are local plane pixels instead of destination viewport pixels. */
  space?: 'viewport' | 'local'
}

export interface ProjectedPlanePassInput {
  texture: WebGLTexture
  sourceRect: SceneRect
  textureWidth: number
  textureHeight: number
  inverseHomography: readonly number[]
  polygons: readonly (readonly { x: number; y: number }[])[]
  viewportWidth: number
  viewportHeight: number
  destinationFramebuffer: WebGLFramebuffer | null
  destinationWidth: number
  destinationHeight: number
  opacity: number
  clips?: readonly ProjectedPlaneClip[]
  localClips?: readonly ProjectedPlaneClip[]
  mask?: ProjectedPlaneMask
  /**
   * When false the caller has already decided this face is hidden: render
   * validates the input, draws nothing and returns true.
   */
  backfaceVisible?: boolean
  maxTextureSize?: number
  maxDestinationPixels?: number
}

export interface ProjectedPlanePass {
  render(input: ProjectedPlanePassInput): boolean
  dispose(): void
}

const DEFAULT_MAX_TEXTURE_SIZE = 4096
const DEFAULT_MAX_DESTINATION_PIXELS = 2_000_000
const MAX_POLYGONS = 1024
const MAX_POLYGON_POINTS = 16384
const AREA_EPSILON = 1e-9
const CROSS_EPSILON = 1e-9
const HOMOGRAPHY_DET_EPSILON = 1e-12

const fragmentSource = compactShader(`
precision highp float;
uniform sampler2D u_source;
uniform sampler2D u_mask;
uniform vec4 u_sourceRect;
uniform vec3 u_homography0;
uniform vec3 u_homography1;
uniform vec3 u_homography2;
uniform vec4 u_maskRect;
uniform float u_ratio;
uniform float u_opacity;
uniform int u_hasMask;
uniform int u_maskSpace;
uniform int u_clipCount;
uniform vec4 u_clips[${MAX_SCENE_CLIPS}];
uniform vec2 u_clipShapes[${MAX_SCENE_CLIPS}];
uniform int u_localClipCount;
uniform vec4 u_localClips[${MAX_SCENE_CLIPS}];
uniform vec2 u_localClipShapes[${MAX_SCENE_CLIPS}];
varying vec2 v_screen;
${studioSdfSource}
float coverage(vec2 point, vec2 size, float radius, float roundness) {
  float distance = studioSdf(point, size, radius, roundness);
  float aa = 0.75 / u_ratio;
  return 1.0 - smoothstep(-aa, aa, distance);
}
void main() {
  vec3 projected = vec3(
    dot(u_homography0, vec3(v_screen, 1.0)),
    dot(u_homography1, vec3(v_screen, 1.0)),
    dot(u_homography2, vec3(v_screen, 1.0))
  );
  float homogeneousScale = abs(projected.x) + abs(projected.y) + abs(projected.z);
  if (homogeneousScale <= 0.0 || abs(projected.z) <= ${HOMOGRAPHY_DET_EPSILON.toFixed(12)} * homogeneousScale) discard;
  vec2 local = projected.xy / projected.z;
  if (local.x < u_sourceRect.x || local.x > u_sourceRect.x + u_sourceRect.z || local.y < u_sourceRect.y || local.y > u_sourceRect.y + u_sourceRect.w) discard;
  float cover = u_opacity;
  for (int i = 0; i < ${MAX_SCENE_CLIPS}; i++) {
    if (i < u_clipCount) {
      cover *= coverage(v_screen - u_clips[i].xy, u_clips[i].zw, u_clipShapes[i].x, u_clipShapes[i].y);
    }
    if (i < u_localClipCount) {
      cover *= coverage(local - u_localClips[i].xy, u_localClips[i].zw, u_localClipShapes[i].x, u_localClipShapes[i].y);
    }
  }
  if (u_hasMask == 1) {
    vec2 maskPoint = u_maskSpace == 1 ? local : v_screen;
    vec2 maskUv = (maskPoint - u_maskRect.xy) / u_maskRect.zw;
    if (any(lessThan(maskUv, vec2(0.0))) || any(greaterThan(maskUv, vec2(1.0)))) {
      cover = 0.0;
    } else {
      cover *= texture2D(u_mask, vec2(maskUv.x, 1.0 - maskUv.y)).a;
    }
  }
  if (cover <= 0.0) discard;
  vec2 uv = (local - u_sourceRect.xy) / u_sourceRect.zw;
  vec4 pixel = texture2D(u_source, vec2(uv.x, 1.0 - uv.y));
  gl_FragColor = pixel * cover;
}
`)

const vertexSource = compactShader(`
attribute vec2 a_position;
uniform vec2 u_viewport;
varying vec2 v_screen;
void main() {
  v_screen = a_position;
  gl_Position = vec4(a_position.x / u_viewport.x * 2.0 - 1.0, 1.0 - a_position.y / u_viewport.y * 2.0, 0.0, 1.0);
}
`)

function validRect(rect: SceneRect | undefined | null): rect is SceneRect {
  return (
    !!rect &&
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 &&
    rect.height > 0
  )
}

function validClipList(
  clips: readonly ProjectedPlaneClip[] | undefined
): clips is readonly ProjectedPlaneClip[] {
  if (clips === undefined) return true
  if (!Array.isArray(clips) || clips.length > MAX_SCENE_CLIPS) return false
  return clips.every(
    (clip) =>
      !!clip &&
      !!clip.rect &&
      [clip.rect.x, clip.rect.y, clip.rect.width, clip.rect.height, clip.radius].every(
        Number.isFinite
      ) &&
      clip.rect.width >= 0 &&
      clip.rect.height >= 0 &&
      clip.radius >= 0 &&
      (clip.roundness === undefined || (Number.isFinite(clip.roundness) && clip.roundness > 0))
  )
}

function homographyDeterminant(h: readonly number[]): number {
  const a = h[0] as number
  const b = h[1] as number
  const c = h[2] as number
  const d = h[3] as number
  const e = h[4] as number
  const f = h[5] as number
  const g = h[6] as number
  const i = h[7] as number
  const j = h[8] as number
  return a * (e * j - f * i) - b * (d * j - f * g) + c * (d * i - e * g)
}

function isInvertibleHomography(h: readonly number[] | undefined | null): h is readonly number[] {
  if (!h || h.length !== 9) return false
  for (let index = 0; index < 9; index += 1) {
    if (!Number.isFinite(h[index])) return false
  }
  const determinant = homographyDeterminant(h)
  if (!Number.isFinite(determinant)) return false
  const row0 = Math.hypot(h[0] as number, h[1] as number, h[2] as number)
  const row1 = Math.hypot(h[3] as number, h[4] as number, h[5] as number)
  const row2 = Math.hypot(h[6] as number, h[7] as number, h[8] as number)
  const scale = row0 * row1 * row2
  if (!Number.isFinite(scale) || scale <= 0) return false
  return Math.abs(determinant) > HOMOGRAPHY_DET_EPSILON * scale
}

function isConvexPolygon(polygon: readonly { x: number; y: number }[]): boolean {
  if (!Array.isArray(polygon) || polygon.length < 3) return false
  let area2 = 0
  for (let index = 0; index < polygon.length; index += 1) {
    const point = polygon[index]
    const next = polygon[(index + 1) % polygon.length]
    if (!point || !next || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false
    area2 += point.x * next.y - next.x * point.y
  }
  if (!Number.isFinite(area2) || Math.abs(area2) <= AREA_EPSILON) return false
  let sign = 0
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index] as { x: number; y: number }
    const next = polygon[(index + 1) % polygon.length] as { x: number; y: number }
    const following = polygon[(index + 2) % polygon.length] as { x: number; y: number }
    const edgeX = next.x - current.x
    const edgeY = next.y - current.y
    const cross = edgeX * (following.y - next.y) - edgeY * (following.x - next.x)
    if (!Number.isFinite(cross)) return false
    if (cross > CROSS_EPSILON) {
      if (sign < 0) return false
      sign = 1
    } else if (cross < -CROSS_EPSILON) {
      if (sign > 0) return false
      sign = -1
    }
  }
  return sign !== 0
}

function fanVertices(polygons: readonly (readonly { x: number; y: number }[])[]): Float32Array {
  let vertexCount = 0
  for (const polygon of polygons) vertexCount += Math.max(0, (polygon.length - 2) * 3)
  const vertices = new Float32Array(vertexCount * 2)
  let offset = 0
  for (const polygon of polygons) {
    const origin = polygon[0] as { x: number; y: number }
    for (let index = 1; index < polygon.length - 1; index += 1) {
      const a = polygon[index] as { x: number; y: number }
      const b = polygon[index + 1] as { x: number; y: number }
      vertices[offset] = origin.x
      vertices[offset + 1] = origin.y
      vertices[offset + 2] = a.x
      vertices[offset + 3] = a.y
      vertices[offset + 4] = b.x
      vertices[offset + 5] = b.y
      offset += 6
    }
  }
  return vertices
}

export function createProjectedPlanePass(gl: WebGLRenderingContext): ProjectedPlanePass {
  let vertexShader: WebGLShader | null = null
  let fragmentShader: WebGLShader | null = null
  let program: WebGLProgram | null = null
  let buffer: WebGLBuffer | null = null
  let failed = false
  let disposed = false
  let position = -1
  const uniforms = {
    source: null as WebGLUniformLocation | null,
    mask: null as WebGLUniformLocation | null,
    sourceRect: null as WebGLUniformLocation | null,
    homography0: null as WebGLUniformLocation | null,
    homography1: null as WebGLUniformLocation | null,
    homography2: null as WebGLUniformLocation | null,
    maskRect: null as WebGLUniformLocation | null,
    viewport: null as WebGLUniformLocation | null,
    ratio: null as WebGLUniformLocation | null,
    opacity: null as WebGLUniformLocation | null,
    hasMask: null as WebGLUniformLocation | null,
    maskSpace: null as WebGLUniformLocation | null,
    clipCount: null as WebGLUniformLocation | null,
    clips: null as WebGLUniformLocation | null,
    clipShapes: null as WebGLUniformLocation | null,
    localClipCount: null as WebGLUniformLocation | null,
    localClips: null as WebGLUniformLocation | null,
    localClipShapes: null as WebGLUniformLocation | null,
  }
  const cleanup = () => {
    if (program) gl.deleteProgram(program)
    if (vertexShader) gl.deleteShader(vertexShader)
    if (fragmentShader) gl.deleteShader(fragmentShader)
    if (buffer) gl.deleteBuffer(buffer)
    program = null
    vertexShader = null
    fragmentShader = null
    buffer = null
  }
  const fail = () => {
    failed = true
    cleanup()
    return false
  }
  const ensureProgram = () => {
    if (program && buffer) return true
    if (failed || disposed) return false
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('Cannot allocate projected plane shader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error('Projected plane shader failed')
      return shader
    }
    try {
      vertexShader = compile(gl.VERTEX_SHADER, vertexSource)
      fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource)
      program = gl.createProgram()
      if (!program) throw new Error('Cannot allocate projected plane program')
      gl.attachShader(program, vertexShader)
      gl.attachShader(program, fragmentShader)
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error('Projected plane link failed')
      position = gl.getAttribLocation(program, 'a_position')
      if (position < 0) throw new Error('Missing projected plane attribute')
      const requiredUniform = (name: string) => {
        const location = gl.getUniformLocation(program as WebGLProgram, name)
        if (!location) throw new Error(`Missing projected plane uniform ${name}`)
        return location
      }
      const optionalUniform = (name: string) => gl.getUniformLocation(program as WebGLProgram, name)
      uniforms.source = requiredUniform('u_source')
      uniforms.sourceRect = requiredUniform('u_sourceRect')
      uniforms.homography0 = requiredUniform('u_homography0')
      uniforms.homography1 = requiredUniform('u_homography1')
      uniforms.homography2 = requiredUniform('u_homography2')
      uniforms.viewport = requiredUniform('u_viewport')
      uniforms.ratio = requiredUniform('u_ratio')
      uniforms.opacity = requiredUniform('u_opacity')
      uniforms.mask = optionalUniform('u_mask')
      uniforms.maskRect = optionalUniform('u_maskRect')
      uniforms.hasMask = optionalUniform('u_hasMask')
      uniforms.maskSpace = optionalUniform('u_maskSpace')
      uniforms.clipCount = optionalUniform('u_clipCount')
      uniforms.clips = optionalUniform('u_clips[0]')
      uniforms.clipShapes = optionalUniform('u_clipShapes[0]')
      uniforms.localClipCount = optionalUniform('u_localClipCount')
      uniforms.localClips = optionalUniform('u_localClips[0]')
      uniforms.localClipShapes = optionalUniform('u_localClipShapes[0]')
      buffer = gl.createBuffer()
      if (!buffer) throw new Error('Cannot allocate projected plane buffer')
      return true
    } catch {
      return fail()
    }
  }
  return {
    dispose() {
      if (disposed) return
      disposed = true
      cleanup()
    },
    render(input: ProjectedPlanePassInput): boolean {
      if (disposed || failed || gl.isContextLost?.()) return false
      const {
        texture,
        sourceRect,
        textureWidth,
        textureHeight,
        inverseHomography,
        polygons,
        viewportWidth,
        viewportHeight,
        destinationFramebuffer,
        destinationWidth,
        destinationHeight,
        opacity,
        clips,
        localClips,
        mask,
        backfaceVisible,
      } = input ?? ({} as ProjectedPlanePassInput)
      const maxTextureSize =
        input?.maxTextureSize === undefined ? DEFAULT_MAX_TEXTURE_SIZE : input.maxTextureSize
      const maxDestinationPixels =
        input?.maxDestinationPixels === undefined
          ? DEFAULT_MAX_DESTINATION_PIXELS
          : input.maxDestinationPixels
      if (
        !texture ||
        !validRect(sourceRect) ||
        !Number.isFinite(textureWidth) ||
        !Number.isFinite(textureHeight) ||
        textureWidth <= 0 ||
        textureHeight <= 0 ||
        !Number.isSafeInteger(maxTextureSize) ||
        maxTextureSize <= 0 ||
        textureWidth > maxTextureSize ||
        textureHeight > maxTextureSize ||
        !isInvertibleHomography(inverseHomography) ||
        !Array.isArray(polygons) ||
        polygons.length > MAX_POLYGONS ||
        polygons.reduce(
          (total, polygon) => total + (Array.isArray(polygon) ? polygon.length : 0),
          0
        ) > MAX_POLYGON_POINTS ||
        !polygons.every(isConvexPolygon) ||
        ![destinationWidth, destinationHeight, viewportWidth, viewportHeight, opacity].every(
          Number.isFinite
        ) ||
        destinationWidth <= 0 ||
        destinationHeight <= 0 ||
        viewportWidth <= 0 ||
        viewportHeight <= 0 ||
        opacity < 0 ||
        opacity > 1 ||
        !Number.isFinite(maxDestinationPixels) ||
        maxDestinationPixels <= 0 ||
        destinationWidth * destinationHeight > maxDestinationPixels ||
        !validClipList(clips) ||
        !validClipList(localClips) ||
        (mask !== undefined && (!mask || !mask.texture || !validRect(mask.rect))) ||
        (backfaceVisible !== undefined && typeof backfaceVisible !== 'boolean')
      )
        return false
      if (backfaceVisible === false || opacity === 0 || polygons.length === 0) return true
      try {
        if (!ensureProgram() || !program || !buffer) return false
        const clipCount = clips?.length ?? 0
        const localClipCount = localClips?.length ?? 0
        const hasMask = mask !== undefined
        if (
          (clipCount > 0 && (!uniforms.clipCount || !uniforms.clips || !uniforms.clipShapes)) ||
          (localClipCount > 0 &&
            (!uniforms.localClipCount || !uniforms.localClips || !uniforms.localClipShapes)) ||
          (hasMask && (!uniforms.mask || !uniforms.maskRect || !uniforms.hasMask))
        )
          return fail()
        const vertices = fanVertices(polygons)
        if (vertices.length === 0) return true
        const ratio = destinationWidth / viewportWidth
        const clipRects = new Float32Array(MAX_SCENE_CLIPS * 4)
        const clipShapes = new Float32Array(MAX_SCENE_CLIPS * 2)
        for (let index = 0; index < clipCount; index += 1) {
          const clip = clips?.[index]
          if (!clip) return false
          clipRects.set([clip.rect.x, clip.rect.y, clip.rect.width, clip.rect.height], index * 4)
          clipShapes.set([clip.radius, clip.roundness ?? 2], index * 2)
        }
        const localClipRects = new Float32Array(MAX_SCENE_CLIPS * 4)
        const localClipShapes = new Float32Array(MAX_SCENE_CLIPS * 2)
        for (let index = 0; index < localClipCount; index += 1) {
          const clip = localClips?.[index]
          if (!clip) return false
          localClipRects.set(
            [clip.rect.x, clip.rect.y, clip.rect.width, clip.rect.height],
            index * 4
          )
          localClipShapes.set([clip.radius, clip.roundness ?? 2], index * 2)
        }
        const homography = inverseHomography as readonly number[]
        gl.bindFramebuffer(gl.FRAMEBUFFER, destinationFramebuffer)
        gl.viewport(0, 0, destinationWidth, destinationHeight)
        gl.disable(gl.SCISSOR_TEST)
        gl.enable(gl.BLEND)
        gl.blendEquation(gl.FUNC_ADD)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.useProgram(program)
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW)
        gl.enableVertexAttribArray(position)
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform1i(uniforms.source, 0)
        if (hasMask && mask) {
          gl.activeTexture(gl.TEXTURE1)
          gl.bindTexture(gl.TEXTURE_2D, mask.texture)
          gl.uniform1i(uniforms.mask, 1)
          gl.uniform4f(
            uniforms.maskRect,
            mask.rect.x,
            mask.rect.y,
            mask.rect.width,
            mask.rect.height
          )
        }
        gl.uniform4f(
          uniforms.sourceRect,
          sourceRect.x,
          sourceRect.y,
          sourceRect.width,
          sourceRect.height
        )
        gl.uniform3f(
          uniforms.homography0,
          homography[0] as number,
          homography[1] as number,
          homography[2] as number
        )
        gl.uniform3f(
          uniforms.homography1,
          homography[3] as number,
          homography[4] as number,
          homography[5] as number
        )
        gl.uniform3f(
          uniforms.homography2,
          homography[6] as number,
          homography[7] as number,
          homography[8] as number
        )
        gl.uniform2f(uniforms.viewport, viewportWidth, viewportHeight)
        gl.uniform1f(uniforms.ratio, ratio)
        gl.uniform1f(uniforms.opacity, opacity)
        if (uniforms.hasMask) gl.uniform1i(uniforms.hasMask, hasMask ? 1 : 0)
        if (uniforms.maskSpace) gl.uniform1i(uniforms.maskSpace, mask?.space === 'local' ? 1 : 0)
        if (uniforms.clipCount) gl.uniform1i(uniforms.clipCount, clipCount)
        if (uniforms.clips) gl.uniform4fv(uniforms.clips, clipRects)
        if (uniforms.clipShapes) gl.uniform2fv(uniforms.clipShapes, clipShapes)
        if (uniforms.localClipCount) gl.uniform1i(uniforms.localClipCount, localClipCount)
        if (uniforms.localClips) gl.uniform4fv(uniforms.localClips, localClipRects)
        if (uniforms.localClipShapes) gl.uniform2fv(uniforms.localClipShapes, localClipShapes)
        gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 2)
        const hadError = gl.getError() !== gl.NO_ERROR
        gl.activeTexture(gl.TEXTURE0)
        if (hadError) return fail()
        return true
      } catch {
        try {
          gl.activeTexture(gl.TEXTURE0)
        } catch {
          // Context teardown can make restoration itself fail; fail closed below.
        }
        return fail()
      }
    },
  }
}
