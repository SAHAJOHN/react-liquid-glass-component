import {
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from 'react'
import { LiquidGlass, type LiquidGlassProps } from './LiquidGlass'
import { GLASS_STUDIO_DEFAULTS } from './studio-props'
import { useSegments } from './segments/use-segments'
import { useLensTint } from './segments/theme'
import { LiquidGlassSceneContext } from './scene/context'

export interface SegmentedControlItem {
  value: string
  label: ReactNode
  icon?: ReactNode
}

export interface SegmentedControlProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> {
  items: SegmentedControlItem[]
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string) => void
  glassProps?: Partial<LiquidGlassProps>
}

const DEFAULT_OPTIONS_WIDTH = 174

export const SegmentedControl = forwardRef<HTMLDivElement, SegmentedControlProps>(
  (props, forwardedRef) => {
    const {
      items,
      value,
      defaultValue,
      onValueChange,
      glassProps,
      className = '',
      style,
      children,
      ...rest
    } = props
    void children
    const rootRef = useRef<HTMLDivElement | null>(null)
    const optionsRef = useRef<HTMLDivElement | null>(null)
    const lensRef = useRef<HTMLDivElement | null>(null)
    const scene = useContext(LiquidGlassSceneContext)
    const tint = useLensTint(rootRef)
    const [optionsWidth, setOptionsWidth] = useState(DEFAULT_OPTIONS_WIDTH)
    const values = useMemo(() => items.map((item) => item.value), [items])
    const engine = useSegments({
      values,
      value,
      defaultValue,
      onValueChange,
      paddingPx: 0,
    })
    const {
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      'aria-describedby': ariaDescribedBy,
      ...rootProps
    } = rest
    const setRootRef = useCallback(
      (element: HTMLDivElement | null) => {
        rootRef.current = element
        if (typeof forwardedRef === 'function') forwardedRef(element)
        else if (forwardedRef) forwardedRef.current = element
      },
      [forwardedRef]
    )

    useEffect(() => {
      const element = optionsRef.current
      if (!element) return
      const measure = () => {
        const width = element.clientWidth || element.getBoundingClientRect().width
        if (width > 0) setOptionsWidth((previous) => (Math.abs(previous - width) < 0.5 ? previous : width))
      }
      measure()
      if (typeof ResizeObserver === 'undefined') return
      const observer = new ResizeObserver(measure)
      observer.observe(element)
      return () => observer.disconnect()
    }, [])

    const count = items.length
    const slotWidth = count > 0 ? optionsWidth / count : 0

    useEffect(() => {
      const element = lensRef.current
      if (scene && element) scene.refresh?.(element)
    }, [scene, engine.ratio, engine.lift, items.length, slotWidth])

    const lift = engine.lift
    const pillOffset = (engine.ratio / 100) * slotWidth
    const lensColor = `rgb(${Math.round(tint.r)}, ${Math.round(tint.g)}, ${Math.round(tint.b)})`
    const lensStyle = {
      position: 'absolute' as const,
      left: `${-8 * lift}px`,
      top: `${-8 * lift}px`,
      width: `${slotWidth + 16 * lift}px`,
      height: `calc(var(--liquid-glass-segment-height, 38px) + ${16 * lift}px)`,
      transform: `translateX(${pillOffset}px)`,
      boxShadow:
        lift === 0
          ? 'var(--liquid-glass-shadow, 0 1px 3px rgba(0, 0, 0, 0.25))'
          : `0 ${1 + 6 * lift}px ${3 + 3 * lift}px rgba(0, 0, 0, ${0.25 - 0.13 * lift})`,
    }

    return (
      <div
        ref={setRootRef}
        {...rootProps}
        className={`liquid-glass-segmented ${scene ? 'liquid-glass-segmented--managed' : ''} ${className}`.trim()}
        style={style}
      >
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          {...glassProps}
          refThickness={glassProps?.refThickness ?? 6}
          shapeRadius={100}
          shapeRoundness={2}
          className="liquid-glass-segmented__track"
        />
        <div
          ref={optionsRef}
          className="liquid-glass-segmented__options"
          role="radiogroup"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          onKeyDown={engine.onKeyDown}
          {...engine.handlers}
        >
          {items.map((item, position) => {
            const checked = position === engine.index
            return (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={checked || (engine.index < 0 && position === 0) ? 0 : -1}
                className="liquid-glass-segmented__option"
                data-segment-value={item.value}
                onClick={() => engine.select(position, 'click')}
              >
                <span className="liquid-glass-segmented__label">
                  {item.icon ? (
                    <span className="liquid-glass-segmented__icon" aria-hidden="true">
                      {item.icon}
                    </span>
                  ) : null}
                  {item.label}
                </span>
              </button>
            )
          })}
          <div
            className="liquid-glass-segmented__tint-window"
            data-liquid-glass-fast-clip=""
            aria-hidden="true"
            style={{
              left: `${pillOffset - 8 * lift}px`,
              top: `${-8 * lift}px`,
              width: `${slotWidth + 16 * lift}px`,
              height: `calc(var(--liquid-glass-segment-height, 38px) + ${16 * lift}px)`,
            }}
          >
            <div
              className="liquid-glass-segmented__tint-row"
              style={{
                left: `${-(pillOffset - 8 * lift)}px`,
                top: `${8 * lift}px`,
                width: `${optionsWidth}px`,
                height: 'var(--liquid-glass-segment-height, 38px)',
              }}
            >
              {items.map((item) => (
                <span key={item.value} className="liquid-glass-segmented__tint-item">
                  <span className="liquid-glass-segmented__label">
                    {item.icon ? (
                      <span className="liquid-glass-segmented__icon">{item.icon}</span>
                    ) : null}
                    {item.label}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="liquid-glass-segmented__lens-track" aria-hidden="true">
          <LiquidGlass
            ref={lensRef}
            {...GLASS_STUDIO_DEFAULTS}
            {...glassProps}
            tint={tint}
            glassColor={lensColor}
            backgroundOpacity={tint.a}
            distortionScale={-32}
            refThickness={3 + 5 * lift}
            refDistance={0.002 + 0.005 * lift}
            shapeRadius={100}
            shapeRoundness={2}
            data-liquid-glass-fast-pane=""
            className="liquid-glass-segmented__lens"
            style={lensStyle}
          >
            <span aria-hidden="true" />
          </LiquidGlass>
        </div>
      </div>
    )
  }
)
SegmentedControl.displayName = 'SegmentedControl'
