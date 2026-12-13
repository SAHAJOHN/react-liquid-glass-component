import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBackdropPass, type BackdropPassInput } from '../scene/backdrop-pass'

function fixture() {
  let id = 0
  const make = () => ({ id: ++id })
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    ARRAY_BUFFER: 5,
    STATIC_DRAW: 6,
    TEXTURE0: 7,
    TEXTURE1: 8,
    TEXTURE2: 9,
    TEXTURE_2D: 10,
    TEXTURE_WRAP_S: 11,
    TEXTURE_WRAP_T: 12,
    CLAMP_TO_EDGE: 13,
    TEXTURE_MIN_FILTER: 14,
    TEXTURE_MAG_FILTER: 15,
    LINEAR: 16,
    NEAREST: 17,
    RGBA: 18,
    UNSIGNED_BYTE: 19,
    FRAMEBUFFER: 20,
    COLOR_ATTACHMENT0: 21,
    FRAMEBUFFER_COMPLETE: 22,
    FLOAT: 23,
    BLEND: 24,
    ONE: 34,
    ONE_MINUS_SRC_ALPHA: 35,
    FUNC_ADD: 36,
    SCISSOR_TEST: 25,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 26,
    UNPACK_FLIP_Y_WEBGL: 27,
    UNPACK_COLORSPACE_CONVERSION_WEBGL: 28,
    BROWSER_DEFAULT_WEBGL: 29,
    NONE: 0,
    TRIANGLE_STRIP: 30,
    NO_ERROR: 0,
    createProgram: vi.fn(make),
    createShader: vi.fn(make),
    createBuffer: vi.fn(make),
    createTexture: vi.fn(make),
    createFramebuffer: vi.fn(make),
    getShaderParameter: vi.fn(() => true),
    getProgramParameter: vi.fn(() => true),
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn(make),
    getParameter: vi.fn(() => 0),
    getError: vi.fn(() => 0),
    isContextLost: vi.fn(() => false),
    checkFramebufferStatus: vi.fn(() => 22),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    attachShader: vi.fn(),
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
    blendEquation: vi.fn(),
    blendFunc: vi.fn(),
    enable: vi.fn(),
    scissor: vi.fn(),
    copyTexSubImage2D: vi.fn(),
    pixelStorei: vi.fn(),
    uniform2f: vi.fn(),
    uniform4f: vi.fn(),
    uniform1i: vi.fn(),
    uniform1f: vi.fn(),
    uniform4fv: vi.fn(),
    uniform2fv: vi.fn(),
    drawArrays: vi.fn(),
  }
  const context = gl as unknown as WebGLRenderingContext
  const pass = createBackdropPass(context, make() as WebGLTexture)
  const input: BackdropPassInput = {
    rect: { x: 10, y: 10, width: 80, height: 60 },
    frame: { width: 100, height: 100, scrollX: 0, scrollY: 0, pixelRatio: 1 },
    framebuffer: make() as WebGLFramebuffer,
    targetWidth: 200,
    targetHeight: 201,
    sigma: 10,
    mask: make() as WebGLTexture,
    clips: [],
    radius: 0,
    opacity: 1,
  }
  return { gl, pass, input }
}

afterEach(() => vi.restoreAllMocks())

describe('backdrop foreground compositing', () => {
  it('samples a separate framebuffer and blends filtered foreground over existing child paint', () => {
    const { gl, pass, input } = fixture()
    const sourceFramebuffer = {} as WebGLFramebuffer
    expect(
      pass.render({ ...input, sourceFramebuffer, foregroundOnly: true, foregroundOver: true })
    ).toBe(true)
    expect(gl.blendEquation).toHaveBeenCalledWith(gl.FUNC_ADD)
    expect(gl.blendFunc).toHaveBeenCalledWith(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const enableIndex = gl.enable.mock.calls.findIndex((call) => call[0] === gl.BLEND)
    expect(enableIndex).toBeGreaterThanOrEqual(0)
    expect(gl.enable.mock.invocationCallOrder[enableIndex]).toBeGreaterThan(
      gl.drawArrays.mock.invocationCallOrder[1]!
    )
    expect(gl.enable.mock.invocationCallOrder[enableIndex]).toBeLessThan(
      gl.drawArrays.mock.invocationCallOrder[2]!
    )
    pass.dispose()
  })

  it('rejects foreground-over without a distinct source before touching GPU state', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render({ ...input, foregroundOver: true })).toBe(false)
    expect(gl.copyTexSubImage2D).not.toHaveBeenCalled()
    pass.dispose()
  })
})
