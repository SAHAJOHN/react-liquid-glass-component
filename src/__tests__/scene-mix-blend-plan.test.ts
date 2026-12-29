import { describe, expect, it } from 'vitest'
import { mixBlendOperation, planMixBlend } from '../scene/mix-blend-plan'

describe('mix blend operation mapping', () => {
  it.each([
    ['normal', 'source-over'],
    ['multiply', 'multiply'],
    ['screen', 'screen'],
    ['overlay', 'overlay'],
    ['darken', 'darken'],
    ['lighten', 'lighten'],
    ['color-dodge', 'color-dodge'],
    ['color-burn', 'color-burn'],
    ['hard-light', 'hard-light'],
    ['soft-light', 'soft-light'],
    ['difference', 'difference'],
    ['exclusion', 'exclusion'],
    ['hue', 'hue'],
    ['saturation', 'saturation'],
    ['color', 'color'],
    ['luminosity', 'luminosity'],
  ])('maps %s to %s', (mode, operation) => {
    expect(mixBlendOperation(mode)).toBe(operation)
  })

  it.each([
    [' MULTIPLY ', 'multiply'],
    ['Overlay', 'overlay'],
  ])('normalizes case and surrounding space: %s', (mode, operation) => {
    expect(mixBlendOperation(mode)).toBe(operation)
  })

  it.each([
    '',
    'none',
    'inherit',
    'initial',
    'plus-lighter',
    'plus-darker',
    'source-over',
    'multiply screen',
    'multiply, screen',
    'multiply()',
  ])('rejects unproven blend mode %s', (mode) => {
    expect(mixBlendOperation(mode)).toBeNull()
  })
})

describe('mix blend planning', () => {
  it('accepts normal without an isolated backdrop or bounds proof', () => {
    expect(planMixBlend({ mode: 'normal', isolation: 'leaf', isolatedBackdrop: false })).toEqual({
      mode: 'normal',
      isolation: 'leaf',
      status: 'ready',
      operation: 'source-over',
    })
    expect(planMixBlend({ mode: 'normal', isolation: 'group', isolatedBackdrop: false })).toEqual({
      mode: 'normal',
      isolation: 'group',
      status: 'ready',
      operation: 'source-over',
    })
  })

  it('accepts an isolated leaf blend', () => {
    expect(
      planMixBlend({ mode: 'multiply', isolation: 'leaf', isolatedBackdrop: true })
    ).toEqual({ mode: 'multiply', isolation: 'leaf', status: 'ready', operation: 'multiply' })
  })

  it('keeps a non-isolated leaf blend on fallback', () => {
    expect(
      planMixBlend({ mode: 'screen', isolation: 'leaf', isolatedBackdrop: false })
    ).toEqual({
      mode: 'screen',
      isolation: 'leaf',
      status: 'unsupported',
      operation: null,
      reason: 'Blend requires an isolated backdrop',
    })
  })

  it('requires proven bounds for a group blend', () => {
    expect(
      planMixBlend({ mode: 'overlay', isolation: 'group', isolatedBackdrop: true })
    ).toEqual({
      mode: 'overlay',
      isolation: 'group',
      status: 'unsupported',
      operation: null,
      reason: 'Blend group exceeds safe size',
    })
    expect(
      planMixBlend({
        mode: 'overlay',
        isolation: 'group',
        isolatedBackdrop: true,
        bounded: true,
      })
    ).toEqual({
      mode: 'overlay',
      isolation: 'group',
      status: 'ready',
      operation: 'overlay',
    })
  })

  it('keeps an unbounded or non-isolated group blend on fallback', () => {
    expect(
      planMixBlend({
        mode: 'darken',
        isolation: 'group',
        isolatedBackdrop: false,
        bounded: true,
      }).status
    ).toBe('unsupported')
    expect(
      planMixBlend({
        mode: 'darken',
        isolation: 'group',
        isolatedBackdrop: false,
        bounded: false,
      }).reason
    ).toBe('Blend requires an isolated backdrop')
  })

  it('keeps unsupported modes on fallback even when isolated and bounded', () => {
    expect(
      planMixBlend({
        mode: 'plus-lighter',
        isolation: 'group',
        isolatedBackdrop: true,
        bounded: true,
      })
    ).toEqual({
      mode: 'plus-lighter',
      isolation: 'group',
      status: 'unsupported',
      operation: null,
      reason: "Unsupported mix-blend-mode 'plus-lighter'",
    })
  })

  it('rejects invalid runtime inputs', () => {
    expect(
      planMixBlend({
        mode: 'multiply',
        isolation: 'stack' as never,
        isolatedBackdrop: true,
      }).status
    ).toBe('unsupported')
    expect(mixBlendOperation(7 as never)).toBeNull()
    expect(
      planMixBlend({ mode: 7 as never, isolation: 'leaf', isolatedBackdrop: true }).reason
    ).toBe("Unsupported mix-blend-mode '(empty)'")
  })
})
