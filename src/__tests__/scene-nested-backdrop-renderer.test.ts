import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSceneRenderer } from '../scene/renderer'
import type { SceneBackdrop, SceneFilteredGroup, SceneFrame, SceneItem } from '../scene/types'

const mocked = vi.hoisted(() => {
  const outputTexture = { tag: 'blur-output' }
  const internalFramebuffer = { tag: 'blur-fbo' }
  const calls: string[] = []
  const render = vi.fn()
  const dispose = vi.fn()
  const create = vi.fn((gl: WebGLRenderingContext) => ({
    render: (...args: unknown[]) => {
      calls.push('blur')
      gl.bindFramebuffer(gl.FRAMEBUFFER, internalFramebuffer as WebGLFramebuffer)
      gl.disable(gl.BLEND)
      gl.disable(gl.SCISSOR_TEST)
      return render(...args)
    },
    dispose,
  }))
  return { outputTexture, internalFramebuffer, calls, render, dispose, create }
})

vi.mock('../scene/sprite-blur-pass', () => ({ createSpriteBlurPass: mocked.create }))

const backdropMock = vi.hoisted(() => ({ render: vi.fn(), dispose: vi.fn(), create: vi.fn() }))
vi.mock('../scene/backdrop-pass', () => ({
  createBackdropPass: (...args: unknown[]) => {
    backdropMock.create(...args)
    return {
      render: (input: unknown) => {
        mocked.calls.push('backdrop')
        return backdropMock.render(input)
      },
      dispose: backdropMock.dispose,
    }
  },
}))

const frame: SceneFrame = { width: 200, height: 100, scrollX: 0, scrollY: 0, pixelRatio: 1 }
const sourceRect = { x: 20, y: 20, width: 20, height: 10 }
const outputRect = { x: 16, y: 16, width: 28, height: 18 }

function fixture() {
  let nextId = 0
  let boundFramebuffer: object | null = null
  let currentTexture: object | null = null
  let currentUnit = 7
  let mode = -1
  const draws: Array<{ framebuffer: object | null; texture: object | null }> = []
  const create = () => ({ id: ++nextId })
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    ARRAY_BUFFER: 5,
    STATIC_DRAW: 6,
    TEXTURE0: 7,
    TEXTURE1: 8,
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
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 26,
    UNPACK_FLIP_Y_WEBGL: 27,
    TRIANGLE_STRIP: 30,
    NO_ERROR: 0,
    MAX_TEXTURE_SIZE: 31,
    DEPTH_TEST: 32,
    CULL_FACE: 33,
    ONE: 34,
    ONE_MINUS_SRC_ALPHA: 35,
    FUNC_ADD: 36,
    COLOR_BUFFER_BIT: 37,
    createProgram: vi.fn(create),
    createShader: vi.fn(create),
    createBuffer: vi.fn(create),
    createTexture: vi.fn(create),
    createFramebuffer: vi.fn(create),
    getShaderParameter: vi.fn(() => true),
    getProgramParameter: vi.fn(() => true),
    getAttribLocation: vi.fn(() => 2),
    getUniformLocation: vi.fn((_program, name) => name),
    getParameter: vi.fn(() => 4096),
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
    bindBuffer: vi.fn(() => mocked.calls.push('buffer')),
    bufferData: vi.fn(),
    activeTexture: vi.fn((unit: number) => {
      currentUnit = unit
    }),
    bindTexture: vi.fn((_target: number, texture: object | null) => {
      if (currentUnit === 7) currentTexture = texture
    }),
    texParameteri: vi.fn(),
    texImage2D: vi.fn(),
    texSubImage2D: vi.fn(),
    bindFramebuffer: vi.fn((_target: number, framebuffer: object | null) => {
      boundFramebuffer = framebuffer
      mocked.calls.push('framebuffer')
    }),
    framebufferTexture2D: vi.fn(),
    useProgram: vi.fn(() => mocked.calls.push('program')),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    viewport: vi.fn(() => mocked.calls.push('viewport')),
    disable: vi.fn(),
    enable: vi.fn(),
    scissor: vi.fn(),
    pixelStorei: vi.fn(),
    uniform2f: vi.fn(),
    uniform4f: vi.fn(),
    uniform1i: vi.fn((name: string, value: number) => {
      if (name === 'u_mode') mode = value
      if (name === 'u_clipCount') mocked.calls.push('clip')
    }),
    uniform1f: vi.fn(),
    uniform3f: vi.fn(),
    uniform4fv: vi.fn(),
    uniform2fv: vi.fn(),
    drawArrays: vi.fn(() => {
      if (mode === 0) {
        draws.push({ framebuffer: boundFramebuffer, texture: currentTexture })
        mocked.calls.push('draw')
      }
    }),
    clearColor: vi.fn(),
    clear: vi.fn(),
    blendEquation: vi.fn(),
    blendFunc: vi.fn(),
    copyTexSubImage2D: vi.fn(),
  }
  const canvas = document.createElement('canvas')
  vi.spyOn(canvas, 'getContext').mockReturnValue(gl as unknown as WebGLRenderingContext)
  const renderer = createSceneRenderer(canvas)
  if (!renderer) throw new Error('Renderer was not created')
  const bitmap = document.createElement('canvas')
  bitmap.width = 20
  bitmap.height = 10
  const item: Extract<SceneItem, { kind: 'sprite' }> = {
    kind: 'sprite',
    bitmap,
    rect: outputRect,
    space: 'viewport',
    opacity: 1,
    blur: { kind: 'gaussian', sourceRect, sigma: 1, rasterScale: 1 },
  }
  return { gl, renderer, item, draws }
}

