'use client'

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { usePathname } from 'next/navigation'
import styled from 'styled-components'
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
  setShowcaseGlareMode: (mode: 'interactive' | 'manual') => void
}

const NavbarShellContext = createContext<NavbarShellValue | null>(null)

export function useNavbarShell() {
  const value = useContext(NavbarShellContext)
  if (!value) throw new Error('useNavbarShell must be used inside the app shell')
  return value
}

const ShellSceneStyled = styled(LiquidGlassScene)`
  &.app-shell-scene {
    min-height: 100dvh;
  }

  &.kit-nav-scene {
    --kit-content-width: 1108px;
    --kit-gutter: 28px;
    position: fixed;
    inset: 0;
    z-index: 100;
    width: 100%;
    min-height: 0 !important;
    pointer-events: none;
  }

  &.kit-nav-scene .navbar.navbar {
    left: max(var(--kit-gutter), env(safe-area-inset-left));
    right: max(var(--kit-gutter), env(safe-area-inset-right));
    max-width: var(--kit-content-width);
  }

  @media (max-width: 900px) {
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

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const sceneRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPath, setMenuPath] = useState(pathname)
  const [showcaseGlareMode, setShowcaseGlareMode] = useState<'interactive' | 'manual'>(
    'interactive'
  )

  if (menuPath !== pathname) {
    setMenuPath(pathname)
    if (menuOpen) setMenuOpen(false)
  }

  const isShowcase = pathname === '/'
  const isComponents = pathname === '/components' || pathname.startsWith('/components/')
  const showRootNav = isShowcase || isComponents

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

  const value: NavbarShellValue = {
    menuOpen,
    setMenuOpen,
    setShowcaseGlareMode,
  }

  return (
    <NavbarShellContext.Provider value={value}>
      {showRootNav ? (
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
            <Navbar
              current={isComponents ? 'components' : 'showcase'}
              settings={isComponents ? KIT_NAV_SETTINGS : GLASS_STUDIO_DEFAULTS}
              glareAngleMode={isComponents ? 'interactive' : showcaseGlareMode}
              menuOpen={isComponents ? menuOpen : false}
              onMenuOpenChange={setMenuOpen}
              bottomMenuButton={isComponents}
            />
          </ShellSceneStyled>
          {isComponents ? children : null}
        </>
      ) : (
        children
      )}
    </NavbarShellContext.Provider>
  )
}
