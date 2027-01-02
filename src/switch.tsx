import {
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { LiquidGlass, type LiquidGlassProps } from './LiquidGlass'
import { GLASS_STUDIO_DEFAULTS, type GlassStudioTint } from './studio-props'
import { SPRING_PRESETS } from './segments/spring'
import { useSpring } from './segments/use-spring'
import { LiquidGlassSceneContext } from './scene/context'

export type SwitchTint = Pick<GlassStudioTint, 'r' | 'g' | 'b'>

export interface SwitchProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  onColor?: string
  offColor?: string
  tint?: SwitchTint
  glassProps?: Partial<LiquidGlassProps>
  size?: 'md' | 'sm'
  disabled?: boolean
}

const SIZES = {
  md: { offset: 22, threshold: 26, rubberBand: 12, scale: 1 },
  sm: { offset: 13, threshold: 16, rubberBand: 6, scale: 0.7 },
} as const

function switchStudioDefaults(scale: number) {
  return {
    ...GLASS_STUDIO_DEFAULTS,
    refFresnelFactor: 0,
    refFresnelRange: GLASS_STUDIO_DEFAULTS.refFresnelRange * scale,
    glareFactor: 0,
    glareRange: GLASS_STUDIO_DEFAULTS.glareRange * scale,
    shadowExpand: GLASS_STUDIO_DEFAULTS.shadowExpand * scale,
    shadowPosition: {
      x: GLASS_STUDIO_DEFAULTS.shadowPosition.x * scale,
      y: GLASS_STUDIO_DEFAULTS.shadowPosition.y * scale,
    },
  }
}

