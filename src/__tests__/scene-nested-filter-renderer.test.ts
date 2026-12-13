import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSceneRenderer } from '../scene/renderer'
import type { SceneFilteredGroup, SceneFrame, SceneItem } from '../scene/types'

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

describe('nested filtered GPU groups', () => {
  it('composes nested filtered sources in order and restores the scene target', () => {
    const { gl, renderer, item, draws } = fixture()
    mocked.render.mockImplementation(
      (input: { textureWidth: number; textureHeight: number; width: number; height: number }) => ({
        status: 'ready',
        texture: mocked.outputTexture,
        ownership: 'pass',
        textureWidth: input.textureWidth + 8,
        textureHeight: input.textureHeight + 8,
        width: input.width + 8,
        height: input.height + 8,
        insetX: 4,
        insetY: 4,
      })
    )
    delete item.blur
    item.rect = { x: 32, y: 32, width: 5, height: 5 }
    const inner: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 0.6,
      sourceRect: { x: 30, y: 30, width: 20, height: 10 },
      rect: { x: 26, y: 26, width: 28, height: 18 },
      rasterScale: 1,
      sigma: 1,
      items: [item],
    }
    const outer: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 0.5,
      sourceRect: { x: 20, y: 20, width: 80, height: 60 },
      rect: { x: 16, y: 16, width: 88, height: 68 },
      rasterScale: 1,
      sigma: 1,
      items: [inner],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [outer] })
    expect(renderer.render(frame)).toBe(true)
    expect(mocked.render).toHaveBeenCalledTimes(2)
    expect(gl.createFramebuffer).toHaveBeenCalledTimes(3)
    const outputDraws = draws.filter((draw) => draw.texture === mocked.outputTexture)
    expect(outputDraws).toHaveLength(2)
    expect(outputDraws[outputDraws.length - 1]?.framebuffer).toBe(
      gl.createFramebuffer.mock.results[0]?.value
    )
    expect(gl.viewport).toHaveBeenLastCalledWith(0, 0, 200, 100)
    renderer.setScene({ background: [1, 1, 1, 1], items: [] })
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(2)
    renderer.dispose()
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(3)
  })
  it('composites a blurred sprite before blurring its containing group', () => {
    const { renderer, item, draws } = fixture()
    mocked.render.mockImplementation(
      (input: { textureWidth: number; textureHeight: number; width: number; height: number }) => ({
        status: 'ready',
        texture: mocked.outputTexture,
        ownership: 'pass',
        textureWidth: input.textureWidth + 8,
        textureHeight: input.textureHeight + 8,
        width: input.width + 8,
        height: input.height + 8,
        insetX: 4,
        insetY: 4,
      })
    )
    const group: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 0.7,
      sourceRect: { x: 10, y: 10, width: 80, height: 60 },
      rect: { x: 6, y: 6, width: 88, height: 68 },
      rasterScale: 1,
      sigma: 1,
      items: [item],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(true)
    expect(mocked.render).toHaveBeenCalledTimes(2)
    expect(draws.filter((draw) => draw.texture === mocked.outputTexture)).toHaveLength(2)
    renderer.dispose()
  })

  it('rejects a blur when nested targets and blur targets together exceed the budget', () => {
    const { renderer } = fixture()
    const child: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 100, y: 100, width: 600, height: 420 },
      rect: { x: 14, y: 14, width: 772, height: 592 },
      rasterScale: 1,
      sigma: 28,
      items: [
        {
          kind: 'solid',
          rect: { x: 105, y: 105, width: 10, height: 10 },
          space: 'viewport',
          opacity: 1,
          radius: 0,
          color: [1, 0, 0, 1],
        },
      ],
    }
    const outer: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 0, y: 0, width: 800, height: 650 },
      rect: { x: -5, y: -5, width: 810, height: 660 },
      rasterScale: 1,
      sigma: 1,
      items: [child],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [outer] })
    expect(renderer.render(frame)).toBe(false)
    expect(mocked.render).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('reuses the blur pass and framebuffer for repeated equal-sized frames', () => {
    const { gl, renderer, item } = fixture()
    delete item.blur
    item.rect = { x: 22, y: 22, width: 5, height: 5 }
    const group: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 20, y: 20, width: 20, height: 10 },
      rect: { x: 16, y: 16, width: 28, height: 18 },
      rasterScale: 1,
      sigma: 1,
      items: [item],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(true)
    expect(renderer.render(frame)).toBe(true)
    expect(mocked.create).toHaveBeenCalledTimes(1)
    expect(mocked.dispose).not.toHaveBeenCalled()
    expect(gl.createFramebuffer).toHaveBeenCalledTimes(2)
    renderer.dispose()
  })

  it('releases a prior large blur pass if it prevents a smaller nested group from fitting', () => {
    const { renderer, item } = fixture()
    mocked.render.mockImplementation(
      (input: { textureWidth: number; textureHeight: number; width: number; height: number }) => ({
        status: 'ready',
        texture: mocked.outputTexture,
        ownership: 'pass',
        textureWidth: input.textureWidth + 8,
        textureHeight: input.textureHeight + 8,
        width: input.width + 8,
        height: input.height + 8,
        insetX: 4,
        insetY: 4,
      })
    )
    item.bitmap.width = 750
    item.bitmap.height = 750
    item.rect = { x: -4, y: -4, width: 758, height: 758 }
    item.blur = {
      kind: 'gaussian',
      sourceRect: { x: 0, y: 0, width: 750, height: 750 },
      sigma: 1,
      rasterScale: 1,
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [item] })
    expect(renderer.render(frame)).toBe(true)
    const group: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 0, y: 0, width: 600, height: 500 },
      rect: { x: -4, y: -4, width: 608, height: 508 },
      rasterScale: 1,
      sigma: 1,
      items: [
        {
          kind: 'solid',
          rect: { x: 10, y: 10, width: 10, height: 10 },
          space: 'viewport',
          opacity: 1,
          radius: 0,
          color: [1, 0, 0, 1],
        },
      ],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(true)
    expect(mocked.dispose).toHaveBeenCalledTimes(1)
    expect(mocked.create).toHaveBeenCalledTimes(2)
    renderer.dispose()
    expect(mocked.dispose).toHaveBeenCalledTimes(2)
  })

  it('rejects a child whose blur output escapes the captured source bounds', () => {
    const { renderer, item } = fixture()
    item.rect = { x: 0, y: 0, width: 28, height: 18 }
    const group: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 20, y: 20, width: 80, height: 60 },
      rect: { x: 16, y: 16, width: 88, height: 68 },
      rasterScale: 1,
      sigma: 1,
      items: [item],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(false)
    renderer.dispose()
  })
})
