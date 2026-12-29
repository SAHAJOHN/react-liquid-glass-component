import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isBasicClipCandidate,
  paintClipPathPlan,
  parseBasicClip,
  parseClipPathMaskShape,
  parseClipPathPlan,
  parsePathData,
  resolveClipLength,
} from '../scene/clip-shapes'

function style(input: Record<string, string> = {}): CSSStyleDeclaration {
  const values: Record<string, string> = {
    clipPath: 'none',
    clip: 'auto',
    position: 'static',
    ...input,
  }
  return new Proxy(document.createElement('div').style, {
    get(target, name) {
      if (name in values) return values[name as string]
      return Reflect.get(target, name)
    },
  })
}

describe('basic clip shapes', () => {
  it('parses inset with shorthand offsets and a uniform round radius', () => {
    expect(parseBasicClip(style({ clipPath: 'inset(10px 20px round 4px)' }), 200, 100)).toEqual({
      rect: { x: 20, y: 10, width: 160, height: 80 },
      radius: 4,
      notation: 'inset',
    })
  })

  it('resolves percentage inset values against width and height', () => {
    expect(parseBasicClip(style({ clipPath: 'inset(10% 5%)' }), 200, 100)).toEqual({
      rect: { x: 10, y: 10, width: 180, height: 80 },
      radius: 0,
      notation: 'inset',
    })
  })

  it('parses circle radius and position into a square rounded clip', () => {
    expect(parseBasicClip(style({ clipPath: 'circle(25% at 50% 50%)' }), 200, 200)).toEqual({
      rect: { x: 50, y: 50, width: 100, height: 100 },
      radius: 50,
      notation: 'circle',
    })
    expect(
      parseBasicClip(style({ clipPath: 'circle(closest-side at 25% 50%)' }), 200, 200)
    ).toEqual({
      rect: { x: 0, y: 50, width: 100, height: 100 },
      radius: 50,
      notation: 'circle',
    })
  })

  it('parses legacy absolute clip rectangles and auto edges', () => {
    expect(
      parseBasicClip(
        style({ position: 'absolute', clip: 'rect(10px, 160px, 70px, 20px)' }),
        200,
        100
      )
    ).toEqual({
      rect: { x: 20, y: 10, width: 140, height: 60 },
      radius: 0,
      notation: 'rect',
    })
    expect(
      parseBasicClip(
        style({ position: 'absolute', clip: 'rect(auto, auto, auto, auto)' }),
        200,
        100
      )
    ).toEqual({
      rect: { x: 0, y: 0, width: 200, height: 100 },
      radius: 0,
      notation: 'rect',
    })
  })

  it('rejects unsupported clip-path shapes and reports candidates accurately', () => {
    expect(parseBasicClip(style({ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }), 100, 100)).toBe(
      'unsupported'
    )
    expect(parseBasicClip(style({ clipPath: 'ellipse(50% 50%)' }), 100, 100)).toBe('unsupported')
    expect(isBasicClipCandidate(style({ clipPath: 'inset(10px)' }))).toBe(true)
    expect(isBasicClipCandidate(style({ clipPath: 'circle(50%)' }))).toBe(true)
    expect(isBasicClipCandidate(style({ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }))).toBe(true)
    expect(isBasicClipCandidate(style({ clipPath: 'path("M 0 0 L 10 0")' }))).toBe(false)
    expect(
      parseClipPathMaskShape(style({ clipPath: 'ellipse(40px 30px at 50% 50%)' }), 200, 200)
    ).toMatchObject({ kind: 'ellipse', rect: { cx: 100, cy: 100, rx: 40, ry: 30 } })
    expect(
      parseClipPathMaskShape(style({ clipPath: 'polygon(50% 0%, 100% 100%, 0% 100%)' }), 200, 200)
    ).toMatchObject({ kind: 'polygon', rule: 'nonzero' })
    expect(
      isBasicClipCandidate(style({ position: 'absolute', clip: 'rect(0px, 10px, 10px, 0px)' }))
    ).toBe(true)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

function paintContext() {
  const context = {
    fillStyle: '',
    setTransform: vi.fn(),
    scale: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    ellipse: vi.fn(),
    arc: vi.fn(),
    closePath: vi.fn(),
    rect: vi.fn(),
    fill: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  return context
}

describe('clip length expressions', () => {
  it('resolves calc, min, max and clamp arithmetic', () => {
    expect(resolveClipLength('calc(100px / 4)', 100)).toBe(25)
    expect(resolveClipLength('calc(10px * 2 + 5px)', 100)).toBe(25)
    expect(resolveClipLength('calc((10px + 5px) * 2)', 100)).toBe(30)
    expect(resolveClipLength('calc(100% - 10px)', 200)).toBe(190)
    expect(resolveClipLength('min(20px, 10%)', 200)).toBe(20)
    expect(resolveClipLength('max(10px, 25%)', 200)).toBe(50)
    expect(resolveClipLength('clamp(5px, 50%, 30px)', 100)).toBe(30)
    expect(resolveClipLength('clamp(5px, 2%, 30px)', 1000)).toBe(20)
  })

  it('rejects unsafe or unsupported length expressions', () => {
    expect(resolveClipLength('calc(10px + 5)', 100)).toBeNull()
    expect(resolveClipLength('calc(10px / 0)', 100)).toBeNull()
    expect(resolveClipLength('calc(10px * 2px)', 100)).toBeNull()
    expect(resolveClipLength('10em', 100)).toBeNull()
    expect(resolveClipLength('var(--x)', 100)).toBeNull()
    expect(resolveClipLength('calc(10px', 100)).toBeNull()
    expect(resolveClipLength('-10px', 100)).toBeNull()
    expect(resolveClipLength('-10px', 100, Number.NEGATIVE_INFINITY)).toBe(-10)
    expect(resolveClipLength('10', 100)).toBeNull()
    expect(resolveClipLength('0', 100)).toBe(0)
  })

  it('applies length expressions inside basic inset and circle', () => {
    expect(parseBasicClip(style({ clipPath: 'inset(calc(10px + 5%))' }), 200, 100)).toEqual({
      rect: { x: 20, y: 15, width: 160, height: 70 },
      radius: 0,
      notation: 'inset',
    })
    expect(parseBasicClip(style({ clipPath: 'inset(max(10px, 25%))' }), 200, 100)).toEqual({
      rect: { x: 50, y: 25, width: 100, height: 50 },
      radius: 0,
      notation: 'inset',
    })
    expect(parseBasicClip(style({ clipPath: 'inset(clamp(5px, 50%, 30px))' }), 200, 100)).toEqual({
      rect: { x: 30, y: 30, width: 140, height: 40 },
      radius: 0,
      notation: 'inset',
    })
    expect(
      parseBasicClip(style({ clipPath: 'circle(40px at calc(50% - 10px) 50%)' }), 200, 200)
    ).toEqual({
      rect: { x: 50, y: 60, width: 80, height: 80 },
      radius: 40,
      notation: 'circle',
    })
    expect(parseBasicClip(style({ clipPath: 'inset(calc(10px + 5))' }), 200, 100)).toBe(
      'unsupported'
    )
    expect(parseBasicClip(style({ clipPath: 'inset(10em)' }), 200, 100)).toBe('unsupported')
    expect(parseBasicClip(style({ clipPath: 'inset(var(--x))' }), 200, 100)).toBe('unsupported')
  })
})

describe('unified clip path plans', () => {
  it('parses modern rect() and xywh() including percentages and negative origins', () => {
    expect(
      parseClipPathPlan(style({ clipPath: 'rect(10px 160px 70px 20px)' }), 200, 100)
    ).toMatchObject({
      kind: 'rect',
      status: 'ready',
      rect: { x: 20, y: 10, width: 140, height: 60 },
      radius: 0,
    })
    expect(parseClipPathPlan(style({ clipPath: 'rect(10% 80% 90% 10%)' }), 200, 100)).toMatchObject(
      {
        rect: { x: 20, y: 10, width: 140, height: 80 },
      }
    )
    expect(
      parseClipPathPlan(style({ clipPath: 'xywh(10% 20px 50% 40px)' }), 200, 100)
    ).toMatchObject({
      kind: 'xywh',
      rect: { x: 20, y: 20, width: 100, height: 40 },
    })
    expect(
      parseClipPathPlan(style({ clipPath: 'xywh(-10px 0 50px 50px)' }), 200, 100)
    ).toMatchObject({
      rect: { x: -10, y: 0, width: 50, height: 50 },
    })
    expect(parseClipPathPlan(style({ clipPath: 'xywh(0 0 -10px 50px)' }), 200, 100)).toMatchObject({
      status: 'unsupported',
    })
    expect(parseClipPathPlan(style({ clipPath: 'rect(10px 20px)' }), 200, 100)).toMatchObject({
      status: 'unsupported',
    })
    expect(isBasicClipCandidate(style({ clipPath: 'rect(0 10px 10px 0)' }))).toBe(true)
    expect(isBasicClipCandidate(style({ clipPath: 'xywh(0 0 10px 10px)' }))).toBe(true)
    expect(parseBasicClip(style({ clipPath: 'xywh(10px 10px 50px 40px)' }), 200, 100)).toEqual({
      rect: { x: 10, y: 10, width: 50, height: 40 },
      radius: 0,
      notation: 'rect',
    })
  })

  it('parses per-corner and elliptical round radii in the unified plan only', () => {
    const inset = parseClipPathPlan(style({ clipPath: 'inset(10px round 4px 8px)' }), 200, 100)
    expect(inset).toMatchObject({
      kind: 'inset',
      status: 'ready',
      rect: { x: 10, y: 10, width: 180, height: 80 },
      radii: [
        [4, 4],
        [8, 8],
        [4, 4],
        [8, 8],
      ],
    })
    expect(inset.radius).toBeUndefined()
    expect(parseBasicClip(style({ clipPath: 'inset(10px round 4px 8px)' }), 200, 100)).toBe(
      'unsupported'
    )
    const elliptical = parseClipPathPlan(
      style({ clipPath: 'inset(0 round 10px / 20px)' }),
      200,
      100
    )
    expect(elliptical.radii).toEqual([
      [10, 20],
      [10, 20],
      [10, 20],
      [10, 20],
    ])
    const uniform = parseClipPathPlan(style({ clipPath: 'inset(10px round 4px)' }), 200, 100)
    expect(uniform.radius).toBe(4)
    expect(uniform.radii).toEqual([
      [4, 4],
      [4, 4],
      [4, 4],
      [4, 4],
    ])
    const rectSlash = parseClipPathPlan(
      style({ clipPath: 'rect(0px 100px 100px 0px round 10px / 20px)' }),
      200,
      200
    )
    expect(rectSlash.radii).toEqual([
      [10, 20],
      [10, 20],
      [10, 20],
      [10, 20],
    ])
    const scaled = parseClipPathPlan(style({ clipPath: 'inset(0 round 80px)' }), 100, 50)
    expect(scaled.radius).toBe(25)
    expect(parseClipPathPlan(style({ clipPath: 'inset(0 round -4px)' }), 100, 100)).toMatchObject({
      status: 'unsupported',
    })
  })

  it('parses ellipse, polygon, legacy rect and none into unified plans', () => {
    expect(
      parseClipPathPlan(style({ clipPath: 'ellipse(40px 30px at 50% 50%)' }), 200, 200)
    ).toMatchObject({
      kind: 'ellipse',
      status: 'ready',
      ellipse: { cx: 100, cy: 100, rx: 40, ry: 30 },
      rect: { x: 60, y: 70, width: 80, height: 60 },
    })
    expect(
      parseClipPathPlan(style({ clipPath: 'polygon(evenodd, 0 0, 100% 0, 100% 100%)' }), 200, 200)
    ).toMatchObject({
      kind: 'polygon',
      rule: 'evenodd',
      points: [
        [0, 0],
        [200, 0],
        [200, 200],
      ],
    })
    expect(
      parseClipPathPlan(
        style({ position: 'absolute', clip: 'rect(10px, 160px, 70px, 20px)' }),
        200,
        100
      )
    ).toMatchObject({
      kind: 'rect',
      status: 'ready',
      rect: { x: 20, y: 10, width: 140, height: 60 },
    })
    expect(parseClipPathPlan(style({ clipPath: 'none' }), 100, 100)).toEqual({
      kind: 'none',
      status: 'ready',
    })
    expect(parseClipPathPlan(style({ clipPath: 'url(x.png)' }), 100, 100)).toMatchObject({
      status: 'unsupported',
    })
    expect(parseClipPathPlan(style({ clipPath: 'foo(1px)' }), 100, 100)).toMatchObject({
      status: 'unsupported',
    })
  })

  it('paints unified plans within bounds and rejects unsupported plans', () => {
    const context = paintContext()
    const inset = parseClipPathPlan(style({ clipPath: 'inset(10px round 4px)' }), 200, 100)
    const canvas = paintClipPathPlan(inset, 200, 100, 2)
    expect(canvas).toMatchObject({ width: 400, height: 200 })
    expect(context.translate).toHaveBeenCalledWith(10, 10)
    expect(context.fill).toHaveBeenCalledWith('nonzero')
    expect(paintClipPathPlan(inset, 5000, 10, 1)).toBeNull()
    expect(
      paintClipPathPlan(parseClipPathPlan(style({ clipPath: 'none' }), 100, 100), 100, 100, 1)
    ).toBeNull()
    expect(
      paintClipPathPlan(parseClipPathPlan(style({ clipPath: 'url(x.png)' }), 100, 100), 100, 100, 1)
    ).toBeNull()
  })
})

describe('bounded path() clipping', () => {
  it('parses absolute, relative, implicit and H/V commands', () => {
    expect(
      parseClipPathPlan(style({ clipPath: 'path("M 10 10 L 90 10 L 90 90 Z")' }), 100, 100)
    ).toMatchObject({
      kind: 'path',
      rule: 'nonzero',
      status: 'ready',
      path: [
        { type: 'move', x: 10, y: 10 },
        { type: 'line', x: 90, y: 10 },
        { type: 'line', x: 90, y: 90 },
        { type: 'close' },
      ],
    })
    expect(parsePathData('M0 0 100 0 100 100Z')).toEqual([
      { type: 'move', x: 0, y: 0 },
      { type: 'line', x: 100, y: 0 },
      { type: 'line', x: 100, y: 100 },
      { type: 'close' },
    ])
    expect(parsePathData('m 10 10 l 80 0 l 0 80 z')).toEqual([
      { type: 'move', x: 10, y: 10 },
      { type: 'line', x: 90, y: 10 },
      { type: 'line', x: 90, y: 90 },
      { type: 'close' },
    ])
    expect(parsePathData('M 10 10 H 90 V 90 Z')).toEqual([
      { type: 'move', x: 10, y: 10 },
      { type: 'line', x: 90, y: 10 },
      { type: 'line', x: 90, y: 90 },
      { type: 'close' },
    ])
    expect(parsePathData('M 10 10 h 80 v 80 z')?.[1]).toEqual({ type: 'line', x: 90, y: 10 })
  })

  it('resolves smooth curve reflections and packed arc flags', () => {
    expect(parsePathData('M 0 0 C 10 0 20 10 30 10 S 50 20 60 20')?.[2]).toEqual({
      type: 'curve',
      x1: 40,
      y1: 10,
      x2: 50,
      y2: 20,
      x: 60,
      y: 20,
    })
    expect(parsePathData('M 0 0 Q 10 10 20 0 T 40 0')?.[2]).toEqual({
      type: 'quadratic',
      x1: 30,
      y1: -10,
      x: 40,
      y: 0,
    })
    expect(parsePathData('M 0 0 A 5 5 0 0110 20')).toEqual([
      { type: 'move', x: 0, y: 0 },
      {
        type: 'arc',
        rx: 5,
        ry: 5,
        rotation: 0,
        largeArc: false,
        sweep: true,
        x: 10,
        y: 20,
      },
    ])
    expect(
      parseClipPathPlan(style({ clipPath: 'path(evenodd, "M0 0L10 0L10 10Z")' }), 100, 100)
    ).toMatchObject({ kind: 'path', rule: 'evenodd', status: 'ready' })
  })

  it('rejects malformed path data without partial segments', () => {
    expect(parsePathData('')).toBeNull()
    expect(parsePathData('M 10')).toBeNull()
    expect(parsePathData('M 10 10 X 5 5')).toBeNull()
    expect(parsePathData('M 10 10 L 20px 20')).toBeNull()
    expect(parsePathData('M 10% 10')).toBeNull()
    expect(parsePathData('M 10 10 L 20')).toBeNull()
    expect(parsePathData('10 10')).toBeNull()
    expect(parseClipPathPlan(style({ clipPath: 'path("M 10")' }), 100, 100)).toMatchObject({
      status: 'unsupported',
    })
    expect(parseClipPathPlan(style({ clipPath: 'path(10px)' }), 100, 100)).toMatchObject({
      status: 'unsupported',
    })
    expect(parseClipPathPlan(style({ clipPath: 'path("M0 0' }), 100, 100)).toMatchObject({
      status: 'unsupported',
    })
  })

  it('enforces the segment budget at the exact boundary', () => {
    expect(parsePathData(`M0 0${'L1 1'.repeat(8191)}`)?.length).toBe(8192)
    expect(parsePathData(`M0 0${'L1 1'.repeat(8192)}`)).toBeNull()
  })

  it('paints path segments and converts arcs to canvas ellipses', () => {
    const context = paintContext()
    const plan = parseClipPathPlan(
      style({ clipPath: 'path("M 10 10 L 90 10 L 90 90 Z")' }),
      100,
      100
    )
    expect(paintClipPathPlan(plan, 100, 100, 1)).not.toBeNull()
    expect(context.moveTo).toHaveBeenCalledWith(10, 10)
    expect(context.lineTo).toHaveBeenCalledWith(90, 10)
    expect(context.lineTo).toHaveBeenCalledWith(90, 90)
    expect(context.closePath).toHaveBeenCalled()
    expect(context.fill).toHaveBeenCalledWith('nonzero')

    const arcContext = paintContext()
    const arcPlan = parseClipPathPlan(
      style({ clipPath: 'path("M 0 0 A 50 50 0 0 1 100 0")' }),
      100,
      100
    )
    expect(paintClipPathPlan(arcPlan, 100, 100, 1)).not.toBeNull()
    const ellipseCall = arcContext.ellipse.mock.calls[0]
    expect(ellipseCall?.[0]).toBeCloseTo(50)
    expect(ellipseCall?.[1]).toBeCloseTo(0)
    expect(ellipseCall?.[2]).toBeCloseTo(50)
    expect(ellipseCall?.[7]).toBe(false)
    expect(arcContext.fill).toHaveBeenCalledWith('nonzero')
  })
})
