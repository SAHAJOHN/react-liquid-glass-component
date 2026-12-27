'use client'

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import styled from 'styled-components'
import { Pause, Play } from 'lucide-react'
import Navbar from '@/components/navbar'
import { colors, fonts, fontSize, fontWeight, sectionPadding } from '@/lib/responsive'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlass,
  LiquidGlassScene,
} from '@/components/liquid-glass-client'
import AnimatedBackground from './animated-background'

const CanvasShowcaseStyled = styled(LiquidGlassScene)`
  position: relative;
  isolation: isolate;
  min-height: 100dvh;
  color: ${colors.foreground};
  background: #101c2b;

  .canvas-showcase__main {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100dvh;
    padding: calc(104px + max(16px, env(safe-area-inset-top))) ${sectionPadding.container}
      calc(40px + env(safe-area-inset-bottom));
  }

  .canvas-showcase__hero > .liquid-glass__content {
    display: block;
  }

  .canvas-showcase__hero {
    width: 880px;
    max-width: 100%;
    padding: 44px 48px;
  }

  .canvas-showcase__title {
    margin: 0 0 14px;
    max-width: 620px;
    color: ${colors.foreground};
    font-size: ${fontSize['4xl']};
    font-weight: ${fontWeight.bold};
    letter-spacing: -0.03em;
    line-height: 1.12;
  }

  .canvas-showcase__subtitle {
    max-width: 560px;
    margin: 0 0 28px;
    color: ${colors.foregroundMuted};
    font-size: ${fontSize.xl};
    font-weight: ${fontWeight.normal};
    line-height: 1.55;
  }

  .canvas-showcase__install-row {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 620px;
    margin-bottom: 32px;
    padding: 6px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 9999px;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.09), rgba(255, 255, 255, 0.04));
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.1),
      0 10px 28px rgba(0, 0, 0, 0.22);
  }

  .canvas-showcase__command {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 10px;
    row-gap: 2px;
    min-width: 0;
    padding: 0 8px 0 16px;
    color: ${colors.foregroundMuted};
    font-family: ${fonts.mono};
    font-size: ${fontSize.md};
    line-height: 1.45;
    letter-spacing: 0.01em;
  }

  .canvas-showcase__prompt {
    color: ${colors.amber};
    font-weight: ${fontWeight.bold};
    user-select: none;
  }

  .canvas-showcase__command-prefix {
    color: ${colors.foregroundDim};
    white-space: nowrap;
  }

  .canvas-showcase__package {
    min-width: 0;
    color: ${colors.foreground};
    font-weight: ${fontWeight.semibold};
    overflow-wrap: anywhere;
  }

  .canvas-showcase__controls-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 18px 36px;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
    padding-top: 22px;
  }

  .canvas-showcase__control-group {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
  }

  .canvas-showcase__control-label {
    color: ${colors.foregroundMuted};
    font-size: ${fontSize.sm};
    font-weight: ${fontWeight.medium};
  }

  .canvas-showcase__switch-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }

  .canvas-showcase__switch-pane {
    width: 63px;
    height: 28px;
    padding: 0;
  }

  .canvas-showcase__switch-track {
    position: absolute;
    inset: 0;
    border-radius: 9999px;
    background: #5a5a5e;
    transition: background-color 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .canvas-showcase__switch-wrap--on .canvas-showcase__switch-track {
    background: #30d158;
    transition-duration: 0.68s;
  }

  .canvas-showcase__switch-pane > .liquid-glass__content {
    position: relative;
    display: block;
    height: 100%;
  }

  .canvas-showcase__switch-hit {
    position: absolute;
    inset: -8px 0;
    width: 100%;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    cursor: pointer;
    touch-action: none;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid ${colors.ice};
      outline-offset: 3px;
    }
  }

  .canvas-showcase__switch-off-dot {
    position: absolute;
    right: 8.5px;
    top: 50%;
    width: 9px;
    height: 9px;
    border: 1.5px solid rgba(255, 255, 255, 0.55);
    border-radius: 50%;
    transform: translateY(-50%);
    transition: opacity 0.2s ease;
  }

  .canvas-showcase__switch-wrap--on .canvas-showcase__switch-off-dot {
    opacity: 0;
  }

  .canvas-showcase__switch-on-dash {
    position: absolute;
    left: 13px;
    top: 50%;
    width: 3px;
    height: 13px;
    border-radius: 9999px;
    background: rgba(255, 255, 255, 0.9);
    transform: translate(-50%, -50%);
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  .canvas-showcase__switch-wrap--on .canvas-showcase__switch-on-dash {
    opacity: 1;
  }

  .canvas-showcase__switch-knob-pane {
    position: absolute;
    left: 2px;
    top: 10px;
    width: 37px;
    height: 24px;
    padding: 0;
    transform: translateX(22px);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  }

  .canvas-showcase__switch-knob-pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .canvas-showcase__switch-wrap:has(.canvas-showcase__switch-hit:active)
    .canvas-showcase__switch-knob-pane {
    box-shadow: 0 7px 6px rgba(0, 0, 0, 0.18);
  }

  .canvas-showcase__segmented-pane {
    width: 180px;
    padding: 3px;
  }

  .canvas-showcase__segmented-pane > .liquid-glass__content {
    display: block;
  }

  .canvas-showcase__segmented {
    position: relative;
    display: inline-flex;
    width: 100%;
  }

  .canvas-showcase__segmented-pill {
    position: absolute;
    top: 3px;
    left: 3px;
    width: calc((100% - 6px) / 3);
    height: 38px;
    pointer-events: none;
  }

  .canvas-showcase__segmented-lens {
    position: absolute;
    padding: 0;
  }

  .canvas-showcase__segmented-lens > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .canvas-showcase__segmented-tint {
    position: absolute;
    border-radius: 9999px;
    overflow: hidden;
    color: #5ac8fa;
    pointer-events: none;
  }

  .canvas-showcase__segmented-tint-inner {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    text-align: center;
  }

  .canvas-showcase__segmented-option {
    position: relative;
    z-index: 1;
    flex: 1 1 0;
    min-width: 0;
    min-height: 38px;
    padding: 8px;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: ${colors.foregroundMuted};
    font-family: ${fonts.sans};
    font-size: ${fontSize.sm};
    font-weight: ${fontWeight.semibold};
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    &:focus-visible {
      outline: 2px solid ${colors.ice};
      outline-offset: 3px;
    }
  }

  .canvas-showcase__icon-pane {
    width: 44px;
    height: 44px;
    padding: 0;
    border-radius: 50%;
  }

  .canvas-showcase__icon-pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .canvas-showcase__icon-button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: ${colors.foreground};
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid ${colors.ice};
      outline-offset: 3px;
    }
  }

  .canvas-showcase__icon-glyph {
    display: inline-flex;
  }

  .canvas-showcase__press-highlight {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    opacity: 0;
    background: radial-gradient(
      circle at var(--press-x, 50%) var(--press-y, 50%),
      rgba(255, 255, 255, 0.45),
      transparent 65%
    );
    transition: opacity 0.06s linear;
  }

  .canvas-showcase__icon-button:active .canvas-showcase__press-highlight,
  .canvas-showcase__copy-hit:active .canvas-showcase__press-highlight {
    opacity: 1;
    transition-duration: 0.15s;
  }

  .canvas-showcase__copy-pane {
    flex: 0 0 auto;
    padding: 0;
  }

  .canvas-showcase__copy-pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .canvas-showcase__copy-hit {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    min-height: 48px;
    padding: 12px 28px;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: ${colors.inkText};
    font-family: ${fonts.sans};
    font-size: ${fontSize.md};
    font-weight: ${fontWeight.semibold};
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid ${colors.ice};
      outline-offset: 3px;
    }
  }

  .canvas-showcase__copy-label {
    display: inline-flex;
  }

  @media (prefers-reduced-motion: reduce) {
    .canvas-showcase__switch-track,
    .canvas-showcase__segmented-option {
      transition: none;
    }
  }

  @media (max-width: 700px) {
    .canvas-showcase__main {
      padding-top: calc(40px + env(safe-area-inset-top));
      padding-left: max(16px, env(safe-area-inset-left));
      padding-right: max(16px, env(safe-area-inset-right));
      padding-bottom: calc(104px + env(safe-area-inset-bottom));
    }

    .canvas-showcase__hero {
      padding: 32px 24px;
    }

    .canvas-showcase__title {
      font-size: clamp(1.7rem, 7vw, 2.6rem);
    }

    .canvas-showcase__install-row {
      margin-bottom: 24px;
    }

    .canvas-showcase__command {
      padding: 0 4px 0 10px;
      font-size: ${fontSize.sm};
      column-gap: 8px;
    }

    .canvas-showcase__copy-hit {
      min-height: 44px;
      padding: 10px 20px;
    }

    .canvas-showcase__switch-group,
    .canvas-showcase__edge-group {
      flex: 1 1 100%;
    }
  }
`

