import { MAX_SCENE_CLIPS } from './clip-stack'
import { invertTransform2D, isFiniteTransform2D, type SceneTransform2D } from './transform2d'
import type { SceneClip, SceneRect } from './types'
import { studioSdfSource } from './studio-shader'
import { compactShader } from '../shader-source'

export interface GroupTransformPassInput {
  /** Premultiplied untransformed group texture covering `sourceRect`. */
  texture: WebGLTexture
  /** Untransformed group box in the destination viewport, in CSS pixels. */
  sourceRect: SceneRect
  /** Destination AABB in the destination viewport, in CSS pixels. */
  targetRect: SceneRect
  /** Effective local transform matrix (origin already wrapped). */
  matrix: SceneTransform2D
  destinationFramebuffer: WebGLFramebuffer | null
  destinationWidth: number
  destinationHeight: number
  viewportWidth: number
  viewportHeight: number
  opacity: number
  clips?: readonly SceneClip[]
  maxTextureSize?: number
}

export interface GroupTransformPass {
  render(input: GroupTransformPassInput): boolean
  dispose(): void
}

const fragmentSource = compactShader(`
precision highp float;
uniform sampler2D u_source;
uniform vec4 u_sourceRect;
uniform vec2 u_inverseA;
uniform vec2 u_inverseB;
uniform vec2 u_inverseC;
uniform float u_ratio;
uniform float u_opacity;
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
void main() {
  vec2 local = v_screen - u_sourceRect.xy;
  vec2 q = vec2(
    u_inverseA.x * local.x + u_inverseC.x * local.y + u_inverseA.y,
    u_inverseB.x * local.x + u_inverseC.y * local.y + u_inverseB.y
  );
  if (any(lessThan(q, vec2(0.0))) || any(greaterThan(q, u_sourceRect.zw))) discard;
  float cover = u_opacity;
  for (int i = 0; i < ${MAX_SCENE_CLIPS}; i++) {
    if (i < u_clipCount) {
      cover *= coverage(v_screen - u_clips[i].xy, u_clips[i].zw,
                        u_clipShapes[i].x, u_clipShapes[i].y);
    }
  }
  if (cover <= 0.0) discard;
  vec2 uv = q / u_sourceRect.zw;
  vec4 pixel = texture2D(u_source, vec2(uv.x, 1.0 - uv.y));
  gl_FragColor = pixel * cover;
}
`)

const vertexSource = compactShader(`
attribute vec2 a_position;
uniform vec4 u_targetRect;
uniform vec2 u_viewport;
varying vec2 v_screen;
void main() {
  v_screen = u_targetRect.xy + a_position * u_targetRect.zw;
  vec2 position = v_screen / u_viewport;
  gl_Position = vec4(position.x * 2.0 - 1.0, 1.0 - position.y * 2.0, 0.0, 1.0);
}
`)

function validRect(rect: SceneRect): boolean {
  return (
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 &&
    rect.height > 0
  )
}

function validClips(clips: readonly SceneClip[] | undefined): clips is readonly SceneClip[] {
  if (!clips) return false
  if (clips.length > MAX_SCENE_CLIPS) return false
  return clips.every(
    (clip) =>
      clip.space === 'viewport' &&
      [clip.rect.x, clip.rect.y, clip.rect.width, clip.rect.height, clip.radius].every(
        Number.isFinite
      ) &&
      clip.rect.width >= 0 &&
      clip.rect.height >= 0 &&
      clip.radius >= 0 &&
      (clip.roundness ?? 2) > 0
  )
}

