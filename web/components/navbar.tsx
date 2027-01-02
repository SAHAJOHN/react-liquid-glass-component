'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import styled from 'styled-components'
import { CodeXml, Eye, LayoutGrid } from 'lucide-react'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlass,
  TabBar,
  type GlassStudioProps,
  type TabBarItem,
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

  }

  .navbar__link[aria-current='page'] {
    color: ${colors.foreground};
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .navbar__toggle {
    display: none;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    width: 40px;
    height: 40px;
    min-width: 0;
    min-height: 0;
    padding: 11px;
    border: 0;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.08);
    color: ${colors.foreground};
    transition: background-color 0.15s ease;

    &:hover {
      background: rgba(255, 255, 255, 0.14);
      color: ${colors.foreground};
    }
  }

  .navbar__toggle span {
    display: block;
    width: 100%;
    height: 1.5px;
    background: currentColor;
    transition:
      transform 0.2s ease,
      opacity 0.15s linear;
  }

  .navbar__toggle--open span:nth-child(1) {
    transform: translateY(5.5px) rotate(45deg);
  }

  .navbar__toggle--open span:nth-child(2) {
    opacity: 0;
  }

  .navbar__toggle--open span:nth-child(3) {
    transform: translateY(-5.5px) rotate(-45deg);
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

  .navbar__toggle-pane {
    display: none;
    width: 40px;
    height: 40px;
    flex: none;
    padding: 0;
  }

  .navbar__toggle-pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .navbar__toggle-pane .navbar__toggle {
    display: flex;
    width: 100%;
    height: 100%;
    background: transparent;

    &:hover {
      background: transparent;
    }
  }

  @media (max-width: 900px) {
    &.navbar--external-menu .navbar__toggle-pane,
    &.navbar--preview .navbar__toggle-pane {
      display: block;
    }

    &.navbar--external-menu .navbar__links,
    &.navbar--preview .navbar__links {
      display: none;
    }
  }

  @media (max-width: 420px) {
    .navbar__links {
      display: none;
    }

    .navbar__toggle {
      display: flex;
    }
  }

  &.navbar--preview {
    position: relative;
    top: auto;
    left: auto;
    right: auto;
    z-index: auto;
    display: flex;
    width: 100%;
    max-width: 100%;
    margin-inline: 0;
  }
`

const pages = [
  { id: 'showcase', href: '/', label: 'Showcase' },
  { id: 'components', href: '/components', label: 'Components' },
] as const

export type NavbarPage = 'showcase' | 'demo' | 'components'

function resolveNavbarPage(pathname: string): NavbarPage {
  if (pathname === '/components' || pathname.startsWith('/components/')) return 'components'
  return 'showcase'
}

function NavbarLinks({
  preview,
  current,
  onNavigate,
}: {
  preview: boolean
  current: NavbarPage | undefined
  onNavigate: () => void
}) {
  const pathname = usePathname()
  const activePage = current ?? resolveNavbarPage(pathname)
  return preview ? (
    <>
      {pages.map((page) => (
        <span
          key={page.id}
          className="navbar__link"
          aria-current={page.id === activePage ? 'page' : undefined}
        >
          {page.label}
        </span>
      ))}
      <span className="navbar__link">GitHub</span>
    </>
  ) : (
    <>
      {pages.map((page) => (
        <Link
          key={page.id}
          href={page.href}
          className="navbar__link"
          aria-current={page.id === activePage ? 'page' : undefined}
          onClick={onNavigate}
        >
          {page.label}
        </Link>
      ))}
      <a
        className="navbar__link"
        href="https://github.com/SAHAJOHN/react-liquid-glass-component"
        target="_blank"
        rel="noopener noreferrer"
        onClick={onNavigate}
      >
        GitHub
      </a>
    </>
  )
}

interface NavbarProps {
  current: NavbarPage
  settings?: GlassStudioProps
  convexity?: number
  glareAngleMode?: 'manual' | 'interactive'
  lensProfile?: 'studio' | 'ios'
  lensMaterial?: 'regular' | 'clear'
  standaloneBorderRadius?: number
  onMenuOpenChange?: (open: boolean) => void
  /** Controlled menu state shared by the top toggle and the bottom menu button. */
  menuOpen?: boolean
  /** Swap the bottom bar GitHub button for a hamburger menu button. */
  bottomMenuButton?: boolean
  /** Keep the mobile bottom bar at full width instead of minimizing on scroll. */
  disableBottomMinimize?: boolean
  /** Render the bar inline without the fixed layout or compact bottom tabs. */
  preview?: boolean
  /** Resolve the active page from the current pathname inside child components. */
  autoCurrent?: boolean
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
    touch-action: none;

    &[data-minimized] {
      width: 62px;
    }
  }

  .bottom-tab__scale {
    position: relative;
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

  }

  .bottom-tab__menu-button {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 5px;
    width: 100%;
    height: 100%;
    padding: 0 21px;
    border: 0;
    background: transparent;
    color: ${colors.foreground};
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .bottom-tab__menu-button span {
    display: block;
    width: 100%;
    height: 1.5px;
    background: currentColor;
    transition:
      transform 0.2s ease,
      opacity 0.15s linear;
  }

  .bottom-tab__menu-button--open span:nth-child(1) {
    transform: translateY(6.5px) rotate(45deg);
  }

  .bottom-tab__menu-button--open span:nth-child(2) {
    opacity: 0;
  }

  .bottom-tab__menu-button--open span:nth-child(3) {
    transform: translateY(-6.5px) rotate(-45deg);
  }
`

const bottomTabs = [
  { id: 'showcase', href: '/', label: 'Showcase', Icon: Eye },
  { id: 'components', href: '/components', label: 'Components', Icon: LayoutGrid },
] as const

function BottomTabBar({
  current,
  autoCurrent,
  settings,
  glareAngleMode,
  lensProfile,
  lensMaterial,
  standaloneBorderRadius,
  menuOpen,
  onMenuToggle,
  disableMinimize,
}: {
  current: NavbarPage
  autoCurrent: boolean
  settings: GlassStudioProps
  glareAngleMode: 'manual' | 'interactive'
  lensProfile: 'studio' | 'ios'
  lensMaterial: 'regular' | 'clear'
  standaloneBorderRadius?: number
  menuOpen?: boolean
  onMenuToggle?: () => void
  disableMinimize?: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const resolvedCurrent = autoCurrent ? resolveNavbarPage(pathname) : current
  const [minimized, setMinimized] = useState(false)
  const [pendingTab, setPendingTab] = useState<(typeof bottomTabs)[number]['id'] | null>(null)
  const [routeTab, setRouteTab] = useState<NavbarPage>(resolvedCurrent)
  const lastScrollYRef = useRef(0)
  const lastNavigationRef = useRef<{ value: string; at: number } | null>(null)
  const selectedTab = bottomTabs.some((tab) => tab.id === resolvedCurrent)
    ? resolvedCurrent
    : 'showcase'
  const activeTab = pendingTab ?? selectedTab
  const items: TabBarItem[] = bottomTabs.map((page) => ({
    value: page.id,
    label: page.label,
    icon: <page.Icon size={26} strokeWidth={2} />,
  }))

  if (routeTab !== resolvedCurrent) {
    setRouteTab(resolvedCurrent)
    if (pendingTab !== null) setPendingTab(null)
  }

  useEffect(() => {
    if (disableMinimize) return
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
  }, [disableMinimize])

  return (
    <BottomNavStyled>
      <div className="bottom-tab__scale">
        <TabBar
          items={items}
          value={activeTab}
          onValueChange={(value) => {
            const tab = bottomTabs.find((item) => item.id === value)
            if (!tab) return
            const now = performance.now()
            const last = lastNavigationRef.current
            if (last && last.value === value && now - last.at < 500) return
            lastNavigationRef.current = { value, at: now }
            setPendingTab(tab.id)
            router.push(tab.href)
          }}
          minimized={disableMinimize ? false : minimized}
          glassProps={{
            ...settings,
            lensProfile,
            lensMaterial,
            glareAngleMode,
            ...(standaloneBorderRadius ? { borderRadius: standaloneBorderRadius } : {}),
          }}
          className="bottom-tab__bar"
          aria-label="Main navigation"
        />
      </div>
      <LiquidGlass
        {...settings}
        lensProfile={lensProfile}
        lensMaterial={lensMaterial}
        shapeRadius={100}
        shapeRoundness={2}
        glareAngleMode={glareAngleMode}
        borderRadius={standaloneBorderRadius}
        {...(onMenuToggle ? { tint: { r: 92, g: 170, b: 255, a: 0.5 } } : {})}
        className="bottom-tab__search"
      >
        {onMenuToggle ? (
          <button
            type="button"
            className={
              'bottom-tab__menu-button' + (menuOpen ? ' bottom-tab__menu-button--open' : '')
            }
            aria-label={menuOpen ? 'Close menu' : 'Menu'}
            aria-expanded={menuOpen}
            aria-controls="kit-menu-panel"
            onClick={onMenuToggle}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        ) : (
          <a
            className="bottom-tab__search-link"
            href="https://github.com/SAHAJOHN/react-liquid-glass-component"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
          >
            <CodeXml size={26} strokeWidth={2} />
          </a>
        )}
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
  standaloneBorderRadius,
  onMenuOpenChange,
  menuOpen: controlledMenuOpen,
  bottomMenuButton = false,
  disableBottomMinimize = false,
  preview = false,
  autoCurrent = false,
}: NavbarProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const [internalMenuOpen, setInternalMenuOpen] = useState(false)
  const menuOpen = controlledMenuOpen ?? internalMenuOpen
  const closeMenu = useCallback(() => {
    setInternalMenuOpen(false)
    onMenuOpenChange?.(false)
  }, [onMenuOpenChange])
  const toggleMenu = useCallback(() => {
    const next = !menuOpen
    if (controlledMenuOpen === undefined) setInternalMenuOpen(next)
    onMenuOpenChange?.(next)
  }, [controlledMenuOpen, menuOpen, onMenuOpenChange])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 421px)')
    const onChange = () => {
      if (desktop.matches) closeMenu()
    }
    desktop.addEventListener('change', onChange)
    return () => desktop.removeEventListener('change', onChange)
  }, [closeMenu])

  useEffect(() => {
    if (!menuOpen || controlledMenuOpen !== undefined) return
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
  }, [menuOpen, controlledMenuOpen, closeMenu])

  return (
    <>
    <NavbarStyled
      {...settings}
      lensProfile={lensProfile}
      lensMaterial={lensMaterial}
      shapeRadius={100}
      shapeRoundness={2}
      convexity={convexity}
      glareAngleMode={glareAngleMode}
      borderRadius={standaloneBorderRadius}
      ref={rootRef}
      className={
        preview
          ? 'navbar navbar--preview'
          : 'navbar' + (bottomMenuButton ? ' navbar--external-menu' : '')
      }
      role="navigation"
      aria-label={preview ? 'Main navigation preview' : 'Main navigation'}
      style={preview ? undefined : { position: 'fixed' }}
    >
      <div className="navbar__inner">
        <span className="navbar__logo">Liquid Glass</span>
        <div className="navbar__links">
          <NavbarLinks
            preview={preview}
            current={autoCurrent ? undefined : current}
            onNavigate={closeMenu}
          />
        </div>
        {bottomMenuButton || preview ? (
          <LiquidGlass
            {...settings}
            lensProfile={lensProfile}
            lensMaterial={lensMaterial}
            shapeRadius={100}
            shapeRoundness={2}
            glareAngleMode={glareAngleMode}
            tint={{ r: 92, g: 170, b: 255, a: 0.5 }}
            className="navbar__toggle-pane"
          >
            {preview ? (
              <span className="navbar__toggle" aria-hidden="true">
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span aria-hidden="true" />
              </span>
            ) : (
              <button
                ref={menuButtonRef}
                type="button"
                className={'navbar__toggle' + (menuOpen ? ' navbar__toggle--open' : '')}
                aria-expanded={menuOpen}
                aria-controls={bottomMenuButton ? 'kit-menu-panel' : menuId}
                aria-label={menuOpen ? 'Close menu' : 'Menu'}
                onClick={toggleMenu}
              >
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span aria-hidden="true" />
              </button>
            )}
          </LiquidGlass>
        ) : (
          <button
            ref={menuButtonRef}
            type="button"
            className={'navbar__toggle' + (menuOpen ? ' navbar__toggle--open' : '')}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={toggleMenu}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        )}
      </div>
      {menuOpen && (
        <div className="navbar__mobile" id={menuId}>
          <NavbarLinks
            preview={preview}
            current={autoCurrent ? undefined : current}
            onNavigate={closeMenu}
          />
        </div>
      )}
    </NavbarStyled>
    {preview ? null : (
      <BottomTabBar
        current={current}
        autoCurrent={autoCurrent}
        settings={settings}
        glareAngleMode={glareAngleMode}
        lensProfile={lensProfile}
        lensMaterial={lensMaterial}
        standaloneBorderRadius={standaloneBorderRadius}
        menuOpen={menuOpen}
        onMenuToggle={bottomMenuButton ? toggleMenu : undefined}
        disableMinimize={disableBottomMinimize}
      />
    )}
    </>
  )
}
