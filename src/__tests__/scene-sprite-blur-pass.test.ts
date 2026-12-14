import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createSpriteBlurPass,
  planSpriteBlur,
  type SpriteBlurInput,
  type SpriteBlurPlanInput,
} from '../scene/sprite-blur-pass'

function fixture() {
  let id = 0
  const resource = () => ({ id: ++id })
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    ARRAY_BUFFER: 5,
    STATIC_DRAW: 6,
    TEXTURE0: 7,
    TEXTURE1: 8,
    TEXTURE_2D: 9,
    TEXTURE_WRAP_S: 10,
    TEXTURE_WRAP_T: 11,
    CLAMP_TO_EDGE: 12,
    TEXTURE_MIN_FILTER: 13,
    TEXTURE_MAG_FILTER: 14,
    LINEAR: 15,
    NEAREST: 16,
    RGBA: 17,
    UNSIGNED_BYTE: 18,
    FRAMEBUFFER: 19,
    COLOR_ATTACHMENT0: 20,
    FRAMEBUFFER_COMPLETE: 21,
    FLOAT: 22,
    BLEND: 23,
    SCISSOR_TEST: 24,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 25,
    UNPACK_FLIP_Y_WEBGL: 26,
    UNPACK_COLORSPACE_CONVERSION_WEBGL: 27,
    BROWSER_DEFAULT_WEBGL: 28,
    MAX_TEXTURE_SIZE: 29,
    MAX_VERTEX_ATTRIBS: 31,
    TRIANGLE_STRIP: 30,
    NO_ERROR: 0,
    NONE: 0,
    createProgram: vi.fn(resource),
    createShader: vi.fn(resource),
    createBuffer: vi.fn(resource),
    createTexture: vi.fn(resource),
    createFramebuffer: vi.fn(resource),
    getShaderParameter: vi.fn(() => true),
    getProgramParameter: vi.fn(() => true),
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn(resource),
    getParameter: vi.fn((name: number) => {
      if (name === 29) return 4096
      if (name === 31) return 8
      if (name === 25 || name === 26) return 1
      if (name === 27) return 28
      return 0
    }),
    getError: vi.fn(() => 0),
    isContextLost: vi.fn(() => false),
    isTexture: vi.fn(() => true),
    checkFramebufferStatus: vi.fn(() => 21),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    attachShader: vi.fn(),
    bindAttribLocation: vi.fn(),
    linkProgram: vi.fn(),
    deleteShader: vi.fn(),
    deleteProgram: vi.fn(),
    deleteBuffer: vi.fn(),
    deleteTexture: vi.fn(),
    deleteFramebuffer: vi.fn(),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    activeTexture: vi.fn(),
    bindTexture: vi.fn(),
    texParameteri: vi.fn(),
    texImage2D: vi.fn(),
    bindFramebuffer: vi.fn(),
    framebufferTexture2D: vi.fn(),
    useProgram: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    viewport: vi.fn(),
    disable: vi.fn(),
    pixelStorei: vi.fn(),
    uniform2f: vi.fn(),
    uniform1i: vi.fn(),
    uniform1f: vi.fn(),
    drawArrays: vi.fn(),
  }
  const pass = createSpriteBlurPass(gl as unknown as WebGLRenderingContext, 0)
  const input: SpriteBlurInput = {
    texture: resource() as WebGLTexture,
    textureWidth: 40,
    textureHeight: 20,
    width: 20,
    height: 10,
    sigma: 2,
    rasterScale: 2,
  }
  return { gl, pass, input }
}

afterEach(() => vi.restoreAllMocks())

