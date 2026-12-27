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

  .animated-background__snake {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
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

const SNAKE_TEXT = 'GLASS • LIQUID GLASS • '
const SNAKE_FILL = 'rgba(210, 231, 242, 0.08)'

interface SnakePath {
  points: Array<{ x: number; y: number }>
  cumulative: number[]
  total: number
}

function buildSnakePath(width: number, height: number): SnakePath {
  const centerX = width * 0.52
  const centerY = height * 0.47
  const radiusX = width * 0.58
  const radiusY = height * 0.3
  const rotation = -0.3
  const controlCount = 10
  const control: Array<{ x: number; y: number }> = []
  for (let index = 0; index < controlCount; index += 1) {
    const t = (index / controlCount) * Math.PI * 2
    const modulation = 1 + 0.14 * Math.sin(3 * t + 1.2) + 0.05 * Math.sin(5 * t)
    const localX = Math.cos(t) * radiusX * modulation
    const localY = Math.sin(t) * radiusY * modulation
    control.push({
      x: centerX + localX * Math.cos(rotation) - localY * Math.sin(rotation),
      y: centerY + localX * Math.sin(rotation) + localY * Math.cos(rotation),
    })
  }
  const at = (index: number) =>
    control[((index % control.length) + control.length) % control.length]
  const samplesPerSegment = 48
  const points: Array<{ x: number; y: number }> = []
  for (let index = 0; index < control.length; index += 1) {
    const p0 = at(index - 1)
    const p1 = at(index)
    const p2 = at(index + 1)
    const p3 = at(index + 2)
    for (let step = 0; step < samplesPerSegment; step += 1) {
      const t = step / samplesPerSegment
      const t2 = t * t
      const t3 = t2 * t
      points.push({
        x:
          0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y:
          0.5 *
          (2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      })
    }
  }
  const cumulative = [0]
  for (let index = 1; index < points.length; index += 1) {
    const dx = points[index].x - points[index - 1].x
    const dy = points[index].y - points[index - 1].y
    cumulative.push(cumulative[index - 1] + Math.hypot(dx, dy))
  }
  const closingDx = points[0].x - points[points.length - 1].x
  const closingDy = points[0].y - points[points.length - 1].y
  const total = cumulative[cumulative.length - 1] + Math.hypot(closingDx, closingDy)
  return { points, cumulative, total }
}

function snakePointAt(path: SnakePath, distance: number) {
  const { points, cumulative, total } = path
  const wrapped = ((distance % total) + total) % total
  let low = 0
  let high = cumulative.length - 1
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (cumulative[mid] <= wrapped) low = mid
    else high = mid - 1
  }
  const index = low
  const next = (index + 1) % points.length
  const segmentLength =
    index === points.length - 1 ? total - cumulative[index] : cumulative[index + 1] - cumulative[index]
  const ratio = segmentLength > 0 ? (wrapped - cumulative[index]) / segmentLength : 0
  const from = points[index]
  const to = points[next]
  return {
    x: from.x + (to.x - from.x) * ratio,
    y: from.y + (to.y - from.y) * ratio,
    angle: Math.atan2(to.y - from.y, to.x - from.x),
  }
}

interface AnimatedBackgroundProps {
  variant?: 'primary' | 'attached'
  paused?: boolean
}

export default function AnimatedBackground({
  variant = 'primary',
  paused = false,
}: AnimatedBackgroundProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const snakeRef = useRef<HTMLCanvasElement | null>(null)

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

  useEffect(() => {
    const canvas = snakeRef.current
    if (!canvas || variant !== 'primary') return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const animated = !paused && !reducedMotion
    const chars = [...SNAKE_TEXT]

    let cssWidth = 0
    let cssHeight = 0
    let fontSize = 0
    let path: SnakePath | null = null
    let glyphWidths: number[] = []
    let cycleWidth = 0
    let frame = 0
    let disposed = false

    const build = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cssWidth = rect.width
      cssHeight = rect.height
      canvas.width = Math.round(cssWidth * dpr)
      canvas.height = Math.round(cssHeight * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      fontSize = Math.min(Math.max(cssWidth * 0.055, 30), 92)
      ctx.font = `${fontWeight.bold} ${fontSize}px ${fonts.sans}`
      const tracking = fontSize * 0.14
      glyphWidths = []
      cycleWidth = 0
      for (const ch of chars) {
        const w = ctx.measureText(ch).width + tracking
        glyphWidths.push(w)
        cycleWidth += w
      }
      path = buildSnakePath(cssWidth, cssHeight)
    }

    const draw = (elapsedMs: number) => {
      if (!path || cycleWidth === 0) return
      ctx.clearRect(0, 0, cssWidth, cssHeight)
      ctx.font = `${fontWeight.bold} ${fontSize}px ${fonts.sans}`
      ctx.fillStyle = SNAKE_FILL
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const speed = Math.min(Math.max(fontSize * 1.15, 42), 110)
      let distance = -(((elapsedMs / 1000) * speed) % cycleWidth)
      while (distance < path.total) {
        for (let index = 0; index < chars.length && distance < path.total; index += 1) {
          const glyphWidth = glyphWidths[index]
          const point = snakePointAt(path, distance + glyphWidth / 2)
          ctx.save()
          ctx.translate(point.x, point.y)
          ctx.rotate(point.angle)
          ctx.fillText(chars[index], 0, 0)
          ctx.restore()
          distance += glyphWidth
        }
      }
    }

    build()
    let start = performance.now()
    if (animated) {
      const tick = (now: number) => {
        if (disposed) return
        draw(now - start)
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    } else {
      draw(0)
    }

    const resizeObserver = new ResizeObserver(() => {
      build()
      if (animated) start = performance.now()
      else draw(0)
    })
    resizeObserver.observe(canvas)

    document.fonts.ready.then(() => {
      if (disposed) return
      build()
      if (!animated) draw(0)
    })

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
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
            <canvas ref={snakeRef} className="animated-background__snake" aria-hidden="true" />
          </div>
        </div>
      )}
    </AnimatedBackgroundStyled>
  )
}
