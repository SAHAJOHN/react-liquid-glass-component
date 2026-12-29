import { describe, expect, it } from 'vitest'
import {
  MAX_BACKDROP_FILTER_OPS,
  parseBackdropFilter,
  parseBackdropFilterChain,
} from '../scene/backdrop-filter'

describe('backdrop filter parsing', () => {
  it.each([
    ['blur(12px)', 12, 1, 1],
    [' blur(0px) saturate(1.8) brightness(1.1) ', 0, 1.8, 1.1],
    ['blur(1.5px) saturate(180%) brightness(120%)', 1.5, 1.8, 1.2],
    ['blur(2px) brightness(0.4)', 2, 1, 0.4],
    ['blur(2px) saturate(0)', 2, 0, 1],
    ['blur(.5px) saturate(1e+0) brightness(1e2%)', 0.5, 1, 1],
  ])('reads %s', (value, sigma, saturation, brightness) => {
    expect(parseBackdropFilter(value)).toEqual({ sigma, saturation, brightness })
  })

  it.each([
    '',
    'none',
    'blur(-1px)',
    'blur(1em)',
    'blur(201px)',
    'blur(1px) saturate(-1)',
    'blur(1px) saturate(401%)',
    'blur(1px) brightness(5)',
    'blur(1px) saturate(calc(2))',
    'blur(1px) brightness(1) saturate(1)',
    'blur(1px) contrast(1)',
    'url(#filter) saturate(1.8)',
    'blur(1px) saturate(Infinity)',
    'blur(1px) saturate(1) saturate(1)',
  ])('rejects unsupported or unsafe %s', (value) => {
    expect(parseBackdropFilter(value)).toBeNull()
  })
})

describe('backdrop filter chain parsing', () => {
  it('reads a blur-only chain', () => {
    expect(parseBackdropFilterChain('blur(12px)')).toEqual({ sigma: 12, ops: [] })
    expect(parseBackdropFilterChain('blur( 0px )')).toEqual({ sigma: 0, ops: [] })
  })

  it('preserves color operation order after the blur', () => {
    expect(parseBackdropFilterChain('blur(12px) brightness(1.1) saturate(1.8)')).toEqual({
      sigma: 12,
      ops: [
        { kind: 'brightness', amount: 1.1 },
        { kind: 'saturate', amount: 1.8 },
      ],
    })
    expect(
      parseBackdropFilterChain('blur(2px) saturate(50%) saturate(2) contrast(120%)')
    ).toEqual({
      sigma: 2,
      ops: [
        { kind: 'saturate', amount: 0.5 },
        { kind: 'saturate', amount: 2 },
        { kind: 'contrast', amount: 1.2 },
      ],
    })
  })

  it('reads every bounded color kind', () => {
    expect(
      parseBackdropFilterChain(
        'blur(4px) grayscale(100%) sepia(0.5) invert(25%) hue-rotate(90deg)'
      )
    ).toEqual({
      sigma: 4,
      ops: [
        { kind: 'grayscale', amount: 1 },
        { kind: 'sepia', amount: 0.5 },
        { kind: 'invert', amount: 0.25 },
        { kind: 'hue-rotate', amount: 90 },
      ],
    })
  })

  it.each([
    ['hue-rotate(90deg)', 90],
    ['hue-rotate(450deg)', 90],
    ['hue-rotate(-90deg)', 270],
    ['hue-rotate(0.25turn)', 90],
    ['hue-rotate(100grad)', 90],
    ['hue-rotate(1rad)', 57.2958],
    ['hue-rotate(90)', 90],
  ])('normalizes %s to %s degrees', (value, amount) => {
    expect(parseBackdropFilterChain(`blur(1px) ${value}`)).toEqual({
      sigma: 1,
      ops: [{ kind: 'hue-rotate', amount }],
    })
  })

  it('accepts the finite bounds exactly', () => {
    expect(parseBackdropFilterChain('blur(200px) saturate(4) brightness(400%) contrast(4)')).toEqual({
      sigma: 200,
      ops: [
        { kind: 'saturate', amount: 4 },
        { kind: 'brightness', amount: 4 },
        { kind: 'contrast', amount: 4 },
      ],
    })
    expect(parseBackdropFilterChain('blur(0px) grayscale(1) sepia(100%) invert(0)')).not.toBeNull()
  })

  it.each([
    '',
    'none',
    'saturate(2)',
    'saturate(2) blur(4px)',
    'blur(4px) blur(2px)',
    'blur(-1px)',
    'blur(1em)',
    'blur(201px)',
    'url(#filter) saturate(1.8)',
    'blur(1px) drop-shadow(0 0 2px black)',
    'blur(1px) saturate(calc(2))',
    'blur(1px) saturate(-1)',
    'blur(1px) saturate(401%)',
    'blur(1px) brightness(4.1)',
    'blur(1px) contrast(5)',
    'blur(1px) grayscale(101%)',
    'blur(1px) sepia(1.1)',
    'blur(1px) invert(-0.1)',
    'blur(1px) hue-rotate(Infinity)',
    'blur(1px) hue-rotate(NaN)',
    'blur(1px) saturate(1',
    'blur(1px)) saturate(1)',
    'blur(1px) saturate(1) garbage',
    `blur(1px) ${'saturate(1) '.repeat(MAX_BACKDROP_FILTER_OPS + 1)}`,
  ])('rejects unsupported or unsafe chain %s', (value) => {
    expect(parseBackdropFilterChain(value)).toBeNull()
  })

  it('accepts exactly the maximum number of operations', () => {
    const value = `blur(1px) ${'saturate(1) '.repeat(MAX_BACKDROP_FILTER_OPS)}`
    expect(parseBackdropFilterChain(value)?.ops).toHaveLength(MAX_BACKDROP_FILTER_OPS)
  })

  it('keeps the legacy parser behavior for extended chains', () => {
    expect(parseBackdropFilter('blur(12px) saturate(1.8) brightness(1.1)')).toEqual({
      sigma: 12,
      saturation: 1.8,
      brightness: 1.1,
    })
    expect(parseBackdropFilter('blur(1px) contrast(1)')).toBeNull()
    expect(parseBackdropFilter('blur(1px) brightness(1) saturate(1)')).toBeNull()
    expect(parseBackdropFilterChain('blur(1px) contrast(1)')).not.toBeNull()
    expect(parseBackdropFilterChain('blur(1px) brightness(1) saturate(1)')).not.toBeNull()
  })

  it('agrees with the legacy parser on the shared subset', () => {
    expect(parseBackdropFilterChain('blur(1.5px) saturate(180%) brightness(120%)')).toEqual({
      sigma: 1.5,
      ops: [
        { kind: 'saturate', amount: 1.8 },
        { kind: 'brightness', amount: 1.2 },
      ],
    })
    expect(parseBackdropFilterChain('blur(.5px) saturate(1e+0) brightness(1e2%)')).toEqual({
      sigma: 0.5,
      ops: [
        { kind: 'saturate', amount: 1 },
        { kind: 'brightness', amount: 1 },
      ],
    })
  })
})
