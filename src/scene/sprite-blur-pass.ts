/** A premultiplied texture and its actual backing dimensions. */
import { compactShader } from '../shader-source'
export interface SpriteBlurInput {
  texture: WebGLTexture
  /** Identity of a completed immutable upload. Omit for live and intermediate targets. */
  upload?: object | undefined
  textureWidth: number
  textureHeight: number
  /** Logical size in CSS pixels before the filter is applied. */
  width: number
  height: number
  /** CSS Gaussian standard deviation, in CSS pixels. */
  sigma: number
  /** Desired output pixels per CSS pixel. */
  rasterScale: number
}

export interface SpriteBlurPlanInput extends Omit<SpriteBlurInput, 'texture' | 'upload'> {
  maxTextureSize: number
}

export type SpriteBlurPlan =
  | {
      status: 'ready'
      kind: 'identity'
      textureWidth: number
      textureHeight: number
      width: number
      height: number
      insetX: 0
      insetY: 0
    }
  | {
      status: 'ready'
      kind: 'blur'
      contentWidth: number
      contentHeight: number
      textureWidth: number
      textureHeight: number
      insetPixelsX: number
      insetPixelsY: number
      sigmaX: number
      sigmaY: number
      width: number
      height: number
      insetX: number
      insetY: number
    }
  | { status: 'unsupported'; reason: string }

export type SpriteBlurResult =
  | {
      status: 'ready'
      texture: WebGLTexture
      /** A pass-owned texture is valid only until the next render or dispose. */
      ownership: 'input' | 'pass'
      textureWidth: number
      textureHeight: number
      width: number
      height: number
      insetX: number
      insetY: number
    }
  | { status: 'unsupported'; reason: string }

export interface SpriteBlurPass {
  render(input: SpriteBlurInput): SpriteBlurResult
  dispose(): void
}

interface Program {
  value: WebGLProgram
  position: number
  uniform(name: string): WebGLUniformLocation
}

interface Target {
  texture: WebGLTexture
  framebuffer: WebGLFramebuffer
}

// The source, three full-size RGBA targets, and the kernel share this budget.
const MAX_TOTAL_PIXELS = 2_000_000
const MAX_TARGET_PIXELS = 666_666
const MAX_PAIR_COUNT = 32
const MAX_RADIUS = MAX_PAIR_COUNT * 2

/** Compute the exact padded texture geometry without reading or changing WebGL state. */
export function planSpriteBlur(input: SpriteBlurPlanInput): SpriteBlurPlan {
  const { width, height, textureWidth, textureHeight, sigma, rasterScale, maxTextureSize } = input
  const unsupported = (reason: string): SpriteBlurPlan => ({ status: 'unsupported', reason })
  if (
    ![width, height, sigma, rasterScale].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    sigma < 0 ||
    rasterScale <= 0 ||
    !Number.isSafeInteger(textureWidth) ||
    !Number.isSafeInteger(textureHeight) ||
    !Number.isSafeInteger(maxTextureSize) ||
    textureWidth <= 0 ||
    textureHeight <= 0 ||
    maxTextureSize <= 0 ||
    textureWidth > maxTextureSize ||
    textureHeight > maxTextureSize
  )
    return unsupported('Invalid sprite blur source or geometry')

  const contentWidth = Math.ceil(width * rasterScale)
  const contentHeight = Math.ceil(height * rasterScale)
  if (
    !Number.isSafeInteger(contentWidth) ||
    !Number.isSafeInteger(contentHeight) ||
    textureWidth !== contentWidth ||
    textureHeight !== contentHeight
  )
    return unsupported('Sprite blur source mapping does not match its backing dimensions')

  if (sigma === 0)
    return {
      status: 'ready',
      kind: 'identity',
      textureWidth,
      textureHeight,
      width,
      height,
      insetX: 0,
      insetY: 0,
    }

  const scaleX = contentWidth / width
  const scaleY = contentHeight / height
  const sigmaX = sigma * scaleX
  const sigmaY = sigma * scaleY
  if (
    ![scaleX, scaleY, sigmaX, sigmaY].every(Number.isFinite) ||
    scaleX <= 0 ||
    scaleY <= 0 ||
    sigmaX <= 0 ||
    sigmaY <= 0 ||
    Math.ceil(sigmaX * 3) > MAX_RADIUS ||
    Math.ceil(sigmaY * 3) > MAX_RADIUS
  )
    return unsupported('Sprite blur kernel exceeds safe capacity')

  const insetPixelsX = Math.ceil(sigmaX * 3) + 2
  const insetPixelsY = Math.ceil(sigmaY * 3) + 2
  const targetWidth = contentWidth + insetPixelsX * 2
  const targetHeight = contentHeight + insetPixelsY * 2
  if (
    ![targetWidth, targetHeight].every(Number.isSafeInteger) ||
    targetWidth <= 0 ||
    targetHeight <= 0 ||
    targetWidth > maxTextureSize ||
    targetHeight > maxTextureSize ||
    targetWidth * targetHeight > MAX_TARGET_PIXELS ||
    targetWidth * targetHeight * 3 + textureWidth * textureHeight + MAX_PAIR_COUNT >
      MAX_TOTAL_PIXELS
  )
    return unsupported('Sprite blur target exceeds safe size')

  const resultWidth = targetWidth / scaleX
  const resultHeight = targetHeight / scaleY
  const insetX = insetPixelsX / scaleX
  const insetY = insetPixelsY / scaleY
  if (![resultWidth, resultHeight, insetX, insetY].every(Number.isFinite))
    return unsupported('Invalid sprite blur output geometry')

  return {
    status: 'ready',
    kind: 'blur',
    contentWidth,
    contentHeight,
    textureWidth: targetWidth,
    textureHeight: targetHeight,
    insetPixelsX,
    insetPixelsY,
    sigmaX,
    sigmaY,
    width: resultWidth,
    height: resultHeight,
    insetX,
    insetY,
  }
}

