'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import Link from 'next/link'
import styled from 'styled-components'
import { ArrowUpDown, CodeXml, Eye, Play } from 'lucide-react'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlass,
  type GlassStudioProps,
} from '@/components/liquid-glass-client'
import { colors, fontSize, fontWeight } from '@/lib/responsive'

const NavbarStyled = styled(LiquidGlass)`
  &.navbar {
    top: max(16px, env(safe-area-inset-top));
    left: max(16px, env(safe-area-inset-left));
    right: max(16px, env(safe-area-inset-right));
    max-width: 960px;
    margin-inline: auto;
    z-index: 100;
    min-width: 0;
  }

  & > .liquid-glass__content {
    display: block;
  }

  .navbar__inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    height: 62px;
    max-width: 1600px;
    margin: 0 auto;
    padding-left: 24px;
    padding-right: 24px;
  }

  .navbar__logo {
    flex-shrink: 0;
    color: ${colors.foreground};
    font-size: ${fontSize['2xl']};
    font-weight: ${fontWeight.bold};
    letter-spacing: -0.02em;
    line-height: 1.5;
    white-space: nowrap;
    padding: 4px 6px;
    margin-inline: -6px;
    border-radius: 6px;
  }

  .navbar__links {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .navbar__link,
  .navbar__toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    padding: 10px 12px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: ${colors.foreground};
    font: inherit;
    font-size: ${fontSize.sm};
    font-weight: ${fontWeight.medium};
    line-height: 1.5;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:hover {
      color: ${colors.foreground};
    }

    &:focus-visible {
      outline: 2px solid #b4eaff;
      outline-offset: 3px;
    }
  }

  .navbar__link[aria-current='page'] {
    color: ${colors.foreground};
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .navbar__toggle {
    display: none;
    min-width: 60px;
    border: 1px solid rgba(255, 255, 255, 0.5);
    color: ${colors.foreground};
    font-size: ${fontSize.base};

  }

  .navbar__mobile {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 16px 16px;
  }

  .navbar__mobile .navbar__link {
    justify-content: flex-start;
    width: 100%;
    font-size: ${fontSize.lg};
  }

  @media (min-width: 421px) and (max-width: 600px) {
    .navbar__inner {
      gap: 8px;
      padding-left: 12px;
      padding-right: 12px;
    }

    .navbar__link {
      padding-left: 8px;
      padding-right: 8px;
    }
  }

  @media (min-width: 421px) {
    .navbar__mobile {
      display: none;
    }
  }

  @media (max-width: 700px) {
    &.navbar {
      display: none;
    }
  }

  @media (max-width: 420px) {
    .navbar__links {
      display: none;
    }

    .navbar__toggle {
      display: inline-flex;
    }
  }
`

const pages = [{ id: 'showcase', href: '/', label: 'Showcase' }] as const

export type NavbarPage = 'showcase' | 'demo' | 'scroll-edge'

interface NavbarProps {
  current: NavbarPage
  settings?: GlassStudioProps
  convexity?: number
  glareAngleMode?: 'manual' | 'interactive'
  lensProfile?: 'studio' | 'ios'
  lensMaterial?: 'regular' | 'clear'
  onMenuOpenChange?: (open: boolean) => void
}

/** Render inside the page's LiquidGlassScene so navigation shares its renderer. */
const BottomNavStyled = styled.div`
  display: none;

  @media (max-width: 700px) {
    display: flex;
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    bottom: max(21px, env(safe-area-inset-bottom));
    z-index: 100;
    gap: 8px;
    align-items: center;
    justify-content: center;
    max-width: calc(100vw - 42px);
  }

  .bottom-tab__bar {
    width: min(274px, calc(100vw - 112px));
    transition: width 0.45s cubic-bezier(0.34, 1.3, 0.5, 1);
    touch-action: none;
  }

  .bottom-tab__bar > .liquid-glass__content {
    display: block;
  }

  .bottom-tab__row {
    position: relative;
    display: flex;
    height: 62px;
    padding: 4px;
  }

  .bottom-tab__pill {
    position: absolute;
    top: 4px;
    left: 4px;
    width: calc((min(274px, calc(100vw - 112px)) - 8px) / 3);
    height: 54px;
    pointer-events: none;
  }

  .bottom-tab__scale {
    position: relative;
  }

  .bottom-tab__lens {
    position: absolute;
    padding: 0;
  }

  .bottom-tab__lens > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .bottom-tab__item {
    position: relative;
    z-index: 1;
    flex: 1 1 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: ${colors.foregroundMuted};
    font-size: ${fontSize.xs};
    font-weight: ${fontWeight.medium};
    line-height: 1.2;
    text-decoration: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid #b4eaff;
      outline-offset: 3px;
    }
  }

  .bottom-tab__icon {
    display: inline-flex;
  }

  .bottom-tab__stack {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    width: 100%;
  }

  .bottom-tab__tint {
    position: absolute;
    border-radius: 9999px;
    overflow: hidden;
    color: #5ac8fa;
    pointer-events: none;
  }

  .bottom-tab__search {
    width: 62px;
    height: 62px;
    padding: 0;
    flex: none;
  }

  .bottom-tab__search > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .bottom-tab__search-link {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    color: ${colors.foreground};
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid #b4eaff;
      outline-offset: 3px;
    }
  }
`

