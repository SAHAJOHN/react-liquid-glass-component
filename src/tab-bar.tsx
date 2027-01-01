import {
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ElementType,
  type HTMLAttributes,
  type ReactNode,
} from 'react'
import { LiquidGlass, type LiquidGlassProps } from './LiquidGlass'
import { GLASS_STUDIO_DEFAULTS } from './studio-props'
import { useSegments } from './segments/use-segments'
import { useLensTint } from './segments/theme'
import { LiquidGlassSceneContext } from './scene/context'

export interface TabBarItem {
  value: string
  label: ReactNode
  icon?: ReactNode
  href?: string
}

export interface TabBarProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> {
  items: TabBarItem[]
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string) => void
  link?: ElementType
  minimized?: boolean
  glassProps?: Partial<LiquidGlassProps>
}

const ROW_PADDING = 4
const DEFAULT_ROW_WIDTH = 274

export const TabBar = forwardRef<HTMLDivElement, TabBarProps>((props, forwardedRef) => {
  const {
    items,
    value,
    defaultValue,
    onValueChange,
    link,
    minimized = false,
    glassProps,
    className = '',
    style,
    children,
    ...rest
  } = props
  void children
  const rootRef = useRef<HTMLDivElement | null>(null)
  const rowRef = useRef<HTMLDivElement | null>(null)
  const lensRef = useRef<HTMLDivElement | null>(null)
  const scene = useContext(LiquidGlassSceneContext)
  const tint = useLensTint(rootRef)
  const [rowWidth, setRowWidth] = useState(DEFAULT_ROW_WIDTH)
  const values = useMemo(() => items.map((item) => item.value), [items])
  const count = items.length
  const engine = useSegments({
    values,
    value,
    defaultValue,
    onValueChange,
    paddingPx: ROW_PADDING,
  })
  const [settledValue, setSettledValue] = useState<string | null>(null)
  const [lastSelectedValue, setLastSelectedValue] = useState<string | null>(
    engine.selectedValue
  )
  const [lastMinimized, setLastMinimized] = useState(minimized)
  const [dragging, setDragging] = useState(false)
  const selectedValue = engine.selectedValue
  if (lastSelectedValue !== selectedValue) {
    setLastSelectedValue(selectedValue)
    if (settledValue !== null) setSettledValue(null)
  }
  if (lastMinimized !== minimized) {
    setLastMinimized(minimized)
    if (settledValue !== null) setSettledValue(null)
  }
  const tintSettled =
    !minimized && !dragging && selectedValue !== null && settledValue === selectedValue
  const {
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    ...rootProps
  } = rest
  const navigation = count > 0 && items.every((item) => item.href !== undefined)
  const hasIcon = items.some((item) => item.icon !== undefined)
  const LinkComponent = (link ?? 'a') as ElementType
  const setRootRef = useCallback(
    (element: HTMLDivElement | null) => {
      rootRef.current = element
      if (typeof forwardedRef === 'function') forwardedRef(element)
      else if (forwardedRef) forwardedRef.current = element
    },
    [forwardedRef]
  )

  useEffect(() => {
    const element = rowRef.current
    if (!element) return
    const measure = () => {
      const width = element.clientWidth || element.getBoundingClientRect().width
      if (width > 0) setRowWidth((previous) => (Math.abs(previous - width) < 0.5 ? previous : width))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const slotWidth = count > 0 ? Math.max(0, (rowWidth - ROW_PADDING * 2) / count) : 0

  useEffect(() => {
    const element = lensRef.current
    if (scene && element) scene.refresh?.(element)
  }, [scene, engine.ratio, engine.lift, items.length, minimized, slotWidth])

  useEffect(() => {
    const root = rootRef.current
    if (!root || minimized || dragging || selectedValue === null) return
    let cancelled = false
    let frame = 0
    const poll = () => {
      if (cancelled) return
      const selected = root.querySelector<HTMLElement>(
        '.liquid-glass-tab-bar__item[aria-selected="true"], .liquid-glass-tab-bar__item[aria-current="page"]'
      )
      const tint = root.querySelector<HTMLElement>('.liquid-glass-tab-bar__tint-window')
      if (!selected || !tint) {
        frame = requestAnimationFrame(poll)
        return
      }
      const delta = Math.abs(
        tint.getBoundingClientRect().left - selected.getBoundingClientRect().left
      )
      if (delta <= 2) {
        setSettledValue(selectedValue)
        return
      }
      frame = requestAnimationFrame(poll)
    }
    frame = requestAnimationFrame(poll)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [selectedValue, minimized, dragging])

  const lift = engine.lift
  const pillOffset = (engine.ratio / 100) * slotWidth
  const lensColor = `rgb(${Math.round(tint.r)}, ${Math.round(tint.g)}, ${Math.round(tint.b)})`
  const selectedIndex = engine.index >= 0 ? engine.index : 0
  const lensStyle = {
    position: 'absolute' as const,
    left: `${-8 * lift}px`,
    top: `${-8 * lift}px`,
    width: `${slotWidth + 16 * lift}px`,
    height: `calc(var(--liquid-glass-tab-height, 62px) - 8px + ${16 * lift}px)`,
    transform: `translateX(${pillOffset}px)`,
    boxShadow:
        lift === 0
          ? 'var(--liquid-glass-shadow, 0 1px 3px rgba(0, 0, 0, 0.25))'
          : `0 ${1 + 6 * lift}px ${3 + 3 * lift}px rgba(0, 0, 0, ${0.25 - 0.13 * lift})`,
  }

  const renderItemContent = (item: TabBarItem, withIcons: boolean) => (
    <>
      {withIcons && item.icon ? (
        <span className="liquid-glass-tab-bar__icon" aria-hidden="true">
          {item.icon}
        </span>
      ) : null}
      {!minimized ? <span className="liquid-glass-tab-bar__label">{item.label}</span> : null}
    </>
  )

  return (
    <div
      ref={setRootRef}
      {...rootProps}
      className={`liquid-glass-tab-bar ${scene ? 'liquid-glass-tab-bar--managed' : ''} ${hasIcon ? 'liquid-glass-tab-bar--icons' : ''} ${className}`.trim()}
      style={style}
      data-minimized={minimized ? '' : undefined}
      data-tint-settled={tintSettled ? '' : undefined}
    >
      <LiquidGlass
        {...GLASS_STUDIO_DEFAULTS}
        {...glassProps}
        shapeRadius={100}
        shapeRoundness={2}
        className="liquid-glass-tab-bar__bar"
      />
      <div
        ref={rowRef}
        className="liquid-glass-tab-bar__row"
        role={navigation ? 'navigation' : 'tablist'}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        onKeyDown={engine.onKeyDown}
        {...engine.handlers}
        onPointerDownCapture={(event) => {
          if (event.pointerType === 'mouse' && event.button !== 0) return
          setDragging(true)
          setSettledValue(null)
        }}
        onPointerUpCapture={() => setDragging(false)}
        onPointerCancelCapture={() => setDragging(false)}
      >
        {items.map((item, position) => {
          const selected = position === engine.index
          if (minimized && position !== selectedIndex) return null
          if (item.href !== undefined) {
            return (
              <LinkComponent
                key={item.value}
                href={item.href}
                className="liquid-glass-tab-bar__item"
                aria-label={minimized && typeof item.label === 'string' ? item.label : undefined}
                aria-current={selected ? 'page' : undefined}
                data-segment-value={item.value}
                onClick={() => engine.select(position, 'click')}
              >
                <span className="liquid-glass-tab-bar__stack">
                  {renderItemContent(item, hasIcon)}
                </span>
              </LinkComponent>
            )
          }
          return (
            <button
              key={item.value}
              type="button"
              role={navigation ? undefined : 'tab'}
              aria-selected={navigation ? undefined : selected}
              aria-label={minimized && typeof item.label === 'string' ? item.label : undefined}
              tabIndex={selected ? 0 : -1}
              className="liquid-glass-tab-bar__item"
              data-segment-value={item.value}
              onClick={() => engine.select(position, 'click')}
            >
              <span className="liquid-glass-tab-bar__stack">
                {renderItemContent(item, hasIcon)}
              </span>
            </button>
          )
        })}
        {!minimized ? (
          <div
            className="liquid-glass-tab-bar__tint-window"
            data-liquid-glass-fast-clip=""
            aria-hidden="true"
            style={{
              left: `${ROW_PADDING + pillOffset - 8 * lift}px`,
              top: `${ROW_PADDING - 8 * lift}px`,
              width: `${slotWidth + 16 * lift}px`,
              height: `calc(var(--liquid-glass-tab-height, 62px) - 8px + ${16 * lift}px)`,
            }}
          >
            <div
              className="liquid-glass-tab-bar__tint-row"
              style={{
                left: `${-(pillOffset - 8 * lift)}px`,
                top: `${8 * lift}px`,
                width: `${Math.max(0, rowWidth - ROW_PADDING * 2)}px`,
                height: 'calc(var(--liquid-glass-tab-height, 62px) - 8px)',
              }}
            >
              {items.map((item) => (
                <span key={item.value} className="liquid-glass-tab-bar__tint-item">
                  <span className="liquid-glass-tab-bar__stack">
                    {renderItemContent(item, hasIcon)}
                  </span>
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {!minimized ? (
        <div className="liquid-glass-tab-bar__lens-track" aria-hidden="true">
          <LiquidGlass
            ref={lensRef}
            {...GLASS_STUDIO_DEFAULTS}
            {...glassProps}
            lensMaterial="clear"
            tint={tint}
            glassColor={lensColor}
            backgroundOpacity={tint.a}
            distortionScale={-32}
            refThickness={3 + 5 * lift}
            refDistance={0.002 + 0.005 * lift}
            shapeRadius={100}
            shapeRoundness={2}
            data-liquid-glass-fast-pane=""
            className="liquid-glass-tab-bar__lens"
            style={lensStyle}
          >
            <span aria-hidden="true" />
          </LiquidGlass>
        </div>
      ) : null}
    </div>
  )
})
TabBar.displayName = 'TabBar'
