import { describe, expect, it, vi } from 'vitest'
import {
  createProjectedPlanePass,
  type ProjectedPlanePassInput,
} from '../scene/projected-plane-pass'

function fixture() {
  let id = 0
  const make = () => ({ id: ++id })
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    ARRAY_BUFFER: 5,
    DYNAMIC_DRAW: 6,
    TEXTURE0: 7,
    TEXTURE1: 17,
    TEXTURE_2D: 8,
    BLEND: 9,
    SCISSOR_TEST: 10,
    FRAMEBUFFER: 11,
    FLOAT: 12,
    TRIANGLES: 13,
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
    uniform3f: vi.fn(),
    uniform4f: vi.fn(),
    uniform2fv: vi.fn(),
    uniform4fv: vi.fn(),
    drawArrays: vi.fn(),
  }
  const pass = createProjectedPlanePass(gl as unknown as WebGLRenderingContext)
  const texture = make() as WebGLTexture
  const maskTexture = make() as WebGLTexture
  const destinationFramebuffer = make() as WebGLFramebuffer
  const input: ProjectedPlanePassInput = {
    texture,
    sourceRect: { x: 0, y: 0, width: 64, height: 64 },
    textureWidth: 64,
    textureHeight: 64,
    inverseHomography: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    polygons: [
      [
        { x: 10, y: 10 },
        { x: 110, y: 10 },
        { x: 110, y: 90 },
        { x: 10, y: 90 },
      ],
    ],
    viewportWidth: 200,
    viewportHeight: 200,
    destinationFramebuffer,
    destinationWidth: 400,
    destinationHeight: 200,
    opacity: 0.5,
  }
  return { gl, pass, input, texture, maskTexture, destinationFramebuffer }
}