export function createGroupTransformPass(gl: WebGLRenderingContext): GroupTransformPass {
  let vertexShader: WebGLShader | null = null
  let fragmentShader: WebGLShader | null = null
  let program: WebGLProgram | null = null
  let quad: WebGLBuffer | null = null
  let failed = false
  let disposed = false
  let position = -1
  const uniforms = {
    source: null as WebGLUniformLocation | null,
    sourceRect: null as WebGLUniformLocation | null,
    inverseA: null as WebGLUniformLocation | null,
    inverseB: null as WebGLUniformLocation | null,
    inverseC: null as WebGLUniformLocation | null,
    targetRect: null as WebGLUniformLocation | null,
    viewport: null as WebGLUniformLocation | null,
    ratio: null as WebGLUniformLocation | null,
    opacity: null as WebGLUniformLocation | null,
    clipCount: null as WebGLUniformLocation | null,
    clips: null as WebGLUniformLocation | null,
    clipShapes: null as WebGLUniformLocation | null,
  }
  const cleanup = () => {
    if (program) gl.deleteProgram(program)
    if (vertexShader) gl.deleteShader(vertexShader)
    if (fragmentShader) gl.deleteShader(fragmentShader)
    if (quad) gl.deleteBuffer(quad)
    program = null
    vertexShader = null
    fragmentShader = null
    quad = null
  }
  const fail = () => {
    failed = true
    cleanup()
    return false
  }
  const ensureProgram = () => {
    if (program && quad) return true
    if (failed || disposed) return false
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('Cannot allocate group transform shader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error('Group transform shader failed')
      return shader
    }
    try {
      vertexShader = compile(gl.VERTEX_SHADER, vertexSource)
      fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource)
      program = gl.createProgram()
      if (!program) throw new Error('Cannot allocate group transform program')
      gl.attachShader(program, vertexShader)
      gl.attachShader(program, fragmentShader)
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error('Group transform link failed')
      position = gl.getAttribLocation(program, 'a_position')
      if (position < 0) throw new Error('Missing group transform attribute')
      const uniform = (name: string) => {
        const location = gl.getUniformLocation(program as WebGLProgram, name)
        if (!location) throw new Error(`Missing group transform uniform ${name}`)
        return location
      }
      uniforms.source = uniform('u_source')
      uniforms.sourceRect = uniform('u_sourceRect')
      uniforms.inverseA = uniform('u_inverseA')
      uniforms.inverseB = uniform('u_inverseB')
      uniforms.inverseC = uniform('u_inverseC')
      uniforms.targetRect = uniform('u_targetRect')
      uniforms.viewport = uniform('u_viewport')
      uniforms.ratio = uniform('u_ratio')
      uniforms.opacity = uniform('u_opacity')
      uniforms.clipCount = uniform('u_clipCount')
      uniforms.clips = uniform('u_clips[0]')
      uniforms.clipShapes = uniform('u_clipShapes[0]')
      quad = gl.createBuffer()
      if (!quad) throw new Error('Cannot allocate group transform quad')
      gl.bindBuffer(gl.ARRAY_BUFFER, quad)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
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
    render(input: GroupTransformPassInput): boolean {
      if (disposed || failed || gl.isContextLost()) return false
      const {
        texture,
        sourceRect,
        targetRect,
        matrix,
        destinationFramebuffer,
        destinationWidth,
        destinationHeight,
        viewportWidth,
        viewportHeight,
        opacity,
        clips,
      } = input ?? ({} as GroupTransformPassInput)
      if (
        !texture ||
        !validRect(sourceRect) ||
        !validRect(targetRect) ||
        !isFiniteTransform2D(matrix) ||
        ![destinationWidth, destinationHeight, viewportWidth, viewportHeight, opacity].every(
          Number.isFinite
        ) ||
        destinationWidth <= 0 ||
        destinationHeight <= 0 ||
        viewportWidth <= 0 ||
        viewportHeight <= 0 ||
        opacity < 0 ||
        opacity > 1 ||
        (clips !== undefined && !validClips(clips))
      )
        return false
      const inverse = invertTransform2D(matrix)
      if (!inverse) return false
      if (
        input.maxTextureSize !== undefined &&
        (!Number.isSafeInteger(input.maxTextureSize) ||
          input.maxTextureSize <= 0 ||
          sourceRect.width > input.maxTextureSize ||
          sourceRect.height > input.maxTextureSize)
      )
        return false
      try {
        if (!ensureProgram() || !program || !quad) return false
        const ratio = destinationWidth / viewportWidth
        const clipCount = clips?.length ?? 0
        const rects = new Float32Array(MAX_SCENE_CLIPS * 4)
        const shapes = new Float32Array(MAX_SCENE_CLIPS * 2)
        for (let index = 0; index < clipCount; index += 1) {
          const clip = clips?.[index]
          if (!clip) return false
          rects.set([clip.rect.x, clip.rect.y, clip.rect.width, clip.rect.height], index * 4)
          shapes.set([clip.radius, clip.roundness ?? 2], index * 2)
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, destinationFramebuffer)
        gl.viewport(0, 0, destinationWidth, destinationHeight)
        gl.disable(gl.SCISSOR_TEST)
        gl.enable(gl.BLEND)
        gl.blendEquation(gl.FUNC_ADD)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.useProgram(program)
        gl.bindBuffer(gl.ARRAY_BUFFER, quad)
        gl.enableVertexAttribArray(position)
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform1i(uniforms.source, 0)
        gl.uniform4f(
          uniforms.sourceRect,
          sourceRect.x,
          sourceRect.y,
          sourceRect.width,
          sourceRect.height
        )
        gl.uniform2f(uniforms.inverseA, inverse.a, inverse.e)
        gl.uniform2f(uniforms.inverseB, inverse.b, inverse.f)
        gl.uniform2f(uniforms.inverseC, inverse.c, inverse.d)
        gl.uniform4f(
          uniforms.targetRect,
          targetRect.x,
          targetRect.y,
          targetRect.width,
          targetRect.height
        )
        gl.uniform2f(uniforms.viewport, viewportWidth, viewportHeight)
        gl.uniform1f(uniforms.ratio, ratio)
        gl.uniform1f(uniforms.opacity, opacity)
        gl.uniform1i(uniforms.clipCount, clipCount)
        gl.uniform4fv(uniforms.clips, rects)
        gl.uniform2fv(uniforms.clipShapes, shapes)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        if (gl.getError() !== gl.NO_ERROR) return fail()
        gl.activeTexture(gl.TEXTURE0)
        return true
      } catch {
        return fail()
      }
    },
  }
}
