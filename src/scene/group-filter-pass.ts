import { compactShader } from '../shader-source'
import {
  isSupportedBackdropOps,
  MAX_BACKDROP_FILTER_OPS,
  type BackdropOperation,
} from './backdrop-filter'

export interface GroupFilterPassInput {
  texture: WebGLTexture
  /** Texture pixel width. */
  width: number
  /** Texture pixel height. */
  height: number
  filterOps: readonly BackdropOperation[]
}

export interface GroupFilterPass {
  render(input: GroupFilterPassInput): WebGLTexture | null
  dispose(): void
}

interface Program {
  value: WebGLProgram
  position: number
  source: WebGLUniformLocation
  opCount: WebGLUniformLocation
  opKinds: WebGLUniformLocation
  opAmounts: WebGLUniformLocation
}

const vertexSource = compactShader(`
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position;
  gl_Position = vec4(a_position * 2.0 - 1.0, 0.0, 1.0);
}
`)

// Operation helpers and bounds intentionally mirror the backdrop composite
// shader so a group chain and a backdrop chain mean the same thing.
const fragmentSource = compactShader(`
precision highp float;
uniform sampler2D u_source;
uniform int u_opCount;
uniform vec4 u_opKinds[2];
uniform vec4 u_opAmounts[2];
varying vec2 v_uv;
float opKind(int index) {
  if (index == 0) return u_opKinds[0].x;
  if (index == 1) return u_opKinds[0].y;
  if (index == 2) return u_opKinds[0].z;
  if (index == 3) return u_opKinds[0].w;
  if (index == 4) return u_opKinds[1].x;
  if (index == 5) return u_opKinds[1].y;
  if (index == 6) return u_opKinds[1].z;
  return u_opKinds[1].w;
}
float opAmount(int index) {
  if (index == 0) return u_opAmounts[0].x;
  if (index == 1) return u_opAmounts[0].y;
  if (index == 2) return u_opAmounts[0].z;
  if (index == 3) return u_opAmounts[0].w;
  if (index == 4) return u_opAmounts[1].x;
  if (index == 5) return u_opAmounts[1].y;
  if (index == 6) return u_opAmounts[1].z;
  return u_opAmounts[1].w;
}
vec3 applyBackdropOp(vec3 rgb, float kind, float amount) {
  float luminance = dot(rgb, vec3(0.213, 0.715, 0.072));
  if (kind < 0.5) return mix(vec3(luminance), rgb, amount);
  if (kind < 1.5) return rgb * amount;
  if (kind < 2.5) return (rgb - 0.5) * amount + 0.5;
  if (kind < 3.5) return mix(rgb, vec3(luminance), amount);
  if (kind < 4.5) {
    vec3 sepia = vec3(dot(rgb, vec3(0.393, 0.769, 0.189)),
                      dot(rgb, vec3(0.349, 0.686, 0.168)),
                      dot(rgb, vec3(0.272, 0.534, 0.131)));
    return mix(rgb, sepia, amount);
  }
  if (kind < 5.5) return mix(rgb, vec3(1.0) - rgb, amount);
  float angle = amount * 0.017453292519943295;
  float cosine = cos(angle);
  float sine = sin(angle);
  return vec3(
    dot(rgb, vec3(0.213 + cosine * 0.787 - sine * 0.213,
                  0.715 - cosine * 0.715 - sine * 0.715,
                  0.072 - cosine * 0.072 + sine * 0.928)),
    dot(rgb, vec3(0.213 - cosine * 0.213 - sine * 0.715,
                  0.715 + cosine * 0.285 + sine * 0.715,
                  0.072 - cosine * 0.072 - sine * 0.072)),
    dot(rgb, vec3(0.213 - cosine * 0.213 + sine * 0.072,
                  0.715 - cosine * 0.715 - sine * 0.072,
                  0.072 + cosine * 0.072 - sine * 0.928)));
}
void main() {
  vec4 source = texture2D(u_source, v_uv);
  float alpha = source.a;
  vec3 rgb = alpha > 0.0 ? source.rgb / alpha : vec3(0.0);
  for (int i = 0; i < ${MAX_BACKDROP_FILTER_OPS}; i++) {
    if (i >= u_opCount) break;
    rgb = clamp(applyBackdropOp(rgb, opKind(i), opAmount(i)), 0.0, 1.0);
  }
  gl_FragColor = vec4(rgb * alpha, alpha);
}
`)

// Kind codes must match the uniform packing in `backdrop-pass.ts`.
const opCode = (kind: BackdropOperation['kind']): number =>
  kind === 'saturate'
    ? 0
    : kind === 'brightness'
      ? 1
      : kind === 'contrast'
        ? 2
        : kind === 'grayscale'
          ? 3
          : kind === 'sepia'
            ? 4
            : kind === 'invert'
              ? 5
              : 6

/**
 * Apply ordered color operations to one premultiplied group texture.
 *
 * The program, quad and output target are created lazily on the first valid
 * render and reused. A returned texture is pass-owned: it stays valid only
 * until the next render, dispose, failure or context loss. Invalid input
 * returns `null` before any allocation, binding or drawing and does not
 * poison later valid renders; setup or draw failures fail closed.
 *
 * Like the other scene passes, rendering changes the active program, array
 * buffer and position attribute, texture unit 0, the bound framebuffer,
 * viewport, blend and scissor state. The pass binds its input on texture
 * unit 0 and leaves that unit active, but it does not restore the caller's
 * program, buffer, framebuffer, viewport or state: the renderer must restore
 * them in a `finally` block even when render returns `null`.
 */
