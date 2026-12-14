import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSceneRenderer } from '../scene/renderer'
import { createOpacityGroupPainter } from '../scene/opacity-group'
import type { SceneFrame, SceneItem } from '../scene/types'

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

describe('scene renderer GPU sprite blur integration', () => {
  it('keeps the blur key for a moved sprite and replaces it on a same-size pixel update', () => {
    const { renderer, item } = fixture()
    const paint = () => {
      renderer.setScene({ background: [0, 0, 0, 1], items: [item] })
      expect(renderer.render(frame)).toBe(true)
      return mocked.render.mock.lastCall?.[0]
    }
    item.revision = 1
    const first = paint()
    expect(first.upload).toBeDefined()
    if (!item.blur) throw new Error('Expected a blur')
    item.rect = { ...item.rect, x: item.rect.x + 4 }
    item.blur.sourceRect = { ...sourceRect, x: sourceRect.x + 4 }
    expect(paint().upload).toBe(first.upload)
    item.revision = 2
    const changed = paint()
    expect(changed.texture).toBe(first.texture)
    expect(changed.upload).toBeDefined()
    expect(changed.upload).not.toBe(first.upload)
    renderer.dispose()
  })

  it('never reuses a blur for an application canvas after it detaches', () => {
    const { renderer, item } = fixture()
    document.body.append(item.bitmap)
    for (let i = 0; i < 2; i++) {
      renderer.setScene({ background: [0, 0, 0, 1], items: [item] })
      expect(renderer.render(frame)).toBe(true)
      expect(mocked.render.mock.lastCall?.[0].upload).toBeUndefined()
      item.bitmap.remove()
    }
    renderer.dispose()
  })

  it('leaves ordinary sprites on the original path without creating a blur pass', () => {
    const { renderer, item } = fixture()
    delete item.blur
    renderer.setScene({ background: [0, 0, 0, 1], items: [item] })
    expect(renderer.render(frame)).toBe(true)
    expect(mocked.create).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('does not flatten a blurred sprite into an unblurred opacity bitmap', () => {
    const { renderer, item } = fixture()
    const painter = createOpacityGroupPainter()
    const owner = document.createElement('div')
    const group = painter.compose({
      owner,
      items: [item],
      inheritedOpacity: 1,
      groupOpacity: 1,
      frame,
    })
    expect(group).toEqual({
      status: 'unsupported',
      reason: 'Opacity group contains an uncomposited blurred sprite',
    })
    const nested = painter.composeNestedStatic({
      owner,
      items: [{ ...item, opacity: 0.25 }],
      inheritedOpacity: 0.5,
      groupOpacity: 0.5,
      focused: false,
      frame,
    })
    expect(nested.status).toBe('unsupported')
    painter.dispose()
    renderer.dispose()
  })

  it('restores the scene framebuffer and draws the blurred texture after applying clipping', () => {
    const { gl, renderer, item, draws } = fixture()
    item.clips = [{ rect: { x: 0, y: 0, width: 100, height: 80 }, space: 'viewport', radius: 0 }]
    renderer.setScene({ background: [0, 0, 0, 1], items: [item] })
    expect(renderer.render(frame)).toBe(true)
    const outputDraw = draws.find((draw) => draw.texture === mocked.outputTexture)
    expect(outputDraw?.framebuffer).toBe(gl.createFramebuffer.mock.results[0]?.value)
    expect(mocked.render).toHaveBeenCalledWith(
      expect.objectContaining({
        width: 20,
        height: 10,
        textureWidth: 20,
        textureHeight: 10,
        sigma: 1,
        rasterScale: 1,
      })
    )
    const blurIndex = mocked.calls.indexOf('blur')
    expect(mocked.calls.indexOf('program', blurIndex)).toBeGreaterThan(blurIndex)
    expect(mocked.calls.indexOf('clip', blurIndex)).toBeGreaterThan(blurIndex)
    expect(mocked.calls.indexOf('draw', blurIndex)).toBeGreaterThan(
      mocked.calls.indexOf('clip', blurIndex)
    )
    renderer.dispose()
    expect(mocked.dispose).toHaveBeenCalledOnce()
  })

  it('draws a blur halo that reaches the viewport even when the source is outside it', () => {
    const { renderer, item, draws } = fixture()
    item.rect = { x: -26, y: 16, width: 28, height: 18 }
    if (!item.blur) throw new Error('Expected blur')
    item.blur.sourceRect = { x: -22, y: 20, width: 20, height: 10 }
    renderer.setScene({ background: [0, 0, 0, 1], items: [item] })
    expect(renderer.render(frame)).toBe(true)
    expect(draws.some((draw) => draw.texture === mocked.outputTexture)).toBe(true)
    renderer.dispose()
  })

  it('fails closed on non-finite output bounds before invoking the pass', () => {
    const { renderer, item } = fixture()
    item.rect = { ...item.rect, x: Number.NaN }
    renderer.setScene({ background: [0, 0, 0, 1], items: [item] })
    expect(renderer.render(frame)).toBe(false)
    expect(mocked.create).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('restores the opacity group framebuffer before drawing a blurred child', () => {
    const { gl, renderer, item, draws } = fixture()
    renderer.setScene({
      background: [0, 0, 0, 1],
      items: [
        {
          kind: 'opacity-group',
          rect: outputRect,
          space: 'viewport',
          opacity: 0.5,
          items: [item],
        },
      ],
    })
    expect(renderer.render(frame)).toBe(true)
    const outputDraw = draws.find((draw) => draw.texture === mocked.outputTexture)
    expect(outputDraw?.framebuffer).toBe(gl.createFramebuffer.mock.results[1]?.value)
    renderer.dispose()
  })

  it.each(['unsupported', 'bad-geometry', 'throws'] as const)(
    'fails closed and restores the target after %s',
    (failure) => {
      const { gl, renderer, item, draws } = fixture()
      if (failure === 'unsupported')
        mocked.render.mockReturnValue({ status: 'unsupported', reason: 'limit' })
      else if (failure === 'throws')
        mocked.render.mockImplementation(() => {
          throw new Error('lost')
        })
      else
        mocked.render.mockReturnValue({
          status: 'ready',
          texture: mocked.outputTexture,
          ownership: 'pass',
          textureWidth: 28,
          textureHeight: 18,
          width: 40,
          height: 18,
          insetX: 4,
          insetY: 4,
        })
      renderer.setScene({ background: [0, 0, 0, 1], items: [item] })
      expect(renderer.render(frame)).toBe(false)
      expect(draws.some((draw) => draw.texture === mocked.outputTexture)).toBe(false)
      expect(gl.bindFramebuffer).toHaveBeenLastCalledWith(
        gl.FRAMEBUFFER,
        gl.createFramebuffer.mock.results[0]?.value
      )
      expect(mocked.calls.lastIndexOf('program')).toBeGreaterThan(mocked.calls.indexOf('blur'))
      renderer.dispose()
    }
  )
})
