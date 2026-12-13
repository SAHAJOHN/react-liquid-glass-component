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

const backdropMock = vi.hoisted(() => ({ render: vi.fn(), dispose: vi.fn(), create: vi.fn() }))
vi.mock('../scene/backdrop-pass', () => ({
  createBackdropPass: (...args: unknown[]) => {
    backdropMock.create(...args)
    return { render: backdropMock.render, dispose: backdropMock.dispose }
  },
}))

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
  backdropMock.render.mockReset().mockReturnValue(true)
  backdropMock.dispose.mockReset()
  backdropMock.create.mockReset()
})
afterEach(() => vi.restoreAllMocks())

describe('inactive nested target eviction', () => {
  it('independently valid sibling groups do not fail because prior nested targets remain allocated', () => {
    const fullFrame: SceneFrame = {
      width: 1000,
      height: 1000,
      scrollX: 0,
      scrollY: 0,
      pixelRatio: 1,
    }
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
    const raw: Extract<SceneItem, { kind: 'solid' }> = {
      kind: 'solid',
      rect: { x: 30, y: 30, width: 10, height: 10 },
      space: 'viewport',
      opacity: 1,
      radius: 0,
      color: [1, 0, 0, 1],
    }
    const inner: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 20, y: 20, width: 500, height: 500 },
      rect: { x: 16, y: 16, width: 508, height: 508 },
      rasterScale: 1,
      sigma: 1,
      items: [raw],
    }
    const first: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 10, y: 10, width: 550, height: 550 },
      rect: { x: 6, y: 6, width: 558, height: 558 },
      rasterScale: 1,
      sigma: 1,
      items: [inner],
    }
    const second: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 10, y: 10, width: 660, height: 660 },
      rect: { x: 6, y: 6, width: 668, height: 668 },
      rasterScale: 1,
      sigma: 1,
      items: [raw],
    }
    const run = (items: SceneItem[]) => {
      const { renderer } = fixture()
      renderer.setScene({ background: [1, 1, 1, 1], items })
      const ok = renderer.render(fullFrame)
      renderer.dispose()
      return ok
    }
    expect(run([first])).toBe(true)
    expect(run([second])).toBe(true)
    expect(run([first, second])).toBe(true)
  })
  it('does not evict active ancestors when a nested group genuinely exceeds the budget', () => {
    const { gl, renderer } = fixture()
    const child: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 20, y: 20, width: 650, height: 650 },
      rect: { x: 16, y: 16, width: 658, height: 658 },
      rasterScale: 1,
      sigma: 1,
      items: [
        {
          kind: 'solid',
          rect: { x: 30, y: 30, width: 10, height: 10 },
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
      sourceRect: { x: 0, y: 0, width: 750, height: 750 },
      rect: { x: -4, y: -4, width: 758, height: 758 },
      rasterScale: 1,
      sigma: 1,
      items: [child],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [outer] })
    expect(
      renderer.render({ width: 1000, height: 1000, scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBe(false)
    expect(gl.deleteFramebuffer).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('keeps inactive targets warm when the next sibling fits', () => {
    const { gl, renderer } = fixture()
    mocked.render.mockImplementation(
      (input: {
        texture: WebGLTexture
        textureWidth: number
        textureHeight: number
        width: number
        height: number
        sigma: number
      }) => ({
        status: 'ready',
        texture: input.texture,
        ownership: 'input',
        textureWidth: input.textureWidth,
        textureHeight: input.textureHeight,
        width: input.width,
        height: input.height,
        insetX: 0,
        insetY: 0,
      })
    )
    const solid: Extract<SceneItem, { kind: 'solid' }> = {
      kind: 'solid',
      rect: { x: 30, y: 30, width: 10, height: 10 },
      space: 'viewport',
      opacity: 1,
      radius: 0,
      color: [1, 0, 0, 1],
    }
    const child: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 20, y: 20, width: 80, height: 60 },
      rect: { x: 20, y: 20, width: 80, height: 60 },
      rasterScale: 1,
      sigma: 0,
      items: [solid],
    }
    const outer: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 10, y: 10, width: 100, height: 80 },
      rect: { x: 10, y: 10, width: 100, height: 80 },
      rasterScale: 1,
      sigma: 0,
      items: [child],
    }
    const sibling = { ...outer, items: [solid] }
    renderer.setScene({ background: [1, 1, 1, 1], items: [outer, sibling] })
    expect(
      renderer.render({ width: 200, height: 200, scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBe(true)
    const created = gl.createFramebuffer.mock.calls.length
    expect(gl.deleteFramebuffer).not.toHaveBeenCalled()
    expect(
      renderer.render({ width: 200, height: 200, scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBe(true)
    expect(gl.createFramebuffer).toHaveBeenCalledTimes(created)
    expect(gl.deleteFramebuffer).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('evicts inactive nested targets before a top-level blurred sprite', () => {
    const { gl, renderer, item } = fixture()
    mocked.render.mockImplementation(
      (input: {
        texture: WebGLTexture
        textureWidth: number
        textureHeight: number
        width: number
        height: number
        sigma: number
      }) => ({
        status: 'ready',
        texture: input.texture,
        ownership: input.sigma ? 'pass' : 'input',
        textureWidth: input.textureWidth + (input.sigma ? 8 : 0),
        textureHeight: input.textureHeight + (input.sigma ? 8 : 0),
        width: input.width + (input.sigma ? 8 : 0),
        height: input.height + (input.sigma ? 8 : 0),
        insetX: input.sigma ? 4 : 0,
        insetY: input.sigma ? 4 : 0,
      })
    )
    const solid: Extract<SceneItem, { kind: 'solid' }> = {
      kind: 'solid',
      rect: { x: 20, y: 20, width: 10, height: 10 },
      space: 'viewport',
      opacity: 1,
      radius: 0,
      color: [1, 0, 0, 1],
    }
    const child: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sigma: 0,
      rasterScale: 1,
      sourceRect: { x: 10, y: 10, width: 400, height: 400 },
      rect: { x: 10, y: 10, width: 400, height: 400 },
      items: [solid],
    }
    const outer: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sigma: 0,
      rasterScale: 1,
      sourceRect: { x: 0, y: 0, width: 500, height: 500 },
      rect: { x: 0, y: 0, width: 500, height: 500 },
      items: [child],
    }
    item.bitmap.width = item.bitmap.height = 690
    item.rect = { x: -4, y: -4, width: 698, height: 698 }
    item.blur = {
      kind: 'gaussian',
      sourceRect: { x: 0, y: 0, width: 690, height: 690 },
      sigma: 1,
      rasterScale: 1,
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [outer, item] })
    expect(
      renderer.render({ width: 1000, height: 1000, scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBe(true)
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(2)
    renderer.dispose()
  })
  it('releases same-depth backdrop scratch only when the next sibling needs its budget', () => {
    const { gl, renderer } = fixture()
    mocked.render.mockImplementation(
      (input: {
        texture: WebGLTexture
        textureWidth: number
        textureHeight: number
        width: number
        height: number
        sigma: number
      }) => ({
        status: 'ready',
        texture: input.texture,
        ownership: input.sigma ? 'pass' : 'input',
        textureWidth: input.textureWidth + (input.sigma ? 8 : 0),
        textureHeight: input.textureHeight + (input.sigma ? 8 : 0),
        width: input.width + (input.sigma ? 8 : 0),
        height: input.height + (input.sigma ? 8 : 0),
        insetX: input.sigma ? 4 : 0,
        insetY: input.sigma ? 4 : 0,
      })
    )
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const backdrop: SceneItem = {
      kind: 'backdrop',
      bitmap: mask,
      space: 'viewport',
      opacity: 1,
      rect: { x: 20, y: 20, width: 30, height: 30 },
      sigma: 1,
      radius: 0,
    }
    const first: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 0, y: 0, width: 600, height: 600 },
      rect: { x: 0, y: 0, width: 600, height: 600 },
      rasterScale: 1,
      sigma: 0,
      items: [backdrop],
    }
    const solid: Extract<SceneItem, { kind: 'solid' }> = {
      kind: 'solid',
      rect: { x: 20, y: 20, width: 10, height: 10 },
      space: 'viewport',
      opacity: 1,
      radius: 0,
      color: [1, 0, 0, 1],
    }
    const second: SceneFilteredGroup = {
      ...first,
      rect: { x: -4, y: -4, width: 608, height: 608 },
      sigma: 1,
      items: [solid],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [first, second] })
    expect(
      renderer.render({ width: 1000, height: 1000, scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBe(true)
    expect(backdropMock.dispose).toHaveBeenCalledTimes(1)
    expect(gl.deleteFramebuffer).not.toHaveBeenCalled()
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1)
    renderer.dispose()
  })

  it('releases stale clip and backdrop scratch from a completed same-depth clip sibling', () => {
    const { gl, renderer } = fixture()
    mocked.render.mockImplementation(
      (input: {
        texture: WebGLTexture
        textureWidth: number
        textureHeight: number
        width: number
        height: number
        sigma: number
      }) => ({
        status: 'ready',
        texture: input.texture,
        ownership: input.sigma ? 'pass' : 'input',
        textureWidth: input.textureWidth + (input.sigma ? 8 : 0),
        textureHeight: input.textureHeight + (input.sigma ? 8 : 0),
        width: input.width + (input.sigma ? 8 : 0),
        height: input.height + (input.sigma ? 8 : 0),
        insetX: input.sigma ? 4 : 0,
        insetY: input.sigma ? 4 : 0,
      })
    )
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const backdrop: SceneItem = {
      kind: 'backdrop',
      bitmap: mask,
      space: 'viewport',
      opacity: 1,
      rect: { x: 30, y: 30, width: 20, height: 20 },
      sigma: 1,
      radius: 0,
    }
    const clip: SceneItem = {
      kind: 'clip-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 10, y: 10, width: 450, height: 450 },
      rect: { x: 10, y: 10, width: 450, height: 450 },
      rasterScale: 1,
      clips: [{ space: 'viewport', radius: 0, rect: { x: 10, y: 10, width: 450, height: 450 } }],
      items: [backdrop],
    }
    const solid: Extract<SceneItem, { kind: 'solid' }> = {
      kind: 'solid',
      rect: { x: 30, y: 30, width: 10, height: 10 },
      space: 'viewport',
      opacity: 1,
      radius: 0,
      color: [1, 0, 0, 1],
    }
    const child: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 10, y: 10, width: 450, height: 450 },
      rect: { x: 6, y: 6, width: 458, height: 458 },
      rasterScale: 1,
      sigma: 1,
      items: [solid],
    }
    const outer: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 0, y: 0, width: 700, height: 700 },
      rect: { x: 0, y: 0, width: 700, height: 700 },
      rasterScale: 1,
      sigma: 0,
      items: [clip, child],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [outer] })
    expect(
      renderer.render({ width: 1000, height: 1000, scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBe(true)
    expect(backdropMock.dispose).toHaveBeenCalledTimes(1)
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(1)
    expect(gl.deleteTexture).toHaveBeenCalledTimes(2)
    renderer.dispose()
  })

  it('does not release backdrop scratch still required by an active group', () => {
    const { renderer, item } = fixture()
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const backdrop: SceneItem = {
      kind: 'backdrop',
      bitmap: mask,
      space: 'viewport',
      opacity: 1,
      rect: { x: 20, y: 20, width: 20, height: 20 },
      sigma: 1,
      radius: 0,
    }
    item.bitmap.width = item.bitmap.height = 400
    item.rect = { x: 96, y: 96, width: 408, height: 408 }
    item.blur = {
      kind: 'gaussian',
      sourceRect: { x: 100, y: 100, width: 400, height: 400 },
      sigma: 1,
      rasterScale: 1,
    }
    const group: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 1,
      sourceRect: { x: 0, y: 0, width: 600, height: 600 },
      rect: { x: 0, y: 0, width: 600, height: 600 },
      rasterScale: 1,
      sigma: 0,
      items: [backdrop, item],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(
      renderer.render({ width: 1000, height: 1000, scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBe(false)
    expect(backdropMock.dispose).not.toHaveBeenCalled()
    renderer.dispose()
    expect(backdropMock.dispose).toHaveBeenCalledTimes(1)
  })
})
