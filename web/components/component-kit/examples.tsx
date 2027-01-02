'use client'

import {
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
} from 'react'
import { ArrowUpDown, Eye, Pause, Play } from 'lucide-react'
import Navbar from '@/components/navbar'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlass,
  SegmentedControl,
  Switch,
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

function readGlassStudioProps(values: KitControlValues) {
  return {
    refDistance: readNumber(values, 'refDistance', 0.05),
    refFactor: readNumber(values, 'refFactor', 1.4),
    refDispersion: readNumber(values, 'refDispersion', 0),
    refFresnelRange: readNumber(values, 'refFresnelRange', 30),
    refFresnelHardness: readNumber(values, 'refFresnelHardness', 20),
    refFresnelFactor: readNumber(values, 'refFresnelFactor', 20),
    glareRange: readNumber(values, 'glareRange', 30),
    glareHardness: readNumber(values, 'glareHardness', 20),
    glareFactor: readNumber(values, 'glareFactor', 90),
    glareConvergence: readNumber(values, 'glareConvergence', 50),
    glareOppositeFactor: readNumber(values, 'glareOppositeFactor', 80),
    glareAngle: readNumber(values, 'glareAngle', -45),
    blurRadius: readNumber(values, 'blurRadius', 1),
    blurEdge: readBoolean(values, 'blurEdge', true),
    shadowExpand: readNumber(values, 'shadowExpand', 25),
    shadowFactor: readNumber(values, 'shadowFactor', 15),
    shadowPosition: {
      x: readNumber(values, 'shadowX', 0),
      y: readNumber(values, 'shadowY', -10),
    },
  }
}

function LiquidGlassDemo({ values }: LiveExampleProps) {
  const label = readString(values, 'label', 'Liquid Glass')
  const refThickness = readNumber(values, 'refThickness', 20)
  const refDistance = readNumber(values, 'refDistance', 0.05)
  const refFactor = readNumber(values, 'refFactor', 1.4)
  const refDispersion = readNumber(values, 'refDispersion', 0)
  const refFresnelRange = readNumber(values, 'refFresnelRange', 30)
  const refFresnelHardness = readNumber(values, 'refFresnelHardness', 20)
  const refFresnelFactor = readNumber(values, 'refFresnelFactor', 20)
  const glareRange = readNumber(values, 'glareRange', 30)
  const glareHardness = readNumber(values, 'glareHardness', 20)
  const glareFactor = readNumber(values, 'glareFactor', 90)
  const glareConvergence = readNumber(values, 'glareConvergence', 50)
  const glareOppositeFactor = readNumber(values, 'glareOppositeFactor', 80)
  const glareAngle = readNumber(values, 'glareAngle', -45)
  const blurRadius = readNumber(values, 'blurRadius', 1)
  const blurEdge = readBoolean(values, 'blurEdge', true)
  const shadowExpand = readNumber(values, 'shadowExpand', 25)
  const shadowFactor = readNumber(values, 'shadowFactor', 15)
  const shadowX = readNumber(values, 'shadowX', 0)
  const shadowY = readNumber(values, 'shadowY', -10)
  const shapeRadius = readNumber(values, 'shapeRadius', 100)
  const shapeRoundness = readNumber(values, 'shapeRoundness', 2)
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const lensProfile = readEnum(values, 'lensProfile', lensProfiles, 'studio')
  const lensMaterial = readEnum(values, 'lensMaterial', lensMaterials, 'regular')
  const convexity = readNumber(values, 'convexity', 0)
  const tintOpacity = readNumber(values, 'tintOpacity', 0)
  const tintRgb = parseHexColor(readString(values, 'tint', '#ffffff')) ?? {
    r: 255,
    g: 255,
    b: 255,
  }

  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      tint={{ ...tintRgb, a: tintOpacity }}
      refThickness={refThickness}
      refDistance={refDistance}
      refFactor={refFactor}
      refDispersion={refDispersion}
      refFresnelRange={refFresnelRange}
      refFresnelHardness={refFresnelHardness}
      refFresnelFactor={refFresnelFactor}
      glareRange={glareRange}
      glareHardness={glareHardness}
      glareFactor={glareFactor}
      glareConvergence={glareConvergence}
      glareOppositeFactor={glareOppositeFactor}
      glareAngle={glareAngle}
      blurRadius={blurRadius}
      blurEdge={blurEdge}
      shadowExpand={shadowExpand}
      shadowFactor={shadowFactor}
      shadowPosition={{ x: shadowX, y: shadowY }}
      shapeRadius={shapeRadius}
      shapeRoundness={shapeRoundness}
      glareAngleMode={glareAngleMode}
      lensProfile={lensProfile}
      lensMaterial={lensMaterial}
      convexity={convexity}
      className="kit-demo-panel"
    >
      <p className="kit-demo-panel__title">{label}</p>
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
  const tintOpacity = readNumber(values, 'tintOpacity', 0.5)
  const refThickness = readNumber(values, 'refThickness', 12)
  const tint = { ...tintRgb, a: tintOpacity }
  const studioProps = readGlassStudioProps(values)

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
      {...studioProps}
      tint={tint}
      refThickness={refThickness}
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
  const label = readString(values, 'label', 'Background motion')
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const refThickness = readNumber(values, 'refThickness', 6)
  const shapeRadius = readNumber(values, 'shapeRadius', 100)
  const shapeRoundness = readNumber(values, 'shapeRoundness', 2)
  const tintOpacity = readNumber(values, 'tintOpacity', 0)
  const tintRgb = parseHexColor(readString(values, 'tint', '#ffffff')) ?? {
    r: 255,
    g: 255,
    b: 255,
  }
  const studioProps = readGlassStudioProps(values)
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
      {...studioProps}
      tint={{ ...tintRgb, a: tintOpacity }}
      refThickness={refThickness}
      shapeRadius={shapeRadius}
      shapeRoundness={shapeRoundness}
      glareAngleMode={glareAngleMode}
      ref={paneRef}
      className="kit-demo-icon__pane"
    >
      <button
        type="button"
        aria-pressed={paused}
        aria-label={label}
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
  const onColor = readString(values, 'onColor', '#30d158')
  const offColor = readString(values, 'offColor', '#5a5a5e')
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const refThickness = readNumber(values, 'refThickness', 6)
  const tintRgb = parseHexColor(readString(values, 'tint', '#ffffff')) ?? {
    r: 255,
    g: 255,
    b: 255,
  }
  const studioProps = readGlassStudioProps(values)

  return (
    <div className="kit-demo-switch">
      <Switch
        checked={checked}
        onCheckedChange={(next) => onChange('checked', next)}
        onColor={onColor}
        offColor={offColor}
        tint={tintRgb}
        aria-label="Toggle"
        glassProps={{ ...studioProps, glareAngleMode, refThickness }}
      />
    </div>
  )
}

