import { describe, expect, it, vi } from 'vitest'
import { createStudioPass } from '../scene/studio-pass'
import { effectiveStudioBlurRadius } from '../scene/studio-kernel'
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
  const run = (lensProfile?: 'studio' | 'ios', lensMaterial?: 'regular' | 'clear') => {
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
      ...(lensMaterial ? { lensMaterial } : {}),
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

const tight = (value: string) => value.replace(/\s+/g, '')

describe('Studio iOS lens profile', () => {
  it('uses the analytic iOS surface, clamped bezel lens, and directional rim in both backends', () => {
    expect(studioFragmentSource).toContain('uniform vec4 u_flags;')
    const glsl = tight(studioFragmentSource)
    const wgsl = tight(webGpuStudioShader)
    expect(glsl).toContain(tight('vec3 iosSurface(vec2 point)'))
    expect(glsl).toContain(
      tight('vec3 iosRefract(vec2 center, vec2 offset, float blurMix, float gate, float chromaScale)')
    )
    expect(glsl).toContain(tight('edgeFactor = isIos ? rimT * rimT :'))
    expect(glsl).toContain(
      tight('vec2 lightDir = vec2(cos(PI + u_glareDirection.y), sin(PI + u_glareDirection.y));')
    )
    expect(glsl).toContain(
      tight('vec2 offset = -nn * peak * edgeFactor * vec2(1.0 / u_viewport.x, 1.0 / u_viewport.y);')
    )
    expect(glsl).toContain(tight('if (blurMix > 0.999) return soft;'))
    expect(glsl).toContain(tight('if (u_refraction.w > 0.001)'))
    expect(glsl).toContain(tight('vec2 chroma = (center - lensCenter) * (u_refraction.w * 0.0014 * chromaScale);'))
    expect(glsl).toContain(tight('if (u_flags.w > 0.5) { float away'))
    expect(glsl).toContain(tight('if (u_flags.w > 1.5)'))
    expect(wgsl).toContain(tight('fn iosSurface(point: vec2f) -> vec3f'))
    expect(wgsl).toContain(
      tight('fn iosRefract(centerPoint: vec2f, offset: vec2f, blurMix: f32, gate: f32, chromaScale: f32) -> vec3f')
    )
    expect(wgsl).toContain(tight('rimT * rimT,'))
    expect(wgsl).toContain(
      tight(
        'let lightDir = vec2f(cos(PI + params.glareDirection.y), sin(PI + params.glareDirection.y));'
      )
    )
    expect(wgsl).toContain(tight('let offset = -nn * peak * edgeFactor *'))
    expect(wgsl).toContain(tight('vec2f(1.0 / params.viewport.x, -1.0 / params.viewport.y);'))
    expect(wgsl).toContain(tight('if (blurMix > 0.999) { return soft; }'))
    expect(wgsl).toContain(tight('if (params.refraction.w > 0.001)'))
    expect(wgsl).toContain(tight('let chroma = (centerPoint - lensCenter) * (params.refraction.w * 0.0014 * chromaScale);'))
    expect(wgsl).toContain(tight('if (params.flags.w > 1.5)'))
  })

  it('keeps the iOS profile opt-in and the studio branch its default', () => {
    const { pass, run } = fixture()
    expect(run('ios')).toEqual([1, 0, 0, 1])
    expect(run('ios', 'clear')).toEqual([1, 0, 0, 2])
    expect(run('ios', 'regular')).toEqual([1, 0, 0, 1])
    expect(run('studio')).toEqual([1, 0, 0, 0])
    expect(run()).toEqual([1, 0, 0, 0])
    pass.dispose()
  })

  it('adds a size-scaled Regular baseline blur only to the iOS profile', () => {
    const studio = { ...GLASS_STUDIO_DEFAULTS, blurRadius: 1 }
    expect(effectiveStudioBlurRadius(1, undefined, undefined, 320, 120)).toBe(1)
    expect(effectiveStudioBlurRadius(1, 'studio', 'regular', 320, 120)).toBe(1)
    expect(effectiveStudioBlurRadius(1, 'ios', 'clear', 320, 120)).toBe(1)
    expect(effectiveStudioBlurRadius(1, 'ios', 'regular', 44, 28)).toBe(3)
    expect(effectiveStudioBlurRadius(studio.blurRadius, 'ios', 'regular', 200, 200)).toBe(10)
    expect(effectiveStudioBlurRadius(20, 'ios', 'regular', 200, 200)).toBe(20)
  })
})
