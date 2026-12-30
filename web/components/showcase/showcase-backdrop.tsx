'use client'

import { useEffect, useRef, useState } from 'react'
import { fonts, fontWeight } from '@/lib/responsive'

function buildBase(width: number, height: number, ratio: number): HTMLCanvasElement {
  const base = document.createElement('canvas')
  base.width = width
  base.height = height
  const context = base.getContext('2d')
  if (!context) return base
  const gradient = context.createLinearGradient(0, 0, width, height)
  gradient.addColorStop(0, '#0b1728')
  gradient.addColorStop(0.52, '#101c2b')
  gradient.addColorStop(1, '#1b1730')
  context.fillStyle = gradient
  context.fillRect(0, 0, width, height)
  const cell = 80 * ratio
  context.strokeStyle = 'rgba(210, 231, 242, 0.075)'
  context.lineWidth = 1
  context.beginPath()
  for (let x = cell; x < width; x += cell) {
    context.moveTo(x, 0)
    context.lineTo(x, height)
  }
  for (let y = cell; y < height; y += cell) {
    context.moveTo(0, y)
    context.lineTo(width, y)
  }
  context.stroke()
  return base
}

function drawBackdrop(
  context: CanvasRenderingContext2D,
  base: HTMLCanvasElement,
  width: number,
  height: number,
  ratio: number,
  seconds: number
) {
  context.globalAlpha = 1
  context.drawImage(base, 0, 0, width, height)
  const unit = Math.min(width, height)
  const orbs = [
    {
      x: width * 0.22 + Math.sin(seconds * 0.42) * width * 0.14,
      y: height * 0.34 + Math.cos(seconds * 0.55) * height * 0.14,
      radius: unit * 0.36,
      inner: 'rgba(245, 158, 11, 0.55)',
      outer: 'rgba(245, 158, 11, 0)',
    },
    {
      x: width * 0.78 + Math.cos(seconds * 0.37) * width * 0.12,
      y: height * 0.62 + Math.sin(seconds * 0.48) * height * 0.16,
      radius: unit * 0.42,
      inner: 'rgba(34, 211, 238, 0.44)',
      outer: 'rgba(34, 211, 238, 0)',
    },
    {
      x: width * 0.52 + Math.sin(seconds * 0.63) * width * 0.28,
      y: height * 0.76 + Math.cos(seconds * 0.44) * height * 0.1,
      radius: unit * 0.3,
      inner: 'rgba(244, 114, 182, 0.36)',
      outer: 'rgba(244, 114, 182, 0)',
    },
  ]
  for (const orb of orbs) {
    const gradient = context.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.radius)
    gradient.addColorStop(0, orb.inner)
    gradient.addColorStop(1, orb.outer)
    context.fillStyle = gradient
    context.fillRect(0, 0, width, height)
  }
  const bandX = ((seconds * 110 * ratio) % (width + 520 * ratio)) - 260 * ratio
  const band = context.createLinearGradient(bandX - 220 * ratio, 0, bandX + 220 * ratio, 0)
  band.addColorStop(0, 'rgba(210, 231, 242, 0)')
  band.addColorStop(0.5, 'rgba(210, 231, 242, 0.16)')
  band.addColorStop(1, 'rgba(210, 231, 242, 0)')
  context.fillStyle = band
  context.fillRect(0, 0, width, height)
  drawCurvedText(context, width, height, ratio, seconds)
}

const CURVED_TEXT = 'GLASS • LIQUID GLASS • '
const CURVED_ROWS = [
  {
    y: 0.3,
    sizeScale: 0.66,
    amplitudeScale: 0.52,
    trackingScale: 0.24,
    wavelengthScale: 0.92,
    speedFactor: 0.85,
    alpha: 0.075,
    direction: 1,
    phase: 1.7,
  },
  {
    y: 0.5,
    sizeScale: 0.82,
    amplitudeScale: 0.34,
    trackingScale: 0.34,
    wavelengthScale: 1.15,
    speedFactor: 1,
    alpha: 0.11,
    direction: -1,
    phase: 0,
  },
  {
    y: 0.7,
    sizeScale: 0.66,
    amplitudeScale: 0.52,
    trackingScale: 0.24,
    wavelengthScale: 1.08,
    speedFactor: 0.8,
    alpha: 0.075,
    direction: 1,
    phase: 3.4,
  },
] as const

