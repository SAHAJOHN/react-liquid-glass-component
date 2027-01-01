import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TabBar, type TabBarItem } from '../tab-bar'

const items: TabBarItem[] = [
  { value: 'showcase', label: 'Showcase' },
  { value: 'demo', label: 'Demo' },
  { value: 'scroll', label: 'ScrollEdge' },
]

describe('TabBar', () => {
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

  it('renders tablist roles, aria-selected and roving tabindex', () => {
    render(<TabBar items={items} defaultValue="demo" aria-label="Main" />)
    const tablist = screen.getByRole('tablist', { name: 'Main' })
    expect(tablist).toBeInTheDocument()
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[1]).toHaveAttribute('tabindex', '0')
    expect(tabs[0]).toHaveAttribute('tabindex', '-1')
  })

  it('supports LTR and RTL arrow keys with Home and End', () => {
    const onValueChange = vi.fn()
    const { rerender } = render(
      <TabBar items={items} defaultValue="showcase" onValueChange={onValueChange} aria-label="Main" />
    )
    const tablist = screen.getByRole('tablist', { name: 'Main' })
    const tabs = screen.getAllByRole('tab')
    tabs[0]?.focus()
    fireEvent.keyDown(tablist, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith('demo')
    expect(document.activeElement).toBe(tabs[1])
    fireEvent.keyDown(tablist, { key: 'End' })
    expect(onValueChange).toHaveBeenLastCalledWith('scroll')
    expect(document.activeElement).toBe(tabs[2])

    rerender(<TabBar items={items} defaultValue="showcase" dir="rtl" aria-label="MainRtl" />)
    cleanup()
    render(<TabBar items={items} defaultValue="showcase" dir="rtl" aria-label="MainRtl" />)
    const rtlList = screen.getByRole('tablist', { name: 'MainRtl' })
    const rtlTabs = screen.getAllByRole('tab')
    rtlTabs[0]?.focus()
    fireEvent.keyDown(rtlList, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(rtlTabs[2])
    expect(rtlTabs[2]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(rtlList, { key: 'Home' })
    expect(document.activeElement).toBe(rtlTabs[0])
  })

  it('renders navigation mode with href, custom link and aria-current', () => {
    function CustomLink(props: { href?: string; children?: ReactNode; [key: string]: unknown }) {
      const { children, ...rest } = props
      return (
        <a data-custom-link="true" {...rest}>
          {children}
        </a>
      )
    }
    const linked: TabBarItem[] = items.map((item) => ({ ...item, href: `/${item.value}` }))
    render(
      <TabBar
        items={linked}
        defaultValue="scroll"
        link={CustomLink}
        aria-label="Main navigation"
      />
    )
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(navigation).toBeInTheDocument()
    expect(document.querySelectorAll('[data-custom-link]')).toHaveLength(3)
    const links = screen.getAllByRole('link')
    expect(links[2]).toHaveAttribute('aria-current', 'page')
    expect(links[0]).toHaveAttribute('href', '/showcase')
  })

  it('keeps accessible names in icon mode', () => {
    const iconItems: TabBarItem[] = items.map((item) => ({
      ...item,
      icon: <svg aria-hidden="true" width="10" height="10" />,
    }))
    const { container } = render(<TabBar items={iconItems} defaultValue="demo" aria-label="Main" />)
    expect(container.querySelector('.liquid-glass-tab-bar--icons')).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Demo' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Showcase' })).toHaveAccessibleName('Showcase')
  })

  it('drags to select, respects controlled value and renders minimized state', () => {
    const onValueChange = vi.fn()
    const { rerender, container } = render(
      <TabBar items={items} value="showcase" onValueChange={onValueChange} aria-label="Main" />
    )
    const tablist = screen.getByRole('tablist', { name: 'Main' })
    const row = tablist
    vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 274, 62))
    fireEvent.pointerDown(row, {
      clientX: 20,
      clientY: 30,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
    })
    fireEvent.pointerMove(row, { clientX: 130, pointerId: 1, pointerType: 'mouse' })
    fireEvent.pointerUp(row, { clientX: 200, pointerId: 1, pointerType: 'mouse' })
    expect(onValueChange).toHaveBeenCalledWith('scroll')
    expect(screen.getByRole('tab', { name: 'Showcase' })).toHaveAttribute('aria-selected', 'true')

    rerender(
      <TabBar
        items={items}
        value="demo"
        minimized
        onValueChange={onValueChange}
        aria-label="Main"
      />
    )
    expect(container.querySelector('.liquid-glass-tab-bar')).toHaveAttribute('data-minimized')
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    expect(screen.getByRole('tab', { name: 'Demo' })).toHaveAttribute('aria-selected', 'true')
    expect(container.querySelector('.liquid-glass-tab-bar__lens')).toBeNull()
    expect(container.querySelector('.liquid-glass-tab-bar__label')).toBeNull()
  })

  it('clears the settled tint while dragging and restores it after alignment', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        frames.push(callback)
        return frames.length
      })
    )
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    const { container } = render(
      <TabBar items={items} defaultValue="showcase" aria-label="Main" />
    )
    const root = container.querySelector<HTMLElement>('.liquid-glass-tab-bar')
    const row = screen.getByRole('tablist')
    const selected = screen.getByRole('tab', { name: 'Showcase' })
    const tint = container.querySelector<HTMLElement>('.liquid-glass-tab-bar__tint-window')
    if (!root || !tint) throw new Error('TabBar elements missing')
    vi.spyOn(selected, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 62))
    vi.spyOn(tint, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 62))
    vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 274, 62))
    const flushFrame = () => {
      act(() => {
        const pending = frames.splice(0)
        for (const frame of pending) frame(16)
      })
    }
    flushFrame()
    expect(root).toHaveAttribute('data-tint-settled')

    fireEvent.pointerDown(row, {
      clientX: 20,
      clientY: 30,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
    })
    expect(root).not.toHaveAttribute('data-tint-settled')

    fireEvent.pointerUp(row, {
      clientX: 20,
      clientY: 30,
      pointerId: 1,
      pointerType: 'mouse',
    })
    flushFrame()
    expect(root).toHaveAttribute('data-tint-settled')
  })
})