beforeEach(() => {
  mocked.calls.length = 0
  mocked.create.mockClear()
  mocked.render.mockReset().mockReturnValue({
    status: 'ready',
    texture: mocked.outputTexture,
    ownership: 'pass',
    textureWidth: 28,
    textureHeight: 18,
    width: 28,
    height: 18,
    insetX: 4,
    insetY: 4,
  })
  mocked.dispose.mockClear()
})
afterEach(() => vi.restoreAllMocks())

describe('nested GPU backdrop', () => {
  beforeEach(() => {
    backdropMock.render.mockReset().mockReturnValue(true)
    backdropMock.dispose.mockReset()
    backdropMock.create.mockClear()
  })
  it('samples prior siblings from its own group target and preserves child clipping', () => {
    const { gl, renderer, item } = fixture()
    delete item.blur
    item.rect = { x: 22, y: 22, width: 5, height: 5 }
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const backdrop: SceneBackdrop = {
      kind: 'backdrop',
      space: 'viewport',
      opacity: 0.5,
      rect: { x: 24, y: 21, width: 8, height: 8 },
      sigma: 1,
      radius: 2,
      bitmap: mask,
      clips: [{ space: 'viewport', radius: 0, rect: { x: 23, y: 20, width: 9, height: 10 } }],
    }
    const group: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 0.5,
      sourceRect: { x: 20, y: 20, width: 20, height: 10 },
      rect: { x: 16, y: 16, width: 28, height: 18 },
      rasterScale: 1,
      sigma: 1,
      items: [item, backdrop],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(true)
    expect(backdropMock.create).toHaveBeenCalledOnce()
    expect(backdropMock.render).toHaveBeenCalledWith(
      expect.objectContaining({
        framebuffer: gl.createFramebuffer.mock.results[1]?.value,
        exactStorage: true,
        opacity: 0.5,
        rect: { x: 4, y: 1, width: 8, height: 8 },
        clips: [expect.objectContaining({ rect: { x: 3, y: 0, width: 9, height: 10 } })],
      })
    )
    expect(backdropMock.render.mock.calls[0]?.[0]).not.toHaveProperty('sourceFramebuffer')
    expect(mocked.calls.indexOf('draw')).toBeLessThan(mocked.calls.indexOf('backdrop'))
    renderer.setScene({ background: [1, 1, 1, 1], items: [] })
    expect(backdropMock.dispose).toHaveBeenCalledOnce()
    renderer.dispose()
  })

  it('passes ordered filter operations to the nested backdrop pass', () => {
    const { renderer, item } = fixture()
    delete item.blur
    item.rect = { x: 22, y: 22, width: 5, height: 5 }
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const backdrop: SceneBackdrop = {
      kind: 'backdrop',
      space: 'viewport',
      opacity: 1,
      rect: { x: 24, y: 21, width: 8, height: 8 },
      sigma: 1,
      radius: 2,
      bitmap: mask,
      filterOps: [
        { kind: 'contrast', amount: 1.2 },
        { kind: 'hue-rotate', amount: 90 },
      ],
    }
    const group: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 20, y: 20, width: 20, height: 10 },
      rect: { x: 16, y: 16, width: 28, height: 18 },
      rasterScale: 1,
      sigma: 1,
      items: [item, backdrop],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(true)
    expect(backdropMock.render).toHaveBeenCalledWith(
      expect.objectContaining({
        filterOps: [
          { kind: 'contrast', amount: 1.2 },
          { kind: 'hue-rotate', amount: 90 },
        ],
      })
    )
    renderer.dispose()
  })

  it('passes ordered filter operations at the top level without legacy fields', () => {
    const { renderer } = fixture()
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const backdrop: SceneBackdrop = {
      kind: 'backdrop',
      space: 'viewport',
      opacity: 1,
      rect: { x: 10, y: 10, width: 20, height: 20 },
      sigma: 2,
      radius: 0,
      bitmap: mask,
      filterOps: [{ kind: 'invert', amount: 1 }],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [backdrop] })
    expect(renderer.render(frame)).toBe(true)
    expect(backdropMock.render).toHaveBeenCalledWith(
      expect.objectContaining({ filterOps: [{ kind: 'invert', amount: 1 }] })
    )
    renderer.dispose()
  })

  it('rejects nested backdrop scratch allocations that exceed the combined budget', () => {
    const { renderer } = fixture()
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const backdrop: SceneBackdrop = {
      kind: 'backdrop',
      space: 'viewport',
      opacity: 1,
      rect: { x: 0, y: 0, width: 100, height: 100 },
      sigma: 1,
      radius: 0,
      bitmap: mask,
    }
    const group: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 0, y: 0, width: 800, height: 650 },
      rect: { x: -4, y: -4, width: 808, height: 658 },
      rasterScale: 1,
      sigma: 1,
      items: [backdrop],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(false)
    expect(backdropMock.create).not.toHaveBeenCalled()
    renderer.dispose()
  })
})
