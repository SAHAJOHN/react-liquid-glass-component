'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ScrollEdge } from '@/components/scroll-edge-client'

const EDGE_SIZE = 32
const EDGE_COLOR = '#0b0b0c'

export default function PageScrollEdge() {
  const pathname = usePathname()
  const [edges, setEdges] = useState({ top: false, bottom: false })

  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      const root = document.documentElement
      const scrollTop = window.scrollY || root.scrollTop || 0
      const top = scrollTop > 4
      const bottom = scrollTop + window.innerHeight < root.scrollHeight - 4
      setEdges((previous) =>
        previous.top === top && previous.bottom === bottom ? previous : { top, bottom }
      )
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    const observer = new ResizeObserver(schedule)
    observer.observe(document.body)
    observer.observe(document.documentElement)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      observer.disconnect()
    }
  }, [pathname])

  return (
    <>
      <ScrollEdge
        className="page-scroll-edge"
        data-edge="top"
        target="page"
        edges={['top']}
        shadowSize={EDGE_SIZE}
        shadowColor={EDGE_COLOR}
        zIndex={15}
        style={{ opacity: edges.top ? 1 : 0 }}
        aria-hidden="true"
      />
      <ScrollEdge
        className="page-scroll-edge"
        data-edge="bottom"
        target="page"
        edges={['bottom']}
        shadowSize={EDGE_SIZE}
        shadowColor={EDGE_COLOR}
        zIndex={15}
        includeStyles={false}
        style={{ opacity: edges.bottom ? 1 : 0 }}
        aria-hidden="true"
      />
    </>
  )
}
