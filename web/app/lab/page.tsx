'use client'

import { Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useSearchParams } from 'next/navigation'
import styled from 'styled-components'
import { ArrowUpDown, Eye, Play } from 'lucide-react'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlass,
  LiquidGlassScene,
  SegmentedControl,
  TabBar,
  type SegmentedControlItem,
  type TabBarItem,
} from '@/components/liquid-glass-client'

const LabStyled = styled.main`
  min-height: 100dvh;
  padding: 32px 24px;
  background: #101c2b;
  color: #fff;
  font-family: system-ui, sans-serif;

  .lab__title {
    margin: 0 0 8px;
    font-size: 1.5rem;
    font-weight: 700;
  }

  .lab__hint {
    margin: 0 0 28px;
    color: rgba(255, 255, 255, 0.65);
    font-size: 0.875rem;
  }

  .lab__controls {
    display: flex;
    flex-direction: column;
    gap: 28px;
    align-items: flex-start;
  }

  .lab__section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .lab__section-title {
    margin: 0;
    font-size: 0.85rem;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.75);
  }

  .lab__output {
    font-family: monospace;
    font-size: 0.8rem;
    color: rgba(255, 255, 255, 0.6);
  }

  .lab__button {
    min-height: 32px;
    padding: 6px 12px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .lab__tokens {
    padding: 16px;
    border: 1px dashed rgba(255, 255, 255, 0.2);
    border-radius: 12px;
  }

  .lab__scene {
    min-height: 100dvh;
  }

  .lab__scene-content {
    position: relative;
    max-width: 720px;
    margin: 0 auto;
    padding: 96px 24px;
  }

  .lab__scene-canvas {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 16px;
  }

  .lab__scene-title {
    margin: 24px 0 8px;
    font-size: 1.4rem;
    font-weight: 700;
  }

  .lab__scene-text {
    margin: 0;
    color: rgba(255, 255, 255, 0.7);
    font-size: 0.9rem;
  }

  .lab__scene-pane {
    position: absolute;
    top: 150px;
    left: 50%;
    width: 280px;
    height: 120px;
    margin-left: -140px;
  }

  .lab__media {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    gap: 12px;
    align-items: flex-start;
  }

  .lab__media-stage {
    position: relative;
    width: 320px;
    height: 200px;
    overflow: hidden;
    border-radius: 18px;
  }

  .lab__media-source {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .lab__media-pane {
    position: absolute;
    top: 48px;
    left: 72px;
    width: 176px;
    height: 104px;
  }

  .lab__media-stack {
    display: flex;
    flex-direction: column;
    gap: 28px;
  }

  .lab__actions {
    display: flex;
    gap: 8px;
  }
`

const edgeItems: SegmentedControlItem[] = [
  { value: 'light', label: 'Light' },
  { value: 'bold', label: 'Bold' },
  { value: 'max', label: 'Max' },
]

const tabItems: TabBarItem[] = [
  { value: 'showcase', label: 'Showcase', icon: <Eye size={26} strokeWidth={2} /> },
  { value: 'demo', label: 'Demo', icon: <Play size={26} strokeWidth={2} /> },
  {
    value: 'scroll-edge',
    label: 'ScrollEdge',
    icon: <ArrowUpDown size={26} strokeWidth={2} />,
  },
]