const vertexSource = compactShader(`
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position;
  gl_Position = vec4(a_position * 2.0 - 1.0, 0.0, 1.0);
}
`)

// The source is placed into a transparent, padded texture before filtering.
// FBO and source textures both use WebGL's bottom-left texture coordinates.
const copyFragmentSource = compactShader(`
precision highp float;
uniform sampler2D u_source;
uniform vec2 u_targetSize;
uniform vec2 u_contentSize;
uniform vec2 u_inset;
varying vec2 v_uv;
void main() {
  vec2 local = (v_uv * u_targetSize - u_inset) / u_contentSize;
  if (any(lessThan(local, vec2(0.0))) || any(greaterThanEqual(local, vec2(1.0)))) {
    gl_FragColor = vec4(0.0);
  } else {
    gl_FragColor = texture2D(u_source, local);
  }
}
`)

const blurFragmentSource = compactShader(`
precision highp float;
uniform sampler2D u_source;
uniform sampler2D u_kernel;
uniform vec2 u_direction;
uniform float u_center;
uniform float u_normalization;
uniform int u_count;
varying vec2 v_uv;
void main() {
  vec4 color = texture2D(u_source, v_uv) * u_center;
  for (int i = 0; i < ${MAX_PAIR_COUNT}; i++) {
    if (i >= u_count) break;
    vec4 encoded = texture2D(u_kernel, vec2((float(i) + 0.5) / ${MAX_PAIR_COUNT}.0, 0.5));
    float offset = dot(encoded.rg, vec2(256.0, 1.0)) * ${MAX_RADIUS}.0 / 257.0;
    float weight = dot(encoded.ba, vec2(256.0, 1.0)) / 257.0;
    color += (texture2D(u_source, v_uv + u_direction * offset) +
              texture2D(u_source, v_uv - u_direction * offset)) * weight;
  }
  gl_FragColor = color * u_normalization;
}
`)

function createProgram(gl: WebGLRenderingContext, fragment: string, attribute: number): Program {
  const value = gl.createProgram()
  if (!value) throw new Error('Cannot allocate sprite blur program')
  const shaders: WebGLShader[] = []
  try {
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vertexSource],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)
      if (!shader) throw new Error('Cannot allocate sprite blur shader')
      shaders.push(shader)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error('Cannot compile sprite blur shader')
      gl.attachShader(value, shader)
    }
    gl.bindAttribLocation(value, attribute, 'a_position')
    gl.linkProgram(value)
    if (!gl.getProgramParameter(value, gl.LINK_STATUS))
      throw new Error('Cannot link sprite blur program')
    const position = gl.getAttribLocation(value, 'a_position')
    if (position !== attribute) throw new Error('Missing sprite blur position attribute')
    return {
      value,
      position,
      uniform(name) {
        const location = gl.getUniformLocation(value, name)
        if (!location) throw new Error(`Missing sprite blur uniform ${name}`)
        return location
      },
    }
  } catch (error) {
    gl.deleteProgram(value)
    throw error
  } finally {
    for (const shader of shaders) gl.deleteShader(shader)
  }
}

