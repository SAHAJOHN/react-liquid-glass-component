'use client'

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { LiquidGlassScene } from '@/components/liquid-glass-client'

const MAX_ACTIVE_LAZY_SCENES = 5
const activeTokens = new Set<object>()
const grantListeners = new Set<() => void>()
const grantWaiters = new Set<() => void>()

function subscribeGrants(callback: () => void) {
  grantListeners.add(callback)
  return () => {
    grantListeners.delete(callback)
  }
}

function notifyGrants() {
  for (const listener of [...grantListeners]) listener()
}

function acquireScene(token: object) {
  if (activeTokens.has(token)) return true
  if (activeTokens.size >= MAX_ACTIVE_LAZY_SCENES) return false
  activeTokens.add(token)
  notifyGrants()
  return true
}

function releaseScene(token: object) {
  if (!activeTokens.delete(token)) return
  notifyGrants()
  for (const waiter of [...grantWaiters]) waiter()
}

interface KitStageProps {
  children: ReactNode
  label: string
  className?: string
  overlay?: ReactNode
}

/**
 * Contained LiquidGlassScene for one live preview. Scenes activate as they near
 * the viewport and release their slot when they leave, so the page never keeps
 * more than five WebGL canvases alive. Children stay mounted across activation
 * cycles, which keeps demo state and focus intact.
 */
export default function KitStage({ children, label, className = '', overlay }: KitStageProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const focusWithin = useRef(false)
  const [token] = useState(() => ({}))
  const [near, setNear] = useState(false)
  const granted = useSyncExternalStore(
    subscribeGrants,
    () => activeTokens.has(token),
    () => false
  )

  useEffect(() => {
    if (!near) {
      releaseScene(token)
      return
    }
    if (acquireScene(token)) return
    const retry = () => {
      if (acquireScene(token)) grantWaiters.delete(retry)
    }
    grantWaiters.add(retry)
    return () => {
      grantWaiters.delete(retry)
    }
  }, [near, token])

  useEffect(() => () => releaseScene(token), [token])

  useEffect(() => {
    const element = rootRef.current
    if (!element) return
    const deactivateIfFar = () => {
      if (focusWithin.current) return
      const rect = element.getBoundingClientRect()
      if (rect.bottom < -100 || rect.top > window.innerHeight + 100) setNear(false)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || focusWithin.current) setNear(true)
          else deactivateIfFar()
        }
      },
      { rootMargin: '0px' }
    )
    observer.observe(element)
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        deactivateIfFar()
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  const active = granted

  return (
    <LiquidGlassScene
      ref={rootRef}
      presentation="scene"
      background={active ? '#071427' : '#071426'}
      canvasContainer={active ? undefined : null}
      className={`kit-stage ${className}`.trim()}
      role="group"
      aria-label={label}
      onFocusCapture={() => {
        focusWithin.current = true
        setNear(true)
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          focusWithin.current = false
        }
      }}
      onPointerDownCapture={() => setNear(true)}
    >
      <div className="kit-stage__backdrop" aria-hidden="true">
        <span className="kit-stage__grid" />
        <span className="kit-stage__shade" />
      </div>
      <div className="kit-stage__content">
        {children}
        {overlay}
      </div>
    </LiquidGlassScene>
  )
}
