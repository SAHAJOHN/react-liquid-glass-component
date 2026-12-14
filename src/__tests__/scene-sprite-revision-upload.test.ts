import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneRenderer } from '../scene/renderer'
import type { GlassScene, SceneItem } from '../scene/types'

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
    createProgram: vi.fn(make),
    createShader: vi.fn(make),
    createBuffer: vi.fn(make),
    createTexture: vi.fn(make),
    createFramebuffer: vi.fn(make),
    getShaderParameter: vi.fn(() => true),
    getProgramParameter: vi.fn(() => true),
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn((...args: unknown[]) => {
      void args
      return make()
    }),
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
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    activeTexture: vi.fn(),
    bindTexture: vi.fn(),
    texParameteri: vi.fn(),
    texImage2D: vi.fn(),
    texSubImage2D: vi.fn(),
    bindFramebuffer: vi.fn(),
    framebufferTexture2D: vi.fn(),
    useProgram: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    viewport: vi.fn(),
    disable: vi.fn(),
    enable: vi.fn(),
    scissor: vi.fn(),
    pixelStorei: vi.fn(),
    uniform2f: vi.fn(),
    uniform4f: vi.fn(),
    uniform1i: vi.fn(),
    uniform1f: vi.fn(),
    uniform3f: vi.fn(),
    uniform4fv: vi.fn(),
    uniform2fv: vi.fn(),
    drawArrays: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    blendEquation: vi.fn(),
    blendFunc: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    gl as unknown as WebGLRenderingContext
  )
  const output = document.createElement('canvas')
  const source = document.createElement('canvas')
  source.width = source.height = 20
  const bitmap = document.createElement('canvas')
  bitmap.width = bitmap.height = 20
  const frame = { width: 100, height: 100, scrollX: 0, scrollY: 0, pixelRatio: 1 }
  const sprite: SceneItem = {
    kind: 'sprite',
    bitmap,
    rect: { x: 10, y: 10, width: 20, height: 20 },
    space: 'document',
    opacity: 1,
  }
  const media: SceneItem = {
    kind: 'media',
    source,
    fit: 'fill',
    position: [0, 0],
    radius: 0,
    rect: { x: 10, y: 10, width: 20, height: 20 },
    space: 'document',
    opacity: 1,
  }
  const scene: GlassScene = { background: [1, 1, 1, 1], items: [sprite, media] }
  const renderer = createSceneRenderer(output)
  if (!renderer) throw new Error('Scene renderer could not initialize')
  let now = 100
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  return {
    gl,
    renderer,
    frame,
    scene,
    source,
    bitmap,
    sprite,
    media,
    advance: (milliseconds: number) => {
      now += milliseconds
    },
  }
}

afterEach(() => vi.restoreAllMocks())

