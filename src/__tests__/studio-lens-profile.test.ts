import { describe, expect, it, vi } from 'vitest'
import { createStudioPass } from '../scene/studio-pass'
import { studioFragmentSource } from '../scene/studio-shader'
import { webGpuStudioShader } from '../scene/webgpu-studio-shader'
import { GLASS_STUDIO_DEFAULTS } from '../studio-props'
import type { SceneFrame, SceneItem, SceneRect } from '../scene/types'

function fixture() {
  let nextId = 0
  const make = () => ({ id: ++nextId })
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
    NONE: 0,
    TRIANGLE_STRIP: 29,
    NO_ERROR: 0,
    MAX_FRAGMENT_UNIFORM_VECTORS: 30,
    MAX_TEXTURE_SIZE: 31,
    ONE: 32,
    ONE_MINUS_SRC_ALPHA: 33,
    FUNC_ADD: 34,
    FUNC_REVERSE_SUBTRACT: 35,
    ZERO: 36,
    createProgram: vi.fn(make),
    createShader: vi.fn(make),
    createBuffer: vi.fn(make),
    createTexture: vi.fn(make),
    createFramebuffer: vi.fn(make),
    shaderSource: vi.fn(),
    getShaderParameter: vi.fn(() => true),
    attachShader: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getShaderInfoLog: vi.fn(() => ''),
    getProgramInfoLog: vi.fn(() => ''),
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn((_program: unknown, name: string) => ({ name })),
    getParameter: vi.fn((name: number) => (name === 30 ? 1024 : name === 31 ? 4096 : 0)),
    getExtension: vi.fn(() => null),
    getError: vi.fn(() => 0),
    isContextLost: vi.fn(() => false),
    checkFramebufferStatus: vi.fn(() => 21),
    compileShader: vi.fn(),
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
    enable: vi.fn(),
    scissor: vi.fn(),
    copyTexSubImage2D: vi.fn(),
    pixelStorei: vi.fn(),
    uniform1f: vi.fn(),
    uniform1i: vi.fn(),
    uniform2f: vi.fn(),
    uniform2fv: vi.fn(),
    uniform3f: vi.fn(),
    uniform4f: vi.fn(),
    uniform4fv: vi.fn(),
    drawArrays: vi.fn(),
    blendEquation: vi.fn(),
    blendEquationSeparate: vi.fn(),
    blendFunc: vi.fn(),
    blendFuncSeparate: vi.fn(),
  }
  const pass = createStudioPass(gl as unknown as WebGLRenderingContext, make() as WebGLTexture)
  const rect: SceneRect = { x: 10, y: 20, width: 154, height: 79 }
  const frame: SceneFrame = { width: 390, height: 844, pixelRatio: 1, scrollX: 0, scrollY: 0 }
  const studio = { ...GLASS_STUDIO_DEFAULTS, shadowFactor: 0 }
  const run = (lensProfile?: 'studio' | 'ios') => {
    const item = {
      kind: 'glass',
      rect,
      space: 'viewport',
      opacity: 1,
      radius: 39.5,
      displacement: [0, 0, 0],
      blur: 0,
      saturation: 1,
      tint: [0, 0, 0, 0],
      ...(lensProfile ? { lensProfile } : {}),
      studio,
    } satisfies Extract<SceneItem, { kind: 'glass' }> & { studio: typeof studio }
    expect(pass.render(item, rect, frame, make() as WebGLFramebuffer, 390, 844)).toBe(true)
    const calls = gl.uniform4f.mock.calls.filter(
      (args) => (args[0] as unknown as { name?: string } | undefined)?.name === 'u_flags'
    )
    expect(calls.length).toBeGreaterThan(0)
    return calls[calls.length - 1]!.slice(1)
  }
  return { gl, pass, run }
}

describe('Studio iOS lens profile', () => {
  it('draws the iOS rim inside both shader backends and keeps the studio branch opt-out', () => {
    expect(studioFragmentSource).toContain('uniform vec4 u_flags;')
    expect(studioFragmentSource).toContain('if (u_flags.w > 0.5 && depth < 64.0)')
    expect(studioFragmentSource).toContain('if (u_flags.w < 0.5)')
    expect(studioFragmentSource).toContain('sampleBlurred(uv + bodyUv * (1.0 + spread)).r')
    expect(studioFragmentSource).toContain('0.8 * smoothstep(0.3, 0.96, rimT)')
    expect(webGpuStudioShader).toContain('if (params.flags.w > 0.5 && depth < 64.0)')
    expect(webGpuStudioShader).toContain('if (params.flags.w < 0.5)')
    expect(webGpuStudioShader).toContain('sampleBlurred(uv + bodyUv * (1.0 + spread)).r')
    expect(webGpuStudioShader).toContain('0.8 * smoothstep(0.3, 0.96, rimT)')
  })

  it('sets the profile flag only for the ios pane', () => {
    const { pass, run } = fixture()
    expect(run('ios')).toEqual([1, 0, 0, 1])
    expect(run('studio')).toEqual([1, 0, 0, 0])
    expect(run()).toEqual([1, 0, 0, 0])
    pass.dispose()
  })
})