const packageName = 'react-liquid-glass-component'
const installCommand = `npm install ${packageName}`

const EDGE_THICKNESS = { light: 8, bold: 20, max: 48 } as const
type EdgeOption = keyof typeof EDGE_THICKNESS
const edgeOptions: { id: EdgeOption; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'bold', label: 'Bold' },
  { id: 'max', label: 'Max' },
]

// Spring parameters are response/damping pairs measured from iOS 26 (see research notes in git history).
function useSpring(
  targetValue: number,
  response: number,
  dampingRatio: number,
  initialValue = targetValue,
  onValue?: (value: number) => void,
  refOnly = false
) {
  const [value, setValue] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? targetValue
      : initialValue
  )
  const springRef = useRef({ value: initialValue, velocity: 0, target: targetValue, response, dampingRatio })
  const frameRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    },
    []
  )

  useEffect(() => {
    const spring = springRef.current
    spring.target = targetValue
    spring.response = response
    spring.dampingRatio = dampingRatio
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spring.value = targetValue
      spring.velocity = 0
      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = null
          onValue?.(springRef.current.target)
          setValue(springRef.current.target)
        })
      }
      return
    }
    if (frameRef.current !== null) return
    let last = performance.now()
    const tick = (now: number) => {
      const current = springRef.current
      const dt = Math.min((now - last) / 1000, 0.032)
      last = now
      const omega = (2 * Math.PI) / current.response
      const steps = Math.max(1, Math.ceil(dt / 0.004))
      const stepDt = dt / steps
      for (let i = 0; i < steps; i += 1) {
        const acceleration = -omega * omega * (current.value - current.target) - 2 * current.dampingRatio * omega * current.velocity
        current.velocity += acceleration * stepDt
        current.value += current.velocity * stepDt
      }
      if (Math.abs(current.value - current.target) < 0.0005 && Math.abs(current.velocity) < 0.0005) {
        current.value = current.target
        current.velocity = 0
        frameRef.current = null
        onValue?.(current.target)
        setValue(current.target)
        return
      }
      if (onValue) onValue(current.value)
      if (!refOnly) setValue(current.value)
      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }, [targetValue, response, dampingRatio])

  return value
}

