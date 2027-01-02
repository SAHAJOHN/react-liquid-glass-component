'use client'

import {
  createContext,
  memo,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import styled from 'styled-components'
import { X } from 'lucide-react'
import Navbar from '@/components/navbar'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlassScene,
  type GlassStudioProps,
} from '@/components/liquid-glass-client'

const KIT_NAV_SETTINGS: GlassStudioProps = { ...GLASS_STUDIO_DEFAULTS, shadowFactor: 0 }

interface NavbarShellValue {
  menuOpen: boolean
  setMenuOpen: (open: boolean) => void
}

const NavbarShellContext = createContext<NavbarShellValue | null>(null)

export function useNavbarShell() {
  const value = useContext(NavbarShellContext)
  if (!value) throw new Error('useNavbarShell must be used inside the app shell')
  return value
}

const ShellSceneStyled = styled(LiquidGlassScene)`
  &.app-shell-scene,
  &.kit-nav-scene {
    --kit-content-width: 1108px;
    --kit-gutter: 28px;
  }

  &.app-shell-scene {
    min-height: 100dvh;
  }

  &.kit-nav-scene {
    position: fixed;
    inset: 0;
    z-index: 100;
    width: 100%;
    min-height: 0 !important;
    pointer-events: none;
  }

  &.app-shell-scene .navbar.navbar,
  &.kit-nav-scene .navbar.navbar {
    left: max(var(--kit-gutter), env(safe-area-inset-left));
    right: max(var(--kit-gutter), env(safe-area-inset-right));
    max-width: var(--kit-content-width);
  }

  @media (max-width: 900px) {
    &.app-shell-scene .navbar__inner,
    &.kit-nav-scene .navbar__inner {
      padding-left: 12px;
      padding-right: 12px;
    }
  }

  &.kit-nav-scene .navbar,
  &.kit-nav-scene .bottom-tab__scale,
  &.kit-nav-scene .bottom-tab__search {
    pointer-events: auto;
  }

  &.kit-nav-scene .liquid-glass-scene__canvas {
    clip-path: var(--kit-nav-clip, inset(0 0 100% 0)) !important;
    -webkit-clip-path: var(--kit-nav-clip, inset(0 0 100% 0)) !important;
  }
`

const SiteMenuStyled = styled.div`
  .site-menu-backdrop {
    position: fixed;
    inset: 0;
    z-index: 120;
    padding: 0;
    border: 0;
    background: rgba(0, 0, 0, 0.5);
    cursor: pointer;
  }

  .site-menu-panel {
    position: fixed;
    inset: auto 16px max(16px, env(safe-area-inset-bottom));
    z-index: 121;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 20px;
    background: rgba(11, 11, 12, 0.95);
    backdrop-filter: blur(32px) saturate(1.3);
    -webkit-backdrop-filter: blur(32px) saturate(1.3);
    animation: site-menu-in-bottom 0.28s cubic-bezier(0.32, 0.72, 0, 1);
  }

  .site-menu__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex: none;
    height: 56px;
    padding: 0 14px 0 20px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  }

  .site-menu__title {
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.04em;
    color: #fafafa;
  }

  .site-menu__close {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.08);
    color: #fafafa;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .site-menu__links {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 10px 12px;
  }

  .site-menu__link {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 12px;
    border-radius: 10px;
    color: #a4a4ab;
    font-size: 14px;
    font-weight: 500;
    line-height: 1.4;
    text-decoration: none;
    transition:
      background-color 0.15s ease,
      color 0.15s ease;
  }

  .site-menu__link:hover {
    background: rgba(255, 255, 255, 0.05);
    color: #fafafa;
  }

  @keyframes site-menu-in-bottom {
    from {
      opacity: 0;
      transform: translateY(32px);
    }

    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media (min-width: 701px) and (max-width: 900px) {
    .site-menu-backdrop {
      top: 94px;
    }

    .site-menu-panel {
      inset: 94px 0 0 auto;
      width: 340px;
      border-top: 0;
      border-right: 0;
      border-bottom: 0;
      border-left: 1px solid rgba(255, 255, 255, 0.06);
      border-radius: 0;
      animation-name: site-menu-in-right;
    }

    .site-menu__head {
      display: none;
    }

    @keyframes site-menu-in-right {
      from {
        opacity: 0;
        transform: translateX(24px);
      }

      to {
        opacity: 1;
        transform: translateX(0);
      }
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .site-menu-panel {
      animation: none;
    }

    .site-menu__link {
      transition: none;
    }
  }
`

