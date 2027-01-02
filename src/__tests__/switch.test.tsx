import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Switch } from '../switch'
import { LiquidGlassSceneContext, type SceneController } from '../scene/context'

describe('Switch', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1))
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }))
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('renders a switch button with aria-checked and an on track color', () => {
    const { container } = render(
      <Switch defaultChecked aria-label="Glare follows mouse" onColor="#30d158" />
    )
    const button = screen.getByRole('switch', { name: 'Glare follows mouse' })
    expect(button).toHaveAttribute('aria-checked', 'true')
    expect(container.querySelector('.liquid-glass-switch')).toHaveClass(
      'liquid-glass-switch--on'
    )
    const track = container.querySelector<HTMLElement>('.liquid-glass-switch__track')
    expect(track?.style.backgroundColor).toBe('rgb(48, 209, 88)')
    const knob = container.querySelector<HTMLElement>('.liquid-glass-switch__knob')
    expect(knob?.style.transform).toContain('translateX(22px)')
  })

  it('toggles uncontrolled state and reports each change once', () => {
    const onCheckedChange = vi.fn()
    render(
      <Switch
        onCheckedChange={onCheckedChange}
        onColor="#30d158"
        offColor="#5a5a5e"
        aria-label="Toggle"
      />
    )
    const button = screen.getByRole('switch', { name: 'Toggle' })
    expect(button).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(button)
    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(onCheckedChange).toHaveBeenCalledTimes(1)
    expect(button).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(button)
    expect(onCheckedChange).toHaveBeenLastCalledWith(false)
    expect(onCheckedChange).toHaveBeenCalledTimes(2)
    expect(button).toHaveAttribute('aria-checked', 'false')
  })

  it('lets a controlled value win over internal changes', () => {
    const onCheckedChange = vi.fn()
    const { rerender } = render(
      <Switch checked={false} onCheckedChange={onCheckedChange} aria-label="Toggle" />
    )
    const button = screen.getByRole('switch', { name: 'Toggle' })
    fireEvent.click(button)
    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(button).toHaveAttribute('aria-checked', 'false')
    rerender(<Switch checked onCheckedChange={onCheckedChange} aria-label="Toggle" />)
    expect(button).toHaveAttribute('aria-checked', 'true')
  })

  it('commits a drag past the threshold and honours pointer cancel', () => {
    const onCheckedChange = vi.fn()
    const { container, rerender } = render(
      <Switch
        defaultChecked={false}
        onCheckedChange={onCheckedChange}
        aria-labelledby="switch-label"
      />
    )
    const root = container.querySelector<HTMLElement>('.liquid-glass-switch')
    const button = screen.getByRole('switch')
    if (!root || !button) throw new Error('Switch elements missing')
    expect(button).toHaveAttribute('aria-labelledby', 'switch-label')

    fireEvent.pointerDown(root, {
      clientX: 100,
      clientY: 20,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
    })
    fireEvent.pointerMove(root, { clientX: 140, pointerId: 1, pointerType: 'mouse' })
    fireEvent.pointerMove(root, { clientX: 140, pointerId: 1, pointerType: 'mouse' })
    fireEvent.pointerUp(root, { clientX: 140, pointerId: 1, pointerType: 'mouse' })
    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true')

    onCheckedChange.mockClear()
    fireEvent.pointerDown(root, {
      clientX: 100,
      clientY: 20,
      pointerId: 2,
      pointerType: 'mouse',
      button: 0,
    })
    fireEvent.pointerCancel(root, { clientX: 40, pointerId: 2, pointerType: 'mouse' })
    expect(onCheckedChange).not.toHaveBeenCalled()
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true')

    rerender(
      <Switch checked onCheckedChange={onCheckedChange} aria-labelledby="switch-label" />
    )
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  })

  it('supports the compact size and disabled state', () => {
    const onCheckedChange = vi.fn()
    const { container, rerender } = render(
      <Switch size="sm" disabled onCheckedChange={onCheckedChange} aria-label="Toggle" />
    )
    const root = container.querySelector<HTMLElement>('.liquid-glass-switch')
    const button = screen.getByRole('switch', { name: 'Toggle' })
    expect(root).toHaveClass('liquid-glass-switch--sm')
    expect(root).toHaveAttribute('aria-disabled', 'true')
    expect(button).toBeDisabled()
    fireEvent.click(button)
    fireEvent.pointerDown(root!, {
      clientX: 40,
      clientY: 20,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
    })
    expect(onCheckedChange).not.toHaveBeenCalled()

    rerender(<Switch size="sm" onCheckedChange={onCheckedChange} aria-label="Toggle" />)
    expect(button).not.toBeDisabled()
    fireEvent.click(button)
    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('applies the knob tint as standalone frost outside a scene', () => {
    const { container } = render(
      <Switch defaultChecked tint={{ r: 10, g: 20, b: 30 }} aria-label="Toggle" />
    )
    const knob = container.querySelector<HTMLElement>('.liquid-glass-switch__knob')
    expect(knob?.style.getPropertyValue('--glass-frost')).toBe('0.92')
    expect(knob?.style.getPropertyValue('--glass-color')).toBe('rgb(10, 20, 30)')
  })

  it('uses the homepage lift scale while pressed', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }))
    const { container } = render(<Switch defaultChecked aria-label="Toggle" />)
    const root = container.querySelector<HTMLElement>('.liquid-glass-switch')
    const knob = container.querySelector<HTMLElement>('.liquid-glass-switch__knob')
    if (!root || !knob) throw new Error('Switch elements missing')
    fireEvent.pointerDown(root, {
      clientX: 100,
      clientY: 20,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
    })
    expect(knob.style.transform).toMatch(/scale\(1\.5, 1\.64/)
  })

  it('scales size-dependent studio defaults for compact switches', () => {
    const register = vi.fn<SceneController['register']>(() => vi.fn())
    const controller: SceneController = {
      layered: false,
      register,
      update: vi.fn(),
      repaint: vi.fn(),
    }
    render(
      <LiquidGlassSceneContext.Provider value={controller}>
        <Switch size="sm" aria-label="Compact" />
      </LiquidGlassSceneContext.Provider>
    )
    expect(register).toHaveBeenCalledTimes(2)
    const studios = register.mock.calls.map(([, options]) => options.studio)
    const track = studios[0]
    const knob = studios[1]
    expect(track?.refThickness).toBeCloseTo(4.2, 5)
    expect(track?.refFresnelRange).toBeCloseTo(21, 5)
    expect(track?.glareRange).toBeCloseTo(21, 5)
    expect(track?.shadowExpand).toBeCloseTo(17.5, 5)
    expect(track?.shadowPosition).toEqual({ x: 0, y: -7 })
    expect(knob?.refThickness).toBeCloseTo(7, 5)
    expect(knob?.refFresnelRange).toBeCloseTo(21, 5)
  })

  it('keeps explicit glassProps overrides as authored', () => {
    const register = vi.fn<SceneController['register']>(() => vi.fn())
    const controller: SceneController = {
      layered: false,
      register,
      update: vi.fn(),
      repaint: vi.fn(),
    }
    render(
      <LiquidGlassSceneContext.Provider value={controller}>
        <Switch
          size="sm"
          aria-label="Compact"
          glassProps={{
            refThickness: 5,
            refFresnelRange: 40,
            shadowPosition: { x: 2, y: -4 },
          }}
        />
      </LiquidGlassSceneContext.Provider>
    )
    const track = register.mock.calls[0]?.[1]?.studio
    expect(track?.refThickness).toBe(5)
    expect(track?.refFresnelRange).toBe(40)
    expect(track?.shadowPosition).toEqual({ x: 2, y: -4 })
  })
})
