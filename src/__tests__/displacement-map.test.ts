import { describe, expect, it, vi } from 'vitest'
import { createDisplacementMapSvg } from '../displacement-map'
import { measurePseudoBox } from '../scene/paint-pseudo'

const base = {
  borderRadius: 20,
  borderWidth: 0.1,
  brightness: 50,
  opacity: 0.9,
  mixBlendMode: 'difference',
}

describe('displacement map blur filter', () => {
  it('uses an SVG blur filter primitive for positive blur', () => {
    const svg = createDisplacementMapSvg(160, 80, { ...base, blur: 7 })
    expect(svg).toContain('<feGaussianBlur stdDeviation="7"/>')
    expect(svg).toContain('filter="url(#blur)"')
    expect(svg).not.toContain('style="filter:blur')
  })

  it('omits the blur filter when blur is zero', () => {
    const svg = createDisplacementMapSvg(160, 80, { ...base, blur: 0 })
    expect(svg).not.toContain('feGaussianBlur')
    expect(svg).not.toContain('filter="url(#blur)"')
    expect(svg).not.toContain('style="filter:blur')
  })

  it('clamps negative blur to zero', () => {
    const svg = createDisplacementMapSvg(160, 80, { ...base, blur: -4 })
    expect(svg).not.toContain('feGaussianBlur')
    expect(svg).not.toContain('filter="url(#blur)"')
  })
})

describe('image pseudo-element guard', () => {
  it('treats pseudo-elements on replaced images as absent', () => {
    const image = document.createElement('img')
    const read = vi.fn(
      () =>
        ({
          content: '""',
          display: 'inline',
          position: 'static',
        }) as unknown as CSSStyleDeclaration
    )
    expect(measurePseudoBox(image, '::before', read)).toEqual({ status: 'none' })
    expect(read).not.toHaveBeenCalled()
  })
})
