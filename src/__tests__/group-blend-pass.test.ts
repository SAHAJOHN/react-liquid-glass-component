import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  blendModeCode,
  createGroupBlendPass,
  type GroupBlendPassInput,
} from '../scene/group-blend-pass'

const MAX_TEXTURE_SIZE = 31
const MAX_FRAGMENT_UNIFORM_VECTORS = 32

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
    RGBA: 18,
    UNSIGNED_BYTE: 19,
    FRAMEBUFFER: 20,
    FLOAT: 23,
    BLEND: 24,
    SCISSOR_TEST: 25,
    TRIANGLE_STRIP: 30,
    NO_ERROR: 0,
    MAX_TEXTURE_SIZE,
    MAX_FRAGMENT_UNIFORM_VECTORS,
    createProgram: vi.fn(make),
    createShader: vi.fn(make),
    createBuffer: vi.fn(make),
    createTexture: vi.fn(make),
    getShaderParameter: vi.fn(() => true),
    getShaderInfoLog: vi.fn(() => 'shader failed'),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(() => 'link failed'),
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn((_program: unknown, name: string) => ({ name })),
    getParameter: vi.fn((pname: number): number =>
      pname === MAX_FRAGMENT_UNIFORM_VECTORS ? 224 : pname === MAX_TEXTURE_SIZE ? 8192 : 0
    ),
    getError: vi.fn(() => 0),
    isContextLost: vi.fn(() => false),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    deleteShader: vi.fn(),
    deleteProgram: vi.fn(),
    deleteBuffer: vi.fn(),
    deleteTexture: vi.fn(),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    activeTexture: vi.fn(),
    bindTexture: vi.fn(),
    texParameteri: vi.fn(),
    texImage2D: vi.fn(),
    bindFramebuffer: vi.fn(),
    useProgram: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    viewport: vi.fn(),
    disable: vi.fn(),
    copyTexSubImage2D: vi.fn(),
    uniform2f: vi.fn(),
    uniform4f: vi.fn(),
    uniform1i: vi.fn(),
    uniform1f: vi.fn(),
    uniform4fv: vi.fn(),
    uniform2fv: vi.fn(),
    drawArrays: vi.fn(),
  }
  const context = gl as unknown as WebGLRenderingContext
  const pass = createGroupBlendPass(context)
  const groupTexture = make() as WebGLTexture
  const destinationFramebuffer = make() as WebGLFramebuffer
  const input: GroupBlendPassInput = {
    groupTexture,
    groupWidth: 80,
    groupHeight: 60,
    destinationFramebuffer,
    destinationWidth: 200,
    destinationHeight: 240,
    rect: { x: 10, y: 8, width: 40, height: 20 },
    viewportWidth: 100,
    viewportHeight: 80,
    mode: 'difference',
    opacity: 0.75,
  }
  return { gl, pass, input, groupTexture, destinationFramebuffer }
}

type MockGl = ReturnType<typeof fixture>['gl']

function locationNamed(gl: MockGl, name: string) {
  const index = gl.getUniformLocation.mock.calls.findIndex((call) => call[1] === name)
  return gl.getUniformLocation.mock.results[index]?.value as { name: string }
}

function uniformInt(gl: MockGl, name: string) {
  const location = locationNamed(gl, name)
  return gl.uniform1i.mock.calls.filter((call) => call[0] === location).map((call) => call[1])
}

function textureBindings(gl: MockGl): Array<[number, unknown]> {
  const events = [
    ...gl.activeTexture.mock.calls.map(([unit], index) => ({
      order: gl.activeTexture.mock.invocationCallOrder[index]!,
      kind: 'active' as const,
      unit,
    })),
    ...gl.bindTexture.mock.calls.map(([target, texture], index) => ({
      order: gl.bindTexture.mock.invocationCallOrder[index]!,
      kind: 'bind' as const,
      target,
      texture,
    })),
  ].sort((a, b) => a.order - b.order)
  const bindings: Array<[number, unknown]> = []
  let unit = -1
  for (const event of events) {
    if (event.kind === 'active') unit = event.unit
    else bindings.push([unit, event.texture])
  }
  return bindings
}

afterEach(() => vi.restoreAllMocks())

