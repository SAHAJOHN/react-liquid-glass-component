import { describe, expect, it, vi } from 'vitest'
import {
  createScene3DPass,
  type Scene3DPassInput,
  type Scene3DPassPlane,
} from '../scene/scene-3d-pass'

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
  const pass = createScene3DPass(gl as unknown as WebGLRenderingContext)
  const destinationFramebuffer = make() as WebGLFramebuffer
  const plane = (overrides: Partial<Scene3DPassPlane> = {}): Scene3DPassPlane => ({
    texture: make() as WebGLTexture,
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
    opacity: 1,
    ...overrides,
  })
  const input = (overrides: Partial<Scene3DPassInput> = {}): Scene3DPassInput => ({
    planes: [plane()],
    destinationFramebuffer,
    destinationWidth: 400,
    destinationHeight: 200,
    viewportWidth: 200,
    viewportHeight: 200,
    ...overrides,
  })
  const boundSourceTextures = () =>
    gl.bindTexture.mock.calls
      .filter((call) => call[0] === gl.TEXTURE_2D)
      .map((call) => call[1]) as { id: number }[]
  return { gl, pass, plane, input, destinationFramebuffer, boundSourceTextures }
}

describe('scene 3d pass', () => {
  it('draws planes in the supplied order into the same destination', () => {
    const { gl, pass, plane, input, destinationFramebuffer, boundSourceTextures } = fixture()
    const far = plane({
      polygons: [
        [
          { x: 10, y: 10 },
          { x: 50, y: 10 },
          { x: 50, y: 50 },
          { x: 10, y: 50 },
        ],
      ],
    })
    const near = plane({
      polygons: [
        [
          { x: 60, y: 60 },
          { x: 100, y: 60 },
          { x: 100, y: 100 },
          { x: 60, y: 100 },
        ],
      ],
    })
    const last = plane()
    expect(pass.render(input({ planes: [far, near, last] }))).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(3)
    expect(boundSourceTextures().map((texture) => texture.id)).toEqual([
      (far.texture as { id: number }).id,
      (near.texture as { id: number }).id,
      (last.texture as { id: number }).id,
    ])
    expect(gl.bindFramebuffer.mock.calls).toEqual([
      [gl.FRAMEBUFFER, destinationFramebuffer],
      [gl.FRAMEBUFFER, destinationFramebuffer],
      [gl.FRAMEBUFFER, destinationFramebuffer],
    ])
    expect(gl.viewport).toHaveBeenCalledWith(0, 0, 400, 200)
    // Reversed input is drawn in reversed order: the pass preserves the
    // caller's painter order and never sorts planes itself.
    gl.drawArrays.mockClear()
    gl.bindTexture.mockClear()
    expect(pass.render(input({ planes: [last, near, far] }))).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(3)
    expect(boundSourceTextures().map((texture) => texture.id)).toEqual([
      (last.texture as { id: number }).id,
      (near.texture as { id: number }).id,
      (far.texture as { id: number }).id,
    ])
  })

  it('skips backface-hidden planes without drawing them', () => {
    const { gl, pass, plane, input, boundSourceTextures } = fixture()
    const far = plane()
    const hidden = plane({ backfaceVisible: false })
    const near = plane({ opacity: 0.5 })
    expect(pass.render(input({ planes: [far, hidden, near] }))).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(2)
    // The hidden plane's texture is never bound for drawing, and the
    // inner pass is not allocated for it: only the two visible planes bind.
    expect(boundSourceTextures().map((texture) => texture.id)).toEqual([
      (far.texture as { id: number }).id,
      (near.texture as { id: number }).id,
    ])
  })

  it('returns true with no draw for empty and all-hidden plane lists', () => {
    const { gl, pass, plane, input } = fixture()
    expect(pass.render(input({ planes: [] }))).toBe(true)
    expect(
      pass.render(
        input({
          planes: [plane({ backfaceVisible: false }), plane({ backfaceVisible: false })],
        })
      )
    ).toBe(true)
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.bindTexture).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
  })

  it('propagates clips, local clips and mask to the inner pass', () => {
    const { gl, pass, plane, input } = fixture()
    const maskTexture = { id: 999 } as WebGLTexture
    const clipped = plane({
      clips: [{ rect: { x: 0, y: 0, width: 90, height: 90 }, radius: 4 }],
      localClips: [{ rect: { x: 1, y: 2, width: 30, height: 40 }, radius: 3, roundness: 3 }],
      mask: { texture: maskTexture, rect: { x: 5, y: 6, width: 70, height: 80 } },
    })
    expect(pass.render(input({ planes: [clipped] }))).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
    expect(gl.uniform1i).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_clipCount' }), 1)
    expect(gl.uniform1i).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'u_localClipCount' }),
      1
    )
    expect(gl.uniform1i).toHaveBeenCalledWith(expect.objectContaining({ name: 'u_hasMask' }), 1)
    expect(gl.bindTexture).toHaveBeenCalledWith(gl.TEXTURE_2D, maskTexture)
    const activeCalls = gl.activeTexture.mock.calls.map((call) => call[0])
    expect(activeCalls).toContain(gl.TEXTURE1)
    expect(activeCalls[activeCalls.length - 1]).toBe(gl.TEXTURE0)
  })

  it('validates every plane before drawing any plane', () => {
    const { gl, pass, plane, input } = fixture()
    const valid = plane()
    const invalidSecond = plane({ opacity: 2 })
    expect(pass.render(input({ planes: [valid, invalidSecond] }))).toBe(false)
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.bindTexture).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
  })

  it('rejects invalid input before allocating a program or drawing', () => {
    const { gl, pass, plane, input } = fixture()
    const base = plane()
    const invalid: Scene3DPassInput[] = [
      input({ planes: Array.from({ length: 65 }, () => plane()) }),
      input({ planes: null as unknown as Scene3DPassPlane[] }),
      input({ planes: [null as unknown as Scene3DPassPlane] }),
      input({ destinationWidth: 0 }),
      input({ destinationHeight: Number.NaN }),
      input({ viewportWidth: 0 }),
      input({ viewportHeight: Number.POSITIVE_INFINITY }),
      input({ maxPixels: 0 }),
      input({ maxPixels: Number.NaN }),
      input({ maxPixels: Number.POSITIVE_INFINITY }),
      input({ destinationWidth: 2000, destinationHeight: 2000 }),
      input({ maxTextureSize: 0 }),
      input({ maxTextureSize: 32.5 }),
      input({ planes: [{ ...base, texture: null as unknown as WebGLTexture }] }),
      input({ planes: [{ ...base, textureWidth: 0 }] }),
      input({ planes: [{ ...base, textureHeight: Number.NaN }] }),
      input({ planes: [{ ...base, textureWidth: 5000 }] }),
      input({ planes: [{ ...base, textureWidth: 64 }], maxTextureSize: 32 }),
      input({ planes: [{ ...base, sourceRect: { x: 0, y: 0, width: 0, height: 64 } }] }),
      input({ planes: [{ ...base, sourceRect: { x: Number.NaN, y: 0, width: 64, height: 64 } }] }),
      input({ planes: [{ ...base, inverseHomography: [1, 0, 0, 0, 1, 0, 0, 0] }] }),
      input({ planes: [{ ...base, inverseHomography: [1, 0, 0, 0, Number.NaN, 0, 0, 0, 1] }] }),
      input({ planes: [{ ...base, inverseHomography: [1, 0, 0, 1, 0, 0, 0, 0, 1] }] }),
      input({ planes: [{ ...base, polygons: [] }] }),
      input({
        planes: [
          {
            ...base,
            polygons: [
              [
                { x: 0, y: 0 },
                { x: 10, y: 0 },
              ],
            ],
          },
        ],
      }),
      input({
        planes: [
          {
            ...base,
            polygons: [
              [
                { x: 0, y: 0 },
                { x: 100, y: 0 },
                { x: 50, y: 30 },
                { x: 0, y: 100 },
              ],
            ],
          },
        ],
      }),
      input({
        planes: [
          {
            ...base,
            polygons: [
              [
                { x: 0, y: 0 },
                { x: Number.NaN, y: 0 },
                { x: 10, y: 10 },
              ],
            ],
          },
        ],
      }),
      input({ planes: [{ ...base, opacity: -0.1 }] }),
      input({ planes: [{ ...base, opacity: 1.5 }] }),
      input({
        planes: [
          {
            ...base,
            clips: Array.from({ length: 5 }, () => ({
              rect: { x: 0, y: 0, width: 10, height: 10 },
              radius: 0,
            })),
          },
        ],
      }),
      input({
        planes: [{ ...base, clips: [{ rect: { x: 0, y: 0, width: 10, height: 10 }, radius: -1 }] }],
      }),
      input({
        planes: [
          {
            ...base,
            localClips: [{ rect: { x: 0, y: 0, width: 10, height: 10 }, radius: 0, roundness: 0 }],
          },
        ],
      }),
      input({
        planes: [
          {
            ...base,
            mask: {
              texture: base.texture,
              rect: { x: 0, y: 0, width: 0, height: 10 },
            },
          },
        ],
      }),
      input({
        planes: [
          {
            ...base,
            mask: {
              texture: null as unknown as WebGLTexture,
              rect: { x: 0, y: 0, width: 10, height: 10 },
            },
          },
        ],
      }),
      input({
        planes: [{ ...base, backfaceVisible: 'yes' as unknown as boolean }],
      }),
    ]
    for (const candidate of invalid) expect(pass.render(candidate)).toBe(false)
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.bindTexture).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
  })

  it('rejects a shared pixel-budget overflow before drawing', () => {
    const { gl, pass, plane, input } = fixture()
    // Destination 100x100 = 10,000 <= maxPixels 12,000, so the destination
    // check alone passes. One plane costs 64*64 texture pixels plus a
    // 100x80 destination AABB = 12,096, so two planes (24,192) overflow
    // the shared budget and must draw nothing.
    const small = {
      destinationWidth: 100,
      destinationHeight: 100,
      viewportWidth: 100,
      viewportHeight: 100,
      maxPixels: 12_000,
    }
    const first = plane({
      polygons: [
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 80 },
          { x: 0, y: 80 },
        ],
      ],
    })
    const second = plane({
      polygons: [
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 80 },
          { x: 0, y: 80 },
        ],
      ],
    })
    expect(pass.render(input({ ...small, planes: [first, second] }))).toBe(false)
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    // One such plane still fits the same budget (12,096 > 12,000 would not,
    // so use a slightly larger budget to prove the boundary is the sum).
    expect(pass.render(input({ ...small, maxPixels: 13_000, planes: [first] }))).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
  })

  it('rejects when the destination alone exceeds maxPixels', () => {
    const { gl, pass, plane, input } = fixture()
    expect(
      pass.render(
        input({
          planes: [plane()],
          destinationWidth: 200,
          destinationHeight: 200,
          viewportWidth: 200,
          viewportHeight: 200,
          maxPixels: 10_000,
        })
      )
    ).toBe(false)
    expect(gl.drawArrays).not.toHaveBeenCalled()
  })

  it('counts destination-scaled AABB pixels in the shared budget', () => {
    const { gl, pass, plane, input } = fixture()
    // Viewport 100x100, destination 200x100 (scaleX 2, scaleY 1): a
    // 50x50 viewport AABB costs 100x50 = 5,000 destination pixels plus
    // 64x64 = 4,096 texture pixels = 9,096 for one plane. Two planes
    // cost 18,192 > maxPixels 15,000, while the destination (20,000)
    // would also exceed it, so keep maxPixels above the destination
    // and check the sum with a budget between one and two planes where
    // the destination check passes: destination 20,000, budget 25,000,
    // one plane 9,096 fits, three planes 27,288 do not.
    const scaled = {
      destinationWidth: 200,
      destinationHeight: 100,
      viewportWidth: 100,
      viewportHeight: 100,
      maxPixels: 25_000,
    }
    const rect = [
      [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 50, y: 50 },
        { x: 0, y: 50 },
      ],
    ] as const
    expect(pass.render(input({ ...scaled, planes: [plane({ polygons: rect })] }))).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
    gl.drawArrays.mockClear()
    expect(
      pass.render(
        input({
          ...scaled,
          planes: [plane({ polygons: rect }), plane({ polygons: rect }), plane({ polygons: rect })],
        })
      )
    ).toBe(false)
    expect(gl.drawArrays).not.toHaveBeenCalled()
  })

  it('treats a zero-opacity plane as a validated inner-pass no-op', () => {
    const { gl, pass, plane, input } = fixture()
    const clearPlane = plane({ opacity: 0 })
    const visible = plane({ opacity: 0.5 })
    expect(pass.render(input({ planes: [clearPlane, visible] }))).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
  })

  it('fails closed on context loss without a sticky failure', () => {
    const { gl, pass, plane, input } = fixture()
    gl.isContextLost.mockReturnValue(true)
    expect(pass.render(input({ planes: [plane()] }))).toBe(false)
    expect(gl.drawArrays).not.toHaveBeenCalled()
    gl.isContextLost.mockReturnValue(false)
    expect(pass.render(input({ planes: [plane()] }))).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
  })

  it('stops at the first inner-pass failure and draws no later planes', () => {
    const { gl, pass, plane, input, boundSourceTextures } = fixture()
    const first = plane()
    const second = plane()
    const third = plane()
    gl.getError.mockReturnValue(1)
    expect(pass.render(input({ planes: [first, second, third] }))).toBe(false)
    // The first plane drew, the inner pass reported a GL error after its
    // draw, and the sequence stopped before the second and third planes.
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
    expect(boundSourceTextures().map((texture) => texture.id)).toEqual([
      (first.texture as { id: number }).id,
    ])
    expect(pass.render(input({ planes: [first] }))).toBe(false)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
  })

  it('disposes the inner pass idempotently and rejects later renders', () => {
    const { gl, pass, plane, input } = fixture()
    expect(pass.render(input({ planes: [plane()] }))).toBe(true)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
    pass.dispose()
    pass.dispose()
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    expect(gl.deleteBuffer).toHaveBeenCalledTimes(1)
    expect(pass.render(input({ planes: [plane()] }))).toBe(false)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
  })
})
