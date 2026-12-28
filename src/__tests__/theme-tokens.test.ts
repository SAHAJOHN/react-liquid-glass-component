import { describe, expect, it } from 'vitest'
import glassCss from '../styles/glass.css?inline'
import liquidGlass from '../LiquidGlass.tsx?raw'
import segmentedControl from '../segmented-control.tsx?raw'
import tabBar from '../tab-bar.tsx?raw'
import theme from '../segments/theme.ts?raw'

describe('public theme tokens', () => {
  it('declares the public token names with demo fallbacks', () => {
    for (const token of [
      '--liquid-glass-accent',
      '--liquid-glass-accent-contrast',
      '--liquid-glass-lens-tint',
      '--liquid-glass-radius',
      '--liquid-glass-shadow',
      '--liquid-glass-focus-ring',
      '--liquid-glass-tab-height',
      '--liquid-glass-segment-height',
    ]) {
      expect(glassCss).toContain(token)
    }
    expect(glassCss).toMatch(/--liquid-glass-accent:\s*#5ac8fa/)
    expect(glassCss).toMatch(/--liquid-glass-lens-tint:\s*rgba\(255,\s*255,\s*255,\s*0\.35\)/)
    expect(glassCss).toMatch(/color-scheme:\s*light dark/)
  })

  it('keeps runtime --glass variables separate from public tokens', () => {
    expect(liquidGlass).toContain("'--glass-base-radius'")
    expect(liquidGlass).not.toContain('--liquid-glass-accent')
    expect(glassCss).not.toMatch(/:root[^}]*--glass-base-radius/s)
  })

  it('consumes the public tokens in both packaged controls', () => {
    for (const [source, block] of [
      [segmentedControl, 'liquid-glass-segmented'],
      [tabBar, 'liquid-glass-tab-bar'],
    ] as const) {
      expect(source).toContain('useLensTint')
      expect(source).toContain('var(--liquid-glass-shadow')
      expect(source).toContain(block)
    }
    expect(theme).toContain("'--liquid-glass-lens-tint'")
    expect(glassCss).toMatch(/\.liquid-glass-segmented__tint[\s\S]*?var\(--liquid-glass-accent/)
    expect(glassCss).toMatch(/\.liquid-glass-tab-bar__tint[\s\S]*?var\(--liquid-glass-accent/)
    expect(glassCss).toMatch(/\.liquid-glass-segmented__option:focus-visible[\s\S]*?var\(--liquid-glass-focus-ring/)
    expect(glassCss).toMatch(/\.liquid-glass-segmented__lens[\s\S]*?var\(--liquid-glass-radius/)
    expect(glassCss).toContain('var(--liquid-glass-tab-height')
    expect(glassCss).toContain('var(--liquid-glass-segment-height')
  })
})