describe('blend mode codes', () => {
  it('maps all sixteen CSS modes', () => {
    const expected: Array<[string, number]> = [
      ['normal', 0],
      ['multiply', 1],
      ['screen', 2],
      ['overlay', 3],
      ['darken', 4],
      ['lighten', 5],
      ['color-dodge', 6],
      ['color-burn', 7],
      ['hard-light', 8],
      ['soft-light', 9],
      ['difference', 10],
      ['exclusion', 11],
      ['hue', 12],
      ['saturation', 13],
      ['color', 14],
      ['luminosity', 15],
    ]
    for (const [mode, code] of expected) expect(blendModeCode(mode), mode).toBe(code)
    expect(blendModeCode(' Difference ')).toBe(10)
    expect(blendModeCode('MULTIPLY')).toBe(1)
  })

  it('rejects unknown and inherited property names', () => {
    for (const mode of ['', ' ', 'source-over', 'foo', 'toString', 'constructor', 'hasOwnProperty'])
      expect(blendModeCode(mode), mode).toBeNull()
    expect(blendModeCode(undefined as unknown as string)).toBeNull()
    expect(blendModeCode(null as unknown as string)).toBeNull()
    expect(blendModeCode(1 as unknown as string)).toBeNull()
  })
})

describe('group blend pass', () => {
  it('initializes lazily and copies the destination region before drawing', () => {
    const { gl, pass, input, groupTexture, destinationFramebuffer } = fixture()
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.createBuffer).not.toHaveBeenCalled()
    expect(gl.createTexture).not.toHaveBeenCalled()
    expect(pass.render(input)).toBe(true)
    const snapshot = gl.createTexture.mock.results[0]?.value
    expect(gl.texImage2D).toHaveBeenCalledWith(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      80,
      60,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    )
    const bindIndex = gl.bindFramebuffer.mock.calls.findIndex(
      (call) => call[1] === destinationFramebuffer
    )
    expect(bindIndex).toBeGreaterThanOrEqual(0)
    expect(gl.bindFramebuffer.mock.invocationCallOrder[bindIndex]).toBeLessThan(
      gl.copyTexSubImage2D.mock.invocationCallOrder[0]!
    )
    // scaleX 2, scaleY 3. copyX 20, top 24, copyY 240 - 24 - 60.
    expect(gl.copyTexSubImage2D).toHaveBeenCalledWith(gl.TEXTURE_2D, 0, 0, 0, 20, 156, 80, 60)
    expect(gl.viewport).toHaveBeenCalledWith(0, 0, 200, 240)
    expect(gl.disable).toHaveBeenCalledWith(gl.BLEND)
    expect(gl.disable).toHaveBeenCalledWith(gl.SCISSOR_TEST)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
    expect(gl.drawArrays).toHaveBeenCalledWith(gl.TRIANGLE_STRIP, 0, 4)
    const bindings = textureBindings(gl)
    expect(bindings).toContainEqual([gl.TEXTURE0, groupTexture])
    expect(bindings).toContainEqual([gl.TEXTURE1, snapshot])
    expect(bindings.filter(([unit]) => unit === gl.TEXTURE2)).toEqual([[gl.TEXTURE2, snapshot]])
    expect(uniformInt(gl, 'u_group')).toEqual([0])
    expect(uniformInt(gl, 'u_destination')).toEqual([1])
    expect(uniformInt(gl, 'u_mask')).toEqual([2])
    expect(uniformInt(gl, 'u_mode')).toEqual([10])
    expect(uniformInt(gl, 'u_hasMask')).toEqual([0])
    expect(uniformInt(gl, 'u_clipCount')).toEqual([0])
    const rectLocation = locationNamed(gl, 'u_rect')
    expect(
      gl.uniform4f.mock.calls.some(
        (call) =>
          call[0] === rectLocation &&
          call[1] === 10 &&
          call[2] === 8 &&
          call[3] === 40 &&
          call[4] === 20
      )
    ).toBe(true)
    const viewportLocation = locationNamed(gl, 'u_viewport')
    expect(
      gl.uniform2f.mock.calls.some(
        (call) => call[0] === viewportLocation && call[1] === 100 && call[2] === 80
      )
    ).toBe(true)
    const ratioLocation = locationNamed(gl, 'u_ratio')
    expect(gl.uniform1f.mock.calls.some((call) => call[0] === ratioLocation && call[1] === 2)).toBe(
      true
    )
    const opacityLocation = locationNamed(gl, 'u_opacity')
    expect(
      gl.uniform1f.mock.calls.some((call) => call[0] === opacityLocation && call[1] === 0.75)
    ).toBe(true)
    pass.dispose()
  })

  it('uses round and ceil for fractional copy geometry', () => {
    const { gl, pass, input } = fixture()
    expect(
      pass.render({
        ...input,
        destinationWidth: 100,
        destinationHeight: 100,
        viewportWidth: 90,
        viewportHeight: 70,
        rect: { x: 10, y: 7, width: 20, height: 14 },
      })
    ).toBe(true)
    expect(gl.copyTexSubImage2D).toHaveBeenCalledWith(gl.TEXTURE_2D, 0, 0, 0, 11, 70, 23, 20)
    expect(gl.texImage2D).toHaveBeenCalledWith(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      23,
      20,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    )
    pass.dispose()
  })

  it('renders every mode with its shader code', () => {
    const { gl, pass, input } = fixture()
    const modes = [
      'normal',
      'multiply',
      'screen',
      'overlay',
      'darken',
      'lighten',
      'color-dodge',
      'color-burn',
      'hard-light',
      'soft-light',
      'difference',
      'exclusion',
      'hue',
      'saturation',
      'color',
      'luminosity',
    ] as const
    modes.forEach((mode, code) => {
      gl.uniform1i.mockClear()
      expect(pass.render({ ...input, mode }), mode).toBe(true)
      expect(uniformInt(gl, 'u_mode'), mode).toEqual([code])
    })
    expect(gl.drawArrays).toHaveBeenCalledTimes(16)
    expect(gl.copyTexSubImage2D).toHaveBeenCalledTimes(16)
    pass.dispose()
  })

  it('binds the default framebuffer when the destination is null', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render({ ...input, destinationFramebuffer: null })).toBe(true)
    const nullIndex = gl.bindFramebuffer.mock.calls.findIndex((call) => call[1] === null)
    expect(nullIndex).toBeGreaterThanOrEqual(0)
    expect(gl.bindFramebuffer.mock.invocationCallOrder[nullIndex]).toBeLessThan(
      gl.copyTexSubImage2D.mock.invocationCallOrder[0]!
    )
    pass.dispose()
  })

  it('packs a viewport clip and defaults its roundness', () => {
    const { gl, pass, input } = fixture()
    expect(
      pass.render({
        ...input,
        clips: [{ rect: { x: 5, y: 6, width: 50, height: 40 }, space: 'viewport', radius: 6 }],
      })
    ).toBe(true)
    expect(uniformInt(gl, 'u_clipCount')).toEqual([1])
    const clipsLocation = locationNamed(gl, 'u_clips[0]')
    const clipCall = gl.uniform4fv.mock.calls.find((call) => call[0] === clipsLocation)
    expect(clipCall).toBeDefined()
    expect(Array.from(clipCall![1] as Float32Array).slice(0, 4)).toEqual([5, 6, 50, 40])
    const shapesLocation = locationNamed(gl, 'u_clipShapes[0]')
    const shapeCall = gl.uniform2fv.mock.calls.find((call) => call[0] === shapesLocation)
    expect(shapeCall).toBeDefined()
    expect(Array.from(shapeCall![1] as Float32Array).slice(0, 2)).toEqual([6, 2])
    pass.dispose()
  })

  it('binds an optional mask on unit 2 and uploads its rect', () => {
    const { gl, pass, input } = fixture()
    const maskTexture = {} as WebGLTexture
    expect(
      pass.render({
        ...input,
        mask: {
          texture: maskTexture,
          rect: { x: 2, y: 3, width: 50, height: 40 },
          space: 'viewport',
        },
      })
    ).toBe(true)
    expect(uniformInt(gl, 'u_hasMask')).toEqual([1])
    expect(textureBindings(gl)).toContainEqual([gl.TEXTURE2, maskTexture])
    const maskRectLocation = locationNamed(gl, 'u_maskRect')
    expect(
      gl.uniform4f.mock.calls.some(
        (call) =>
          call[0] === maskRectLocation &&
          call[1] === 2 &&
          call[2] === 3 &&
          call[3] === 50 &&
          call[4] === 40
      )
    ).toBe(true)
    pass.dispose()
  })

  it('skips drawing at zero opacity after validation', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render({ ...input, opacity: 0 })).toBe(true)
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.createTexture).not.toHaveBeenCalled()
    expect(gl.copyTexSubImage2D).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    pass.dispose()
  })

  it('reuses the snapshot at equal size and reallocates on resize', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render(input)).toBe(true)
    expect(pass.render(input)).toBe(true)
    expect(gl.texImage2D).toHaveBeenCalledTimes(1)
    expect(gl.copyTexSubImage2D).toHaveBeenCalledTimes(2)
    expect(pass.render({ ...input, rect: { x: 10, y: 8, width: 20, height: 10 } })).toBe(true)
    expect(gl.texImage2D).toHaveBeenCalledTimes(2)
    expect(gl.texImage2D.mock.calls[1]).toEqual([
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      40,
      30,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    ])
    expect(gl.copyTexSubImage2D).toHaveBeenLastCalledWith(gl.TEXTURE_2D, 0, 0, 0, 20, 186, 40, 30)
    pass.dispose()
  })

  it('rejects invalid input before allocation, copy or draw', () => {
    const validClip = {
      rect: { x: 0, y: 0, width: 10, height: 10 },
      space: 'viewport' as const,
      radius: 2,
    }
    const cases: Array<[string, (value: GroupBlendPassInput) => void]> = [
      ['unsupported mode', (v) => Object.assign(v, { mode: 'unknown' })],
      ['negative opacity', (v) => Object.assign(v, { opacity: -0.1 })],
      ['opacity above one', (v) => Object.assign(v, { opacity: 1.1 })],
      ['nan opacity', (v) => Object.assign(v, { opacity: Number.NaN })],
      ['nan rect x', (v) => Object.assign(v, { rect: { ...v.rect, x: Number.NaN } })],
      ['empty rect width', (v) => Object.assign(v, { rect: { ...v.rect, width: 0 } })],
      ['negative rect height', (v) => Object.assign(v, { rect: { ...v.rect, height: -1 } })],
      ['infinite rect width', (v) => Object.assign(v, { rect: { ...v.rect, width: Infinity } })],
      ['zero viewport width', (v) => Object.assign(v, { viewportWidth: 0 })],
      ['nan viewport height', (v) => Object.assign(v, { viewportHeight: Number.NaN })],
      ['zero destination width', (v) => Object.assign(v, { destinationWidth: 0 })],
      ['fractional destination width', (v) => Object.assign(v, { destinationWidth: 200.5 })],
      ['empty group width', (v) => Object.assign(v, { groupWidth: 0 })],
      ['negative group height', (v) => Object.assign(v, { groupHeight: -2 })],
      [
        'undefined destination framebuffer',
        (v) => Object.assign(v, { destinationFramebuffer: undefined }),
      ],
      ['copy left of destination', (v) => Object.assign(v, { rect: { ...v.rect, x: -1 } })],
      [
        'copy right of destination',
        (v) => Object.assign(v, { rect: { ...v.rect, x: 90, width: 20 } }),
      ],
      [
        'copy below destination',
        (v) => Object.assign(v, { rect: { ...v.rect, y: 70, height: 20 } }),
      ],
      [
        'snapshot over pixel budget',
        (v) =>
          Object.assign(v, {
            destinationWidth: 2000,
            destinationHeight: 2000,
            viewportWidth: 100,
            viewportHeight: 100,
            rect: { x: 0, y: 0, width: 100, height: 100 },
          }),
      ],
      ['max texture size below copy', (v) => Object.assign(v, { maxTextureSize: 79 })],
      ['zero max texture size', (v) => Object.assign(v, { maxTextureSize: 0 })],
      ['nan max texture size', (v) => Object.assign(v, { maxTextureSize: Number.NaN })],
      ['document clip', (v) => Object.assign(v, { clips: [{ ...validClip, space: 'document' }] })],
      ['negative clip radius', (v) => Object.assign(v, { clips: [{ ...validClip, radius: -1 }] })],
      ['zero clip roundness', (v) => Object.assign(v, { clips: [{ ...validClip, roundness: 0 }] })],
      [
        'negative clip width',
        (v) =>
          Object.assign(v, {
            clips: [{ ...validClip, rect: { ...validClip.rect, width: -1 } }],
          }),
      ],
      [
        'too many clips',
        (v) => Object.assign(v, { clips: Array.from({ length: 5 }, () => validClip) }),
      ],
      ['non-array clips', (v) => Object.assign(v, { clips: {} })],
      [
        'mask without texture',
        (v) =>
          Object.assign(v, {
            mask: { texture: null, rect: { x: 0, y: 0, width: 10, height: 10 }, space: 'viewport' },
          }),
      ],
      [
        'document mask',
        (v) =>
          Object.assign(v, {
            mask: {
              texture: {} as WebGLTexture,
              rect: { x: 0, y: 0, width: 10, height: 10 },
              space: 'document',
            },
          }),
      ],
      [
        'empty mask rect',
        (v) =>
          Object.assign(v, {
            mask: {
              texture: {} as WebGLTexture,
              rect: { x: 0, y: 0, width: 0, height: 10 },
              space: 'viewport',
            },
          }),
      ],
      [
        'nan mask rect',
        (v) =>
          Object.assign(v, {
            mask: {
              texture: {} as WebGLTexture,
              rect: { x: Number.NaN, y: 0, width: 10, height: 10 },
              space: 'viewport',
            },
          }),
      ],
      ['null mask', (v) => Object.assign(v, { mask: null })],
    ]
    const failures: string[] = []
    for (const [name, mutate] of cases) {
      const { gl, pass, input } = fixture()
      const draft: GroupBlendPassInput = { ...input, rect: { ...input.rect } }
      mutate(draft)
      if (pass.render(draft) !== false) failures.push(`${name}: rendered`)
      if (gl.createProgram.mock.calls.length) failures.push(`${name}: program`)
      if (gl.createTexture.mock.calls.length) failures.push(`${name}: texture`)
      if (gl.texImage2D.mock.calls.length) failures.push(`${name}: texImage2D`)
      if (gl.copyTexSubImage2D.mock.calls.length) failures.push(`${name}: copy`)
      if (gl.drawArrays.mock.calls.length) failures.push(`${name}: draw`)
      pass.dispose()
    }
    expect(failures).toEqual([])
  })

  it('accepts a rect exactly at the provided texture size limit', () => {
    const { pass, input } = fixture()
    expect(pass.render({ ...input, maxTextureSize: 80 })).toBe(true)
    pass.dispose()
  })

  it('returns false without drawing when the snapshot allocation errors', () => {
    const { gl, pass, input } = fixture()
    gl.getError.mockReturnValueOnce(1280)
    expect(pass.render(input)).toBe(false)
    expect(gl.texImage2D).toHaveBeenCalledTimes(1)
    expect(gl.copyTexSubImage2D).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    expect(pass.render(input)).toBe(true)
    expect(gl.texImage2D).toHaveBeenCalledTimes(2)
    expect(gl.copyTexSubImage2D).toHaveBeenCalledTimes(1)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
    pass.dispose()
  })

  it('returns false and latches when shader compilation fails', () => {
    const { gl, pass, input } = fixture()
    gl.getShaderParameter.mockReturnValue(false)
    expect(pass.render(input)).toBe(false)
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    expect(gl.copyTexSubImage2D).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    expect(gl.createTexture).not.toHaveBeenCalled()
    expect(pass.render(input)).toBe(false)
    expect(gl.createProgram).toHaveBeenCalledTimes(1)
    pass.dispose()
  })

  it('returns false before compiling when the fragment uniform limit is too small', () => {
    const { gl, pass, input } = fixture()
    gl.getParameter.mockImplementation((pname: number) =>
      pname === MAX_FRAGMENT_UNIFORM_VECTORS ? 8 : pname === MAX_TEXTURE_SIZE ? 8192 : 0
    )
    expect(pass.render(input)).toBe(false)
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.texImage2D).not.toHaveBeenCalled()
    expect(gl.copyTexSubImage2D).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    pass.dispose()
  })

  it('returns false without creating resources when the context is lost', () => {
    const { gl, pass, input } = fixture()
    gl.isContextLost.mockReturnValue(true)
    expect(pass.render(input)).toBe(false)
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.createTexture).not.toHaveBeenCalled()
    expect(gl.copyTexSubImage2D).not.toHaveBeenCalled()
    expect(gl.drawArrays).not.toHaveBeenCalled()
    pass.dispose()
  })

  it('keeps alpha-correct unpremultiplied blend math in the fragment shader', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render(input)).toBe(true)
    const sources = gl.shaderSource.mock.calls.map((call) => call[1] as string)
    const fragment = sources.find((source) => source.includes('u_destination'))
    expect(fragment).toBeDefined()
    const source = fragment!
    for (const name of [
      'blendMultiply',
      'blendScreen',
      'blendOverlay',
      'blendDarken',
      'blendLighten',
      'blendColorDodge',
      'blendColorBurn',
      'blendHardLight',
      'blendSoftLight',
      'blendDifference',
      'blendExclusion',
      'blendHue',
      'blendSaturation',
      'blendLuminosity',
      'blendLum',
      'blendSat',
      'blendClipColor',
      'blendSetLum',
      'blendSetSat',
      'studioSdf',
    ])
      expect(source, name).toContain(name)
    for (let code = 1; code <= 15; code += 1)
      expect(source, `mode ${code}`).toContain(`u_mode==${code}`)
    expect(source).toMatch(/texture2D\(u_group,uv\)/)
    expect(source).toMatch(/texture2D\(u_destination,uv\)/)
    expect(source).toMatch(/sourceAlpha>0\.0\?source\.rgb\/sourceAlpha:vec3\(0\.0\)/)
    expect(source).toMatch(/destinationAlpha>0\.0\?destination\.rgb\/destinationAlpha:vec3\(0\.0\)/)
    expect(source).toMatch(/source\.rgb\*\(1\.0\s*-\s*destinationAlpha\)/)
    expect(source).toMatch(/sourceAlpha\*destinationAlpha\*blended/)
    expect(source).toMatch(/\(1\.0\s*-\s*sourceAlpha\)\*destination\.rgb/)
    expect(source).toMatch(/sourceAlpha\+destinationAlpha\s*-\s*sourceAlpha\*destinationAlpha/)
    expect(source).toMatch(/texture2D\(u_mask,vec2\(maskLocal\.x,1\.0\s*-\s*maskLocal\.y\)\)\.a/)
    expect(source).toMatch(/coverageFactor<=0\.0\)discard/)
    const unpremultiply = source.indexOf('source.rgb/sourceAlpha')
    const blend = source.indexOf('blendColor(cb,cs)')
    const outAlpha = source.search(
      /sourceAlpha\+destinationAlpha\s*-\s*sourceAlpha\*destinationAlpha/
    )
    expect(unpremultiply).toBeGreaterThanOrEqual(0)
    expect(blend).toBeGreaterThan(unpremultiply)
    expect(outAlpha).toBeGreaterThan(blend)
    pass.dispose()
  })

  it('disposes once and rejects renders afterward', () => {
    const { gl, pass, input } = fixture()
    expect(pass.render(input)).toBe(true)
    pass.dispose()
    pass.dispose()
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
    expect(gl.deleteBuffer).toHaveBeenCalledTimes(1)
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1)
    expect(pass.render(input)).toBe(false)
    expect(gl.copyTexSubImage2D).toHaveBeenCalledTimes(1)
    expect(gl.drawArrays).toHaveBeenCalledTimes(1)
  })

  it('disposes before lazy initialization without GL work', () => {
    const { gl, pass } = fixture()
    pass.dispose()
    pass.dispose()
    expect(gl.createProgram).not.toHaveBeenCalled()
    expect(gl.deleteProgram).not.toHaveBeenCalled()
    expect(gl.deleteBuffer).not.toHaveBeenCalled()
    expect(gl.deleteTexture).not.toHaveBeenCalled()
    expect(pass).toBeDefined()
  })
})
