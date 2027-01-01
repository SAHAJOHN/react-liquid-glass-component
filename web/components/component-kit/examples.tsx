'use client'

import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ArrowUpDown, Eye, Pause, Play } from 'lucide-react'
import Navbar from '@/components/navbar'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlass,
  SegmentedControl,
  TabBar,
  type TabBarItem,
} from '@/components/liquid-glass-client'
import { useSpring } from '@/lib/use-spring'
import {
  parseHexColor,
  readBoolean,
  readEnum,
  readNumber,
  readString,
  type KitControlValue,
  type KitControlValues,
} from './controls'
import type { KitSlug } from './registry'

interface LiveExampleProps {
  values: KitControlValues
  onChange: (id: string, value: KitControlValue) => void
}

type EdgeOption = 'light' | 'bold' | 'max'
const edgeOptions: { value: EdgeOption; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'bold', label: 'Bold' },
  { value: 'max', label: 'Max' },
]
const edgeValues: readonly EdgeOption[] = ['light', 'bold', 'max']
const glareModes = ['manual', 'interactive'] as const
const lensProfiles = ['studio', 'ios'] as const
const lensMaterials = ['regular', 'clear'] as const
const navbarPages = ['showcase', 'components'] as const
const tabValues = ['showcase', 'demo', 'scroll-edge'] as const

const kitTabItems: TabBarItem[] = [
  { value: 'showcase', label: 'Showcase', icon: <Eye size={26} strokeWidth={2} /> },
  { value: 'demo', label: 'Demo', icon: <Play size={26} strokeWidth={2} /> },
  { value: 'scroll-edge', label: 'ScrollEdge', icon: <ArrowUpDown size={26} strokeWidth={2} /> },
]

function LiquidGlassDemo({ values }: LiveExampleProps) {
  const refThickness = readNumber(values, 'refThickness', 20)
  const shapeRadius = readNumber(values, 'shapeRadius', 100)
  const shapeRoundness = readNumber(values, 'shapeRoundness', 2)
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const lensProfile = readEnum(values, 'lensProfile', lensProfiles, 'studio')
  const lensMaterial = readEnum(values, 'lensMaterial', lensMaterials, 'regular')

  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      refThickness={refThickness}
      shapeRadius={shapeRadius}
      shapeRoundness={shapeRoundness}
      glareAngleMode={glareAngleMode}
      lensProfile={lensProfile}
      lensMaterial={lensMaterial}
      className="kit-demo-panel"
    >
      <p className="kit-demo-panel__title">Liquid Glass</p>
    </LiquidGlass>
  )
}

function GlassButtonDemo({ values }: LiveExampleProps) {
  const [pressed, setPressed] = useState(false)
  const paneRef = useRef<HTMLDivElement>(null)
  const label = readString(values, 'label', 'Button')
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const shapeRadius = readNumber(values, 'shapeRadius', 100)
  const shapeRoundness = readNumber(values, 'shapeRoundness', 2)
  const tintRgb = parseHexColor(readString(values, 'tint', '#5caaff')) ?? {
    r: 92,
    g: 170,
    b: 255,
  }
  const tint = { ...tintRgb, a: 0.5 }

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

  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      tint={tint}
      shapeRadius={shapeRadius}
      shapeRoundness={shapeRoundness}
      glareAngleMode={glareAngleMode}
      ref={paneRef}
      className="kit-demo-copy__pane"
    >
      <button
        type="button"
        className="kit-demo-copy__hit"
        onPointerDown={() => setPressed(true)}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          event.currentTarget.style.setProperty('--press-x', `${event.clientX - rect.left}px`)
          event.currentTarget.style.setProperty('--press-y', `${event.clientY - rect.top}px`)
        }}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
      >
        <span className="kit-demo-copy__highlight" aria-hidden="true" />
        <span className="kit-demo-copy__label">{label}</span>
      </button>
    </LiquidGlass>
  )
}

function IconButtonDemo({ values, onChange }: LiveExampleProps) {
  const paused = readBoolean(values, 'paused', false)
  const refThickness = readNumber(values, 'refThickness', 6)
  const shapeRadius = readNumber(values, 'shapeRadius', 100)
  const shapeRoundness = readNumber(values, 'shapeRoundness', 2)
  const [pressed, setPressed] = useState(false)
  const paneRef = useRef<HTMLDivElement>(null)

  useSpring(
    pressed ? 1.386 : 1,
    pressed ? 0.25 : 0.45,
    pressed ? 0.7 : 0.4,
    1,
    (value) => {
      const el = paneRef.current
      if (el) el.style.transform = `scale(${value})`
    },
    true
  )

  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      refThickness={refThickness}
      shapeRadius={shapeRadius}
      shapeRoundness={shapeRoundness}
      glareAngleMode="interactive"
      ref={paneRef}
      className="kit-demo-icon__pane"
    >
      <button
        type="button"
        aria-pressed={paused}
        aria-label="Background motion"
        className="kit-demo-icon__button"
        onPointerDown={() => setPressed(true)}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          event.currentTarget.style.setProperty('--press-x', `${event.clientX - rect.left}px`)
          event.currentTarget.style.setProperty('--press-y', `${event.clientY - rect.top}px`)
        }}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onClick={() => onChange('paused', !paused)}
      >
        <span className="kit-demo-icon__highlight" aria-hidden="true" />
        <span className="kit-demo-icon__glyph" aria-hidden="true">
          {paused ? <Play size={18} /> : <Pause size={18} />}
        </span>
      </button>
    </LiquidGlass>
  )
}

