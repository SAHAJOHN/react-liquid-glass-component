import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SegmentedControl, type SegmentedControlItem } from '../segmented-control'

const items: SegmentedControlItem[] = [
  { value: 'light', label: 'Light' },
  { value: 'bold', label: 'Bold' },
  { value: 'max', label: 'Max' },
]

describe('SegmentedControl', () => {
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

  it('renders radiogroup and radio roles with roving tabindex', () => {
    render(<SegmentedControl items={items} defaultValue="bold" aria-label="Edge" />)
    const group = screen.getByRole('radiogroup', { name: 'Edge' })
    expect(group).toBeInTheDocument()
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(3)
    expect(radios[1]).toHaveAttribute('aria-checked', 'true')
    expect(radios[1]).toHaveAttribute('tabindex', '0')
    expect(radios[0]).toHaveAttribute('tabindex', '-1')
    expect(radios[2]).toHaveAttribute('tabindex', '-1')
  })

  it('selects once on click and pointer drag', () => {
    const onValueChange = vi.fn()
    render(<SegmentedControl items={items} defaultValue="bold" onValueChange={onValueChange} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }))
    expect(onValueChange).toHaveBeenLastCalledWith('light')
    expect(onValueChange).toHaveBeenCalledTimes(1)

    const group = screen.getByRole('radiogroup')
    vi.spyOn(group, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 174, 38))
    fireEvent.pointerDown(group, {
      clientX: 29,
      clientY: 19,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
    })
    fireEvent.pointerMove(group, { clientX: 100, pointerId: 1, pointerType: 'mouse' })
    fireEvent.pointerUp(group, { clientX: 145, pointerId: 1, pointerType: 'mouse' })
    expect(onValueChange).toHaveBeenLastCalledWith('max')
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('radio', { name: 'Max' })).toHaveAttribute('aria-checked', 'true')
  })

  it('moves focus and selection with the keyboard', () => {
    const onValueChange = vi.fn()
    render(
      <SegmentedControl
        items={items}
        defaultValue="light"
        onValueChange={onValueChange}
        aria-label="Edge"
      />
    )
    const group = screen.getByRole('radiogroup', { name: 'Edge' })
    const radios = screen.getAllByRole('radio')
    radios[0]?.focus()
    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith('bold')
    expect(document.activeElement).toBe(radios[1])
    expect(radios[1]).toHaveAttribute('aria-checked', 'true')
    fireEvent.keyDown(group, { key: 'End' })
    expect(onValueChange).toHaveBeenLastCalledWith('max')
    expect(document.activeElement).toBe(radios[2])
  })

  it('lets a controlled value win over internal changes', () => {
    const onValueChange = vi.fn()
    const { rerender } = render(
      <SegmentedControl items={items} value="bold" onValueChange={onValueChange} aria-label="Edge" />
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Max' }))
    expect(onValueChange).toHaveBeenCalledWith('max')
    expect(screen.getByRole('radio', { name: 'Bold' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Max' })).toHaveAttribute('aria-checked', 'false')
    rerender(<SegmentedControl items={items} value="max" onValueChange={onValueChange} aria-label="Edge" />)
    expect(screen.getByRole('radio', { name: 'Max' })).toHaveAttribute('aria-checked', 'true')
  })

  it('hides duplicate tint labels while accessible names remain', () => {
    render(<SegmentedControl items={items} defaultValue="bold" aria-label="Edge" />)
    const window = document.querySelector('.liquid-glass-segmented__tint-window')
    expect(window).toHaveAttribute('aria-hidden', 'true')
    expect(window?.querySelectorAll('.liquid-glass-segmented__tint-item')).toHaveLength(3)
    expect(screen.getByRole('radio', { name: 'Bold' })).toHaveAccessibleName('Bold')
    act(() => {
      screen.getByRole('radio', { name: 'Bold' }).click()
    })
    expect(screen.getByRole('radiogroup', { name: 'Edge' })).toBeInTheDocument()
  })
})