function useThrottledValue<T>(value: T, wait = 150) {
  const [throttled, setThrottled] = useState(value)
  const lastRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current)
    },
    []
  )

  useEffect(() => {
    const now = performance.now()
    const remaining = wait - (now - lastRef.current)
    if (remaining <= 0) {
      lastRef.current = now
      setThrottled(value)
      return
    }
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      lastRef.current = performance.now()
      setThrottled(value)
    }, remaining)
  }, [value, wait])

  return throttled
}

function CopyControl({
  text,
  label,
  glareAngleMode,
}: {
  text: string
  label: string
  glareAngleMode: 'interactive' | 'manual'
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [pressed, setPressed] = useState(false)
  useSpring(
    pressed ? 1.15 : 1,
    pressed ? 0.25 : 0.45,
    pressed ? 0.7 : 0.4,
    1,
    (value) => {
      const el = paneRef.current
      if (el) el.style.transform = `scale(${value})`
    },
    true
  )
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const paneRef = useRef<HTMLDivElement>(null)

  useEffect(
    () => () => {
      if (resetTimer.current !== null) clearTimeout(resetTimer.current)
    },
    []
  )

  const copy = async () => {
    if (resetTimer.current !== null) clearTimeout(resetTimer.current)
    try {
      await navigator.clipboard.writeText(text)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
    resetTimer.current = setTimeout(() => setStatus('idle'), 2500)
  }

  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      tint={{ r: 232, g: 163, b: 61, a: 0.5 }}
      shapeRadius={100}
      shapeRoundness={2}
      glareAngleMode={glareAngleMode}
      ref={paneRef}
      className="canvas-showcase__copy-pane"
    >
      <button
        type="button"
        className="canvas-showcase__copy-hit"
        onPointerDown={() => setPressed(true)}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          event.currentTarget.style.setProperty('--press-x', `${event.clientX - rect.left}px`)
          event.currentTarget.style.setProperty('--press-y', `${event.clientY - rect.top}px`)
        }}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onClick={copy}
        aria-label={
          status === 'copied'
            ? `${label} copied`
            : status === 'failed'
              ? `Copy failed. Retry ${label}`
              : `Copy ${label}`
        }
        aria-live="polite"
      >
        <span className="canvas-showcase__press-highlight" aria-hidden="true" />
        <span className="canvas-showcase__copy-label">
          {status === 'copied' ? 'Copied' : status === 'failed' ? 'Retry copy' : 'Copy'}
        </span>
      </button>
    </LiquidGlass>
  )
}