describe('sprite blur geometry plan', () => {
  const input: SpriteBlurPlanInput = {
    width: 20,
    height: 10,
    textureWidth: 40,
    textureHeight: 20,
    sigma: 2,
    rasterScale: 2,
    maxTextureSize: 4096,
  }

  it('returns the same padded geometry as the rendering pass', () => {
    const plan = planSpriteBlur(input)
    expect(plan).toMatchObject({
      status: 'ready',
      kind: 'blur',
      contentWidth: 40,
      contentHeight: 20,
      textureWidth: 68,
      textureHeight: 48,
      insetPixelsX: 14,
      insetPixelsY: 14,
      sigmaX: 4,
      sigmaY: 4,
      width: 34,
      height: 24,
      insetX: 7,
      insetY: 7,
    })
    const { pass, input: renderInput } = fixture()
    const result = pass.render(renderInput)
    if (plan.status !== 'ready' || result.status !== 'ready') throw new Error('Expected valid blur')
    expect(result).toMatchObject({
      textureWidth: plan.textureWidth,
      textureHeight: plan.textureHeight,
      width: plan.width,
      height: plan.height,
      insetX: plan.insetX,
      insetY: plan.insetY,
    })
    pass.dispose()
  })

  it('plans an identity without a target budget or stale target dependency', () => {
    expect(
      planSpriteBlur({
        ...input,
        width: 1300,
        height: 600,
        textureWidth: 1300,
        textureHeight: 600,
        sigma: 0,
        rasterScale: 1,
      })
    ).toEqual({
      status: 'ready',
      kind: 'identity',
      textureWidth: 1300,
      textureHeight: 600,
      width: 1300,
      height: 600,
      insetX: 0,
      insetY: 0,
    })
  })

  it('uses each rounded raster scale when computing the logical insets', () => {
    const plan = planSpriteBlur({
      ...input,
      width: 20.2,
      height: 10.1,
      textureWidth: 31,
      textureHeight: 16,
      rasterScale: 1.5,
    })
    if (plan.status !== 'ready' || plan.kind !== 'blur') throw new Error('Expected valid blur')
    expect(plan.insetX).toBeCloseTo((Math.ceil((2 * 31 * 3) / 20.2) + 2) / (31 / 20.2))
    expect(plan.insetY).toBeCloseTo((Math.ceil((2 * 16 * 3) / 10.1) + 2) / (16 / 10.1))
    expect(plan.width - 2 * plan.insetX).toBeCloseTo(20.2)
    expect(plan.height - 2 * plan.insetY).toBeCloseTo(10.1)
  })

  it.each([
    ['source mapping mismatch', { textureWidth: 41 }],
    ['invalid texture limit', { maxTextureSize: 0 }],
    ['invalid logical bounds', { width: Number.POSITIVE_INFINITY }],
    ['unsafe kernel radius', { sigma: 40 }],
    ['target over device limit', { maxTextureSize: 50 }],
    [
      'combined pixel budget',
      { width: 900, height: 550, textureWidth: 900, textureHeight: 550, rasterScale: 1, sigma: 1 },
    ],
  ])('rejects %s without requiring WebGL', (_label, change) => {
    expect(planSpriteBlur({ ...input, ...change }).status).toBe('unsupported')
  })
})