/** Linear sampling combines two adjacent Gaussian taps into one lookup. */
function kernel(sigma: number) {
  const radius = Math.ceil(sigma * 3)
  if (!Number.isFinite(sigma) || sigma <= 0 || radius > MAX_RADIUS) return null
  const weights: number[] = []
  let total = 0
  for (let i = 0; i <= radius; i += 1) {
    const value = i === 0 ? 1 : Math.exp((-0.5 * i * i) / (sigma * sigma))
    weights.push(value)
    total += i === 0 ? value : value * 2
  }
  const center = 1 / total
  const data = new Uint8Array(MAX_PAIR_COUNT * 4)
  let quantizedTotal = center
  let count = 0
  for (let index = 1; index <= radius; index += 2) {
    const first = weights[index] ?? 0
    const second = weights[index + 1] ?? 0
    if (first + second === 0) continue
    const offset = Math.round(((index + second / (first + second)) / MAX_RADIUS) * 65535)
    const weight = Math.round(((first + second) / total) * 65535)
    data[count * 4] = offset >> 8
    data[count * 4 + 1] = offset & 255
    data[count * 4 + 2] = weight >> 8
    data[count * 4 + 3] = weight & 255
    quantizedTotal += (weight * 2) / 65535
    count += 1
  }
  return { data, center, count, normalization: 1 / quantizedTotal }
}

/** Decode the same quantized taps used by WebGL for a floating-point shader. */
export function spriteBlurTaps(sigma: number) {
  const value = kernel(sigma)
  if (!value) throw new Error('Invalid sprite blur kernel')
  const { count, data, normalization } = value
  const pairs = new Float32Array(count * 2)
  for (let i = 0; i < count; ++i) {
    const offset = data[4 * i]! * 256 + data[4 * i + 1]!
    const weight = data[4 * i + 2]! * 256 + data[4 * i + 3]!
    pairs[2 * i] = (offset * MAX_RADIUS) / 65535
    pairs[2 * i + 1] = (weight * normalization) / 65535
  }
  return { center: value.center * normalization, count, pairs }
}

/**
 * Blur a premultiplied RGBA source texture without reading the scene backdrop.
 *
 * Source textures must belong to `gl`, have the stated backing dimensions,
 * use LINEAR sampling and CLAMP_TO_EDGE, and contain premultiplied RGBA8.
 * Each stated dimension must equal ceil(the corresponding CSS dimension times
 * rasterScale). WebGL 1 cannot inspect texture dimensions, so the caller must
 * supply dimensions from the same successful upload as the texture itself.
 * The caller owns the source. A returned pass-owned texture is overwritten by
 * the next render and invalid after dispose or context loss. For zero sigma,
 * the original source is returned without allocating or resampling it.
 *
 * Like `createBackdropPass`, construction and rendering change the active
 * program, array buffer, the caller-provided position attribute, texture units 0/1, framebuffer,
 * viewport, blend and scissor state. The caller must restore its scene program,
 * quad attribute, texture bindings, target framebuffer, viewport, blend and
 * scissor settings before issuing its next draw, even when render fails.
 * Depth, stencil and cull tests must already be disabled, and all color channels
 * must be writable. Pixel-unpack settings are restored here.
 */
