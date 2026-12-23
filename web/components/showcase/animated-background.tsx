'use client'

import { useEffect, useRef } from 'react'
import styled, { keyframes } from 'styled-components'
import { fontWeight, fonts } from '@/lib/responsive'

const driftA = keyframes`
  from {
    transform: translate3d(0, 0, 0);
  }
  to {
    transform: translate3d(150px, 64px, 0);
  }
`

const driftB = keyframes`
  from {
    transform: translate3d(0, 0, 0);
  }
  to {
    transform: translate3d(-96px, 60px, 0);
  }
`

const driftC = keyframes`
  from {
    transform: translate3d(0, 0, 0);
  }
  to {
    transform: translate3d(-130px, -36px, 0);
  }
`

const AnimatedBackgroundStyled = styled.div`
  overflow: hidden;
  pointer-events: none;

  &.animated-background--primary {
    position: fixed;
    inset: 0;
    z-index: 0;
  }

  &.animated-background--attached {
    position: absolute;
    inset: 0;
    z-index: 0;
  }

  .animated-background__layer {
    position: absolute;
    inset: -180px;
  }

  .animated-background--primary .animated-background__layer {
    inset: -320px;
  }

  .animated-background__base {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      165deg,
      rgba(16, 28, 43, 0.72) 0%,
      rgba(10, 19, 32, 0.92) 52%,
      rgba(16, 28, 43, 0.78) 100%
    );
  }

  .animated-background__drift {
    position: absolute;
    inset: 0;
  }

  .animated-background__drift--a {
    animation: ${driftA} 13s ease-in-out -4s infinite alternate;
  }

  .animated-background__drift--b {
    animation: ${driftB} 11s ease-in-out -3s infinite alternate;
  }

  .animated-background__drift--c {
    animation: ${driftC} 15s ease-in-out -6s infinite alternate;
  }

  .animated-background__orb {
    position: absolute;
    border-radius: 50%;
  }

  .animated-background__orb--amber {
    top: 238px;
    left: 172px;
    width: 560px;
    height: 560px;
    background: radial-gradient(
      circle,
      rgba(232, 163, 61, 0.6) 0%,
      rgba(232, 163, 61, 0.24) 46%,
      transparent 70%
    );
  }

  .animated-background__orb--mint {
    right: 150px;
    bottom: 228px;
    width: 620px;
    height: 620px;
    background: radial-gradient(
      circle,
      rgba(53, 185, 154, 0.5) 0%,
      rgba(53, 185, 154, 0.2) 46%,
      transparent 70%
    );
  }

  .animated-background--attached .animated-background__orb--amber {
    top: 104px;
    left: -48px;
    width: 420px;
    height: 420px;
    opacity: 0.55;
  }

  .animated-background__grid {
    position: absolute;
    inset: 0;
  }

  .animated-background__stroke {
    position: absolute;
    inset: 0;
  }

  .animated-background__stroke--one {
    background: linear-gradient(
      100deg,
      transparent 49.9%,
      rgba(210, 231, 242, 0.3) 50%,
      transparent 50.1%
    );
  }

  .animated-background__stroke--two {
    background: linear-gradient(
      97deg,
      transparent 71.9%,
      rgba(210, 231, 242, 0.18) 72%,
      transparent 72.1%
    );
  }

  .animated-background__word {
    position: absolute;
    top: 40%;
    right: -28px;
    color: rgba(210, 231, 242, 0.05);
    font-family: ${fonts.sans};
    font-size: clamp(170px, 27vw, 410px);
    font-weight: ${fontWeight.bold};
    letter-spacing: -0.04em;
    line-height: 0.9;
    white-space: nowrap;
    user-select: none;
  }

  &.animated-background--paused .animated-background__drift {
    animation-play-state: paused;
  }

  @media (prefers-reduced-motion: reduce) {
    .animated-background__drift {
      animation: none;
    }
  }
`

const GRID_LINE = 'rgba(210, 231, 242, 0.07)'

function gridAxisStops(cells: number): string {
  const parts: string[] = []
  for (let index = 0; index < cells; index += 1) {
    const start = index * 80
    parts.push(
      `${GRID_LINE} ${start}px`,
      `${GRID_LINE} ${start + 1}px`,
      `transparent ${start + 1}px`,
      `transparent ${start + 80}px`
    )
  }
  return parts.join(', ')
}

// The scene compiler paints plain linear gradients but rejects repeating ones, so the 80px ruler is built from explicit stops.
const GRID_BACKGROUND = `linear-gradient(90deg, ${gridAxisStops(64)}), linear-gradient(0deg, ${gridAxisStops(64)})`

interface AnimatedBackgroundProps {
  variant?: 'primary' | 'attached'
  paused?: boolean
}

export default function AnimatedBackground({
  variant = 'primary',
  paused = false,
}: AnimatedBackgroundProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (variant !== 'primary' || paused) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const layers = Array.from(
      rootRef.current?.querySelectorAll<HTMLElement>('[data-depth]') ?? []
    ).map((element) => ({
      element,
      depth: Number(element.dataset.depth ?? 0),
    }))
    if (layers.length === 0) return

    const target = { x: 0, y: 0, scroll: window.scrollY }
    const current = { x: 0, y: 0, scroll: window.scrollY }
    let frame = 0

    const onPointerMove = (event: PointerEvent) => {
      target.x = (event.clientX / window.innerWidth) * 2 - 1
      target.y = (event.clientY / window.innerHeight) * 2 - 1
    }
    const onScroll = () => {
      target.scroll = window.scrollY
    }

    const tick = () => {
      current.x += (target.x - current.x) * 0.1
      current.y += (target.y - current.y) * 0.1
      current.scroll += (target.scroll - current.scroll) * 0.1
      for (const { element, depth } of layers) {
        const x = current.x * depth * 28
        const y = current.y * 18 + current.scroll * depth * -0.15
        element.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`
      }
      frame = requestAnimationFrame(tick)
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('scroll', onScroll)
    }
  }, [variant, paused])

  const attached = variant === 'attached'

  return (
    <AnimatedBackgroundStyled
      ref={rootRef}
      aria-hidden="true"
      className={`animated-background animated-background--${variant} ${paused ? 'animated-background--paused' : ''}`}
    >
      <div className="animated-background__layer animated-background__layer--base">
        <div className="animated-background__base" />
      </div>
      <div
        className="animated-background__layer animated-background__layer--orbs"
        data-depth="0.15"
      >
        <div className="animated-background__drift animated-background__drift--a">
          <div className="animated-background__orb animated-background__orb--amber" />
          {!attached && <div className="animated-background__orb animated-background__orb--mint" />}
        </div>
      </div>
      <div
        className="animated-background__layer animated-background__layer--grid"
        data-depth="0.45"
      >
        <div className="animated-background__drift animated-background__drift--b">
          <div
            className="animated-background__grid"
            style={{ backgroundImage: GRID_BACKGROUND }}
          />
          <div className="animated-background__stroke animated-background__stroke--one" />
          <div className="animated-background__stroke animated-background__stroke--two" />
        </div>
      </div>
      {!attached && (
        <div
          className="animated-background__layer animated-background__layer--word"
          data-depth="0.6"
        >
          <div className="animated-background__drift animated-background__drift--c">
            <div className="animated-background__word">GLASS</div>
          </div>
        </div>
      )}
    </AnimatedBackgroundStyled>
  )
}
