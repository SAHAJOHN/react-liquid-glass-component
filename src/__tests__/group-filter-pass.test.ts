import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGroupFilterPass, type GroupFilterPassInput } from '../scene/group-filter-pass'
import type { BackdropOperation } from '../scene/backdrop-filter'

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
    TEXTURE_2D: 10,
    TEXTURE_WRAP_S: 11,
    TEXTURE_WRAP_T: 12,
    CLAMP_TO_EDGE: 13,
    TEXTURE_MIN_FILTER: 14,
    TEXTURE_MAG_FILTER: 15,
    LINEAR: 16,
    RGBA: 18,
    UNSIGNED_BYTE: 19,
    FRAMEBUFFER: 20,
    COLOR_ATTACHMENT0: 21,
    FRAMEBUFFER_COMPLETE: 22,
    FLOAT: 23,
    BLEND: 24,
    SCISSOR_TEST: 25,
    MAX_TEXTURE_SIZE: 29,
    TRIANGLE_STRIP: 30,
    NO_ERROR: 0,
    createProgram: vi.fn(resource),
    createShader: vi.fn(resource),
    createBuffer: vi.fn(resource),
    createTexture: vi.fn(resource),
    createFramebuffer: vi.fn(resource),
    getShaderParameter: vi.fn(() => true),
    getProgramParameter: vi.fn(() => true),
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn((_program: unknown, name: string) => ({ name })),
    getParameter: vi.fn((name: number) => (name === 29 ? 4096 : 0)),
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
    uniform1i: vi.fn(),
    uniform4fv: vi.fn(),
    drawArrays: vi.fn(),
  }
  const context = gl as unknown as WebGLRenderingContext
  const pass = createGroupFilterPass(context)
  const input: GroupFilterPassInput = {
    texture: resource() as WebGLTexture,
    width: 40,
    height: 20,
    filterOps: [{ kind: 'sepia', amount: 0.5 }],
  }
  return { gl, pass, input }
}

const uniformByName = (gl: ReturnType<typeof fixture>['gl'], name: string) =>
  gl.uniform1i.mock.calls.find((call) => (call[0] as { name?: string })?.name === name)
const packedByName = (gl: ReturnType<typeof fixture>['gl'], name: string) => {
  const call = gl.uniform4fv.mock.calls.find(
    (entry) => (entry[0] as { name?: string })?.name === name
  )
  return call ? Array.from(call[1] as Float32Array) : undefined
}

afterEach(() => vi.restoreAllMocks())

