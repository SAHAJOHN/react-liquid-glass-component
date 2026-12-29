import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSceneRenderer } from '../scene/renderer'
import type {
  SceneBackdrop,
  SceneClipGroup,
  SceneFilteredGroup,
  SceneFrame,
  SceneItem,
} from '../scene/types'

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

describe('backdrop within a clipped group', () => {
  beforeEach(() => {
    backdropMock.render.mockReset().mockReturnValue(true)
    backdropMock.dispose.mockReset()
    backdropMock.create.mockClear()
  })

  function scene(item: Extract<SceneItem, { kind: 'sprite' }>) {
    delete item.blur
    item.rect = { x: 22, y: 22, width: 5, height: 5 }
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const backdrop: SceneBackdrop = {
      kind: 'backdrop',
      space: 'viewport',
      opacity: 0.5,
      rect: { x: 24, y: 21, width: 8, height: 5 },
      sigma: 1,
      radius: 0,
      bitmap: mask,
      filterOps: [{ kind: 'grayscale', amount: 1 }],
    }
    const clip: SceneClipGroup = {
      kind: 'clip-group',
      space: 'viewport',
      opacity: 1,
      rect: { x: 22, y: 21, width: 12, height: 8 },
      sourceRect: { x: 22, y: 21, width: 12, height: 8 },
      rasterScale: 1,
      clips: [{ space: 'viewport', radius: 2, rect: { x: 23, y: 22, width: 10, height: 6 } }],
      items: [item, backdrop],
    }
    const group: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: 'viewport',
      opacity: 0.5,
      sourceRect: { x: 20, y: 20, width: 20, height: 10 },
      rect: { x: 16, y: 16, width: 28, height: 18 },
      rasterScale: 1,
      sigma: 1,
      items: [item, clip],
    }
    return { group, clip }
  }

  it('copies the parent prefix, draws the clipped child prefix, and composites backdrop over it', () => {
    const { gl, renderer, item } = fixture()
    const { group } = scene(item)
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(true)
    expect(gl.copyTexSubImage2D).toHaveBeenCalledWith(gl.TEXTURE_2D, 0, 0, 0, 2, 1, 12, 8)
    const target = backdropMock.render.mock.calls[0]?.[0]
    expect(target).toEqual(
      expect.objectContaining({
        foregroundOnly: true,
        foregroundOver: true,
        rect: { x: 2, y: 0, width: 8, height: 5 },
        opacity: 0.5,
        filterOps: [{ kind: 'grayscale', amount: 1 }],
      })
    )
    expect(target.sourceFramebuffer).not.toBe(target.framebuffer)
    expect(mocked.calls.indexOf('draw')).toBeLessThan(mocked.calls.indexOf('backdrop'))
    renderer.setScene({ background: [1, 1, 1, 1], items: [] })
    expect(backdropMock.dispose).toHaveBeenCalledOnce()
    expect(gl.deleteFramebuffer).toHaveBeenCalled()
    renderer.dispose()
  })

  it('refreshes the parent-plus-child prefix for each backdrop and reuses buffers across frames', () => {
    const { gl, renderer, item } = fixture()
    const { group, clip } = scene(item)
    const second = clip.items[1]!
    clip.items = [...clip.items, { ...item }, second]
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(true)
    expect(backdropMock.render).toHaveBeenCalledTimes(2)
    expect(gl.copyTexSubImage2D).toHaveBeenCalledTimes(2)
    const source = backdropMock.render.mock.calls[0]?.[0].sourceFramebuffer
    expect(backdropMock.render.mock.calls[1]?.[0].sourceFramebuffer).toBe(source)
    const allocations = gl.createFramebuffer.mock.calls.length
    expect(renderer.render(frame)).toBe(true)
    expect(gl.createFramebuffer).toHaveBeenCalledTimes(allocations)
    expect(backdropMock.create).toHaveBeenCalledOnce()
    expect(gl.copyTexSubImage2D).toHaveBeenCalledTimes(4)
    renderer.dispose()
  })

  it('releases clip snapshots when a later scene keeps the depth but no clip backdrop', () => {
    const { gl, renderer, item } = fixture()
    const { group, clip } = scene(item)
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(true)
    const source = backdropMock.render.mock.calls[0]?.[0].sourceFramebuffer
    const replacement: SceneFilteredGroup = {
      kind: 'filtered-group',
      space: clip.space,
      opacity: 1,
      rect: clip.rect,
      sourceRect: clip.sourceRect,
      rasterScale: clip.rasterScale,
      sigma: 0,
      items: [item],
    }
    renderer.setScene({ background: [1, 1, 1, 1], items: [{ ...group, items: [replacement] }] })
    expect(gl.deleteFramebuffer).toHaveBeenCalledWith(source)
    expect(backdropMock.dispose).toHaveBeenCalledOnce()
    renderer.dispose()
  })

  it('rejects a clip snapshot and backdrop scratch that exceed the shared GPU budget', () => {
    const { renderer, item } = fixture()
    const { group, clip } = scene(item)
    const backdrop = clip.items[1]!
    if (backdrop.kind !== 'backdrop') throw new Error('Expected backdrop')
    backdrop.rect = { x: 0, y: 0, width: 100, height: 100 }
    clip.sourceRect = { x: 0, y: 0, width: 600, height: 500 }
    clip.rect = clip.sourceRect
    clip.clips = [{ space: 'viewport', radius: 12, rect: clip.rect }]
    clip.items = [backdrop]
    group.sourceRect = { x: 0, y: 0, width: 800, height: 650 }
    group.rect = { x: -4, y: -4, width: 808, height: 658 }
    group.items = [clip]
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(false)
    expect(backdropMock.create).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('rejects non-pixel-aligned clip sources rather than sampling the wrong prefix', () => {
    const { renderer, item } = fixture()
    const { group, clip } = scene(item)
    clip.sourceRect.x += 0.25
    clip.rect.x += 0.25
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(false)
    expect(backdropMock.render).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('keeps full sprite geometry while viewport clips an oversized source', () => {
    const { renderer, item } = fixture()
    const { group, clip } = scene(item)
    const prior = { ...item, rect: { x: -20, y: -30, width: 120, height: 160 } }
    clip.items = [prior, clip.items[1]!]
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(true)
    expect(backdropMock.render).toHaveBeenCalledOnce()
    renderer.dispose()
  })

  it('rejects a filtered child that extends outside the clip source', () => {
    const { renderer, item } = fixture()
    const { group, clip } = scene(item)
    const prior = {
      ...item,
      rect: { x: -20, y: -30, width: 120, height: 160 },
      blur: {
        kind: 'gaussian' as const,
        sourceRect: { x: -16, y: -26, width: 112, height: 152 },
        sigma: 1,
        rasterScale: 1,
      },
    }
    clip.items = [prior, clip.items[1]!]
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(false)
    expect(backdropMock.render).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('rejects direct nested clip roots until inherited backdrop chains are proven', () => {
    const { renderer, item } = fixture()
    const { group, clip } = scene(item)
    clip.items = [{ ...clip, items: [] }]
    renderer.setScene({ background: [1, 1, 1, 1], items: [group] })
    expect(renderer.render(frame)).toBe(false)
    expect(backdropMock.render).not.toHaveBeenCalled()
    renderer.dispose()
  })
})
