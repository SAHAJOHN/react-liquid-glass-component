import type { MixBlendMode } from './mix-blend-plan'
import type { SceneClip, SceneRect } from './types'
import { MAX_SCENE_CLIPS } from './clip-stack'
import { studioSdfSource, studioVertexSource } from './studio-shader'
import { compactShader } from '../shader-source'

export interface GroupBlendPassInput {
  /** Premultiplied group texture covering `rect` in the parent frame. */
  groupTexture: WebGLTexture
  groupWidth: number
  groupHeight: number
  /** Parent framebuffer to copy the backdrop from and draw into. `null` is the canvas. */
  destinationFramebuffer: WebGLFramebuffer | null
  destinationWidth: number
  destinationHeight: number
  /** Viewport-space rect of the group output, in parent CSS pixels. */
  rect: SceneRect
  /** Parent frame CSS size, used to map `rect` and clips into the destination. */
  viewportWidth: number
  viewportHeight: number
  mode: MixBlendMode
  opacity: number
  /** Viewport-space clips only. Document-space clips are rejected. */
  clips?: readonly SceneClip[]
  /** Optional alpha mask sampled like the backdrop pass mask texture. */
  mask?: { texture: WebGLTexture; rect: SceneRect; space: 'viewport' }
  maxTextureSize?: number
}

export interface GroupBlendPass {
  render(input: GroupBlendPassInput): boolean
  dispose(): void
}

/** CSS blend keyword to shader mode code. `normal` is source-over, code 0. */
const MODE_CODES = new Map<string, number>([
  ['normal', 0],
  ['multiply', 1],
  ['screen', 2],
  ['overlay', 3],
  ['darken', 4],
  ['lighten', 5],
  ['color-dodge', 6],
  ['color-burn', 7],
  ['hard-light', 8],
  ['soft-light', 9],
  ['difference', 10],
  ['exclusion', 11],
  ['hue', 12],
  ['saturation', 13],
  ['color', 14],
  ['luminosity', 15],
])

export function blendModeCode(mode: string): number | null {
  if (typeof mode !== 'string') return null
  return MODE_CODES.get(mode.trim().toLowerCase()) ?? null
}

/** Destination snapshot budget, matching the scene scratch-target limit. */
const MAX_SNAPSHOT_PIXELS = 2_000_000
/** Uniform vectors the fragment shader needs, samplers and clip arrays included. */
const MIN_FRAGMENT_UNIFORM_VECTORS = 14