function SegmentedDemo({ values, onChange }: LiveExampleProps) {
  const active = readEnum(values, 'value', edgeValues, 'bold')
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const refThickness = readNumber(values, 'refThickness', 6)
  const accent = readString(values, 'accent', '#5ac8fa')
  const lensTintRgb = parseHexColor(readString(values, 'lensTint', '#ffffff')) ?? {
    r: 255,
    g: 255,
    b: 255,
  }
  const lensTintOpacity = readNumber(values, 'lensTintOpacity', 0.35)
  const studioProps = readGlassStudioProps(values)
  const segmentedStyle: CSSProperties & {
    '--liquid-glass-accent': string
    '--liquid-glass-lens-tint': string
  } = {
    '--liquid-glass-accent': accent,
    '--liquid-glass-lens-tint': `rgba(${lensTintRgb.r}, ${lensTintRgb.g}, ${lensTintRgb.b}, ${lensTintOpacity})`,
  }

  return (
    <SegmentedControl
      items={edgeOptions.map((option) => ({ value: option.value, label: option.label }))}
      value={active}
      onValueChange={(next) => onChange('value', next)}
      aria-label=""
      glassProps={{ ...studioProps, glareAngleMode, refThickness }}
      style={segmentedStyle}
      className="kit-demo-segmented__control"
    />
  )
}

function NavbarDemo({ values }: LiveExampleProps) {
  const current = readEnum(values, 'current', navbarPages, 'showcase')
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const lensProfile = readEnum(values, 'lensProfile', lensProfiles, 'studio')
  const lensMaterial = readEnum(values, 'lensMaterial', lensMaterials, 'regular')
  const refThickness = readNumber(values, 'refThickness', 15)
  const convexity = readNumber(values, 'convexity', 0)
  const tintOpacity = readNumber(values, 'tintOpacity', 0)
  const tintRgb = parseHexColor(readString(values, 'tint', '#ffffff')) ?? {
    r: 255,
    g: 255,
    b: 255,
  }
  const studioProps = readGlassStudioProps(values)

  return (
    <div className="kit-demo-navbar">
      <Navbar
        current={current}
        preview
        glareAngleMode={glareAngleMode}
        lensProfile={lensProfile}
        lensMaterial={lensMaterial}
        convexity={convexity}
        settings={{
          ...GLASS_STUDIO_DEFAULTS,
          ...studioProps,
          refThickness,
          tint: { ...tintRgb, a: tintOpacity },
        }}
      />
    </div>
  )
}

function TabBarDemo({ values, onChange }: LiveExampleProps) {
  const active = readEnum(values, 'value', tabValues, 'showcase')
  const glareAngleMode = readEnum(values, 'glareAngleMode', glareModes, 'interactive')
  const minimized = readBoolean(values, 'minimized', false)
  const refThickness = readNumber(values, 'refThickness', 15)
  const accent = readString(values, 'accent', '#5ac8fa')
  const lensTintRgb = parseHexColor(readString(values, 'lensTint', '#ffffff')) ?? {
    r: 255,
    g: 255,
    b: 255,
  }
  const lensTintOpacity = readNumber(values, 'lensTintOpacity', 0.35)
  const studioProps = readGlassStudioProps(values)
  const tabBarStyle: CSSProperties & {
    '--liquid-glass-accent': string
    '--liquid-glass-lens-tint': string
  } = {
    '--liquid-glass-accent': accent,
    '--liquid-glass-lens-tint': `rgba(${lensTintRgb.r}, ${lensTintRgb.g}, ${lensTintRgb.b}, ${lensTintOpacity})`,
  }

  return (
    <div className="kit-demo-tabbar">
      <TabBar
        items={kitTabItems}
        value={active}
        onValueChange={(next) => onChange('value', next)}
        minimized={minimized}
        aria-label="Kit preview tabs"
        glassProps={{ ...studioProps, glareAngleMode, refThickness }}
        style={tabBarStyle}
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