const IMAGE_SOURCE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#1d4ed8"/>
          <stop offset="0.55" stop-color="#0ea5e9"/>
          <stop offset="1" stop-color="#f59e0b"/>
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#g)"/>
      <circle cx="140" cy="120" r="78" fill="#fde68a" fill-opacity="0.75"/>
      <circle cx="470" cy="260" r="110" fill="#34d399" fill-opacity="0.55"/>
      <path d="M0 320 C 160 240 300 380 640 280 L 640 400 L 0 400 Z" fill="#0f172a" fill-opacity="0.55"/>
      <g fill="#ffffff" font-family="sans-serif" font-weight="700">
        <text x="34" y="352" font-size="46">Marked image backdrop</text>
        <text x="36" y="384" font-size="18" fill-opacity="0.75">data-liquid-glass-backdrop</text>
      </g>
    </svg>`
  )

function drawSceneCanvas(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) return
  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, '#123456')
  gradient.addColorStop(0.55, '#1f6f8b')
  gradient.addColorStop(1, '#e0a458')
  context.fillStyle = gradient
  context.fillRect(0, 0, canvas.width, canvas.height)
  for (let index = 0; index < 12; index += 1) {
    context.beginPath()
    context.arc(
      60 + ((index * 137) % (canvas.width - 120)),
      70 + ((index * 71) % (canvas.height - 140)),
      18 + (index % 4) * 12,
      0,
      Math.PI * 2
    )
    context.fillStyle = ['#fde68a', '#93c5fd', '#fca5a5', '#86efac'][index % 4] ?? '#fff'
    context.globalAlpha = 0.45
    context.fill()
  }
  context.globalAlpha = 1
  context.fillStyle = '#ffffff'
  context.font = '700 34px sans-serif'
  context.fillText('Static scene canvas', 32, 64)
  context.font = '500 18px sans-serif'
  context.fillText('Painted once into the scene snapshot', 32, 94)
}

function SceneLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas) drawSceneCanvas(canvas)
  }, [])
  return (
    <LabStyled>
      <LiquidGlassScene background="#101c2b" className="lab__scene">
        <div className="lab__scene-content">
          <canvas
            ref={canvasRef}
            width={640}
            height={360}
            data-liquid-glass-static=""
            className="lab__scene-canvas"
          />
          <h1 className="lab__scene-title">Static canvas scene</h1>
          <p className="lab__scene-text">
            Idle frames and mutations should stay at zero once the scene settles.
          </p>
        </div>
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__scene-pane"
        >
          Static scene pane
        </LiquidGlass>
      </LiquidGlassScene>
    </LabStyled>
  )
}

function ImageLab() {
  return (
    <LabStyled>
      <h1 className="lab__title">Marked image backdrop</h1>
      <p className="lab__hint">Standalone glass above an image marked data-liquid-glass-backdrop.</p>
      <div className="lab__media-stage">
        <img
          src={IMAGE_SOURCE}
          alt=""
          width={640}
          height={400}
          data-liquid-glass-backdrop=""
          className="lab__media-source"
        />
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__media-pane"
        >
          Image optics
        </LiquidGlass>
      </div>
    </LabStyled>
  )
}

function CanvasLab() {
  const [paused, setPaused] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    let frame: number | undefined
    const draw = (time: number) => {
      const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height)
      gradient.addColorStop(0, '#0f172a')
      gradient.addColorStop(1, '#7c3aed')
      context.fillStyle = gradient
      context.fillRect(0, 0, canvas.width, canvas.height)
      const x = canvas.width / 2 + Math.cos(time / 700) * 140
      const y = canvas.height / 2 + Math.sin(time / 500) * 70
      context.beginPath()
      context.arc(x, y, 64, 0, Math.PI * 2)
      context.fillStyle = '#fbbf24'
      context.fill()
      context.beginPath()
      context.arc(canvas.width - x, canvas.height - y, 44, 0, Math.PI * 2)
      context.fillStyle = '#38bdf8'
      context.fill()
      frame = requestAnimationFrame(draw)
    }
    if (paused) draw(0)
    else frame = requestAnimationFrame(draw)
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
    }
  }, [paused])
  return (
    <LabStyled>
      <h1 className="lab__title">Marked animated canvas</h1>
      <p className="lab__hint">Live canvas sampling behind standalone glass.</p>
      <div className="lab__media-stage">
        <canvas
          ref={canvasRef}
          width={480}
          height={300}
          data-liquid-glass-backdrop=""
          className="lab__media-source"
        />
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__media-pane"
        >
          Canvas optics
        </LiquidGlass>
      </div>
      <div className="lab__actions">
        <button type="button" className="lab__button" onClick={() => setPaused((value) => !value)}>
          {paused ? 'Play canvas' : 'Pause canvas'}
        </button>
      </div>
    </LabStyled>
  )
}

function VideoLab() {
  const [paused, setPaused] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const sourceRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const video = videoRef.current
    const canvas = sourceRef.current
    const context = canvas?.getContext('2d')
    if (!video || !canvas || !context) return
    let frame: number | undefined
    const draw = (time: number) => {
      context.fillStyle = '#0e2a47'
      context.fillRect(0, 0, canvas.width, canvas.height)
      const x = canvas.width / 2 + Math.cos(time / 650) * 70
      const y = canvas.height / 2 + Math.sin(time / 520) * 34
      context.beginPath()
      context.arc(x, y, 32, 0, Math.PI * 2)
      context.fillStyle = '#f472b6'
      context.fill()
      context.beginPath()
      context.arc(canvas.width - x, canvas.height - y, 22, 0, Math.PI * 2)
      context.fillStyle = '#facc15'
      context.fill()
      frame = requestAnimationFrame(draw)
    }
    if (paused) {
      video.pause()
      return
    }
    draw(performance.now())
    let stream: MediaStream | undefined
    if (typeof canvas.captureStream === 'function') {
      stream = canvas.captureStream(30)
      video.srcObject = stream
      video.muted = true
      video.loop = true
      void video.play().catch(() => {})
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      video.pause()
      stream?.getTracks().forEach((track) => track.stop())
      if (video.srcObject === stream) video.srcObject = null
    }
  }, [paused])
  return (
    <LabStyled>
      <h1 className="lab__title">Marked video</h1>
      <p className="lab__hint">Video frames drive optics through requestVideoFrameCallback.</p>
      <div className="lab__media-stage">
        <video
          ref={videoRef}
          data-liquid-glass-backdrop=""
          muted
          playsInline
          loop
          className="lab__media-source"
        />
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={26}
          refDistance={0.05}
          shapeRadius={100}
          shapeRoundness={2}
          className="lab__media-pane"
        >
          Video optics
        </LiquidGlass>
      </div>
      <canvas ref={sourceRef} width={160} height={90} aria-hidden="true" style={{ display: 'none' }} />
      <div className="lab__actions">
        <button type="button" className="lab__button" onClick={() => setPaused((value) => !value)}>
          {paused ? 'Play video' : 'Pause video'}
        </button>
      </div>
    </LabStyled>
  )
}

function ControlsLab() {
  const [edge, setEdge] = useState('bold')
  const [tab, setTab] = useState('showcase')
  const [minimized, setMinimized] = useState(false)
  const tokenStyle = {
    '--liquid-glass-accent': '#ff8a5c',
    '--liquid-glass-lens-tint': 'rgba(255, 196, 84, 0.5)',
    '--liquid-glass-radius': '16px',
  } as CSSProperties
  return (
    <LabStyled>
      <h1 className="lab__title">Packaged controls</h1>
      <p className="lab__hint">Exercise click, drag, keyboard and minimized state.</p>
      <div className="lab__controls">
        <section className="lab__section">
          <h2 className="lab__section-title">SegmentedControl</h2>
          <SegmentedControl
            items={edgeItems}
            value={edge}
            onValueChange={setEdge}
            aria-label="Edge thickness"
          />
          <output className="lab__output">edge={edge}</output>
        </section>
        <section className="lab__section">
          <h2 className="lab__section-title">TabBar</h2>
          <TabBar
            items={tabItems}
            value={tab}
            onValueChange={setTab}
            minimized={minimized}
            aria-label="Main sections"
          />
          <div className="lab__actions">
            <button
              type="button"
              className="lab__button"
              onClick={() => setMinimized((value) => !value)}
            >
              {minimized ? 'Expand' : 'Minimize'}
            </button>
          </div>
          <output className="lab__output">tab={tab}</output>
        </section>
        <section className="lab__section">
          <h2 className="lab__section-title">Theme tokens</h2>
          <div className="lab__tokens" style={tokenStyle}>
            <SegmentedControl items={edgeItems} defaultValue="bold" aria-label="Themed edge" />
          </div>
        </section>
      </div>
    </LabStyled>
  )
}

function LabContent() {
  const params = useSearchParams()
  const view = params.get('case') ?? 'controls'
  if (view === 'scene') return <SceneLab />
  if (view === 'image') return <ImageLab />
  if (view === 'canvas') return <CanvasLab />
  if (view === 'video') return <VideoLab />
  return <ControlsLab />
}

export default function LabPage() {
  return (
    <Suspense fallback={null}>
      <LabContent />
    </Suspense>
  )
}