const fragmentSource = compactShader(`
precision highp float;
uniform sampler2D u_group;
uniform sampler2D u_destination;
uniform sampler2D u_mask;
uniform vec4 u_rect;
uniform vec4 u_maskRect;
uniform float u_ratio;
uniform float u_opacity;
uniform int u_mode;
uniform int u_hasMask;
uniform int u_clipCount;
uniform vec4 u_clips[${MAX_SCENE_CLIPS}];
uniform vec2 u_clipShapes[${MAX_SCENE_CLIPS}];
varying vec2 v_screen;
${studioSdfSource}
float coverage(vec2 point, vec2 size, float radius, float roundness) {
  float distance = studioSdf(point, size, radius, roundness);
  float aa = 0.75 / u_ratio;
  return 1.0 - smoothstep(-aa, aa, distance);
}
float blendLum(vec3 c) {
  return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
}
float blendSat(vec3 c) {
  float mx = max(max(c.r, c.g), c.b);
  float mn = min(min(c.r, c.g), c.b);
  return mx - mn;
}
vec3 blendClipColor(vec3 c) {
  float l = blendLum(c);
  float n = min(min(c.r, c.g), c.b);
  float x = max(max(c.r, c.g), c.b);
  if (n < 0.0 && l > n) c = vec3(l) + (c - l) * (l / (l - n));
  if (x > 1.0 && x > l) c = vec3(l) + (c - l) * ((1.0 - l) / (x - l));
  return c;
}
vec3 blendSetLum(vec3 c, float l) {
  float d = l - blendLum(c);
  return blendClipColor(c + d);
}
vec3 blendSetSat(vec3 c, float s) {
  float mx = max(max(c.r, c.g), c.b);
  float mn = min(min(c.r, c.g), c.b);
  if (mx <= mn) return vec3(0.0);
  float mid = c.r + c.g + c.b - mx - mn;
  float mids = ((mid - mn) * s) / (mx - mn);
  vec3 result;
  result.r = c.r >= mx ? s : (c.r <= mn ? 0.0 : mids);
  result.g = c.g >= mx ? s : (c.g <= mn ? 0.0 : mids);
  result.b = c.b >= mx ? s : (c.b <= mn ? 0.0 : mids);
  return result;
}
float blendMultiply(float cb, float cs) {
  return cb * cs;
}
float blendScreen(float cb, float cs) {
  return cb + cs - cb * cs;
}
float blendOverlay(float cb, float cs) {
  return cb < 0.5 ? 2.0 * cb * cs : 1.0 - 2.0 * (1.0 - cb) * (1.0 - cs);
}
float blendDarken(float cb, float cs) {
  return min(cb, cs);
}
float blendLighten(float cb, float cs) {
  return max(cb, cs);
}
float blendColorDodge(float cb, float cs) {
  if (cb == 0.0) return 0.0;
  if (cs == 1.0) return 1.0;
  return min(1.0, cb / (1.0 - cs));
}
float blendColorBurn(float cb, float cs) {
  if (cb == 1.0) return 1.0;
  if (cs == 0.0) return 0.0;
  return 1.0 - min(1.0, (1.0 - cb) / cs);
}
float blendHardLight(float cb, float cs) {
  return cs < 0.5 ? 2.0 * cb * cs : blendScreen(cb, cs);
}
float blendSoftLight(float cb, float cs) {
  if (cs < 0.5) return cb - (1.0 - 2.0 * cs) * cb * (1.0 - cb);
  float d = cb <= 0.25 ? ((16.0 * cb - 12.0) * cb + 4.0) * cb : sqrt(cb);
  return cb + (2.0 * cs - 1.0) * (d - cb);
}
float blendDifference(float cb, float cs) {
  return abs(cb - cs);
}
float blendExclusion(float cb, float cs) {
  return cb + cs - 2.0 * cb * cs;
}
vec3 blendHue(vec3 cb, vec3 cs) {
  return blendSetLum(blendSetSat(cs, blendSat(cb)), blendLum(cb));
}
vec3 blendSaturation(vec3 cb, vec3 cs) {
  return blendSetLum(blendSetSat(cb, blendSat(cs)), blendLum(cb));
}
vec3 blendLuminosity(vec3 cb, vec3 cs) {
  return blendSetLum(cb, blendLum(cs));
}
vec3 blendColor(vec3 cb, vec3 cs) {
  if (u_mode == 1)
    return vec3(blendMultiply(cb.r, cs.r), blendMultiply(cb.g, cs.g), blendMultiply(cb.b, cs.b));
  if (u_mode == 2)
    return vec3(blendScreen(cb.r, cs.r), blendScreen(cb.g, cs.g), blendScreen(cb.b, cs.b));
  if (u_mode == 3)
    return vec3(blendOverlay(cb.r, cs.r), blendOverlay(cb.g, cs.g), blendOverlay(cb.b, cs.b));
  if (u_mode == 4)
    return vec3(blendDarken(cb.r, cs.r), blendDarken(cb.g, cs.g), blendDarken(cb.b, cs.b));
  if (u_mode == 5)
    return vec3(blendLighten(cb.r, cs.r), blendLighten(cb.g, cs.g), blendLighten(cb.b, cs.b));
  if (u_mode == 6)
    return vec3(
      blendColorDodge(cb.r, cs.r),
      blendColorDodge(cb.g, cs.g),
      blendColorDodge(cb.b, cs.b)
    );
  if (u_mode == 7)
    return vec3(blendColorBurn(cb.r, cs.r), blendColorBurn(cb.g, cs.g), blendColorBurn(cb.b, cs.b));
  if (u_mode == 8)
    return vec3(
      blendHardLight(cb.r, cs.r),
      blendHardLight(cb.g, cs.g),
      blendHardLight(cb.b, cs.b)
    );
  if (u_mode == 9)
    return vec3(
      blendSoftLight(cb.r, cs.r),
      blendSoftLight(cb.g, cs.g),
      blendSoftLight(cb.b, cs.b)
    );
  if (u_mode == 10)
    return vec3(
      blendDifference(cb.r, cs.r),
      blendDifference(cb.g, cs.g),
      blendDifference(cb.b, cs.b)
    );
  if (u_mode == 11)
    return vec3(
      blendExclusion(cb.r, cs.r),
      blendExclusion(cb.g, cs.g),
      blendExclusion(cb.b, cs.b)
    );
  if (u_mode == 12) return blendHue(cb, cs);
  if (u_mode == 13) return blendSaturation(cb, cs);
  if (u_mode == 14) return blendSetLum(cs, blendLum(cb));
  if (u_mode == 15) return blendLuminosity(cb, cs);
  return cs;
}
void main() {
  vec2 local = (v_screen - u_rect.xy) / u_rect.zw;
  if (any(lessThan(local, vec2(0.0))) || any(greaterThan(local, vec2(1.0)))) discard;
  float coverageFactor = u_opacity;
  for (int i = 0; i < ${MAX_SCENE_CLIPS}; i++) {
    if (i < u_clipCount) {
      coverageFactor *= coverage(v_screen - u_clips[i].xy, u_clips[i].zw,
                                 u_clipShapes[i].x, u_clipShapes[i].y);
    }
  }
  if (u_hasMask == 1) {
    vec2 maskLocal = (v_screen - u_maskRect.xy) / u_maskRect.zw;
    if (any(lessThan(maskLocal, vec2(0.0))) || any(greaterThan(maskLocal, vec2(1.0)))) {
      coverageFactor = 0.0;
    } else {
      coverageFactor *= texture2D(u_mask, vec2(maskLocal.x, 1.0 - maskLocal.y)).a;
    }
  }
  if (coverageFactor <= 0.0) discard;
  vec2 uv = vec2(local.x, 1.0 - local.y);
  vec4 source = texture2D(u_group, uv) * coverageFactor;
  vec4 destination = texture2D(u_destination, uv);
  float sourceAlpha = clamp(source.a, 0.0, 1.0);
  float destinationAlpha = clamp(destination.a, 0.0, 1.0);
  vec3 cs = sourceAlpha > 0.0 ? source.rgb / sourceAlpha : vec3(0.0);
  vec3 cb = destinationAlpha > 0.0 ? destination.rgb / destinationAlpha : vec3(0.0);
  vec3 blended = clamp(blendColor(cb, cs), 0.0, 1.0);
  vec3 outRgb = source.rgb * (1.0 - destinationAlpha)
    + sourceAlpha * destinationAlpha * blended
    + (1.0 - sourceAlpha) * destination.rgb;
  float outAlpha = sourceAlpha + destinationAlpha - sourceAlpha * destinationAlpha;
  gl_FragColor = vec4(clamp(outRgb, 0.0, 1.0), outAlpha);
}
`)