export const Switch = forwardRef<HTMLDivElement, SwitchProps>((props, forwardedRef) => {
  const {
    checked,
    defaultChecked = false,
    onCheckedChange,
    onColor = '#30d158',
    offColor = '#5a5a5e',
    tint,
    glassProps,
    className = '',
    style,
    children,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    size = 'md',
    disabled = false,
    ...rest
  } = props
  void children
  const scene = useContext(LiquidGlassSceneContext)
  const controlled = checked !== undefined
  const [uncontrolled, setUncontrolled] = useState(defaultChecked)
  const value = checked !== undefined ? checked : uncontrolled
  const geometry = SIZES[size]
  const offset = geometry.offset
  const [knobDragX, setKnobDragX] = useState<number | null>(null)
  const [lensOn, setLensOn] = useState(false)
  const [visualOn, setVisualOn] = useState(value)
  const initialOffsetRef = useRef(value ? offset : 0)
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
  const rootRef = useRef<HTMLDivElement | null>(null)
  const knobPaneRef = useRef<HTMLDivElement | null>(null)
  const knobXRef = useRef(initialOffsetRef.current)
  const knobLiftRef = useRef(0)

  const setRootRef = useCallback(
    (element: HTMLDivElement | null) => {
      rootRef.current = element
      if (typeof forwardedRef === 'function') forwardedRef(element)
      else if (forwardedRef) forwardedRef.current = element
    },
    [forwardedRef]
  )

  const writeKnobStyle = useCallback(() => {
    const element = knobPaneRef.current
    if (!element) return
    const lift = knobLiftRef.current
    const shadowScale = SIZES[size].scale
    element.style.transform = `translateX(${knobXRef.current}px) scale(${1 + 0.5 * lift}, ${1 + 0.64 * lift})`
    element.style.boxShadow = `0 ${(1 + 6 * lift) * shadowScale}px ${(3 + 3 * lift) * shadowScale}px rgba(0, 0, 0, ${0.25 - 0.13 * lift})`
  }, [size])

  useSpring({
    target: knobDragX ?? (visualOn ? offset : 0),
    config: { response: knobDragX !== null ? 0.36 : 0.3, dampingRatio: 1 },
    initial: initialOffsetRef.current,
    refOnly: true,
    onValue: (next) => {
      knobXRef.current = next
      writeKnobStyle()
    },
  })

  const knobLift = useSpring({
    target: lensOn ? 1 : 0,
    config: lensOn ? SPRING_PRESETS.liftOn : SPRING_PRESETS.liftOff,
    initial: 0,
    onValue: (next) => {
      knobLiftRef.current = next
      writeKnobStyle()
    },
  })

  useEffect(() => {
    writeKnobStyle()
  }, [writeKnobStyle])

  useEffect(
    () => () => {
      if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
      if (dragFrameRef.current !== null) cancelAnimationFrame(dragFrameRef.current)
    },
    []
  )

  useEffect(() => {
    if (switchDragRef.current) return
    setVisualOn(value)
  }, [value])

  const rubberBand = (raw: number) => {
    const d = geometry.rubberBand
    const c = 0.55
    if (raw < 0) return -d * (1 - 1 / ((-raw * c) / d + 1))
    if (raw > offset) {
      return offset + d * (1 - 1 / (((raw - offset) * c) / d + 1))
    }
    return raw
  }

  const cancelPendingDrag = () => {
    if (dragFrameRef.current !== null) {
      cancelAnimationFrame(dragFrameRef.current)
      dragFrameRef.current = null
    }
    pendingDragXRef.current = null
  }

  const commit = (next: boolean) => {
    if (!controlled) setUncontrolled(next)
    if (next !== value) onCheckedChange?.(next)
    setVisualOn(controlled ? value : next)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    liftStartRef.current = performance.now()
    setLensOn(true)
    setVisualOn(value)
    switchDragRef.current = {
      startX: event.clientX,
      startChecked: value,
      armed: false,
      didFlip: false,
    }
    cancelPendingDrag()
    setKnobDragX(value ? offset : 0)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic or already-released pointers have nothing to capture.
    }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = switchDragRef.current
    if (!drag) return
    const dx = event.clientX - drag.startX
    pendingDragXRef.current = rubberBand((drag.startChecked ? offset : 0) + dx)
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
    } else if (toward >= geometry.threshold) {
      if (!drag.armed) drag.armed = true
      else if (visualOn === drag.startChecked) {
        setVisualOn(!drag.startChecked)
        drag.didFlip = true
      }
    }
  }

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = switchDragRef.current
    if (!drag) return
    cancelPendingDrag()
    const dx = event.clientX - drag.startX
    const toward = drag.startChecked ? -dx : dx
    let visual = visualOn
    if (toward >= geometry.threshold && drag.armed && visual === drag.startChecked) {
      visual = !drag.startChecked
      drag.didFlip = true
    }
    const committed =
      event.type === 'pointercancel'
        ? drag.startChecked
        : drag.didFlip
          ? visual
          : !drag.startChecked
    switchDraggedRef.current = event.type !== 'pointercancel'
    switchDragRef.current = null
    commit(committed)
    setKnobDragX(null)
    if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    const remaining = Math.max(0, liftStartRef.current + 235 - performance.now())
    liftTimerRef.current = setTimeout(() => setLensOn(false), remaining)
  }

  const onClick = () => {
    if (disabled) return
    if (switchDraggedRef.current) {
      switchDraggedRef.current = false
      return
    }
    commit(!value)
  }

  const knobTint = {
    r: tint?.r ?? glassProps?.tint?.r ?? 255,
    g: tint?.g ?? glassProps?.tint?.g ?? 255,
    b: tint?.b ?? glassProps?.tint?.b ?? 255,
  }
  const studioDefaults = switchStudioDefaults(geometry.scale)
  const thickness = glassProps?.refThickness ?? 6 * geometry.scale
  const baseFresnelRange = glassProps?.refFresnelRange ?? studioDefaults.refFresnelRange
  const baseFresnelFactor =
    glassProps?.refFresnelFactor ?? studioDefaults.refFresnelFactor
  const baseGlareFactor = glassProps?.glareFactor ?? studioDefaults.glareFactor
  const knobAlpha = 0.92 - 0.74 * knobLift
  const standaloneOpticalProps = scene
    ? {}
    : {
        distortionScale: glassProps?.distortionScale ?? -6 * geometry.scale,
        borderWidth: glassProps?.borderWidth ?? 0.45,
      }
  const standaloneKnobProps = scene
    ? {}
    : {
        ...standaloneOpticalProps,
        glassColor:
          glassProps?.glassColor ?? `rgb(${knobTint.r}, ${knobTint.g}, ${knobTint.b})`,
        backgroundOpacity: glassProps?.backgroundOpacity ?? knobAlpha,
      }

  return (
    <div
      {...rest}
      ref={setRootRef}
      aria-disabled={disabled || undefined}
      className={`liquid-glass-switch${visualOn ? ' liquid-glass-switch--on' : ''}${size === 'sm' ? ' liquid-glass-switch--sm' : ''} ${className}`.trim()}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <LiquidGlass
        {...GLASS_STUDIO_DEFAULTS}
        {...studioDefaults}
        {...glassProps}
        {...standaloneOpticalProps}
        refThickness={thickness}
        shapeRadius={100}
        shapeRoundness={2}
        className="liquid-glass-switch__pane"
      >
        <span
          className="liquid-glass-switch__track"
          style={{ backgroundColor: visualOn ? onColor : offColor }}
          aria-hidden="true"
        />
        <span className="liquid-glass-switch__off-dot" aria-hidden="true" />
        <span className="liquid-glass-switch__on-dash" aria-hidden="true" />
      </LiquidGlass>
      <LiquidGlass
        {...GLASS_STUDIO_DEFAULTS}
        {...studioDefaults}
        {...glassProps}
        {...standaloneKnobProps}
        tint={{ ...knobTint, a: knobAlpha }}
        refThickness={Math.max(1, (thickness / 6) * (10 - 2 * knobLift))}
        refFresnelRange={baseFresnelRange + 5 * geometry.scale * knobLift}
        refFresnelFactor={Math.max(0, baseFresnelFactor - 14 * knobLift)}
        glareFactor={Math.max(0, baseGlareFactor - 75 * knobLift)}
        magnification={1 - 0.22 * knobLift}
        shapeRadius={100}
        shapeRoundness={2}
        ref={knobPaneRef}
        className="liquid-glass-switch__knob"
        style={{ transform: `translateX(${initialOffsetRef.current}px)` }}
      >
        <span aria-hidden="true" />
      </LiquidGlass>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        className="liquid-glass-switch__hit"
        disabled={disabled}
        onClick={onClick}
      />
    </div>
  )
})
Switch.displayName = 'Switch'