function SwitchDemo({ values, onChange }: LiveExampleProps) {
  const checked = readBoolean(values, 'checked', true)
  const refThickness = readNumber(values, 'refThickness', 6)
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const [knobDragX, setKnobDragX] = useState<number | null>(null)
  const [lensOn, setLensOn] = useState(false)
  const [visualOn, setVisualOn] = useState(checked)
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
  const knobLift = useSpring(
    lensOn ? 1 : 0,
    lensOn ? 0.23 : 0.5,
    lensOn ? 0.55 : 0.7,
    0,
    (value) => {
      knobLiftRef.current = value
      writeKnobStyle()
    }
  )

  useEffect(
    () => () => {
      if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
      if (dragFrameRef.current !== null) cancelAnimationFrame(dragFrameRef.current)
    },
    []
  )

  useEffect(() => {
    if (switchDragRef.current) return
    setVisualOn(checked)
  }, [checked])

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
      event.type === 'pointercancel'
        ? drag.startChecked
        : drag.didFlip
          ? visual
          : !drag.startChecked
    switchDraggedRef.current = true
    switchDragRef.current = null
    setVisualOn(committed)
    if (committed !== checked) onChange('checked', committed)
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
    onChange('checked', next)
  }

  return (
    <div
      className="kit-demo-switch"
      style={{ touchAction: 'none' }}
      onPointerDown={onSwitchPointerDown}
      onPointerMove={onSwitchPointerMove}
      onPointerUp={endSwitchDrag}
      onPointerCancel={endSwitchDrag}
    >
      <span
        className={`kit-demo-switch__wrap ${visualOn ? 'kit-demo-switch__wrap--on' : ''}`}
      >
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          refThickness={refThickness}
          shapeRadius={100}
          shapeRoundness={2}
          glareAngleMode={glareAngleMode}
          className="kit-demo-switch__pane"
        >
          <span className="kit-demo-switch__track" aria-hidden="true" />
          <span className="kit-demo-switch__off-dot" aria-hidden="true" />
          <span className="kit-demo-switch__on-dash" aria-hidden="true" />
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
          className="kit-demo-switch__knob-pane"
        >
          <span aria-hidden="true" />
        </LiquidGlass>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label="Toggle"
          className="kit-demo-switch__hit"
          onClick={onSwitchClick}
        />
      </span>
    </div>
  )
}

function SegmentedDemo({ values, onChange }: LiveExampleProps) {
  const active = readEnum(values, 'value', edgeValues, 'bold')
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const refThickness = readNumber(values, 'refThickness', 6)

  return (
    <SegmentedControl
      items={edgeOptions.map((option) => ({ value: option.value, label: option.label }))}
      value={active}
      onValueChange={(next) => onChange('value', next)}
      aria-label=""
      glassProps={{ glareAngleMode, refThickness }}
      className="kit-demo-segmented__control"
    />
  )
}

function NavbarDemo({ values }: LiveExampleProps) {
  const current = readEnum(values, 'current', navbarPages, 'showcase')
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const lensProfile = readEnum(values, 'lensProfile', lensProfiles, 'studio')
  const lensMaterial = readEnum(values, 'lensMaterial', lensMaterials, 'regular')

  return (
    <div className="kit-demo-navbar">
      <Navbar
        current={current}
        preview
        glareAngleMode={glareAngleMode}
        lensProfile={lensProfile}
        lensMaterial={lensMaterial}
      />
    </div>
  )
}

function TabBarDemo({ values, onChange }: LiveExampleProps) {
  const active = readEnum(values, 'value', tabValues, 'showcase')
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const minimized = readBoolean(values, 'minimized', false)

  return (
    <div className="kit-demo-tabbar">
      <TabBar
        items={kitTabItems}
        value={active}
        onValueChange={(next) => onChange('value', next)}
        minimized={minimized}
        aria-label="Kit preview tabs"
        glassProps={{ glareAngleMode }}
        className="kit-demo-tabbar__bar"
      />
    </div>
  )
}

export const LIVE_EXAMPLES: Record<KitSlug, ComponentType<LiveExampleProps>> = {
  'liquid-glass': LiquidGlassDemo,
  button: GlassButtonDemo,
  'icon-button': IconButtonDemo,
  switch: SwitchDemo,
  'segmented-control': SegmentedDemo,
  navbar: NavbarDemo,
  'tab-bar': TabBarDemo,
}
