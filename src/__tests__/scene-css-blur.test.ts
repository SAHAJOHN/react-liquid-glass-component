import { describe, expect, it } from 'vitest'
import { parseCssBlur } from '../scene/css-blur'

describe('resolved CSS blur parsing', () => {
  it.each([
    ['blur(0px)', 0],
    ['blur(0e-7px)', 0],
    ['blur(1e-07px)', 0.0000001],
    ['blur(+2.5E+1px)', 25],
    ['blur(.25px)', 0.25],
    ['blur(64px)', 64],
  ])('accepts %s', (value, expected) => {
    expect(parseCssBlur(value)).toBe(expected)
  })

  it.each([
    'blur(-1px)',
    'blur(65px)',
    'blur(1e999px)',
    'blur(NaNpx)',
    'blur(2%)',
    'blur(1px) brightness(1)',
    'none',
  ])('rejects %s', (value) => {
    expect(parseCssBlur(value)).toBeNull()
  })
})