export function createSpriteBlurPass(
  gl: WebGLRenderingContext,
  positionAttribute: number
): SpriteBlurPass {
  const programs: WebGLProgram[] = []
  const textures: WebGLTexture[] = []
  const framebuffers: WebGLFramebuffer[] = []
  let quad: WebGLBuffer | null = null
  let disposed = false
  let failed = false
  let width = 0
  let height = 0
  // The vertical target still contains this result until another blur writes to it.
  let last: { input: SpriteBlurInput; result: SpriteBlurResult } | undefined
  const dispose = () => {
    if (disposed) return
    disposed = true
    last = undefined
    for (const program of programs) gl.deleteProgram(program)
    for (const texture of textures) gl.deleteTexture(texture)
    for (const framebuffer of framebuffers) gl.deleteFramebuffer(framebuffer)
    if (quad) gl.deleteBuffer(quad)
  }
  try {
    if (gl.isContextLost()) throw new Error('Sprite blur context is lost')
    const maxTextureSize: unknown = gl.getParameter(gl.MAX_TEXTURE_SIZE)
    const maxAttributes: unknown = gl.getParameter(gl.MAX_VERTEX_ATTRIBS)
    if (
      typeof maxTextureSize !== 'number' ||
      !Number.isFinite(maxTextureSize) ||
      maxTextureSize < 1 ||
      typeof maxAttributes !== 'number' ||
      !Number.isSafeInteger(maxAttributes) ||
      !Number.isSafeInteger(positionAttribute) ||
      positionAttribute < 0 ||
      positionAttribute >= maxAttributes
    )
      throw new Error('Invalid sprite blur device limits')
    const copy = createProgram(gl, copyFragmentSource, positionAttribute)
    programs.push(copy.value)
    const blur = createProgram(gl, blurFragmentSource, positionAttribute)
    programs.push(blur.value)
    const copyUniforms = {
      source: copy.uniform('u_source'),
      targetSize: copy.uniform('u_targetSize'),
      contentSize: copy.uniform('u_contentSize'),
      inset: copy.uniform('u_inset'),
    }
    const blurUniforms = {
      source: blur.uniform('u_source'),
      kernel: blur.uniform('u_kernel'),
      direction: blur.uniform('u_direction'),
      center: blur.uniform('u_center'),
      normalization: blur.uniform('u_normalization'),
      count: blur.uniform('u_count'),
    }
    quad = gl.createBuffer()
    if (!quad) throw new Error('Cannot allocate sprite blur quad')
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    const texture = (filter: number) => {
      const value = gl.createTexture()
      if (!value) throw new Error('Cannot allocate sprite blur texture')
      textures.push(value)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, value)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
      return value
    }
    const target = (): Target => {
      const image = texture(gl.LINEAR)
      const framebuffer = gl.createFramebuffer()
      if (!framebuffer) throw new Error('Cannot allocate sprite blur framebuffer')
      framebuffers.push(framebuffer)
      return { texture: image, framebuffer }
    }
    const padded = target()
    const horizontal = target()
    const vertical = target()
    const weights = texture(gl.NEAREST)
    const bindProgram = (program: Program) => {
      gl.useProgram(program.value)
      gl.bindBuffer(gl.ARRAY_BUFFER, quad)
      gl.enableVertexAttribArray(program.position)
      gl.vertexAttribPointer(program.position, 2, gl.FLOAT, false, 0, 0)
    }
    const resize = (nextWidth: number, nextHeight: number) => {
      if (width === nextWidth && height === nextHeight) return
      for (const target of [padded, horizontal, vertical]) {
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, target.texture)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          nextWidth,
          nextHeight,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null
        )
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_2D,
          target.texture,
          0
        )
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
          throw new Error('Sprite blur framebuffer is incomplete')
      }
      width = nextWidth
      height = nextHeight
    }
    const uploadKernel = (value: NonNullable<ReturnType<typeof kernel>>) => {
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, weights)
      const premultiply = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) ? 1 : 0
      const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) ? 1 : 0
      const conversion: unknown = gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
      try {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          MAX_PAIR_COUNT,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          value.data
        )
      } finally {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip)
        gl.pixelStorei(
          gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,
          typeof conversion === 'number' ? conversion : gl.BROWSER_DEFAULT_WEBGL
        )
      }
      gl.uniform1f(blurUniforms.center, value.center)
      gl.uniform1f(blurUniforms.normalization, value.normalization)
      gl.uniform1i(blurUniforms.count, value.count)
    }
    return {
      dispose,
      render(input: SpriteBlurInput): SpriteBlurResult {
        const unsupported = (reason: string): SpriteBlurResult => ({
          status: 'unsupported',
          reason,
        })
        if (disposed || failed) return unsupported('Sprite blur is unavailable')
        if (gl.isContextLost()) {
          failed = true
          dispose()
          return unsupported('Sprite blur is unavailable')
        }
        const { texture: source } = input
        const plan = planSpriteBlur({
          width: input.width,
          height: input.height,
          textureWidth: input.textureWidth,
          textureHeight: input.textureHeight,
          sigma: input.sigma,
          rasterScale: input.rasterScale,
          maxTextureSize,
        })
        if (plan.status === 'unsupported') return plan
        if (
          !gl.isTexture(source) ||
          [padded.texture, horizontal.texture, vertical.texture, weights].includes(source)
        )
          return unsupported('Invalid sprite blur source or geometry')
        if (plan.kind === 'identity')
          return {
            status: 'ready',
            texture: source,
            ownership: 'input',
            textureWidth: plan.textureWidth,
            textureHeight: plan.textureHeight,
            width: plan.width,
            height: plan.height,
            insetX: plan.insetX,
            insetY: plan.insetY,
          }
        const { contentWidth, contentHeight, insetPixelsX, insetPixelsY } = plan
        const targetWidth = plan.textureWidth
        const targetHeight = plan.textureHeight
        try {
          if (gl.getError() !== gl.NO_ERROR) throw new Error('Prior WebGL error')
          if (
            input.upload &&
            last &&
            last.input.upload === input.upload &&
            last.input.texture === source &&
            last.input.textureWidth === input.textureWidth &&
            last.input.textureHeight === input.textureHeight &&
            last.input.width === input.width &&
            last.input.height === input.height &&
            last.input.sigma === input.sigma &&
            last.input.rasterScale === input.rasterScale
          )
            return last.result
          last = undefined
          const horizontalKernel = kernel(plan.sigmaX)
          const verticalKernel = kernel(plan.sigmaY)
          if (!horizontalKernel || !verticalKernel)
            return unsupported('Sprite blur kernel exceeds safe capacity')
          resize(targetWidth, targetHeight)
          gl.viewport(0, 0, targetWidth, targetHeight)
          gl.disable(gl.BLEND)
          gl.disable(gl.SCISSOR_TEST)
          bindProgram(copy)
          gl.bindFramebuffer(gl.FRAMEBUFFER, padded.framebuffer)
          gl.activeTexture(gl.TEXTURE0)
          gl.bindTexture(gl.TEXTURE_2D, source)
          gl.uniform1i(copyUniforms.source, 0)
          gl.uniform2f(copyUniforms.targetSize, targetWidth, targetHeight)
          gl.uniform2f(copyUniforms.contentSize, contentWidth, contentHeight)
          gl.uniform2f(copyUniforms.inset, insetPixelsX, insetPixelsY)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
          bindProgram(blur)
          gl.uniform1i(blurUniforms.source, 0)
          gl.uniform1i(blurUniforms.kernel, 1)
          uploadKernel(horizontalKernel)
          gl.activeTexture(gl.TEXTURE0)
          gl.bindTexture(gl.TEXTURE_2D, padded.texture)
          gl.bindFramebuffer(gl.FRAMEBUFFER, horizontal.framebuffer)
          gl.uniform2f(blurUniforms.direction, 1 / targetWidth, 0)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
          uploadKernel(verticalKernel)
          gl.activeTexture(gl.TEXTURE0)
          gl.bindTexture(gl.TEXTURE_2D, horizontal.texture)
          gl.bindFramebuffer(gl.FRAMEBUFFER, vertical.framebuffer)
          gl.uniform2f(blurUniforms.direction, 0, 1 / targetHeight)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
          if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)
            throw new Error('Sprite blur rendering failed')
          const result: SpriteBlurResult = {
            status: 'ready',
            texture: vertical.texture,
            ownership: 'pass',
            textureWidth: targetWidth,
            textureHeight: targetHeight,
            width: plan.width,
            height: plan.height,
            insetX: plan.insetX,
            insetY: plan.insetY,
          }
          if (input.upload) last = { input: { ...input }, result }
          return result
        } catch {
          failed = true
          dispose()
          return unsupported('Sprite blur rendering failed')
        }
      },
    }
  } catch {
    dispose()
    return {
      dispose,
      render(): SpriteBlurResult {
        return { status: 'unsupported', reason: 'Sprite blur initialization failed' }
      },
    }
  }
}