describe('projected plane pass', () => {
  it('draws a triangulated convex polygon fan with homography uniforms', () => {
    const { gl, pass, input, texture, destinationFramebuffer } = fixture()
    expect(pass.render(input)).toBe(true)
    expect(gl.bindFramebuffer).toHaveBeenCalledWith(gl.FRAMEBUFFER, destinationFramebuffer)
    expect(gl.viewport).toHaveBeenCalledWith(0, 0, 400, 200)
    expect(gl.disable).toHaveBeenCalledWith(gl.SCISSOR_TEST)
    expect(gl.enable).toHaveBeenCalledWith(gl.BLEND)
    expect(gl.blendFunc).toHaveBeenCalledWith(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    expect(gl.bufferData).toHaveBeenCalledWith(
      gl.ARRAY_BUFFER,
      new Float32Array([10, 10, 110, 10, 110, 90, 10, 10, 110, 90, 10, 90]),
      gl.DYNAMIC_DRAW
    )
    expect(gl.drawArrays).toHaveBeenCalledWith(gl.TRIANGLES, 0, 6)
    expect(gl.uniform1i).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_source' }), 0)
    expect(gl.uniform3f).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_homography0' }),
      1,
      0,
      0
    )
    expect(gl.uniform3f).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_homography1' }),
      0,
      1,
      0
    )
    expect(gl.uniform3f).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_homography2' }),
      0,
      0,
      1
    )
    expect(gl.uniform4f).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_sourceRect' }),
      0,
      0,
      64,
      64
    )
    expect(gl.uniform2f).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_viewport' }),
      200,
      200
    )
    expect(gl.uniform1f).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_ratio' }), 2)
    expect(gl.uniform1f).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_opacity' }), 0.5)
    expect(gl.bindTexture).toHaveBeenCalledWith(gl.TEXTURE_2D, texture)
    const activeCalls = gl.activeTexture.mock.calls.map((call) => call[0])
    expect(activeCalls[0]).toBe(gl.TEXTURE0)
    expect(activeCalls[activeCalls.length - 1]).toBe(gl.TEXTURE0)
  })

  it('accepts the opposite polygon winding', () => {
    const { gl, pass, input } = fixture()
    const reversed = input.polygons[0] ? [...input.polygons[0]].reverse() : []
    expect(pass.render({ ...input, polygons: [reversed] })).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledWith(gl.TRIANGLES, 0, 6)
  })

  it('sets destination clips, local clips and mask uniforms and restores texture unit 0', () => {
    const { gl, pass, input, maskTexture } = fixture()
    expect(
      pass.render({
        ...input,
        clips: [{ rect: { x: 0, y: 0, width: 90, height: 90 }, radius: 4 }],
        localClips: [{ rect: { x: 1, y: 2, width: 30, height: 40 }, radius: 3, roundness: 3 }],
        mask: { texture: maskTexture, rect: { x: 5, y: 6, width: 70, height: 80 } },
      })
    ).toBe(true)
    expect(gl.uniform1i).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_clipCount' }), 1)
    expect(gl.uniform1i).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_localClipCount' }),
      1
    )
    expect(gl.uniform1i).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_hasMask' }), 1)
    expect(gl.uniform1i).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_mask' }), 1)
    expect(gl.uniform4fv).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_clips[0]' }),
      expect.any(Float32Array)
    )
    const clipRects = gl.uniform4fv.mock.calls.find(
      (call) => (call[0] as { name: string }).name === 'u_clips[0]'
    )?.[1] as Float32Array
    expect(Array.from(clipRects.slice(0, 4))).toEqual([0, 0, 90, 90])
    const localRects = gl.uniform4fv.mock.calls.find(
      (call) => (call[0] as { name: string }).name === 'u_localClips[0]'
    )?.[1] as Float32Array
    expect(Array.from(localRects.slice(0, 4))).toEqual([1, 2, 30, 40])
    const localShapes = gl.uniform2fv.mock.calls.find(
      (call) => (call[0] as { name: string }).name === 'u_localClipShapes[0]'
    )?.[1] as Float32Array
    expect(Array.from(localShapes.slice(0, 2))).toEqual([3, 3])
    expect(gl.uniform4f).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_maskRect' }),
      5,
      6,
      70,
      80
    )
    expect(gl.bindTexture).toHaveBeenCalledWith(gl.TEXTURE_2D, maskTexture)
    const activeCalls = gl.activeTexture.mock.calls.map((call) => call[0])
    expect(activeCalls).toContain(gl.TEXTURE1)
    expect(activeCalls[activeCalls.length - 1]).toBe(gl.TEXTURE0)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid input before allocating a program or drawing', () => {
    const { gl, pass, input } = fixture()
    const invalid: ProjectedPlanePassInput[] = [
      { ...input, inverseHomography: [1, 0, 0, 1, 0, 0, 0, 0, 1] },
      { ...input, inverseHomography: [1, 0, 0, 0, Number.NaN, 0, 0, 0, 1] },
      { ...input, inverseHomography: [1, 0, 0] },
      {
        ...input,
        polygons: [
          [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 50, y: 30 },
            { x: 0, y: 100 },
          ],
        ],
      },
      {
        ...input,
        polygons: [
          [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 20, y: 0 },
          ],
        ],
      },
      {
        ...input,
        polygons: [
          [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
          ],
        ],
      },
      { ...input, opacity: -0.1 },
      { ...input, opacity: 1.5 },
      { ...input, opacity: Number.NaN },
      { ...input, sourceRect: { x: 0, y: 0, width: 0, height: 64 } },
      { ...input, textureWidth: 0 },
      { ...input, textureWidth: 5000 },
      { ...input, maxTextureSize: 32 },
      { ...input, maxTextureSize: 0 },
      { ...input, destinationWidth: 2000, destinationHeight: 2000 },
      { ...input, maxDestinationPixels: 1000 },
      { ...input, maxDestinationPixels: 0 },
      { ...input, viewportWidth: 0 },
      { ...input, destinationHeight: Number.POSITIVE_INFINITY },
      {
        ...input,
        clips: Array.from({ length: 5 }, () => ({
          rect: { x: 0, y: 0, width: 10, height: 10 },
          radius: 0,
        })),
      },
      { ...input, clips: [{ rect: { x: 0, y: 0, width: 10, height: 10 }, radius: -1 }] },
      {
        ...input,
        clips: [{ rect: { x: 0, y: 0, width: 10, height: 10 }, radius: 0, roundness: 0 }],
      },
      { ...input, localClips: [{ rect: { x: 0, y: 0, width: -1, height: 10 }, radius: 0 }] },
      {
        ...input,
        mask: {
          texture: input.texture,
          rect: { x: 0, y: 0, width: 0, height: 10 },
        },
      },
      {
        ...input,
        mask: {
          texture: null as unknown as WebGLTexture,
          rect: { x: 0, y: 0, width: 10, height: 10 },
        },
      },
      { ...input, texture: null as unknown as WebGLTexture },
      { ...input, backfaceVisible: 'yes' as unknown as boolean },
    ]
    for (const candidate of invalid) expect(pass.render(candidate)).toBe(false)
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
  })

  it('treats opacity zero, empty polygons and hidden backfaces as validated no-ops', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render({ ...input, opacity: 0 })).toBe(true)
    expect(pass.render({ ...input, polygons: [] })).toBe(true)
    expect(pass.render({ ...input, backfaceVisible: false })).toBe(true)
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.bindTexture).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    expect(
      pass.render({ ...input, opacity: 0, inverseHomography: [0, 0, 0, 0, 0, 0, 0, 0, 0] })
    ).toBe(false)
  })

  it('fails closed on context loss and after dispose, with idempotent dispose', () => {
    const { gl, pass, input } = fixture()
    gl.isContextLost.mockReturnValue(true)
    expect(pass.render(input)).toBe(false)
    expect(gl.drawArrays).not.toHaveBeenCalled()
    gl.isContextLost.mockReturnValue(false)
    expect(pass.render(input)).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
    pass.dispose()
    pass.dispose()
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    expect(gl.deleteBuffer).toHaveBeenCalledTimes(1)
    expect(pass.render(input)).toBe(false)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
  })

  it('fails closed when shader compilation fails', () => {
    const { gl, pass, input } = fixture()
    gl.getShaderParameter.mockReturnValue(false)
    expect(pass.render(input)).toBe(false)
    expect(gl.drawArrays).not.toHaveBeenCalled()
    expect(pass.render(input)).toBe(false)
    pass.dispose()
  })

  it('fails closed when a required uniform is missing', () => {
    const { gl, pass, input } = fixture()
    gl.getUniformLocation.mockImplementation(((_program: unknown, name: string) =>
      name === 'u_homography1' ? null : { name }) as never)
    expect(pass.render(input)).toBe(false)
    expect(gl.drawArrays).not.toHaveBeenCalled()
  })

  it('allows optimized-out clip arrays only while no clip needs them', () => {
    const noClips = fixture()
    noClips.gl.getUniformLocation.mockImplementation(((_program: unknown, name: string) =>
      name === 'u_clips[0]' ? null : { name }) as never)
    expect(noClips.pass.render(noClips.input)).toBe(true)
    expect(noClips.gl.drawArrays).toHaveBeenCalledTimes(1)

    const withClips = fixture()
    withClips.gl.getUniformLocation.mockImplementation(((_program: unknown, name: string) =>
      name === 'u_clips[0]' ? null : { name }) as never)
    expect(
      withClips.pass.render({
        ...withClips.input,
        clips: [{ rect: { x: 0, y: 0, width: 90, height: 90 }, radius: 0 }],
      })
    ).toBe(false)
    expect(withClips.gl.drawArrays).not.toHaveBeenCalled()
  })

  it('returns false and restores the active texture on a GL error after drawing', () => {
    const { gl, pass, input } = fixture()
    gl.getError.mockReturnValue(1)
    expect(pass.render(input)).toBe(false)
    const activeCalls = gl.activeTexture.mock.calls.map((call) => call[0])
    expect(activeCalls[activeCalls.length - 1]).toBe(gl.TEXTURE0)
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    expect(pass.render(input)).toBe(false)
  })
})
