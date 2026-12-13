import { describe, expect, it } from 'vitest'
import { getGlassOnlyClip, type GlassOnlyPane } from '../scene/glass-only-clip'

const viewport = { width: 400, height: 800 }
const host = { x: 0, y: -200, width: 400, height: 1200 }
const pane = (
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): GlassOnlyPane => ({
  rect: { x, y, width, height },
  radius,
  roundness: 2,
  shadowFactor: 0,
})

describe('glass-only presentation clip', () => {
  it('clips to the enclosing rounded pane and follows its position and size', () => {
    expect(getGlassOnlyClip([pane(20, 700, 360, 70, 35)], viewport, host)).toEqual({
      status: 'ready',
      clipPath: 'inset(700px 20px 30px 20px round 35px)',
    })
    expect(getGlassOnlyClip([pane(30, 680, 340, 80, 40)], viewport, host)).toEqual({
      status: 'ready',
      clipPath: 'inset(680px 30px 40px 30px round 40px)',
    })
  })

  it('allows a rounded active indicator contained within the enclosing pill', () => {
    const outer = pane(20, 700, 360, 70, 35)
    const left = pane(24, 704, 114, 62, 31)
    const center = pane(143, 704, 114, 62, 31)
    const right = pane(262, 704, 114, 62, 31)
    for (const child of [left, center, right]) {
      expect(getGlassOnlyClip([outer, child], viewport, host).status).toBe('ready')
    }
  })

  it('clips disjoint or partially overlapping panes without exposing the gap', () => {
    const outer = pane(20, 700, 360, 70, 35)
    const disjoint = getGlassOnlyClip([outer, pane(0, 600, 15, 15, 0)], viewport, host)
    expect(disjoint.status).toBe('ready')
    if (disjoint.status === 'ready') {
      expect(disjoint.clipPath).toContain('M 0 600 H 15 V 615 H 0 Z')
      expect(disjoint.clipPath.match(/M /g)).toHaveLength(2)
    }
    const overlap = getGlassOnlyClip([outer, pane(20, 700, 40, 40, 0)], viewport, host)
    expect(overlap.status).toBe('ready')
    if (overlap.status === 'ready') expect(overlap.clipPath.match(/M /g)).toHaveLength(2)
  })

  it('rejects missing, invalid, unsupported, or out-of-bounds geometry', () => {
    expect(getGlassOnlyClip([], viewport, host).status).toBe('fallback')
    expect(getGlassOnlyClip([pane(20, 700, 0, 70, 0)], viewport, host).status).toBe('fallback')
    expect(getGlassOnlyClip([pane(-5, 700, 100, 70, 35)], viewport, host).status).toBe('fallback')
    expect(
      getGlassOnlyClip([{ ...pane(20, 700, 360, 70, 35), roundness: 5 }], viewport, host)
    ).toEqual({
      status: 'fallback',
      reason: 'Glass-only presentation requires shapeRoundness={2}.',
    })
    expect(
      getGlassOnlyClip([{ ...pane(20, 700, 360, 70, 35), shadowFactor: 15 }], viewport, host)
    ).toEqual({ status: 'fallback', reason: 'Glass-only presentation requires shadowFactor={0}.' })
  })

  it('optionally clips partially visible panes on each viewport edge without changing the curve', () => {
    const largerHost = { x: -200, y: -200, width: 800, height: 1200 }
    const cases = [
      { value: pane(20, -20, 100, 70, 35), expected: 'inset(-20px 280px 750px 20px round 35px)' },
      { value: pane(20, 770, 100, 70, 35), expected: 'inset(770px 280px -40px 20px round 35px)' },
      { value: pane(-20, 100, 100, 70, 35), expected: 'inset(100px 320px 630px -20px round 35px)' },
      { value: pane(380, 100, 100, 70, 35), expected: 'inset(100px -80px 630px 380px round 35px)' },
    ]
    for (const { value, expected } of cases) {
      expect(getGlassOnlyClip([value], viewport, largerHost).status).toBe('fallback')
      expect(getGlassOnlyClip([value], viewport, largerHost, true)).toEqual({
        status: 'ready',
        clipPath: expected,
      })
    }
  })

  it('keeps host containment, nonempty viewport intersection, and material checks when clipping is enabled', () => {
    const largerHost = { x: -200, y: -200, width: 800, height: 1200 }
    expect(getGlassOnlyClip([], viewport, largerHost, true).status).toBe('fallback')
    expect(getGlassOnlyClip([pane(20, -70, 100, 70, 35)], viewport, largerHost, true).status).toBe(
      'fallback'
    )
    expect(
      getGlassOnlyClip([pane(-201, 100, 100, 70, 35)], viewport, largerHost, true).status
    ).toBe('fallback')
    expect(
      getGlassOnlyClip(
        [{ ...pane(20, -20, 100, 70, 35), roundness: 3 }],
        viewport,
        largerHost,
        true
      ).status
    ).toBe('fallback')
    expect(
      getGlassOnlyClip(
        [{ ...pane(20, -20, 100, 70, 35), shadowFactor: 1 }],
        viewport,
        largerHost,
        true
      ).status
    ).toBe('fallback')
    expect(getGlassOnlyClip([pane(NaN, 100, 100, 70, 35)], viewport, largerHost, true).status).toBe(
      'fallback'
    )
  })

  it('supports multiple partially visible panes with the original union paths', () => {
    const largerHost = { x: -200, y: -200, width: 800, height: 1200 }
    const result = getGlassOnlyClip(
      [pane(-20, 100, 70, 70, 35), pane(360, 600, 70, 70, 35)],
      viewport,
      largerHost,
      true
    )
    expect(result.status).toBe('ready')
    if (result.status === 'ready') expect(result.clipPath.match(/M /g)).toHaveLength(2)
  })
})