describe('revisioned sprite uploads', () => {
  it('uploads a new detached sprite only when its pixels enter the sampled region', () => {
    const { gl, renderer, scene, frame, bitmap, sprite } = fixture()
    const samplingRegion = { x: 0, y: 0, width: 90, height: 32 }
    const card = { ...sprite, rect: { x: 12, y: 62, width: 20, height: 20 } }
    const uploads = () => gl.texImage2D.mock.calls.filter((call) => call.includes(bitmap))
    renderer.setScene({ ...scene, items: [card], samplingRegion, renderRegions: [samplingRegion] })
    expect(renderer.render(frame)).toBe(true)
    expect(uploads()).toHaveLength(0)
    expect(renderer.render({ ...frame, scrollY: 50 })).toBe(true)
    expect(uploads()).toHaveLength(1)
    expect(renderer.render({ ...frame, scrollY: 52 })).toBe(true)
    expect(uploads()).toHaveLength(1)
    renderer.dispose()
  })

  it('does not present a frame after a deferred upload failed', () => {
    const { gl, renderer, scene, frame, sprite } = fixture()
    const samplingRegion = { x: 0, y: 0, width: 90, height: 32 }
    renderer.setScene({ ...scene, items: [], samplingRegion })
    expect(renderer.render(frame)).toBe(true)
    renderer.setScene({
      ...scene,
      items: [sprite],
      samplingRegion,
      renderRegions: [samplingRegion],
    })
    gl.getError.mockReturnValue(1282)
    expect(renderer.render(frame)).toBe(false)
    renderer.dispose()
  })

  it('keeps eager validation for masks, revisioned snapshots and shared bitmaps', () => {
    const { gl, renderer, scene, sprite, bitmap } = fixture()
    if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
    const samplingRegion = { x: 0, y: 70, width: 90, height: 20 }
    const group: SceneItem = {
      kind: 'opacity-group',
      opacity: 0.8,
      rect: sprite.rect,
      space: sprite.space,
      items: [sprite],
      mask: { bitmap, space: sprite.space, rect: sprite.rect },
    }
    const set = (items: SceneItem[]) => {
      gl.texImage2D.mockClear()
      renderer.setScene({ ...scene, items, samplingRegion, renderRegions: [samplingRegion] })
    }
    const uploads = () => gl.texImage2D.mock.calls.filter((call) => call.includes(bitmap))
    set([sprite])
    expect(uploads()).toHaveLength(0)
    set([sprite, group])
    expect(uploads()).toHaveLength(1)
    set([{ ...sprite, revision: 1 }])
    expect(gl.texSubImage2D.mock.calls.some((call) => call.includes(bitmap))).toBe(true)
    bitmap.width = 0
    expect(() => set([sprite])).toThrow('Scene bitmap exceeds texture limits')
    renderer.dispose()
  })

  it('reuses the GPU texture and updates only changed revisions', () => {
    const { gl, renderer, scene, bitmap, sprite } = fixture()
    if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
    const first = { ...sprite, revision: 0 }
    renderer.setScene({ ...scene, items: [first] })
    const allocations = gl.createTexture.mock.calls.length
    gl.texImage2D.mockClear()
    gl.texSubImage2D.mockClear()
    gl.deleteTexture.mockClear()
    renderer.setScene({ ...scene, items: [first] })
    expect(gl.texSubImage2D).not.toHaveBeenCalled()
    renderer.setScene({ ...scene, items: [{ ...first, revision: 1 }] })
    expect(gl.texSubImage2D.mock.calls.filter((call) => call.includes(bitmap))).toHaveLength(1)
    expect(gl.texImage2D).not.toHaveBeenCalled()
    expect(gl.createTexture).toHaveBeenCalledTimes(allocations)
    expect(gl.deleteTexture).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('reallocates storage on resize while preserving the texture', () => {
    const { gl, renderer, scene, bitmap, sprite } = fixture()
    if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
    renderer.setScene({ ...scene, items: [{ ...sprite, revision: 0 }] })
    const allocations = gl.createTexture.mock.calls.length
    bitmap.width = 24
    gl.texImage2D.mockClear()
    gl.texSubImage2D.mockClear()
    gl.deleteTexture.mockClear()
    renderer.setScene({ ...scene, items: [{ ...sprite, revision: 1 }] })
    expect(gl.texImage2D.mock.calls.filter((call) => call.includes(bitmap))).toHaveLength(1)
    expect(gl.texSubImage2D).not.toHaveBeenCalled()
    expect(gl.createTexture).toHaveBeenCalledTimes(allocations)
    expect(gl.deleteTexture).not.toHaveBeenCalled()
    renderer.dispose()
  })

  it('rejects conflicting revisions in nested groups and unversioned aliases', () => {
    for (const nestedRevision of [1, undefined]) {
      vi.restoreAllMocks()
      const { renderer, scene, sprite } = fixture()
      if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
      const nestedSprite =
        nestedRevision === undefined ? sprite : { ...sprite, revision: nestedRevision }
      const group: SceneItem = {
        kind: 'filtered-group',
        rect: { x: 0, y: 0, width: 40, height: 40 },
        sourceRect: { x: 0, y: 0, width: 40, height: 40 },
        space: 'document',
        opacity: 1,
        sigma: 1,
        rasterScale: 1,
        items: [nestedSprite],
      }
      expect(() =>
        renderer.setScene({ ...scene, items: [{ ...sprite, revision: 0 }, group] })
      ).toThrow('Conflicting scene bitmap revisions')
      renderer.dispose()
    }
  })

  it.each([-1, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid revision %s',
    (revision) => {
      const { renderer, scene, sprite } = fixture()
      if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
      expect(() => renderer.setScene({ ...scene, items: [{ ...sprite, revision }] })).toThrow(
        'Invalid scene bitmap revision'
      )
      renderer.dispose()
    }
  )

  it('polls an unchecked last revision upload without forcing synchronous checks every frame', () => {
    const { gl, renderer, scene, sprite, frame, advance } = fixture()
    if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
    renderer.setScene({ ...scene, items: [{ ...sprite, revision: 0 }] })
    expect(renderer.render(frame)).toBe(true)
    gl.getError.mockClear()
    for (let revision = 1; revision <= 3; revision++) {
      advance(16)
      renderer.setScene({ ...scene, items: [{ ...sprite, revision }] })
    }
    expect(gl.getError).not.toHaveBeenCalled()
    gl.getError.mockReturnValue(1282)
    advance(2000)
    expect(renderer.render(frame)).toBe(false)
    expect(gl.getError).toHaveBeenCalledTimes(1)
    renderer.dispose()
  })

  it('fails closed when a revision update throws during upload', () => {
    const { gl, renderer, scene, sprite, frame } = fixture()
    if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
    renderer.setScene({ ...scene, items: [{ ...sprite, revision: 0 }] })
    gl.texSubImage2D.mockImplementation(() => {
      throw new Error('Upload rejected')
    })
    expect(() => renderer.setScene({ ...scene, items: [{ ...sprite, revision: 1 }] })).toThrow(
      'Upload rejected'
    )
    expect(renderer.render(frame)).toBe(false)
    renderer.dispose()
  })

  it('rejects conflicting revisions through nested clip groups', () => {
    const { renderer, scene, sprite } = fixture()
    if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
    const clip = {
      rect: { x: 0, y: 0, width: 40, height: 40 },
      space: 'document' as const,
      radius: 0,
    }
    const group: SceneItem = {
      kind: 'filtered-group',
      rect: { x: 0, y: 0, width: 50, height: 50 },
      sourceRect: { x: 0, y: 0, width: 40, height: 40 },
      space: 'document',
      opacity: 1,
      sigma: 1,
      rasterScale: 1,
      items: [
        {
          kind: 'clip-group',
          rect: { x: 0, y: 0, width: 40, height: 40 },
          sourceRect: { x: 0, y: 0, width: 40, height: 40 },
          space: 'document',
          opacity: 1,
          rasterScale: 1,
          clips: [clip],
          items: [{ ...sprite, revision: 2 }],
        },
      ],
    }
    expect(() =>
      renderer.setScene({ ...scene, items: [{ ...sprite, revision: 1 }, group] })
    ).toThrow('Conflicting scene bitmap revisions')
    renderer.dispose()
  })

  it('retains immutable and connected canvas behavior', () => {
    const { gl, renderer, scene, bitmap, sprite } = fixture()
    if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
    renderer.setScene({ ...scene, items: [sprite] })
    gl.texImage2D.mockClear()
    gl.texSubImage2D.mockClear()
    renderer.setScene({ ...scene, items: [sprite] })
    expect(gl.texImage2D).not.toHaveBeenCalled()
    expect(gl.texSubImage2D).not.toHaveBeenCalled()
    document.body.appendChild(bitmap)
    renderer.setScene({ ...scene, items: [sprite] })
    expect(gl.texImage2D.mock.calls.some((call) => call.includes(bitmap))).toBe(true)
    bitmap.remove()
    renderer.dispose()
  })
})