const PersistentNavbar = memo(function PersistentNavbar() {
  const { menuOpen, setMenuOpen } = useNavbarShell()
  return (
    <Navbar
      current="showcase"
      autoCurrent
      settings={KIT_NAV_SETTINGS}
      glareAngleMode="interactive"
      menuOpen={menuOpen}
      onMenuOpenChange={setMenuOpen}
      bottomMenuButton
    />
  )
})

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const sceneRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPath, setMenuPath] = useState(pathname)

  if (menuPath !== pathname) {
    setMenuPath(pathname)
    if (menuOpen) setMenuOpen(false)
  }

  const isShowcase = pathname === '/'
  const isComponents = pathname === '/components' || pathname.startsWith('/components/')
  const showNav = isShowcase || isComponents
  const externalMenu = menuOpen && showNav && !isComponents

  useLayoutEffect(() => {
    const root = sceneRef.current
    if (!root || !isComponents) return
    const update = () => {
      if (!root.isConnected) return
      const shapes: string[] = []
      const addShape = (selector: string, padding: number) => {
        const element = root.querySelector<HTMLElement>(selector)
        if (!element || element.getClientRects().length === 0) return
        const rect = element.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return
        const x = rect.left - padding
        const y = rect.top - padding
        const width = rect.width + padding * 2
        const height = rect.height + padding * 2
        const radius = Math.min(width, height) / 2
        shapes.push(
          `M ${x + radius} ${y} H ${x + width - radius} A ${radius} ${radius} 0 0 1 ${x + width} ${y + radius} V ${y + height - radius} A ${radius} ${radius} 0 0 1 ${x + width - radius} ${y + height} H ${x + radius} A ${radius} ${radius} 0 0 1 ${x} ${y + height - radius} V ${y + radius} A ${radius} ${radius} 0 0 1 ${x + radius} ${y} Z`
        )
      }
      addShape('.navbar', 0)
      addShape('.bottom-tab__bar', 8)
      addShape('.bottom-tab__search', 8)
      root.style.setProperty(
        '--kit-nav-clip',
        shapes.length > 0 ? `path('${shapes.join(' ')}')` : 'inset(0 0 100% 0)'
      )
    }
    update()
    const resize = new ResizeObserver(update)
    for (const selector of ['.navbar', '.bottom-tab__bar', '.bottom-tab__search']) {
      const element = root.querySelector(selector)
      if (element) resize.observe(element)
    }
    window.addEventListener('resize', update)
    document.fonts?.ready.then(update).catch(() => {})
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', update)
      root.style.removeProperty('--kit-nav-clip')
    }
  }, [isComponents])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)')
    const onChange = () => {
      if (desktop.matches) setMenuOpen(false)
    }
    desktop.addEventListener('change', onChange)
    return () => desktop.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!externalMenu) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [externalMenu])

  const value = useMemo<NavbarShellValue>(() => ({ menuOpen, setMenuOpen }), [menuOpen])

  return (
    <NavbarShellContext.Provider value={value}>
      {showNav ? (
        <>
          <ShellSceneStyled
            ref={sceneRef}
            className={isComponents ? 'kit-nav-scene' : 'app-shell-scene'}
            presentation="scene"
            background="#0b0b0c"
            maxPixelRatio={2}
            maxCanvasPixels={4_000_000}
          >
            {isShowcase ? children : null}
            <PersistentNavbar key="site-nav" />
          </ShellSceneStyled>
          {isComponents ? children : null}
          {externalMenu ? (
            <SiteMenuStyled>
              <button
                type="button"
                className="site-menu-backdrop"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
              />
              <div
                className="site-menu-panel"
                id="kit-menu-panel"
                role="dialog"
                aria-label="Site menu"
              >
                <div className="site-menu__head">
                  <span className="site-menu__title">Menu</span>
                  <button
                    type="button"
                    className="site-menu__close"
                    aria-label="Close menu"
                    onClick={() => setMenuOpen(false)}
                  >
                    <X size={16} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
                <nav className="site-menu__links" aria-label="Site pages">
                  <Link href="/" className="site-menu__link" onClick={() => setMenuOpen(false)}>
                    Showcase
                  </Link>
                  <Link
                    href="/components"
                    className="site-menu__link"
                    onClick={() => setMenuOpen(false)}
                  >
                    Components
                  </Link>
                  <a
                    className="site-menu__link"
                    href="https://github.com/SAHAJOHN/react-liquid-glass-component"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMenuOpen(false)}
                  >
                    GitHub
                  </a>
                </nav>
              </div>
            </SiteMenuStyled>
          ) : null}
        </>
      ) : (
        children
      )}
    </NavbarShellContext.Provider>
  )
}