const glyphWidthCache = new Map<string, number[]>()

function drawCurvedText(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  ratio: number,
  seconds: number
) {
  const chars = [...CURVED_TEXT]
  const cssWidth = width / ratio
  const cssHeight = height / ratio
  const baseFontSize = Math.min(Math.max(cssWidth * 0.062, 34), 128)
  const baseWavelength = Math.min(Math.max(cssWidth * 0.55, 460), 1050)
  context.save()
  context.scale(ratio, ratio)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (const row of CURVED_ROWS) {
    const fontSize = baseFontSize * row.sizeScale
    const font = `${fontWeight.bold} ${fontSize}px ${fonts.sans}`
    const cacheKey = `${font}|${row.trackingScale}`
    let glyphWidths = glyphWidthCache.get(cacheKey)
    if (!glyphWidths) {
      context.font = font
      const tracking = fontSize * row.trackingScale
      glyphWidths = chars.map((character) => context.measureText(character).width + tracking)
      glyphWidthCache.set(cacheKey, glyphWidths)
    }
    const cycleWidth = glyphWidths.reduce((total, value) => total + value, 0)
    if (!cycleWidth) continue
    const wavelength = baseWavelength * row.wavelengthScale
    const amplitude = fontSize * row.amplitudeScale
    const centerY = cssHeight * row.y
    const travel = seconds * Math.min(Math.max(fontSize * 1.3, 48), 170) * row.speedFactor
    const shift = ((travel % cycleWidth) + cycleWidth) % cycleWidth
    let index = 0
    let x = -480 + (row.direction < 0 ? shift - cycleWidth : shift) - cycleWidth
    context.font = font
    context.fillStyle = `rgba(210, 231, 242, ${row.alpha})`
    while (x < cssWidth + 480) {
      const glyphWidth = glyphWidths[index % glyphWidths.length] ?? fontSize * 0.5
      const centerX = x + glyphWidth / 2
      const path = ((centerX + 480) / wavelength) * Math.PI * 2 + row.phase
      const y = centerY + Math.sin(path) * amplitude
      const slope = (Math.cos(path) * amplitude * Math.PI * 2) / wavelength
      context.save()
      context.translate(centerX, y)
      context.rotate(Math.atan(slope))
      context.fillText(chars[index % chars.length] ?? '', 0, 0)
      context.restore()
      x += glyphWidth
      index += 1
    }
  }
  context.restore()
}

export default function ShowcaseBackdrop({ paused }: { paused: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [staticCanvas, setStaticCanvas] = useState(paused)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setStaticCanvas(paused || query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [paused])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5)
    let width = 0
    let height = 0
    let base: HTMLCanvasElement | null = null
    let frame = 0
    const resize = () => {
      width = Math.max(1, Math.round(window.innerWidth * ratio))
      height = Math.max(1, Math.round(window.innerHeight * ratio))
      canvas.width = width
      canvas.height = height
      base = buildBase(width, height, ratio)
      drawBackdrop(context, base, width, height, ratio, performance.now() / 1000)
    }
    resize()
    window.addEventListener('resize', resize)
    if (paused || reducedMotion) {
      return () => window.removeEventListener('resize', resize)
    }
    const started = performance.now()
    const draw = (now: number) => {
      if (base) {
        drawBackdrop(context, base, width, height, ratio, (now - started) / 1000)
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
    }
  }, [paused])

  return (
    <canvas
      ref={canvasRef}
      className="canvas-showcase__backdrop"
      data-liquid-glass-static={staticCanvas ? '' : undefined}
      aria-hidden="true"
    />
  )
}
