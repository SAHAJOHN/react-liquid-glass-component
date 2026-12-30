import { describe, expect, it, vi } from 'vitest'
import {
  createGroupTransformPass,
  type GroupTransformPassInput,
} from '../scene/group-transform-pass'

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
    TEXTURE_2D: 8,
    BLEND: 9,
    SCISSOR_TEST: 10,
    FRAMEBUFFER: 11,
    FLOAT: 12,
    TRIANGLE_STRIP: 13,
    FUNC_ADD: 14,
    ONE: 15,
    ONE_MINUS_SRC_ALPHA: 16,
    NO_ERROR: 0,
    createProgram: vi.fn(make),
    createShader: vi.fn(make),
    createBuffer: vi.fn(make),
    getShaderParameter: vi.fn(() => true),
    getProgramParameter: vi.fn(() => true),
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn((_program: unknown, name: string) => ({ name })),
    getError: vi.fn(() => 0),
    isContextLost: vi.fn(() => false),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    deleteShader: vi.fn(),
    deleteProgram: vi.fn(),
    deleteBuffer: vi.fn(),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    bindFramebuffer: vi.fn(),
    viewport: vi.fn(),
    disable: vi.fn(),
    enable: vi.fn(),
    blendEquation: vi.fn(),
    blendFunc: vi.fn(),
    useProgram: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    activeTexture: vi.fn(),
    bindTexture: vi.fn(),
    uniform1i: vi.fn(),
    uniform1f: vi.fn(),
    uniform2f: vi.fn(),
    uniform4f: vi.fn(),
    uniform2fv: vi.fn(),
    uniform4fv: vi.fn(),
    drawArrays: vi.fn(),
  }
  const pass = createGroupTransformPass(gl as unknown as WebGLRenderingContext)
  const texture = make() as WebGLTexture
  const destinationFramebuffer = make() as WebGLFramebuffer
  const input: GroupTransformPassInput = {
    texture,
    sourceRect: { x: 20, y: 30, width: 80, height: 60 },
    targetRect: { x: 10, y: 10, width: 100, height: 90 },
    matrix: { a: 0, b: 1, c: -1, d: 0, e: 80, f: 0 },
    destinationFramebuffer,
    destinationWidth: 200,
    destinationHeight: 200,
    viewportWidth: 100,
    viewportHeight: 100,
    opacity: 0.5,
    clips: [
      {
        rect: { x: 0, y: 0, width: 90, height: 90 },
        space: 'viewport',
        radius: 4,
      },
    ],
  }
  return { gl, pass, input, texture, destinationFramebuffer }
}

describe('group transform pass', () => {
  it('draws an inverse-matrix quad with clip uniforms', () => {
    const { gl, pass, input, texture, destinationFramebuffer } = fixture()
    expect(pass.render(input)).toBe(true)
    expect(gl.useProgram).toHaveBeenCalled()
    expect(gl.bindFramebuffer).toHaveBeenCalledWith(gl.FRAMEBUFFER, destinationFramebuffer)
    expect(gl.drawArrays).toHaveBeenCalledWith(gl.TRIANGLE_STRIP, 0, 4)
    expect(gl.uniform4f).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_sourceRect' }),
      20,
      30,
      80,
      60
    )
    expect(gl.uniform4f).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_targetRect' }),
      10,
      10,
      100,
      90
    )
    expect(gl.uniform1f).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_opacity' }), 0.5)
    expect(gl.uniform1f).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_ratio' }), 2)
    expect(gl.uniform2f).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_inverseA' }), 0, 0)
    expect(gl.activeTexture).toHaveBeenCalledWith(gl.TEXTURE0)
    expect(gl.bindTexture).toHaveBeenCalledWith(gl.TEXTURE_2D, texture)
    pass.dispose()
    pass.dispose()
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid geometry, matrices and clips before drawing', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render({ ...input, matrix: { a: 0, b: 0, c: 0, d: 0, e: 1, f: 1 } })).toBe(false)
    expect(pass.render({ ...input, sourceRect: { x: 0, y: 0, width: 0, height: 10 } })).toBe(false)
    expect(pass.render({ ...input, opacity: 1.5 })).toBe(false)
    expect(
      pass.render({
        ...input,
        clips: [
          {
            rect: { x: 0, y: 0, width: 10, height: 10 },
            space: 'document',
            radius: 0,
          },
        ],
      })
    ).toBe(false)
    expect(
      pass.render({
        ...input,
        maxTextureSize: 40,
      })
    ).toBe(false)
    expect(gl.drawArrays).not.toHaveBeenCalled()
    pass.dispose()
  })

  it('fails closed when the context is lost', () => {
    const { gl, pass, input } = fixture()
    gl.isContextLost.mockReturnValue(true)
    expect(pass.render(input)).toBe(false)
    expect(gl.drawArrays).not.toHaveBeenCalled()
    pass.dispose()
  })
})
