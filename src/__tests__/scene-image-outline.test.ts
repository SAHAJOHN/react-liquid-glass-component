import { afterEach, describe, expect, it, vi } from 'vitest'
import { inspectImageOutline, paintImageOutline } from '../scene/image-outline'

function fixture() {
  const root = document.createElement('div')
  const element = document.createElement('img')
  root.append(element)
  document.body.append(root)
  const style = element.style
  Object.assign(style, {
    outlineStyle: 'solid',
    outlineWidth: '8px',
    outlineOffset: '-4px',
    outlineColor: 'rgb(45, 95, 63)',
    visibility: 'visible',
    borderTopLeftRadius: '13px',
    borderTopRightRadius: '13px',
    borderBottomRightRadius: '13px',
    borderBottomLeftRadius: '13px',
  })
  return { root, element, style, width: 180, height: 100, ratio: 2 }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('image outline', () => {
  it('plans an opaque symmetric ring with enough transparent antialias padding', () => {
    const result = inspectImageOutline(fixture())
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') throw new Error('Expected a plan')
    expect(result.plan.outsets).toEqual({ left: 4.5, right: 4.5, top: 4.5, bottom: 4.5 })
    expect(result.plan.pixelWidth).toBe(378)
    expect(result.plan.pixelHeight).toBe(218)
  })

  it('encodes bitmap dependencies in the cache key but not element position', () => {
    const input = fixture()
    const first = inspectImageOutline(input)
    const moved = inspectImageOutline(input)
    const scaled = inspectImageOutline({ ...input, ratio: 3 })
    expect(first.status).toBe('ready')
    expect(moved.status).toBe('ready')
    expect(scaled.status).toBe('ready')
    if (first.status !== 'ready' || moved.status !== 'ready' || scaled.status !== 'ready')
      throw new Error('Expected plans')
    expect(first.plan.key).toBe(moved.plan.key)
    expect(first.plan.key).not.toBe(scaled.plan.key)
  })

  it('keeps bitmap and logical extents consistent for fractional sizes', () => {
    const result = inspectImageOutline({ ...fixture(), width: 180.1, height: 100.2, ratio: 1.5 })
    if (result.status !== 'ready') throw new Error('Expected a plan')
    expect(result.plan.width + result.plan.outsets.left + result.plan.outsets.right).toBeCloseTo(
      result.plan.pixelWidth / result.plan.ratio
    )
    expect(result.plan.height + result.plan.outsets.top + result.plan.outsets.bottom).toBeCloseTo(
      result.plan.pixelHeight / result.plan.ratio
    )
  })

  it('accepts a visible border because the box painter renders it separately', () => {
    const input = fixture()
    Object.assign(input.style, {
      borderTopWidth: '4px',
      borderRightWidth: '4px',
      borderBottomWidth: '4px',
      borderLeftWidth: '4px',
      borderStyle: 'solid',
      borderColor: 'rgb(45, 95, 63)',
    })
    expect(inspectImageOutline(input).status).toBe('ready')
  })

  it('fails closed for unproven outlines and focused or interactive content', () => {
    const input = fixture()
    input.style.outlineStyle = 'dashed'
    expect(inspectImageOutline(input).status).toBe('unsupported')
    input.style.outlineStyle = 'solid'
    input.style.outlineOffset = '-3px'
    expect(inspectImageOutline(input).status).toBe('unsupported')
    input.style.outlineOffset = '-4px'
    input.style.borderBottomRightRadius = '12px'
    expect(inspectImageOutline(input).status).toBe('unsupported')
    input.style.borderBottomRightRadius = '13px'
    input.style.transform = 'scale(2)'
    expect(inspectImageOutline(input).status).toBe('unsupported')
    input.style.transform = 'none'
    input.element.tabIndex = 0
    expect(inspectImageOutline(input).status).toBe('unsupported')
  })

  it('reports no outline without allocating a canvas', () => {
    const input = fixture()
    input.style.outlineStyle = 'none'
    const create = vi.spyOn(document, 'createElement')
    expect(inspectImageOutline(input)).toEqual({ status: 'none' })
    expect(create).not.toHaveBeenCalled()
  })

  it('fails closed when a 2D canvas cannot be obtained', () => {
    const result = inspectImageOutline(fixture())
    if (result.status !== 'ready') throw new Error('Expected a plan')
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(paintImageOutline(result.plan)).toBeNull()
  })
})
