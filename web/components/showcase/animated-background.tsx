'use client'

import { useEffect, useRef, useState } from 'react'
import styled, { keyframes } from 'styled-components'
import { fontWeight, fonts } from '@/lib/responsive'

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

  .animated-background__drift--b {
    animation: ${driftB} 11s ease-in-out -3s infinite alternate;
  }

  .animated-background__drift--c {
    animation: ${driftC} 15s ease-in-out -6s infinite alternate;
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

const ORB_COLORS = {
  amber: [
    [238, 158, 48],
    [240, 84, 56],
    [214, 51, 132],
  ],
  mint: [
    [38, 190, 158],
    [36, 150, 235],
    [124, 92, 255],
  ],
} as const

const SNAKE_ROWS = [
  { yFraction: 0.3, sizeScale: 0.66, amplitudeScale: 0.6, trackingScale: 0.22, alpha: 0.055, direction: 'left', speedFactor: 0.85, wavelengthScale: 0.92, phase: 1.7 },
  { yFraction: 0.5, sizeScale: 0.82, amplitudeScale: 0.38, trackingScale: 0.34, alpha: 0.085, direction: 'right', speedFactor: 1, wavelengthScale: 1.15, phase: 0 },
  { yFraction: 0.7, sizeScale: 0.66, amplitudeScale: 0.6, trackingScale: 0.22, alpha: 0.055, direction: 'left', speedFactor: 0.8, wavelengthScale: 1.08, phase: 3.4 },
] as const

interface SnakePath {
  points: Array<{ x: number; y: number }>
  cumulative: number[]
  total: number
}

interface SnakeRow {
  path: SnakePath
  fontSize: number
  glyphWidths: number[]
  cycleWidth: number
  direction: 'left' | 'right'
  speedFactor: number
  fill: string
}

function buildSnakePath(
  width: number,
  centerY: number,
  amplitude: number,
  wavelength: number,
  phase: number
): SnakePath {
  const startX = -480
  const endX = width + 480
  const step = 6
  const points: Array<{ x: number; y: number }> = []
  for (let x = startX; x <= endX; x += step) {
    const t = ((x - startX) / wavelength) * Math.PI * 2 + phase
    points.push({ x, y: centerY + Math.sin(t) * amplitude })
  }
  const cumulative = [0]
  for (let index = 1; index < points.length; index += 1) {
    const dx = points[index].x - points[index - 1].x
    const dy = points[index].y - points[index - 1].y
    cumulative.push(cumulative[index - 1] + Math.hypot(dx, dy))
  }
  return { points, cumulative, total: cumulative[cumulative.length - 1] }
}

function snakePointAt(
  path: SnakePath,
  distance: number,
  out: { x: number; y: number; angle: number }
) {
  const { points, cumulative, total } = path
  // Open path: clamp instead of wrapping so glyphs outside the span stay offscreen at the ends.
  const wrapped = Math.min(Math.max(distance, 0), total)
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
  out.x = from.x + (to.x - from.x) * ratio
  out.y = from.y + (to.y - from.y) * ratio
  out.angle = Math.atan2(to.y - from.y, to.x - from.x)
  return out
}

function orbWeight(phase: number, center: number) {
  let distance = Math.abs(phase - center) % 1
  if (distance > 0.5) distance = 1 - distance
  return Math.max(0, 1 - distance / (1 / 3))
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
  const [bgOff, setBgOff] = useState(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setBgOff(new URLSearchParams(window.location.search).get('bg') === 'off')
    })
    return () => cancelAnimationFrame(id)
  }, [])

  const [smallScreen, setSmallScreen] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 700px)')
    const update = () => setSmallScreen(mq.matches)
    const id = requestAnimationFrame(update)
    mq.addEventListener('change', update)
    return () => {
      cancelAnimationFrame(id)
      mq.removeEventListener('change', update)
    }
  }, [])

  useEffect(() => {
    if (variant !== 'primary' || paused || bgOff) return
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

    const applied = layers.map(() => ({ x: Number.NaN, y: Number.NaN }))
    const tick = () => {
      current.x += (target.x - current.x) * 0.1
      current.y += (target.y - current.y) * 0.1
      current.scroll += (target.scroll - current.scroll) * 0.1
      layers.forEach(({ element, depth }, index) => {
        const x = current.x * depth * 28
        const y = current.y * 18 + current.scroll * depth * -0.15
        const prev = applied[index]
        if (Math.abs(x - prev.x) > 0.01 || Math.abs(y - prev.y) > 0.01) {
          element.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`
          prev.x = x
          prev.y = y
        }
      })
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
  }, [variant, paused, bgOff])

  useEffect(() => {
    const canvas = snakeRef.current
    if (!canvas || variant !== 'primary' || bgOff) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const animated = !paused && !reducedMotion
    const chars = [...SNAKE_TEXT]
    interface OrbPaint {
      cx: number
      cy: number
      radius: number
      periodMs: number
      breathPeriodMs: number
      phaseOffset: number
      colors: readonly (readonly [number, number, number])[]
      alpha: readonly [number, number]
    }
    let orbPaints: OrbPaint[] = []

    let cssWidth = 0
    let cssHeight = 0
    let pixelRatio = 1
    let rows: SnakeRow[] = []
    let frame = 0
    let disposed = false
    const point = { x: 0, y: 0, angle: 0 }

    const build = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      cssWidth = rect.width
      cssHeight = rect.height
      const dpr = Math.min(window.devicePixelRatio || 1, cssWidth < 1200 ? 1 : 1.5)
      pixelRatio = dpr
      canvas.width = Math.round(cssWidth * dpr)
      canvas.height = Math.round(cssHeight * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const baseFontSize = Math.min(Math.max(cssWidth * 0.062, 34), 128)
      const baseWavelength = Math.min(Math.max(cssWidth * 0.55, 460), 1050)
      rows = SNAKE_ROWS.map((spec) => {
        const fontSize = baseFontSize * spec.sizeScale
        ctx.font = `${fontWeight.bold} ${fontSize}px ${fonts.sans}`
        const tracking = fontSize * spec.trackingScale
        const glyphWidths: number[] = []
        let cycleWidth = 0
        for (const ch of chars) {
          const w = ctx.measureText(ch).width + tracking
          glyphWidths.push(w)
          cycleWidth += w
        }
        return {
          path: buildSnakePath(
            cssWidth,
            cssHeight * spec.yFraction,
            fontSize * spec.amplitudeScale,
            baseWavelength * spec.wavelengthScale,
            spec.phase
          ),
          fontSize,
          glyphWidths,
          cycleWidth,
          direction: spec.direction,
          speedFactor: spec.speedFactor,
          fill: `rgba(210, 231, 242, ${spec.alpha})`,
        }
      })
      orbPaints = [
        {
          cx: cssWidth * 0.4,
          cy: cssHeight * 0.583,
          radius: Math.min(Math.max(cssWidth * 0.163, 240), 420),
          periodMs: 24000,
          breathPeriodMs: 12000,
          phaseOffset: 0,
          colors: ORB_COLORS.amber,
          alpha: [0.5, 0.18],
        },
        {
          cx: cssWidth * 0.654,
          cy: cssHeight * 0.461,
          radius: Math.min(Math.max(cssWidth * 0.178, 260), 440),
          periodMs: 28000,
          breathPeriodMs: 15000,
          phaseOffset: 0.22,
          colors: ORB_COLORS.mint,
          alpha: [0.46, 0.18],
        },
      ]
    }

    const drawRow = (row: SnakeRow, elapsedMs: number) => {
      if (row.cycleWidth === 0) return
      const speed = Math.min(Math.max(row.fontSize * 1.3, 48), 170) * row.speedFactor
      const travel = (elapsedMs / 1000) * speed
      let distance =
        row.direction === 'left'
          ? -(travel % row.cycleWidth)
          : (travel % row.cycleWidth) - row.cycleWidth
      ctx.font = `${fontWeight.bold} ${row.fontSize}px ${fonts.sans}`
      ctx.fillStyle = row.fill
      while (distance < row.path.total) {
        for (let index = 0; index < chars.length && distance < row.path.total; index += 1) {
          const glyphWidth = row.glyphWidths[index]
          snakePointAt(row.path, distance + glyphWidth / 2, point)
          const cos = Math.cos(point.angle)
          const sin = Math.sin(point.angle)
          ctx.setTransform(
            pixelRatio * cos,
            pixelRatio * sin,
            -pixelRatio * sin,
            pixelRatio * cos,
            point.x * pixelRatio,
            point.y * pixelRatio
          )
          ctx.fillText(chars[index], 0, 0)
          distance += glyphWidth
        }
      }
    }

    const drawOrbs = (elapsedMs: number) => {
      for (const spec of orbPaints) {
        const phase = (elapsedMs / spec.periodMs + spec.phaseOffset) % 1
        let r = 0
        let g = 0
        let b = 0
        for (let index = 0; index < spec.colors.length; index += 1) {
          const w = orbWeight(phase, index / 3)
          const color = spec.colors[index]
          r += color[0] * w
          g += color[1] * w
          b += color[2] * w
        }
        const wave = 0.5 - 0.5 * Math.cos((elapsedMs / spec.breathPeriodMs) * Math.PI * 2)
        const radius = spec.radius * (1 + 0.11 * wave)
        const pulse = 0.8 + 0.2 * wave
        const rgb = `${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}`
        const gradient = ctx.createRadialGradient(spec.cx, spec.cy, 0, spec.cx, spec.cy, radius)
        gradient.addColorStop(0, `rgba(${rgb}, ${(spec.alpha[0] * pulse).toFixed(3)})`)
        gradient.addColorStop(0.45, `rgba(${rgb}, ${(spec.alpha[1] * pulse).toFixed(3)})`)
        gradient.addColorStop(0.78, `rgba(${rgb}, ${(spec.alpha[1] * 0.4 * pulse).toFixed(3)})`)
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = gradient
        ctx.beginPath()
        ctx.arc(spec.cx, spec.cy, radius, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const draw = (elapsedMs: number) => {
      if (rows.length === 0) return
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      ctx.clearRect(0, 0, cssWidth, cssHeight)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      drawOrbs(elapsedMs)
      for (const row of rows) drawRow(row, elapsedMs)
    }

    build()
    let elapsedMs = 0
    let lastTick = 0
    let lastDrawnMs = -1000
    if (animated) {
      const tick = (now: number) => {
        if (disposed) return
        if (lastTick) elapsedMs += now - lastTick
        lastTick = now
        if (!smallScreen || elapsedMs - lastDrawnMs >= 33) {
          draw(elapsedMs)
          lastDrawnMs = elapsedMs
        }
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    } else {
      draw(0)
    }

    const resizeObserver = new ResizeObserver(() => {
      build()
      if (!animated) draw(0)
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
  }, [variant, paused, bgOff, smallScreen])

  const attached = variant === 'attached'

  return (
    <AnimatedBackgroundStyled
      ref={rootRef}
      aria-hidden="true"
      className={`animated-background animated-background--${variant} ${paused || bgOff ? 'animated-background--paused' : ''}`}
    >
      <div className="animated-background__layer animated-background__layer--base">
        <div className="animated-background__base" />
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
      {!attached && !bgOff && (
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