describe('transparent sprite blur pass', () => {
  it('reuses only a matching upload until the pass writes another output', () => {
    const { gl, pass, input } = fixture()
    const stable = { ...input, upload: {} }
    const first = pass.render(stable)
    expect(first.status).toBe('ready')
    expect(pass.render({ ...stable })).toEqual(first)
    expect(gl.drawArrays).toHaveBeenCalledTimes(3)

    // A filtered group's source is an FBO. Its texture object outlives its pixels.
    expect(pass.render(input).status).toBe('ready')
    expect(pass.render(input).status).toBe('ready')
    expect(pass.render(stable).status).toBe('ready')
    expect(gl.drawArrays).toHaveBeenCalledTimes(12)
    expect(pass.render({ ...stable, upload: {} }).status).toBe('ready')
    expect(gl.drawArrays).toHaveBeenCalledTimes(15)
    pass.dispose()
  })

  it('invalidates the last blur for a new source, scale, radius or logical size', () => {
    const { gl, pass, input } = fixture()
    const stable = { ...input, upload: {} }
    const next = [
      stable,
      { ...stable, texture: {} as WebGLTexture },
      { ...stable, sigma: 1.9 },
      { ...stable, width: 19.9, sigma: 1.9 },
      { ...stable, width: 19.9, sigma: 1.9, rasterScale: 1.99 },
      { ...stable, width: 21, textureWidth: 42 },
    ]
    for (const item of next) {
      expect(pass.render(item).status).toBe('ready')
      expect(pass.render(item).status).toBe('ready')
    }
    expect(gl.drawArrays).toHaveBeenCalledTimes(next.length * 3)
    pass.dispose()
  })

  it('does not reuse a prior result after context loss or disposal', () => {
    const { gl, pass, input } = fixture()
    const stable = { ...input, upload: {} }
    expect(pass.render(stable).status).toBe('ready')
    gl.isContextLost.mockReturnValue(true)
    expect(pass.render(stable).status).toBe('unsupported')
    gl.isContextLost.mockReturnValue(false)
    expect(pass.render(stable).status).toBe('unsupported')
    expect(gl.deleteTexture).toHaveBeenCalledTimes(4)
  })

  it('copies into transparent padding and performs two premultiplied blur draws', () => {
    const { gl, pass, input } = fixture()
    const output = pass.render(input)
    expect(output.status).toBe('ready')
    if (output.status !== 'ready') throw new Error('Expected blurred sprite')
    expect(output).toMatchObject({
      ownership: 'pass',
      textureWidth: 68,
      textureHeight: 48,
      width: 34,
      height: 24,
      insetX: 7,
      insetY: 7,
    })
    expect(gl.drawArrays).toHaveBeenCalledTimes(3)
    expect(gl.bindAttribLocation).toHaveBeenCalledTimes(2)
    expect(
      gl.bindAttribLocation.mock.calls.every((call) => call[1] === 0 && call[2] === 'a_position')
    ).toBe(true)
    expect(
      gl.texImage2D.mock.calls.filter((call) => call[3] === 68 && call[4] === 48)
    ).toHaveLength(3)
    expect(gl.uniform2f.mock.calls.some((call) => call[1] === 1 / 68 && call[2] === 0)).toBe(true)
    expect(gl.uniform2f.mock.calls.some((call) => call[1] === 0 && call[2] === 1 / 48)).toBe(true)
    const source = gl.shaderSource.mock.calls.map((call) => String(call[1])).join('\n')
    expect(source).toContain('gl_FragColor = vec4(0.0)')
    expect(source).not.toContain('mirrorCoord')
    pass.dispose()
  })

  it('restores unpack settings after uploading packed weights', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render(input).status).toBe('ready')
    expect(gl.pixelStorei.mock.calls).toEqual([
      [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0],
      [gl.UNPACK_FLIP_Y_WEBGL, 0],
      [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE],
      [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1],
      [gl.UNPACK_FLIP_Y_WEBGL, 1],
      [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL],
      [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0],
      [gl.UNPACK_FLIP_Y_WEBGL, 0],
      [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE],
      [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1],
      [gl.UNPACK_FLIP_Y_WEBGL, 1],
      [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL],
    ])
    pass.dispose()
  })

  it('reuses same-sized targets and disposes all owned resources exactly once', () => {
    const { gl, pass, input } = fixture()
    const first = pass.render(input)
    const second = pass.render({ ...input, sigma: 1.9 })
    expect(first.status).toBe('ready')
    expect(second.status).toBe('ready')
    if (first.status === 'ready' && second.status === 'ready')
      expect(second.texture).toBe(first.texture)
    const allocations = gl.texImage2D.mock.calls.filter((call) => call[3] === 68 && call[4] === 48)
    expect(allocations).toHaveLength(3)
    pass.dispose()
    pass.dispose()
    expect(gl.deleteProgram).toHaveBeenCalledTimes(2)
    expect(gl.deleteTexture).toHaveBeenCalledTimes(4)
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(3)
    expect(gl.deleteBuffer).toHaveBeenCalledTimes(1)
    expect(pass.render(input).status).toBe('unsupported')
  })

  it('returns the original input for zero sigma without drawing', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render({ ...input, sigma: 0 })).toMatchObject({
      status: 'ready',
      texture: input.texture,
      ownership: 'input',
      insetX: 0,
      insetY: 0,
    })
    expect(gl.drawArrays).not.toHaveBeenCalled()
    pass.dispose()
  })

  it('normalizes the quantized Gaussian kernel and preserves a positive center', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render(input).status).toBe('ready')
    const uploads = gl.texImage2D.mock.calls.filter((call) => call[3] === 32 && call[4] === 1)
    expect(uploads).toHaveLength(2)
    const bytes = uploads[0]?.[8]
    expect(bytes).toBeInstanceOf(Uint8Array)
    if (!(bytes instanceof Uint8Array)) throw new Error('Expected encoded Gaussian weights')
    const center = gl.uniform1f.mock.calls[0]?.[1]
    const normalization = gl.uniform1f.mock.calls[1]?.[1]
    if (typeof center !== 'number' || typeof normalization !== 'number')
      throw new Error('Expected kernel normalization uniforms')
    let total = center
    for (let index = 0; index < bytes.length; index += 4) {
      const weight = (((bytes[index + 2] ?? 0) << 8) | (bytes[index + 3] ?? 0)) / 65535
      total += 2 * weight
    }
    expect(center).toBeGreaterThan(0)
    expect(total * normalization).toBeCloseTo(1, 6)
    pass.dispose()
  })

  it('reconstructs packed kernel offsets and weights as normalized WebGL samples', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render(input).status).toBe('ready')
    const upload = gl.texImage2D.mock.calls.find((call) => call[3] === 32 && call[4] === 1)
    const bytes = upload?.[8]
    if (!(bytes instanceof Uint8Array)) throw new Error('Expected packed Gaussian kernel')
    const sigma = input.sigma * input.rasterScale
    const radius = Math.ceil(sigma * 3)
    const weights = Array.from({ length: radius + 1 }, (_, index) =>
      Math.exp((-0.5 * index * index) / (sigma * sigma))
    )
    const total = weights.reduce((sum, value, index) => sum + value * (index ? 2 : 1), 0)
    for (let index = 1, pair = 0; index <= radius; index += 2, pair += 1) {
      const first = weights[index] ?? 0
      const second = weights[index + 1] ?? 0
      const encodedOffset = ((bytes[pair * 4] ?? 0) / 255) * 256 + (bytes[pair * 4 + 1] ?? 0) / 255
      const encodedWeight =
        ((bytes[pair * 4 + 2] ?? 0) / 255) * 256 + (bytes[pair * 4 + 3] ?? 0) / 255
      const decodedOffset = (encodedOffset * 64) / 257
      const decodedWeight = encodedWeight / 257
      expect(decodedOffset).toBeCloseTo(index + second / (first + second), 3)
      expect(decodedWeight).toBeCloseTo((first + second) / total, 4)
    }
    pass.dispose()
  })

  it('reports logical padding using the actual independently rounded raster scales', () => {
    const { pass, input } = fixture()
    const output = pass.render({
      ...input,
      width: 20.2,
      height: 10.1,
      textureWidth: 31,
      textureHeight: 16,
      rasterScale: 1.5,
    })
    if (output.status !== 'ready') throw new Error('Expected blurred sprite')
    const scaleX = 31 / 20.2
    const scaleY = 16 / 10.1
    expect(output.insetX).toBeCloseTo((Math.ceil(2 * scaleX * 3) + 2) / scaleX)
    expect(output.insetY).toBeCloseTo((Math.ceil(2 * scaleY * 3) + 2) / scaleY)
    expect(output.width - 2 * output.insetX).toBeCloseTo(20.2)
    expect(output.height - 2 * output.insetY).toBeCloseTo(10.1)
    pass.dispose()
  })

  it.each([
    ['negative sigma', { sigma: -1 }],
    ['nonfinite sigma', { sigma: Number.NaN }],
    ['zero scale', { rasterScale: 0 }],
    ['nonfinite logical width', { width: Infinity }],
    ['noninteger source width', { textureWidth: 2.5 }],
    ['source over device limit', { textureWidth: 4097 }],
    ['oversized target', { width: 1500, height: 1500 }],
    ['kernel over budget', { sigma: 22, rasterScale: 1, textureWidth: 20, textureHeight: 10 }],
    ['source width mismatch', { textureWidth: 41 }],
    ['source height mismatch', { textureHeight: 19 }],
    ['undeclared downscale', { rasterScale: 1 }],
    ['mismatch without blur', { textureWidth: 41, sigma: 0 }],
  ])('rejects %s before drawing', (_label, changes) => {
    const { gl, pass, input } = fixture()
    expect(pass.render({ ...input, ...changes }).status).toBe('unsupported')
    expect(gl.drawArrays).not.toHaveBeenCalled()
    pass.dispose()
  })

  it('rejects a source texture from another context and pass-owned feedback', () => {
    const { gl, pass, input } = fixture()
    gl.isTexture.mockReturnValueOnce(false)
    expect(pass.render(input).status).toBe('unsupported')
    const output = pass.render(input)
    if (output.status !== 'ready') throw new Error('Expected a texture')
    expect(pass.render({ ...input, texture: output.texture }).status).toBe('unsupported')
    pass.dispose()
  })

  it('fails closed and releases resources on lost context or framebuffer failure', () => {
    const lost = fixture()
    lost.gl.isContextLost.mockReturnValue(true)
    expect(lost.pass.render(lost.input).status).toBe('unsupported')
    expect(lost.gl.deleteTexture).toHaveBeenCalledTimes(4)
    const failed = fixture()
    failed.gl.checkFramebufferStatus.mockReturnValue(0)
    expect(failed.pass.render(failed.input).status).toBe('unsupported')
    expect(failed.gl.deleteTexture).toHaveBeenCalledTimes(4)
    expect(failed.pass.render(failed.input).status).toBe('unsupported')
  })

  it('releases partial construction when shader compilation fails', () => {
    const { gl, pass } = fixture()
    pass.dispose()
    gl.getShaderParameter.mockReturnValue(false)
    const next = createSpriteBlurPass(gl as unknown as WebGLRenderingContext, 0)
    expect(next.render({} as SpriteBlurInput).status).toBe('unsupported')
    expect(gl.deleteProgram).toHaveBeenCalledTimes(3)
    next.dispose()
  })

  it('restores unpack state and disposes on kernel upload failure', () => {
    const { gl, pass, input } = fixture()
    gl.texImage2D.mockImplementation((...args) => {
      if (args[3] === 32 && args[4] === 1) throw new Error('kernel upload failed')
    })
    expect(pass.render(input)).toMatchObject({ status: 'unsupported' })
    expect(gl.pixelStorei.mock.calls.slice(-3)).toEqual([
      [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1],
      [gl.UNPACK_FLIP_Y_WEBGL, 1],
      [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL],
    ])
    expect(gl.deleteTexture).toHaveBeenCalledTimes(4)
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(3)
    expect(pass.render(input).status).toBe('unsupported')
  })

  it('enforces the combined source and three-target pixel budget before allocating', () => {
    const { gl, pass, input } = fixture()
    const result = pass.render({
      ...input,
      width: 900,
      height: 550,
      textureWidth: 900,
      textureHeight: 550,
      rasterScale: 1,
      sigma: 1,
    })
    expect(result).toEqual({
      status: 'unsupported',
      reason: 'Sprite blur target exceeds safe size',
    })
    expect(gl.texImage2D).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    pass.dispose()
  })

  it('returns the source at zero sigma after retaining a large blur target', () => {
    const { pass, input } = fixture()
    expect(
      pass.render({
        ...input,
        width: 800,
        height: 550,
        textureWidth: 800,
        textureHeight: 550,
        rasterScale: 1,
        sigma: 1,
      }).status
    ).toBe('ready')
    expect(
      pass.render({
        ...input,
        width: 1300,
        height: 600,
        textureWidth: 1300,
        textureHeight: 600,
        rasterScale: 1,
        sigma: 0,
      }).status
    ).toBe('ready')
    pass.dispose()
  })

  it('rejects an invalid caller attribute index without allocating resources', () => {
    const { gl, pass } = fixture()
    pass.dispose()
    gl.createProgram.mockClear()
    const invalid = createSpriteBlurPass(gl as unknown as WebGLRenderingContext, 8)
    expect(invalid.render({} as SpriteBlurInput).status).toBe('unsupported')
    expect(gl.createProgram).not.toHaveBeenCalled()
    invalid.dispose()
  })

  it('uses the exact attribute index supplied by the caller', () => {
    const { gl, pass } = fixture()
    pass.dispose()
    gl.bindAttribLocation.mockClear()
    gl.getAttribLocation.mockReturnValue(3)
    const bound = createSpriteBlurPass(gl as unknown as WebGLRenderingContext, 3)
    expect(gl.bindAttribLocation.mock.calls).toHaveLength(2)
    expect(gl.bindAttribLocation.mock.calls.every((call) => call[1] === 3)).toBe(true)
    bound.dispose()
  })
})