class GroupBlendShaderError extends Error {}

interface Program {
  value: WebGLProgram
  position: number
  uniform(name: string): WebGLUniformLocation
}

function buildProgram(gl: WebGLRenderingContext, fragment: string): Program {
  const value = gl.createProgram()
  const shaders: WebGLShader[] = []
  if (!value) throw new GroupBlendShaderError('Cannot allocate group blend program')
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER, studioVertexSource],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)
      if (!shader) throw new GroupBlendShaderError('Cannot allocate group blend shader')
      shaders.push(shader)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new GroupBlendShaderError(
          gl.getShaderInfoLog(shader) ?? 'Group blend shader compilation failed'
        )
      gl.attachShader(value, shader)
    }
    gl.linkProgram(value)
    if (!gl.getProgramParameter(value, gl.LINK_STATUS))
      throw new GroupBlendShaderError(
        gl.getProgramInfoLog(value) ?? 'Group blend program link failed'
      )
    const position = gl.getAttribLocation(value, 'a_position')
    if (position < 0) throw new GroupBlendShaderError('Missing group blend position attribute')
    return {
      value,
      position,
      uniform(name) {
        const location = gl.getUniformLocation(value, name)
        if (!location) throw new GroupBlendShaderError(`Missing group blend uniform ${name}`)
        return location
      },
    }
  } catch (error) {
    gl.deleteProgram(value)
    throw error
  } finally {
    shaders.forEach((shader) => gl.deleteShader(shader))
  }
}

interface Prepared {
  program: Program
  quad: WebGLBuffer
  group: WebGLUniformLocation
  destination: WebGLUniformLocation
  mask: WebGLUniformLocation
  viewport: WebGLUniformLocation
  rect: WebGLUniformLocation
  maskRect: WebGLUniformLocation
  ratio: WebGLUniformLocation
  opacity: WebGLUniformLocation
  mode: WebGLUniformLocation
  hasMask: WebGLUniformLocation
  clipCount: WebGLUniformLocation
  clips: WebGLUniformLocation
  clipShapes: WebGLUniformLocation
}

/**
 * One destination-snapshot blend pass per scene. The program compiles lazily on
 * the first valid render. Caller must restore its program, buffer, viewport and
 * blend state afterward. The pass leaves TEXTURE0 active and the destination
 * framebuffer bound.
 */