function useSpring(targetValue: number, response: number, dampingRatio: number, initialValue = targetValue) {
  const [value, setValue] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? targetValue
      : initialValue
  )
  const springRef = useRef({ value: initialValue, velocity: 0, target: targetValue, response, dampingRatio })
  const frameRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    },
    []
  )

  useEffect(() => {
    const spring = springRef.current
    spring.target = targetValue
    spring.response = response
    spring.dampingRatio = dampingRatio
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spring.value = targetValue
      spring.velocity = 0
      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = null
          setValue(springRef.current.target)
        })
      }
      return
    }
    if (frameRef.current !== null) return
    let last = performance.now()
    const tick = (now: number) => {
      const current = springRef.current
      const dt = Math.min((now - last) / 1000, 0.032)
      last = now
      const omega = (2 * Math.PI) / current.response
      const steps = Math.max(1, Math.ceil(dt / 0.004))
      const stepDt = dt / steps
      for (let i = 0; i < steps; i += 1) {
        const acceleration = -omega * omega * (current.value - current.target) - 2 * current.dampingRatio * omega * current.velocity
        current.velocity += acceleration * stepDt
        current.value += current.velocity * stepDt
      }
      if (Math.abs(current.value - current.target) < 0.0005 && Math.abs(current.velocity) < 0.0005) {
        current.value = current.target
        current.velocity = 0
        frameRef.current = null
        setValue(current.target)
        return
      }
      setValue(current.value)
      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }, [targetValue, response, dampingRatio])

  return value
}

const bottomTabs = [
  { id: 'showcase', label: 'Showcase', Icon: Eye },
  { id: 'demo', label: 'Demo', Icon: Play },
  { id: 'scroll-edge', label: 'ScrollEdge', Icon: ArrowUpDown },
] as const

