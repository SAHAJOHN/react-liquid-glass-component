import { describe, expect, it } from 'vitest'
import liquidGlassSource from '../LiquidGlass.tsx?raw'
import packageJson from '../../package.json'

describe('package runtime contract', () => {
  it('ships zero runtime dependencies', () => {
    expect((packageJson as { dependencies?: Record<string, string> }).dependencies ?? {}).toEqual(
      {}
    )
  })

  it('keeps html2canvas out of the standalone source', () => {
    expect(liquidGlassSource).not.toMatch(/html2canvas/i)
  })
})
