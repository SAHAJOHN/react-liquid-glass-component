import { afterEach, describe, expect, it, vi } from 'vitest'
import { paintSubtreeMask } from '../scene/subtree-mask'

function renderMask(value: string) {
  const stops: Array<[number, string]> = []
  const context = {
    createLinearGradient: () => ({
      addColorStop: (position: number, color: string) => stops.push([position, color]),
    }),
    fillStyle: '',
    fillRect: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  const style = document.createElement('div').style
  Object.defineProperty(style, 'maskImage', { value, writable: true, configurable: true })
  return { bitmap: paintSubtreeMask(style, 200, 100, 1), stops }
}

afterEach(() => vi.restoreAllMocks())

describe('gradient mask implicit stop positions', () => {
  it('uses zero for the implicit first stop in the Orchard mobile gradient', () => {
    const { bitmap, stops } = renderMask('linear-gradient(rgba(0, 0, 0, 0), rgb(0, 0, 0) 8%)')
    expect(bitmap?.width).toBe(1)
    expect(bitmap?.height).toBe(100)
    expect(stops).toEqual([
      [0, 'rgba(0, 0, 0, 0)'],
      [0.08, 'rgba(0, 0, 0, 1)'],
    ])
  })

  it('uses the gradient endpoints when both stops are implicit', () => {
    const { stops } = renderMask('linear-gradient(to right, transparent, black)')
    expect(stops).toEqual([
      [0, 'rgba(0, 0, 0, 0)'],
      [1, 'rgba(0, 0, 0, 1)'],
    ])
  })

  it('evenly distributes consecutive unspecified stops between explicit positions', () => {
    const { stops } = renderMask(
      'linear-gradient(to right, black 20%, transparent, black, transparent 80%, black)'
    )
    expect(stops).toHaveLength(5)
    const expectedPositions = [0.2, 0.4, 0.6, 0.8, 1]
    expectedPositions.forEach((position, index) => {
      expect(stops[index]?.[0]).toBeCloseTo(position)
    })
    expect(stops.map(([, color]) => color)).toEqual([
      'rgba(0, 0, 0, 1)',
      'rgba(0, 0, 0, 0)',
      'rgba(0, 0, 0, 1)',
      'rgba(0, 0, 0, 0)',
      'rgba(0, 0, 0, 1)',
    ])
  })

  it('preserves equal explicit positions when distributing implicit stops', () => {
    const { stops } = renderMask('linear-gradient(black 50%, transparent, black 50%)')
    expect(stops.map(([position]) => position)).toEqual([0.5, 0.5, 0.5])
  })

  it('supports browser-serialized horizontal gradients with partial alpha', () => {
    const { bitmap, stops } = renderMask(
      'linear-gradient(90deg, rgba(0, 0, 0, 0.25), rgb(0, 0, 0) 65%, transparent)'
    )
    expect([bitmap?.width, bitmap?.height]).toEqual([200, 1])
    expect(stops).toEqual([
      [0, 'rgba(0, 0, 0, 0.25)'],
      [0.65, 'rgba(0, 0, 0, 1)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ])
  })

  it.each([
    'linear-gradient(transparent, rgb(255, 0, 0) 8%)',
    'linear-gradient(transparent, black 70%, black, transparent 20%)',
    'linear-gradient(transparent, black var(--stop))',
    'linear-gradient(transparent 0% 10%, black)',
    'linear-gradient(transparent, black 110%)',
  ])('still rejects unsupported or ambiguous syntax: %s', (value) => {
    expect(renderMask(value).bitmap).toBeNull()
  })
})