export function createGroupFilterPass(gl: WebGLRenderingContext): GroupFilterPass {
  let disposed = false
  let failed = false
  let program: Program | null = null
  let quad: WebGLBuffer | null = null
  let outputTexture: WebGLTexture | null = null
  let outputFramebuffer: WebGLFramebuffer | null = null
  let outputWidth = 0
  let outputHeight = 0

  const cleanup = () => {
    if (program) gl.deleteProgram(program.value)
    program = null
    if (quad) gl.deleteBuffer(quad)
    quad = null
    if (outputTexture) gl.deleteTexture(outputTexture)
    outputTexture = null
    if (outputFramebuffer) gl.deleteFramebuffer(outputFramebuffer)
    outputFramebuffer = null
    outputWidth = 0
    outputHeight = 0
  }
  const dispose = () => {
    if (disposed) return
    disposed = true
    cleanup()
  }
  const fail = (): null => {
    failed = true
    cleanup()
    return null
  }

  const ensureProgram = (): Program => {
    if (program) return program
    const value = gl.createProgram()
    if (!value) throw new Error('Cannot allocate group filter program')
    const shaders: WebGLShader[] = []
    try {
      for (const [type, source] of [
        [gl.VERTEX_SHADER, vertexSource],
        [gl.FRAGMENT_SHADER, fragmentSource],
      ] as const) {
        const shader = gl.createShader(type)
        if (!shader) throw new Error('Cannot allocate group filter shader')
        shaders.push(shader)
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw new Error('Cannot compile group filter shader')
        gl.attachShader(value, shader)
      }
      gl.linkProgram(value)
      if (!gl.getProgramParameter(value, gl.LINK_STATUS))
        throw new Error('Cannot link group filter program')
      const position = gl.getAttribLocation(value, 'a_position')
      if (position < 0) throw new Error('Missing group filter position attribute')
      const uniform = (name: string): WebGLUniformLocation => {
        const location = gl.getUniformLocation(value, name)
        if (!location) throw new Error(`Missing group filter uniform ${name}`)
        return location
      }
      program = {
        value,
        position,
        source: uniform('u_source'),
        opCount: uniform('u_opCount'),
        opKinds: uniform('u_opKinds[0]'),
        opAmounts: uniform('u_opAmounts[0]'),
      }
      return program
    } catch (error) {
      gl.deleteProgram(value)
      throw error
    } finally {
      for (const shader of shaders) gl.deleteShader(shader)
    }
  }

  const ensureTarget = (width: number, height: number) => {
    if (!outputTexture) {
      const texture = gl.createTexture()
      if (!texture) throw new Error('Cannot allocate group filter texture')
      outputTexture = texture
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      const framebuffer = gl.createFramebuffer()
      if (!framebuffer) throw new Error('Cannot allocate group filter framebuffer')
      outputFramebuffer = framebuffer
    }
    if (outputWidth === width && outputHeight === height) return
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, outputTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, outputFramebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outputTexture, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error('Group filter framebuffer is incomplete')
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Group filter setup failed')
    outputWidth = width
    outputHeight = height
  }

  return {
    dispose,
    render(input: GroupFilterPassInput): WebGLTexture | null {
      if (disposed || failed) return null
      const { texture, width, height, filterOps } = input ?? ({} as GroupFilterPassInput)
      if (
        !texture ||
        !Number.isSafeInteger(width) ||
        !Number.isSafeInteger(height) ||
        width <= 0 ||
        height <= 0 ||
        !filterOps?.length ||
        !isSupportedBackdropOps(filterOps) ||
        (outputTexture !== null && texture === outputTexture)
      )
        return null
      let maxTextureSize: unknown
      try {
        maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE)
      } catch {
        return null
      }
      if (
        typeof maxTextureSize === 'number' &&
        Number.isFinite(maxTextureSize) &&
        maxTextureSize > 0 &&
        (width > maxTextureSize || height > maxTextureSize)
      )
        return null
      if (gl.isContextLost()) {
        failed = true
        cleanup()
        return null
      }
      try {
        const active = ensureProgram()
        if (!quad) {
          quad = gl.createBuffer()
          if (!quad) throw new Error('Cannot allocate group filter quad')
          gl.bindBuffer(gl.ARRAY_BUFFER, quad)
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
        }
        ensureTarget(width, height)
        gl.bindFramebuffer(gl.FRAMEBUFFER, outputFramebuffer)
        gl.viewport(0, 0, width, height)
        gl.disable(gl.BLEND)
        gl.disable(gl.SCISSOR_TEST)
        gl.useProgram(active.value)
        gl.bindBuffer(gl.ARRAY_BUFFER, quad)
        gl.enableVertexAttribArray(active.position)
        gl.vertexAttribPointer(active.position, 2, gl.FLOAT, false, 0, 0)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform1i(active.source, 0)
        gl.uniform1i(active.opCount, filterOps.length)
        gl.uniform4fv(
          active.opKinds,
          Float32Array.from({ length: MAX_BACKDROP_FILTER_OPS }, (_value, index) =>
            filterOps[index] ? opCode(filterOps[index].kind) : 0
          )
        )
        gl.uniform4fv(
          active.opAmounts,
          Float32Array.from(
            { length: MAX_BACKDROP_FILTER_OPS },
            (_value, index) => filterOps[index]?.amount ?? 0
          )
        )
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        gl.activeTexture(gl.TEXTURE0)
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) return fail()
        return outputTexture
      } catch {
        try {
          gl.activeTexture(gl.TEXTURE0)
        } catch {
          // Context loss already failed the pass closed below.
        }
        return fail()
      }
    },
  }
}