function BottomTabBar({
  current,
  settings,
  glareAngleMode,
  lensProfile,
  lensMaterial,
}: {
  current: NavbarPage
  settings: GlassStudioProps
  glareAngleMode: 'manual' | 'interactive'
  lensProfile: 'studio' | 'ios'
  lensMaterial: 'regular' | 'clear'
}) {
  const tabCount = bottomTabs.length
  const initialIndex = Math.max(
    0,
    bottomTabs.findIndex((tab) => tab.id === current)
  )
  const [selectedIndex, setSelectedIndex] = useState(initialIndex)
  const [pressed, setPressed] = useState(false)
  const [liftOn, setLiftOn] = useState(false)
  const [scrubbing, setScrubbing] = useState(false)
  const [settling, setSettling] = useState(false)
  const [scrubTargetX, setScrubTargetX] = useState<number | null>(null)
  const [minimized, setMinimized] = useState(false)
  const [barWidthPx, setBarWidthPx] = useState(274)
  const barRowRef = useRef<HTMLDivElement>(null)
  const downXRef = useRef(0)
  const downWasMinimizedRef = useRef(false)
  const lastScrollYRef = useRef(0)
  const liftStartRef = useRef(0)
  const liftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const pillX = useSpring(
    scrubTargetX ?? selectedIndex * 100,
    scrubbing ? 0.15 : settling ? 0.5 : 0.4,
    scrubbing || settling ? 1 : 0.85,
    initialIndex * 100
  )
  const lift = useSpring(liftOn ? 1 : 0, liftOn ? 0.23 : 0.5, liftOn ? 0.55 : 0.7, 0)
  const flex = useSpring(pressed ? 1.0488 : 1, pressed ? 0.314 : 0.36, pressed ? 0.625 : 0.6, 1)

  useEffect(
    () => () => {
      if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    },
    []
  )

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      const lastY = lastScrollYRef.current
      if (y === 0) setMinimized(false)
      else if (y > lastY + 24) setMinimized(true)
      else if (y < lastY - 24) setMinimized(false)
      lastScrollYRef.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const el = barRowRef.current
    if (!el) return
    const observer = new ResizeObserver(() => setBarWidthPx(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const scrubTargetFor = (clientX: number, rect: DOMRect) => {
    const innerWidth = rect.width - 8
    const itemWidth = innerWidth / tabCount
    const raw = clientX - rect.left - 4
    const lo = itemWidth / 2
    const hi = innerWidth - itemWidth / 2
    const over = raw < lo ? lo - raw : raw > hi ? raw - hi : 0
    const rubber = 12 * (1 - 1 / ((over * 0.55) / 12 + 1))
    const center = raw < lo ? lo - rubber : raw > hi ? hi + rubber : raw
    return ((center / itemWidth) - 0.5) * 100
  }

  const updateScrub = (clientX: number, rect: DOMRect) => {
    setScrubTargetX(scrubTargetFor(clientX, rect))
  }

  const onBarPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (minimized) {
      downWasMinimizedRef.current = true
      setMinimized(false)
      return
    }
    const rect = barRowRef.current?.getBoundingClientRect()
    if (!rect) return
    downXRef.current = event.clientX
    if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    liftStartRef.current = performance.now()
    setLiftOn(true)
    setPressed(true)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic pointers have nothing to capture.
    }
    const rel = (event.clientX - rect.left - 4) / (rect.width - 8)
    const idx = Math.min(tabCount - 1, Math.max(0, Math.floor(rel * tabCount)))
    if (idx !== selectedIndex) setScrubTargetX(scrubTargetFor(event.clientX, rect))
  }

  const onBarPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pressed) return
    const rect = barRowRef.current?.getBoundingClientRect()
    if (!rect) return
    if (!scrubbing) {
      if (Math.abs(event.clientX - downXRef.current) <= 8) return
      setScrubbing(true)
    }
    updateScrub(event.clientX, rect)
  }

  const endBarScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pressed && !downWasMinimizedRef.current) return
    setPressed(false)
    if (downWasMinimizedRef.current) {
      downWasMinimizedRef.current = false
      setScrubTargetX(null)
      return
    }
    if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    const remaining = Math.max(0, liftStartRef.current + 235 - performance.now())
    liftTimerRef.current = setTimeout(() => setLiftOn(false), remaining)
    if (event.type === 'pointerup') {
      const rect = barRowRef.current?.getBoundingClientRect()
      if (rect) {
        const rel = (event.clientX - rect.left - 4) / (rect.width - 8)
        const idx = Math.min(tabCount - 1, Math.max(0, Math.floor(rel * tabCount)))
        setSelectedIndex(idx)
        setSettling(true)
      }
    }
    if (!scrubbing) {
      setScrubTargetX(null)
      return
    }
    setScrubbing(false)
    setSettling(true)
    setScrubTargetX(null)
  }

  const nearestIndex = Math.min(tabCount - 1, Math.max(0, Math.round(pillX / 100)))

  return (
    <BottomNavStyled>
      <div className="bottom-tab__scale" style={{ transform: `scale(${flex})` }}>
      <LiquidGlass
        {...settings}
        lensProfile={lensProfile}
        lensMaterial={lensMaterial}
        shapeRadius={100}
        shapeRoundness={2}
        glareAngleMode={glareAngleMode}
        className="bottom-tab__bar"
        style={{
          width: minimized ? 62 : undefined,
        }}
      >
        <div
          ref={barRowRef}
          className="bottom-tab__row"
          role="tablist"
          aria-label="Main navigation"
          onPointerDown={onBarPointerDown}
          onPointerMove={onBarPointerMove}
          onPointerUp={endBarScrub}
          onPointerCancel={endBarScrub}
        >
          {bottomTabs.map((page, index) => {
            if (minimized && index !== selectedIndex) return null
            const itemWidthPx = (barWidthPx - 8) / tabCount
            const lensOffsetPx = ((pillX - index * 100) / 100) * itemWidthPx
            const tintWindowLeftPx = lensOffsetPx - 8 * lift
            const iconScale =
              !minimized && index === nearestIndex ? 1 + 0.16 * lift : undefined
            return (
              <button
                type="button"
                key={page.id}
                role="tab"
                aria-selected={index === selectedIndex}
                className="bottom-tab__item"
                onClick={() => setSelectedIndex(index)}
              >
                <span className="bottom-tab__stack">
                  <span
                    className="bottom-tab__icon"
                    style={{ transform: iconScale ? `scale(${iconScale})` : undefined }}
                  >
                    <page.Icon size={26} strokeWidth={2} />
                  </span>
                  {!minimized && <span className="bottom-tab__label">{page.label}</span>}
                </span>
                {!minimized && (
                  <span
                    className="bottom-tab__tint"
                    style={{
                      left: tintWindowLeftPx,
                      top: -8 * lift,
                      width: itemWidthPx + 16 * lift,
                      height: 54 + 16 * lift,
                    }}
                  >
                    <span
                      className="bottom-tab__stack"
                      style={{
                        position: 'absolute',
                        left: -tintWindowLeftPx,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: itemWidthPx,
                      }}
                    >
                      <span
                        className="bottom-tab__icon"
                        style={{ transform: iconScale ? `scale(${iconScale})` : undefined }}
                      >
                        <page.Icon size={26} strokeWidth={2} />
                      </span>
                      <span className="bottom-tab__label">{page.label}</span>
                    </span>
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </LiquidGlass>
      {!minimized && (
        <div
          className="bottom-tab__pill"
          aria-hidden="true"
          style={{
            transform: `translateX(${pillX}%)`,
          }}
        >
          <LiquidGlass
            {...settings}
            lensProfile={lensProfile}
            lensMaterial="clear"
            tint={{ r: 255, g: 255, b: 255, a: 0.35 }}
            refThickness={16 * lift}
            magnification={1 - 0.15 * lift}
            shapeRadius={100}
            shapeRoundness={2}
            glareAngleMode={glareAngleMode}
            className="bottom-tab__lens"
            style={{
              left: `${-8 * lift}px`,
              top: `${-8 * lift}px`,
              width: `calc(100% + ${16 * lift}px)`,
              height: `${54 + 16 * lift}px`,
              boxShadow: `0 ${1 + 6 * lift}px ${3 + 3 * lift}px rgba(0, 0, 0, ${0.25 - 0.13 * lift})`,
            }}
          >
            <span aria-hidden="true" />
          </LiquidGlass>
        </div>
      )}
      </div>
      <LiquidGlass
        {...settings}
        lensProfile={lensProfile}
        lensMaterial={lensMaterial}
        shapeRadius={100}
        shapeRoundness={2}
        glareAngleMode={glareAngleMode}
        className="bottom-tab__search"
      >
        <a
          className="bottom-tab__search-link"
          href="https://github.com/SAHAJOHN/react-liquid-glass-component"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub"
        >
          <CodeXml size={26} strokeWidth={2} />
        </a>
      </LiquidGlass>
    </BottomNavStyled>
  )
}

export default function Navbar({
  current,
  settings = GLASS_STUDIO_DEFAULTS,
  convexity = 0,
  glareAngleMode = 'manual',
  lensProfile = 'studio',
  lensMaterial = 'regular',
  onMenuOpenChange,
}: NavbarProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  useEffect(() => {
    onMenuOpenChange?.(menuOpen)
  }, [menuOpen, onMenuOpenChange])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 421px)')
    const onChange = () => {
      if (desktop.matches) closeMenu()
    }
    desktop.addEventListener('change', onChange)
    return () => desktop.removeEventListener('change', onChange)
  }, [closeMenu])

  useEffect(() => {
    if (!menuOpen) return
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) closeMenu()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      closeMenu()
      menuButtonRef.current?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', closeMenu, { capture: true, passive: true })
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', closeMenu, true)
    }
  }, [menuOpen, closeMenu])

  const links = () => (
    <>
      {pages.map((page) => (
        <Link
          key={page.id}
          href={page.href}
          className="navbar__link"
          aria-current={page.id === current ? 'page' : undefined}
          onClick={closeMenu}
        >
          {page.label}
        </Link>
      ))}
      <a
        className="navbar__link"
        href="https://github.com/SAHAJOHN/react-liquid-glass-component"
        target="_blank"
        rel="noopener noreferrer"
        onClick={closeMenu}
      >
        GitHub
      </a>
    </>
  )

  return (
    <>
    <NavbarStyled
      {...settings}
      lensProfile={lensProfile}
      lensMaterial={lensMaterial}
      convexity={convexity}
      glareAngleMode={glareAngleMode}
      ref={rootRef}
      className="navbar"
      role="navigation"
      aria-label="Main navigation"
      style={{ position: 'fixed' }}
    >
      <div className="navbar__inner">
        <span className="navbar__logo">Liquid Glass</span>
        <div className="navbar__links">{links()}</div>
        <button
          ref={menuButtonRef}
          type="button"
          className="navbar__toggle"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? 'Close' : 'Menu'}
        </button>
      </div>
      {menuOpen && (
        <div className="navbar__mobile" id={menuId}>
          {links()}
        </div>
      )}
    </NavbarStyled>
    <BottomTabBar
      current={current}
      settings={settings}
      glareAngleMode={glareAngleMode}
      lensProfile={lensProfile}
      lensMaterial={lensMaterial}
    />
    </>
  )
}
