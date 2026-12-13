import { afterEach, describe, expect, it, vi } from 'vitest'
import { samplingBoundaryChanged } from '../scene/sampling-boundary'
import type { SamplingWatch } from '../scene/types'

const region = { x: 100, y: 100, width: 100, height: 100 }
const outsets = { left: 5, top: 5, right: 5, bottom: 5 }

function fixture() {
  const host = document.createElement('div')
  const image = document.createElement('img')
  host.append(image)
  document.body.append(host)
  const bounds = vi.spyOn(image, 'getBoundingClientRect')
  return { host, image, bounds }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('sampling watch paint outsets', () => {
  it('detects entering and leaving through only the paint halo during scroll', () => {
    const { host, image, bounds } = fixture()
    const watch: SamplingWatch = { element: image, relation: 'outside', outsets }
    bounds.mockReturnValue(new DOMRect(70, 110, 20, 20))
    expect(samplingBoundaryChanged(host, [watch], region)).toBe(false)
    // Border box ends at x = 95, still outside the one-pixel safety margin.
    bounds.mockReturnValue(new DOMRect(75, 110, 20, 20))
    expect(samplingBoundaryChanged(host, [watch], region)).toBe(true)
    watch.relation = 'inside'
    expect(samplingBoundaryChanged(host, [watch], region)).toBe(false)
    bounds.mockReturnValue(new DOMRect(70, 110, 20, 20))
    expect(samplingBoundaryChanged(host, [watch], region)).toBe(true)
  })

  it('supports distinct viewport outsets and multiple sampling regions', () => {
    const { host, image, bounds } = fixture()
    bounds.mockReturnValue(new DOMRect(75, 110, 20, 20))
    const watch: SamplingWatch = {
      element: image,
      relation: 'inside',
      outsets: { left: 0, top: 0, right: 5, bottom: 0 },
    }
    expect(samplingBoundaryChanged(host, [watch], undefined, [region])).toBe(false)
    expect(
      samplingBoundaryChanged(host, [watch], undefined, [
        { x: 500, y: 500, width: 20, height: 20 },
        region,
      ])
    ).toBe(false)
    expect(
      samplingBoundaryChanged(host, [watch], undefined, [{ x: 500, y: 500, width: 20, height: 20 }])
    ).toBe(true)
  })

  it('keeps zero outsets and omitted outsets equivalent', () => {
    const { host, image, bounds } = fixture()
    bounds.mockReturnValue(new DOMRect(75, 110, 20, 20))
    expect(samplingBoundaryChanged(host, [{ element: image, relation: 'outside' }], region)).toBe(
      false
    )
    expect(
      samplingBoundaryChanged(
        host,
        [
          {
            element: image,
            relation: 'outside',
            outsets: { left: 0, right: -0, top: 0, bottom: 0 },
          },
        ],
        region
      )
    ).toBe(false)
  })

  it('fails closed for negative, nonfinite or overflowing outsets', () => {
    const { host, image, bounds } = fixture()
    bounds.mockReturnValue(new DOMRect(75, 110, 20, 20))
    for (const right of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const watch: SamplingWatch = {
        element: image,
        relation: 'outside',
        outsets: { ...outsets, right },
      }
      expect(samplingBoundaryChanged(host, [watch], region)).toBe(true)
    }
    const overflow: SamplingWatch = {
      element: image,
      relation: 'inside',
      outsets: { ...outsets, left: Number.MAX_VALUE, right: Number.MAX_VALUE },
    }
    expect(samplingBoundaryChanged(host, [overflow], region)).toBe(true)
  })

  it('fails closed for degenerate element bounds even with positive outsets', () => {
    const { host, image, bounds } = fixture()
    const watch: SamplingWatch = { element: image, relation: 'inside', outsets }
    bounds.mockReturnValue(new DOMRect(100, 100, 0, 20))
    expect(samplingBoundaryChanged(host, [watch], region)).toBe(true)
    bounds.mockReturnValue(new DOMRect(100, 100, -1, 20))
    expect(samplingBoundaryChanged(host, [watch], region)).toBe(true)
  })
})