function SwitchControl({
  checked,
  glareAngleMode,
  onCommit,
}: {
  checked: boolean
  glareAngleMode: 'interactive' | 'manual'
  onCommit: (next: boolean) => void
}) {
  const [knobDragX, setKnobDragX] = useState<number | null>(null)
  const [lensOn, setLensOn] = useState(false)
  const [visualOn, setVisualOn] = useState(true)
  const switchDragRef = useRef<{
    startX: number
    startChecked: boolean
    armed: boolean
    didFlip: boolean
  } | null>(null)
  const switchDraggedRef = useRef(false)
  const liftStartRef = useRef(0)
  const liftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingDragXRef = useRef<number | null>(null)
  const dragFrameRef = useRef<number | null>(null)
  const knobPaneRef = useRef<HTMLDivElement>(null)
  const knobXRef = useRef(22)
  const knobLiftRef = useRef(0)
  const writeKnobStyle = () => {
    const el = knobPaneRef.current
    if (!el) return
    const lift = knobLiftRef.current
    el.style.transform = `translateX(${knobXRef.current}px) scale(${1 + 0.5 * lift}, ${1 + 0.64 * lift})`
    el.style.boxShadow = `0 ${1 + 6 * lift}px ${3 + 3 * lift}px rgba(0, 0, 0, ${0.25 - 0.13 * lift})`
  }
  useSpring(
    knobDragX ?? (visualOn ? 22 : 0),
    knobDragX !== null ? 0.36 : 0.3,
    1,
    22,
    (value) => {
      knobXRef.current = value
      writeKnobStyle()
    },
    true
  )
  const knobLift = useSpring(lensOn ? 1 : 0, lensOn ? 0.23 : 0.5, lensOn ? 0.55 : 0.7, 0, (value) => {
    knobLiftRef.current = value
    writeKnobStyle()
  })

  useEffect(
    () => () => {
      if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
      if (dragFrameRef.current !== null) cancelAnimationFrame(dragFrameRef.current)
    },
    []
  )

  const rubberBand = (raw: number) => {
    const d = 12
    const c = 0.55
    if (raw < 0) return -d * (1 - 1 / ((-raw * c) / d + 1))
    if (raw > 22) return 22 + d * (1 - 1 / (((raw - 22) * c) / d + 1))
    return raw
  }

  const cancelPendingDrag = () => {
    if (dragFrameRef.current !== null) {
      cancelAnimationFrame(dragFrameRef.current)
      dragFrameRef.current = null
    }
    pendingDragXRef.current = null
  }

  const onSwitchPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    liftStartRef.current = performance.now()
    setLensOn(true)
    setVisualOn(checked)
    switchDragRef.current = {
      startX: event.clientX,
      startChecked: checked,
      armed: false,
      didFlip: false,
    }
    cancelPendingDrag()
    setKnobDragX(checked ? 22 : 0)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic or already-released pointers have nothing to capture.
    }
  }

  const onSwitchPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = switchDragRef.current
    if (!drag) return
    const dx = event.clientX - drag.startX
    pendingDragXRef.current = rubberBand((drag.startChecked ? 22 : 0) + dx)
    if (dragFrameRef.current === null) {
      dragFrameRef.current = requestAnimationFrame(() => {
        dragFrameRef.current = null
        if (pendingDragXRef.current !== null) setKnobDragX(pendingDragXRef.current)
      })
    }
    const toward = drag.startChecked ? -dx : dx
    if (toward < 0) {
      drag.armed = false
      if (visualOn !== drag.startChecked) setVisualOn(drag.startChecked)
    } else if (toward >= 26) {
      if (!drag.armed) drag.armed = true
      else if (visualOn === drag.startChecked) {
        setVisualOn(!drag.startChecked)
        drag.didFlip = true
      }
    }
  }

  const endSwitchDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = switchDragRef.current
    if (!drag) return
    cancelPendingDrag()
    const dx = event.clientX - drag.startX
    const toward = drag.startChecked ? -dx : dx
    let visual = visualOn
    if (toward >= 26 && drag.armed && visual === drag.startChecked) {
      visual = !drag.startChecked
      drag.didFlip = true
    }
    const committed =
      event.type === 'pointercancel' ? drag.startChecked : drag.didFlip ? visual : !drag.startChecked
    switchDraggedRef.current = true
    switchDragRef.current = null
    setVisualOn(committed)
    onCommit(committed)
    setKnobDragX(null)
    if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    const remaining = Math.max(0, liftStartRef.current + 235 - performance.now())
    liftTimerRef.current = setTimeout(() => setLensOn(false), remaining)
  }

  const onSwitchClick = () => {
    if (switchDraggedRef.current) {
      switchDraggedRef.current = false
      return
    }
    const next = !checked
    setVisualOn(next)
    onCommit(next)
  }

  return (
    <div
      className="canvas-showcase__control-group canvas-showcase__switch-group"
      style={{ touchAction: 'none' }}
      onPointerDown={onSwitchPointerDown}
      onPointerMove={onSwitchPointerMove}
      onPointerUp={endSwitchDrag}
      onPointerCancel={endSwitchDrag}
    >
      <span className="canvas-showcase__control-label" id="glare-switch-label">
        Glare follows mouse
      </span>
      <span
        className={`canvas-showcase__switch-wrap ${visualOn ? 'canvas-showcase__switch-wrap--on' : ''}`}
      >
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={6}
          shapeRadius={100}
          shapeRoundness={2}
          glareAngleMode={glareAngleMode}
          className="canvas-showcase__switch-pane"
        >
          <span className="canvas-showcase__switch-track" aria-hidden="true" />
          <span className="canvas-showcase__switch-off-dot" aria-hidden="true" />
          <span className="canvas-showcase__switch-on-dash" aria-hidden="true" />
        </LiquidGlass>
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          tint={{ r: 255, g: 255, b: 255, a: 0.92 - 0.74 * knobLift }}
          refThickness={Math.max(8, 10 - 2 * knobLift)}
          refFresnelRange={30 + 5 * knobLift}
          refFresnelFactor={20 - 14 * knobLift}
          glareFactor={90 - 75 * knobLift}
          magnification={1 - 0.22 * knobLift}
          shapeRadius={100}
          shapeRoundness={2}
          glareAngleMode={glareAngleMode}
          ref={knobPaneRef}
          className="canvas-showcase__switch-knob-pane"
        >
          <span aria-hidden="true" />
        </LiquidGlass>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby="glare-switch-label"
          className="canvas-showcase__switch-hit"
          onClick={onSwitchClick}
        />
      </span>
    </div>
  )
}