export function createGroupBlendPass(gl: WebGLRenderingContext): GroupBlendPass {
  let prepared: Prepared | null = null
  let programFailed = false
  let snapshotTexture: WebGLTexture | null = null
  let snapshotWidth = 0
  let snapshotHeight = 0
  let disposed = false

  const dispose = () => {
    if (disposed) return
    disposed = true
    if (prepared) {
      gl.deleteProgram(prepared.program.value)
      gl.deleteBuffer(prepared.quad)
      prepared = null
    }
    if (snapshotTexture) {
      gl.deleteTexture(snapshotTexture)
      snapshotTexture = null
      snapshotWidth = 0
      snapshotHeight = 0
    }
  }

  const ensureProgram = (): Prepared | null => {
    if (prepared) return prepared
    if (programFailed) return null
    const limit: unknown = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS)
    if (
      typeof limit === 'number' &&
      Number.isFinite(limit) &&
      limit > 0 &&
      limit < MIN_FRAGMENT_UNIFORM_VECTORS
    ) {
      programFailed = true
      return null
    }
    let program: Program | null = null
    try {
      program = buildProgram(gl, fragmentSource)
      const quad = gl.createBuffer()
      if (!quad) throw new GroupBlendShaderError('Cannot allocate group blend quad')
      gl.bindBuffer(gl.ARRAY_BUFFER, quad)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
      prepared = {
        program,
        quad,
        group: program.uniform('u_group'),
        destination: program.uniform('u_destination'),
        mask: program.uniform('u_mask'),
        viewport: program.uniform('u_viewport'),
        rect: program.uniform('u_rect'),
        maskRect: program.uniform('u_maskRect'),
        ratio: program.uniform('u_ratio'),
        opacity: program.uniform('u_opacity'),
        mode: program.uniform('u_mode'),
        hasMask: program.uniform('u_hasMask'),
        clipCount: program.uniform('u_clipCount'),
        clips: program.uniform('u_clips[0]'),
        clipShapes: program.uniform('u_clipShapes[0]'),
      }
      return prepared
    } catch {
      if (prepared) {
        gl.deleteBuffer(prepared.quad)
        prepared = null
      }
      if (program) gl.deleteProgram(program.value)
      programFailed = true
      return null
    }
  }

  const ensureSnapshot = (width: number, height: number): boolean => {
    if (snapshotTexture && snapshotWidth === width && snapshotHeight === height) return true
    if (!snapshotTexture) {
      snapshotTexture = gl.createTexture()
      if (!snapshotTexture) return false
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, snapshotTexture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, snapshotTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    if (gl.getError() !== gl.NO_ERROR) {
      snapshotWidth = 0
      snapshotHeight = 0
      return false
    }
    snapshotWidth = width
    snapshotHeight = height
    return true
  }

  return {
    dispose,
    render(input: GroupBlendPassInput): boolean {
      if (disposed || gl.isContextLost()) return false
      if (!input || typeof input !== 'object') return false
      const {
        groupTexture,
        groupWidth,
        groupHeight,
        destinationFramebuffer,
        destinationWidth,
        destinationHeight,
        rect,
        viewportWidth,
        viewportHeight,
        mode,
        opacity,
        clips,
        mask,
        maxTextureSize,
      } = input
      const modeCode = blendModeCode(mode)
      if (modeCode === null) return false
      if (!groupTexture) return false
      if (destinationFramebuffer !== null && !destinationFramebuffer) return false
      if (
        ![groupWidth, groupHeight, destinationWidth, destinationHeight].every(
          Number.isSafeInteger
        ) ||
        groupWidth <= 0 ||
        groupHeight <= 0 ||
        destinationWidth <= 0 ||
        destinationHeight <= 0
      )
        return false
      if (
        !rect ||
        typeof rect !== 'object' ||
        ![rect.x, rect.y, rect.width, rect.height, viewportWidth, viewportHeight, opacity].every(
          Number.isFinite
        ) ||
        viewportWidth <= 0 ||
        viewportHeight <= 0 ||
        rect.width <= 0 ||
        rect.height <= 0 ||
        opacity < 0 ||
        opacity > 1
      )
        return false
      const scaleX = destinationWidth / viewportWidth
      const scaleY = destinationHeight / viewportHeight
      if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY) || scaleX <= 0 || scaleY <= 0)
        return false
      const copyX = Math.round(rect.x * scaleX)
      const top = Math.round(rect.y * scaleY)
      const copyWidth = Math.ceil(rect.width * scaleX)
      const copyHeight = Math.ceil(rect.height * scaleY)
      if (
        ![copyX, top, copyWidth, copyHeight].every(Number.isSafeInteger) ||
        copyWidth <= 0 ||
        copyHeight <= 0 ||
        copyX < 0 ||
        top < 0 ||
        copyX + copyWidth > destinationWidth ||
        top + copyHeight > destinationHeight ||
        copyWidth * copyHeight > MAX_SNAPSHOT_PIXELS
      )
        return false
      let sideLimit = Number.POSITIVE_INFINITY
      if (maxTextureSize !== undefined) {
        if (!Number.isSafeInteger(maxTextureSize) || maxTextureSize <= 0) return false
        sideLimit = maxTextureSize
      } else {
        const queried: unknown = gl.getParameter(gl.MAX_TEXTURE_SIZE)
        if (typeof queried === 'number' && Number.isFinite(queried) && queried > 0)
          sideLimit = queried
      }
      if (
        copyWidth > sideLimit ||
        copyHeight > sideLimit ||
        groupWidth > sideLimit ||
        groupHeight > sideLimit
      )
        return false
      const clipList = clips === undefined ? [] : clips
      if (!Array.isArray(clipList) || clipList.length > MAX_SCENE_CLIPS) return false
      const clipRects = new Float32Array(MAX_SCENE_CLIPS * 4)
      const clipShapes = new Float32Array(MAX_SCENE_CLIPS * 2)
      for (const [index, clip] of clipList.entries()) {
        if (!clip || typeof clip !== 'object' || clip.space !== 'viewport' || !clip.rect)
          return false
        const roundness = clip.roundness ?? 2
        if (
          ![
            clip.rect.x,
            clip.rect.y,
            clip.rect.width,
            clip.rect.height,
            clip.radius,
            roundness,
          ].every(Number.isFinite) ||
          clip.rect.width < 0 ||
          clip.rect.height < 0 ||
          clip.radius < 0 ||
          roundness <= 0
        )
          return false
        clipRects.set([clip.rect.x, clip.rect.y, clip.rect.width, clip.rect.height], index * 4)
        clipShapes.set([clip.radius, roundness], index * 2)
      }
      let maskTexture: WebGLTexture | null = null
      let maskRect: SceneRect = { x: 0, y: 0, width: 1, height: 1 }
      if (mask !== undefined) {
        if (
          !mask ||
          typeof mask !== 'object' ||
          !mask.texture ||
          mask.space !== 'viewport' ||
          !mask.rect ||
          typeof mask.rect !== 'object' ||
          ![mask.rect.x, mask.rect.y, mask.rect.width, mask.rect.height].every(Number.isFinite) ||
          mask.rect.width <= 0 ||
          mask.rect.height <= 0
        )
          return false
        maskTexture = mask.texture
        maskRect = mask.rect
      }
      if (opacity === 0) return true
      const ready = ensureProgram()
      if (!ready) return false
      if (!ensureSnapshot(copyWidth, copyHeight)) return false
      const snapshot = snapshotTexture
      if (!snapshot) return false
      const copyY = destinationHeight - top - copyHeight
      gl.bindFramebuffer(gl.FRAMEBUFFER, destinationFramebuffer)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, snapshot)
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, copyX, copyY, copyWidth, copyHeight)
      gl.useProgram(ready.program.value)
      gl.bindBuffer(gl.ARRAY_BUFFER, ready.quad)
      gl.enableVertexAttribArray(ready.program.position)
      gl.vertexAttribPointer(ready.program.position, 2, gl.FLOAT, false, 0, 0)
      gl.viewport(0, 0, destinationWidth, destinationHeight)
      gl.disable(gl.BLEND)
      gl.disable(gl.SCISSOR_TEST)
      gl.uniform2f(ready.viewport, viewportWidth, viewportHeight)
      gl.uniform4f(ready.rect, rect.x, rect.y, rect.width, rect.height)
      gl.uniform4f(ready.maskRect, maskRect.x, maskRect.y, maskRect.width, maskRect.height)
      gl.uniform1f(ready.ratio, Math.min(scaleX, scaleY))
      gl.uniform1f(ready.opacity, opacity)
      gl.uniform1i(ready.mode, modeCode)
      gl.uniform1i(ready.hasMask, maskTexture ? 1 : 0)
      gl.uniform1i(ready.clipCount, clipList.length)
      if (clipList.length) {
        gl.uniform4fv(ready.clips, clipRects)
        gl.uniform2fv(ready.clipShapes, clipShapes)
      }
      gl.uniform1i(ready.group, 0)
      gl.uniform1i(ready.destination, 1)
      gl.uniform1i(ready.mask, 2)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, groupTexture)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, snapshot)
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, maskTexture ?? snapshot)
      gl.activeTexture(gl.TEXTURE0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      return !gl.isContextLost()
    },
  }
}