describe('group filter pass', () => {
  it('creates nothing until the first valid render, then draws once fullscreen', () => {
    const { gl, pass, input } = fixture()
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.createTexture).not.toHaveBeenCalled()
    const output = pass.render(input)
    expect(output).not.toBeNull()
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
    expect(gl.drawArrays).toHaveBeenCalledWith(gl.TRIANGLE_STRIP, 0, 4)
    expect(gl.viewport).toHaveBeenCalledWith(0, 0, 40, 20)
    expect(gl.bindTexture).toHaveBeenCalledWith(gl.TEXTURE_2D, input.texture)
    expect(gl.activeTexture.mock.calls[gl.activeTexture.mock.calls.length - 1]).toEqual([
      gl.TEXTURE0,
    ])
    expect(uniformByName(gl, 'u_source')?.[1]).toBe(0)
    expect(gl.texImage2D).toHaveBeenCalledWith(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      40,
      20,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    )
    expect(gl.texParameteri).toHaveBeenCalledWith(
      gl.TEXTURE_2D,
      gl.TEXTURE_WRAP_S,
      gl.CLAMP_TO_EDGE
    )
    expect(gl.texParameteri).toHaveBeenCalledWith(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    pass.dispose()
  })

  it('unpremultiplies, applies ops in order with clamping, then remultiplies', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render(input)).not.toBeNull()
    const sources = gl.shaderSource.mock.calls.map((call) => String(call[1]))
    const vertex = sources[0] ?? ''
    const fragment = sources[1] ?? ''
    expect(vertex).toContain('a_position')
    expect(vertex).toContain('v_uv=a_position')
    expect(fragment).toContain('applyBackdropOp')
    const unpremultiply = fragment.indexOf('source.rgb/alpha')
    const apply = fragment.indexOf('clamp(applyBackdropOp(')
    const remultiply = fragment.indexOf('vec4(rgb*alpha,alpha)')
    expect(unpremultiply).toBeGreaterThanOrEqual(0)
    expect(apply).toBeGreaterThan(unpremultiply)
    expect(remultiply).toBeGreaterThan(apply)
    expect(fragment).toContain('alpha>0.0?source.rgb/alpha:vec3(0.0)')
    expect(fragment).toContain('if(i>=u_opCount)break')
    expect(fragment).toContain('kind<0.5')
    expect(fragment).toContain('kind<5.5')
    expect(fragment).toContain('0.393')
    pass.dispose()
  })

  it('packs every op kind in written order using the backdrop kind codes', () => {
    const { gl, pass, input } = fixture()
    const filterOps: BackdropOperation[] = [
      { kind: 'saturate', amount: 2 },
      { kind: 'brightness', amount: 0.5 },
      { kind: 'contrast', amount: 1.5 },
      { kind: 'grayscale', amount: 0.25 },
      { kind: 'sepia', amount: 0.75 },
      { kind: 'invert', amount: 1 },
      { kind: 'hue-rotate', amount: 270 },
      { kind: 'saturate', amount: 0 },
    ]
    expect(pass.render({ ...input, filterOps })).not.toBeNull()
    expect(packedByName(gl, 'u_opKinds[0]')).toEqual([0, 1, 2, 3, 4, 5, 6, 0])
    expect(packedByName(gl, 'u_opAmounts[0]')).toEqual([2, 0.5, 1.5, 0.25, 0.75, 1, 270, 0])
    expect(uniformByName(gl, 'u_opCount')?.[1]).toBe(8)
    pass.dispose()
  })

  it.each([
    ['empty ops', { filterOps: [] }],
    [
      'too many ops',
      { filterOps: Array.from({ length: 9 }, () => ({ kind: 'saturate', amount: 1 })) },
    ],
    ['unknown kind', { filterOps: [{ kind: 'blur', amount: 1 }] }],
    ['grayscale over limit', { filterOps: [{ kind: 'grayscale', amount: 1.1 }] }],
    ['hue-rotate at limit', { filterOps: [{ kind: 'hue-rotate', amount: 360 }] }],
    ['negative amount', { filterOps: [{ kind: 'contrast', amount: -1 }] }],
    ['nonfinite amount', { filterOps: [{ kind: 'sepia', amount: Number.NaN }] }],
    ['zero width', { width: 0 }],
    ['negative height', { height: -3 }],
    ['fractional width', { width: 40.5 }],
    ['nonfinite height', { height: Number.POSITIVE_INFINITY }],
    ['width over texture limit', { width: 4097 }],
    ['missing texture', { texture: undefined }],
  ])('rejects %s before allocating or drawing', (_label, change) => {
    const { gl, pass, input } = fixture()
    const invalid = { ...input, ...change } as GroupFilterPassInput
    expect(pass.render(invalid)).toBeNull()
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.createShader).not.toHaveBeenCalled()
    expect(gl.createTexture).not.toHaveBeenCalled()
    expect(gl.createBuffer).not.toHaveBeenCalled()
    expect(gl.createFramebuffer).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    expect(gl.bindFramebuffer).not.toHaveBeenCalled()
    pass.dispose()
  })

  it('does not poison a later valid render after invalid input', () => {
    const { pass, input } = fixture()
    expect(pass.render({ ...input, width: 0 })).toBeNull()
    expect(pass.render(input)).not.toBeNull()
    pass.dispose()
  })

  it('reuses the same-sized output and resizes only on size change', () => {
    const { gl, pass, input } = fixture()
    const first = pass.render(input)
    const second = pass.render({ ...input, filterOps: [{ kind: 'invert', amount: 1 }] })
    expect(first).not.toBeNull()
    expect(second).toBe(first)
    expect(
      gl.texImage2D.mock.calls.filter((args) => args[3] === 40 && args[4] === 20)
    ).toHaveLength(1)
    expect(pass.render({ ...input, width: 41 })).toBe(first)
    expect(
      gl.texImage2D.mock.calls.filter((args) => args[3] === 41 && args[4] === 20)
    ).toHaveLength(1)
    expect(gl.viewport).toHaveBeenLastCalledWith(0, 0, 41, 20)
    expect(gl.drawArrays).toHaveBeenCalledTimes(3)
    pass.dispose()
  })

  it('rejects its own output as feedback without failing the pass', () => {
    const { gl, pass, input } = fixture()
    const output = pass.render(input)
    expect(output).not.toBeNull()
    expect(pass.render({ ...input, texture: output as WebGLTexture })).toBeNull()
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
    expect(pass.render(input)).toBe(output)
    pass.dispose()
  })

  it('returns null without allocating when the context is lost', () => {
    const { gl, pass, input } = fixture()
    gl.isContextLost.mockReturnValue(true)
    expect(pass.render(input)).toBeNull()
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.createTexture).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    gl.isContextLost.mockReturnValue(false)
    expect(pass.render(input)).toBeNull()
    pass.dispose()
  })

  it('fails closed on context loss after a successful render', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render(input)).not.toBeNull()
    gl.isContextLost.mockReturnValue(true)
    expect(pass.render(input)).toBeNull()
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1)
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    pass.dispose()
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1)
  })

  it('caches shader compile failure and returns null thereafter', () => {
    const { gl, pass, input } = fixture()
    gl.getShaderParameter.mockReturnValue(false)
    expect(pass.render(input)).toBeNull()
    expect(gl.createProgram).toHaveBeenCalledTimes(1)
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    expect(gl.deleteShader).toHaveBeenCalledTimes(1)
    expect(gl.drawArrays).not.toHaveBeenCalled()
    expect(pass.render(input)).toBeNull()
    expect(gl.createProgram).toHaveBeenCalledTimes(1)
    pass.dispose()
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
  })

  it('returns null when program linking fails', () => {
    const { gl, pass, input } = fixture()
    gl.getProgramParameter.mockReturnValue(false)
    expect(pass.render(input)).toBeNull()
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    expect(gl.drawArrays).not.toHaveBeenCalled()
    pass.dispose()
  })

  it('returns null and cleans up when the framebuffer is incomplete', () => {
    const { gl, pass, input } = fixture()
    gl.checkFramebufferStatus.mockReturnValue(0)
    expect(pass.render(input)).toBeNull()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1)
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(1)
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    expect(gl.deleteBuffer).toHaveBeenCalledTimes(1)
    expect(pass.render(input)).toBeNull()
    pass.dispose()
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1)
  })

  it('returns null on a GL error during target setup', () => {
    const { gl, pass, input } = fixture()
    gl.getError.mockReturnValueOnce(1281)
    expect(pass.render(input)).toBeNull()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1)
    pass.dispose()
  })

  it('disposes owned resources exactly once and rejects renders after dispose', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render(input)).not.toBeNull()
    pass.dispose()
    pass.dispose()
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    expect(gl.deleteShader).toHaveBeenCalledTimes(2)
    expect(gl.deleteBuffer).toHaveBeenCalledTimes(1)
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1)
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(1)
    expect(pass.render(input)).toBeNull()
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
  })

  it('dispose before any render is a safe no-op', () => {
    const { gl, pass } = fixture()
    pass.dispose()
    pass.dispose()
    expect(gl.deleteProgram).not.toHaveBeenCalled()
    expect(gl.deleteTexture).not.toHaveBeenCalled()
    expect(gl.deleteBuffer).not.toHaveBeenCalled()
    expect(gl.deleteFramebuffer).not.toHaveBeenCalled()
  })
})