export default function CanvasShowcase() {
  const [glareFollowsMouse, setGlareFollowsMouse] = useState(true)
  const [edge, setEdge] = useState<EdgeOption>('bold')
  const [motionPaused, setMotionPaused] = useState(false)
  const sceneMotionPaused = useThrottledValue(motionPaused)
  const glareFollowsScene = useThrottledValue(glareFollowsMouse)
  const sceneEdge = useThrottledValue(edge)
  const glareAngleMode = glareFollowsScene ? 'interactive' : 'manual'
  const edgeIndex = edgeOptions.findIndex((option) => option.id === edge)
  const [segPressed, setSegPressed] = useState(false)
  const [segLiftOn, setSegLiftOn] = useState(false)
  const [iconPressed, setIconPressed] = useState(false)
  const [scrubTargetX, setScrubTargetX] = useState<number | null>(null)
  const [scrubbing, setScrubbing] = useState(false)
  const [settling, setSettling] = useState(false)
  const downXRef = useRef(0)
  const segLiftStartRef = useRef(0)
  const segLiftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const segmentedRef = useRef<HTMLDivElement>(null)
  const [segWidthPx, setSegWidthPx] = useState(180)
  const pillX = useSpring(
    scrubTargetX ?? edgeIndex * 100,
    scrubbing ? 0.15 : settling ? 0.5 : 0.4,
    scrubbing || settling ? 1 : 0.85,
    100
  )
  const segLift = useSpring(
    segLiftOn ? 1 : 0,
    segLiftOn ? 0.23 : 0.5,
    segLiftOn ? 0.55 : 0.7,
    0
  )
  useEffect(() => {
    const el = segmentedRef.current
    if (!el) return
    const observer = new ResizeObserver(() => setSegWidthPx(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(
    () => () => {
      if (segLiftTimerRef.current !== null) clearTimeout(segLiftTimerRef.current)
    },
    []
  )
  const iconPaneRef = useRef<HTMLDivElement>(null)
  useSpring(
    iconPressed ? 1.386 : 1,
    iconPressed ? 0.25 : 0.45,
    iconPressed ? 0.7 : 0.4,
    1,
    (value) => {
      const el = iconPaneRef.current
      if (el) el.style.transform = `scale(${value})`
    },
    true
  )

  const onSegmentedKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    let next = edgeIndex
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (edgeIndex + 1) % 3
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (edgeIndex + 2) % 3
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = 2
    setEdge(edgeOptions[next].id)
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }

  const updateScrub = (clientX: number, rect: DOMRect) => {
    const segW = rect.width / 3
    const raw = clientX - rect.left
    const lo = segW / 2
    const hi = rect.width - segW / 2
    const over = raw < lo ? lo - raw : raw > hi ? raw - hi : 0
    const rubber = 12 * (1 - 1 / ((over * 0.55) / 12 + 1))
    const center = raw < lo ? lo - rubber : raw > hi ? hi + rubber : raw
    setScrubTargetX(((center / segW) - 0.5) * 100)
  }

  const onSegmentedPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const rect = segmentedRef.current?.getBoundingClientRect()
    if (!rect) return
    downXRef.current = event.clientX
    if (segLiftTimerRef.current !== null) clearTimeout(segLiftTimerRef.current)
    segLiftStartRef.current = performance.now()
    setSegLiftOn(true)
    setSegPressed(true)
    setSettling(false)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic pointers have nothing to capture.
    }
    const rel = (event.clientX - rect.left) / rect.width
    const idx = Math.min(2, Math.max(0, Math.floor(rel * 3)))
    if (idx !== edgeIndex) updateScrub(event.clientX, rect)
  }

  const onSegmentedPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!segPressed) return
    const rect = segmentedRef.current?.getBoundingClientRect()
    if (!rect) return
    if (!scrubbing) {
      if (Math.abs(event.clientX - downXRef.current) <= 8) return
      setScrubbing(true)
    }
    updateScrub(event.clientX, rect)
  }

  const endSegmentedScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!segPressed) return
    setSegPressed(false)
    if (segLiftTimerRef.current !== null) clearTimeout(segLiftTimerRef.current)
    const remaining = Math.max(0, segLiftStartRef.current + 235 - performance.now())
    segLiftTimerRef.current = setTimeout(() => setSegLiftOn(false), remaining)
    if (event.type === 'pointerup') {
      const rect = segmentedRef.current?.getBoundingClientRect()
      if (rect) {
        const rel = (event.clientX - rect.left) / rect.width
        const idx = Math.min(2, Math.max(0, Math.floor(rel * 3)))
        setEdge(edgeOptions[idx].id)
        setSettling(true)
      }
    }
    if (!scrubbing) {
      setScrubTargetX(null)
      return
    }
    setScrubbing(false)
    setSettling(true)
    setScrubTargetX(null)
  }

  return (
    <CanvasShowcaseStyled background="#101c2b" maxPixelRatio={2} maxCanvasPixels={4_000_000}>
      <AnimatedBackground paused={sceneMotionPaused} />
      <main className="canvas-showcase__main">
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={EDGE_THICKNESS[sceneEdge]}
          glareAngleMode={glareAngleMode}
          className="canvas-showcase__hero"
          aria-labelledby="showcase-title"
        >
          <h1 className="canvas-showcase__title" id="showcase-title">
            Glass that bends the page behind it.
          </h1>
          <p className="canvas-showcase__subtitle">
            A React component that refracts the live page behind it. Move your mouse, scroll, and
            watch the backdrop move through every pane.
          </p>
          <div className="canvas-showcase__install-row">
            <code className="canvas-showcase__command">
              <span className="canvas-showcase__prompt" aria-hidden="true">
                $
              </span>
              <span className="canvas-showcase__command-prefix">npm install</span>
              <span className="canvas-showcase__package">{packageName}</span>
            </code>
            <CopyControl
              text={installCommand}
              label="install command"
              glareAngleMode={glareAngleMode}
            />
          </div>
          <div className="canvas-showcase__controls-row">
            <SwitchControl
              checked={glareFollowsMouse}
              glareAngleMode={glareAngleMode}
              onCommit={setGlareFollowsMouse}
            />
            <div
              className="canvas-showcase__control-group canvas-showcase__edge-group"
              style={{ touchAction: 'none' }}
              onPointerDown={onSegmentedPointerDown}
              onPointerMove={onSegmentedPointerMove}
              onPointerUp={endSegmentedScrub}
              onPointerCancel={endSegmentedScrub}
            >
              <span className="canvas-showcase__control-label" id="edge-label">
                Edge
              </span>
              <div style={{ position: 'relative' }}>
                <LiquidGlass
                  {...GLASS_STUDIO_DEFAULTS}
                  refThickness={6}
                  shapeRadius={100} shapeRoundness={2}
                  glareAngleMode={glareAngleMode}
                  className="canvas-showcase__segmented-pane"
                >
                  <div
                    ref={segmentedRef}
                    className="canvas-showcase__segmented"
                    role="radiogroup"
                    aria-labelledby="edge-label"
                    onKeyDown={onSegmentedKeyDown}
                  >
                    {edgeOptions.map((option, index) => {
                      const segItemW = segWidthPx / 3
                      const lensCenterPx =
                        segItemW / 2 + ((pillX - index * 100) / 100) * segItemW
                      const lensHalfPx = segItemW / 2 + 8 * segLift
                      const tintWindowLeftPx = lensCenterPx - lensHalfPx
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={edge === option.id}
                          tabIndex={edge === option.id ? 0 : -1}
                          className="canvas-showcase__segmented-option"
                          onClick={() => setEdge(option.id)}
                        >
                          <span
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              height: '100%',
                              textAlign: 'center',
                            }}
                          >
                            {option.label}
                          </span>
                          <span
                            className="canvas-showcase__segmented-tint"
                            style={{
                              left: tintWindowLeftPx,
                              top: -8 * segLift,
                              width: segItemW + 16 * segLift,
                              height: 38 + 16 * segLift,
                            }}
                          >
                            <span
                              className="canvas-showcase__segmented-tint-inner"
                              style={{ left: -tintWindowLeftPx, width: segItemW }}
                            >
                              {option.label}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </LiquidGlass>
                <div
                  className="canvas-showcase__segmented-pill"
                  aria-hidden="true"
                  style={{ transform: `translateX(${pillX}%)` }}
                >
                  <LiquidGlass
                    {...GLASS_STUDIO_DEFAULTS}
                    tint={{ r: 255, g: 255, b: 255, a: 0.35 }}
                    refThickness={3 + 5 * segLift}
                    refDistance={0.002 + 0.005 * segLift}
                    shapeRadius={100}
                    shapeRoundness={2}
                    glareAngleMode={glareAngleMode}
                    className="canvas-showcase__segmented-lens"
                    style={{
                      left: `${-8 * segLift}px`,
                      top: `${-8 * segLift}px`,
                      width: `calc(100% + ${16 * segLift}px)`,
                      height: `${38 + 16 * segLift}px`,
                      boxShadow: `0 ${1 + 6 * segLift}px ${3 + 3 * segLift}px rgba(0, 0, 0, ${0.25 - 0.13 * segLift})`,
                    }}
                  >
                    <span aria-hidden="true" />
                  </LiquidGlass>
                </div>
              </div>
            </div>
            <div className="canvas-showcase__control-group">
              <span className="canvas-showcase__control-label">Motion</span>
              <LiquidGlass
                {...GLASS_STUDIO_DEFAULTS}
                refThickness={6}
                shapeRadius={100} shapeRoundness={2}
                glareAngleMode={glareAngleMode}
                ref={iconPaneRef}
                className="canvas-showcase__icon-pane"
              >
                <button
                  type="button"
                  aria-pressed={motionPaused}
                  aria-label="Background motion"
                  className="canvas-showcase__icon-button"
                  onPointerDown={() => setIconPressed(true)}
                  onPointerMove={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect()
                    event.currentTarget.style.setProperty('--press-x', `${event.clientX - rect.left}px`)
                    event.currentTarget.style.setProperty('--press-y', `${event.clientY - rect.top}px`)
                  }}
                  onPointerUp={() => setIconPressed(false)}
                  onPointerLeave={() => setIconPressed(false)}
                  onPointerCancel={() => setIconPressed(false)}
                  onClick={() => setMotionPaused((value) => !value)}
                >
                  <span className="canvas-showcase__press-highlight" aria-hidden="true" />
                  <span className="canvas-showcase__icon-glyph" aria-hidden="true">
                    {motionPaused ? <Play size={18} /> : <Pause size={18} />}
                  </span>
                </button>
              </LiquidGlass>
            </div>
          </div>
        </LiquidGlass>
      </main>
      <Navbar current="showcase" settings={GLASS_STUDIO_DEFAULTS} glareAngleMode={glareAngleMode} />
    </CanvasShowcaseStyled>
  )
}
