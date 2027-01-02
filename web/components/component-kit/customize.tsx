'use client'

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Check, ChevronDown, RotateCw } from 'lucide-react'
import { LiquidGlassScene, Switch } from '@/components/liquid-glass-client'
import {
  formatSliderValue,
  isControlEnabled,
  type KitColorControl,
  type KitControl,
  type KitControlValue,
  type KitControlValues,
  type KitSelectControl,
  type KitSliderControl,
  type KitTextControl,
  type KitToggleControl,
} from './controls'

interface KitCustomizeProps {
  controls: readonly KitControl[]
  values: KitControlValues
  onChange: (id: string, value: KitControlValue) => void
  onReset: () => void
}

function KitSlider({
  control,
  value,
  disabled,
  onChange,
}: {
  control: KitSliderControl
  value: number
  disabled: boolean
  onChange: (value: number) => void
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)
  const [dragging, setDragging] = useState(false)
  const { min, max, step, unit } = control
  const range = max - min
  const percentage = range > 0 ? Math.min(100, Math.max(0, ((value - min) / range) * 100)) : 0

  const clampValue = (raw: number) => {
    const clamped = Math.min(max, Math.max(min, raw))
    const stepped = Math.round((clamped - min) / step) * step + min
    const decimals = Math.min(4, Math.max(0, decimalLength(step), decimalLength(min)))
    return Number(stepped.toFixed(decimals))
  }

  const updateFromPointer = (clientX: number) => {
    const track = trackRef.current
    if (!track) return
    const rect = track.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    const next = clampValue(min + ratio * range)
    if (next !== value) onChange(next)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.preventDefault()
    event.currentTarget.focus()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic or already-released pointers have nothing to capture.
    }
    draggingRef.current = true
    setDragging(true)
    updateFromPointer(event.clientX)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    updateFromPointer(event.clientX)
  }

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    setDragging(false)
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // Pointer capture is already released when the pointer ends outside the card.
    }
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (disabled) return
    let next: number | null = null
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = value + step
        break
      case 'ArrowLeft':
      case 'ArrowDown':
        next = value - step
        break
      case 'PageUp':
        next = value + step * 10
        break
      case 'PageDown':
        next = value - step * 10
        break
      case 'Home':
        next = min
        break
      case 'End':
        next = max
        break
      default:
        return
    }
    event.preventDefault()
    const clamped = clampValue(next)
    if (clamped !== value) onChange(clamped)
  }

  const displayValue = formatSliderValue(value, step, unit, control.displayScale)

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={control.label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={displayValue}
      aria-disabled={disabled || undefined}
      data-kit-scrubber={control.id}
      data-dragging={dragging ? 'true' : 'false'}
      className={
        'kit-control kit-control--slider' + (disabled ? ' kit-control--disabled' : '')
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={() => {
        if (!draggingRef.current) return
        draggingRef.current = false
        setDragging(false)
      }}
      onKeyDown={onKeyDown}
    >
      <span className="kit-scrubber__fill" aria-hidden="true" style={{ width: `${percentage}%` }} />
      <span className="kit-scrubber__ticks" aria-hidden="true">
        {Array.from({ length: 9 }, (_, index) => (
          <span
            key={index}
            className="kit-scrubber__tick"
            style={{ left: `${(index + 1) * 10}%` }}
          />
        ))}
      </span>
      <span className="kit-control__label">{control.label}</span>
      <span className="kit-control__value">{displayValue}</span>
    </div>
  )
}

function decimalLength(value: number): number {
  const text = String(value)
  const dot = text.indexOf('.')
  return dot === -1 ? 0 : text.length - dot - 1
}

function KitToggle({
  control,
  value,
  disabled,
  inputId,
  onChange,
}: {
  control: KitToggleControl
  value: boolean
  disabled: boolean
  inputId: string
  onChange: (value: boolean) => void
}) {
  const labelId = `${inputId}-label`
  return (
    <div
      data-kit-toggle={control.id}
      className={
        'kit-control kit-control--toggle' + (disabled ? ' kit-control--disabled' : '')
      }
    >
      <span className="kit-control__label" id={labelId}>
        {control.label}
      </span>
      <LiquidGlassScene
        className="kit-toggle-scene"
        presentation="scene"
        background="#1b1b1e"
        minPixelRatio={4}
        maxPixelRatio={4}
        includeStyles={false}
      >
        <span className="kit-toggle-scene__bg" aria-hidden="true" />
        <Switch
          size="sm"
          checked={value}
          disabled={disabled}
          onCheckedChange={onChange}
          aria-labelledby={labelId}
          glassProps={{ shadowFactor: 0, refFresnelFactor: 0, glareFactor: 0 }}
          className="kit-toggle-switch"
        />
      </LiquidGlassScene>
    </div>
  )
}

function KitSelect({
  control,
  value,
  disabled,
  onChange,
}: {
  control: KitSelectControl
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [placement, setPlacement] = useState<'top' | 'bottom'>('bottom')
  if (disabled && open) setOpen(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const baseId = useId()
  const menuId = `${baseId}-menu`
  const labelId = `${baseId}-label`
  const valueId = `${baseId}-value`
  const selectedIndex = Math.max(
    0,
    control.options.findIndex((option) => option.value === value)
  )
  const selectedOption = control.options[selectedIndex] ?? control.options[0]
  const optionId = (index: number) => `${baseId}-option-${index}`

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && !rootRef.current?.contains(target)) setOpen(false)
    }
    const close = () => setOpen(false)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', close)
    }
  }, [open])

  const openMenu = () => {
    if (disabled) return
    triggerRef.current?.focus({ preventScroll: true })
    const rect = triggerRef.current?.getBoundingClientRect()
    if (rect) {
      const estimatedHeight = Math.min(control.options.length, 6) * 40 + 8
      const fitsBelow = window.innerHeight - rect.bottom >= estimatedHeight + 8
      const fitsAbove = rect.top >= estimatedHeight + 8
      setPlacement(!fitsBelow && fitsAbove ? 'top' : 'bottom')
    }
    setActiveIndex(selectedIndex)
    setOpen(true)
  }

  const closeMenu = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true })
  }

  const selectOption = (index: number) => {
    const option = control.options[index]
    if (option && option.value !== value) onChange(option.value)
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    const count = control.options.length
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        openMenu()
      }
      return
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActiveIndex((index) => (index + 1) % count)
        break
      case 'ArrowUp':
        event.preventDefault()
        setActiveIndex((index) => (index - 1 + count) % count)
        break
      case 'Home':
        event.preventDefault()
        setActiveIndex(0)
        break
      case 'End':
        event.preventDefault()
        setActiveIndex(count - 1)
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        selectOption(activeIndex)
        break
      case 'Escape':
        event.preventDefault()
        closeMenu(true)
        break
      case 'Tab':
        closeMenu()
        break
      default: {
        if (event.key.length === 1) {
          const letter = event.key.toLowerCase()
          for (let offset = 1; offset <= count; offset += 1) {
            const index = (activeIndex + offset) % count
            if (control.options[index].label.toLowerCase().startsWith(letter)) {
              event.preventDefault()
              setActiveIndex(index)
              break
            }
          }
        }
      }
    }
  }

  return (
    <div ref={rootRef} className="kit-select">
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-activedescendant={open ? optionId(activeIndex) : undefined}
        aria-labelledby={`${labelId} ${valueId}`}
        data-kit-select={control.id}
        data-value={value}
        disabled={disabled}
        className={
          'kit-control kit-control--select' + (disabled ? ' kit-control--disabled' : '')
        }
        onClick={() => {
          if (disabled) return
          if (open) closeMenu()
          else openMenu()
        }}
        onKeyDown={onKeyDown}
      >
        <span className="kit-control__label" id={labelId}>
          {control.label}
        </span>
        <span className="kit-control__select-wrap">
          <span className="kit-control__select-value" id={valueId}>
            {selectedOption.label}
          </span>
          <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
        </span>
      </button>
      {open ? (
        <ul
          className={
            'kit-select__menu' + (placement === 'top' ? ' kit-select__menu--top' : '')
          }
          id={menuId}
          role="listbox"
          aria-labelledby={labelId}
          data-kit-listbox={control.id}
        >
          {control.options.map((option, index) => {
            const selected = option.value === value
            return (
              <li
                key={option.value}
                id={optionId(index)}
                role="option"
                aria-selected={selected}
                data-kit-option={option.value}
                data-active={index === activeIndex ? 'true' : 'false'}
                className="kit-select__option"
                onPointerMove={() => setActiveIndex(index)}
                onClick={() => selectOption(index)}
              >
                <span>{option.label}</span>
                {selected ? <Check size={14} strokeWidth={2} aria-hidden="true" /> : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

function KitText({
  control,
  value,
  disabled,
  inputId,
  onChange,
}: {
  control: KitTextControl
  value: string
  disabled: boolean
  inputId: string
  onChange: (value: string) => void
}) {
  return (
    <div
      className={'kit-control kit-control--text' + (disabled ? ' kit-control--disabled' : '')}
    >
      <label className="kit-control__label" htmlFor={inputId}>
        {control.label}
      </label>
      <input
        id={inputId}
        name={control.id}
        className="kit-control__text-input"
        type="text"
        value={value}
        maxLength={control.maxLength}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        suppressHydrationWarning
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

function KitColor({
  control,
  value,
  disabled,
  inputId,
  onChange,
}: {
  control: KitColorControl
  value: string
  disabled: boolean
  inputId: string
  onChange: (value: string) => void
}) {
  return (
    <div
      className={'kit-control kit-control--color' + (disabled ? ' kit-control--disabled' : '')}
    >
      <label className="kit-control__label" htmlFor={inputId}>
        {control.label}
      </label>
      <span className="kit-control__color-wrap">
        <span className="kit-control__color-hex" aria-hidden="true">
          {value.toLowerCase()}
        </span>
        <input
          id={inputId}
          name={control.id}
          className="kit-control__color-input"
          type="color"
          value={value}
          disabled={disabled}
          suppressHydrationWarning
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
    </div>
  )
}

export default function KitCustomize({
  controls,
  values,
  onChange,
  onReset,
}: KitCustomizeProps) {
  const idPrefix = useId()
  const headingId = `${idPrefix}-heading`
  const dirty = controls.some(
    (control) => (values[control.id] ?? control.defaultValue) !== control.defaultValue
  )

  const renderControl = (control: KitControl) => {
    const disabled = !isControlEnabled(control, values)
    const raw = values[control.id]
    const inputId = `${idPrefix}-${control.id}`

    switch (control.kind) {
      case 'slider': {
        const value = typeof raw === 'number' ? raw : control.defaultValue
        return (
          <KitSlider
            key={control.id}
            control={control}
            value={value}
            disabled={disabled}
            onChange={(next) => onChange(control.id, next)}
          />
        )
      }
      case 'toggle': {
        const value = typeof raw === 'boolean' ? raw : control.defaultValue
        return (
          <KitToggle
            key={control.id}
            control={control}
            value={value}
            disabled={disabled}
            inputId={inputId}
            onChange={(next) => onChange(control.id, next)}
          />
        )
      }
      case 'select': {
        const value = typeof raw === 'string' ? raw : control.defaultValue
        return (
          <KitSelect
            key={control.id}
            control={control}
            value={value}
            disabled={disabled}
            onChange={(next) => onChange(control.id, next)}
          />
        )
      }
      case 'text': {
        const value = typeof raw === 'string' ? raw : control.defaultValue
        return (
          <KitText
            key={control.id}
            control={control}
            value={value}
            disabled={disabled}
            inputId={inputId}
            onChange={(next) => onChange(control.id, next)}
          />
        )
      }
      case 'color': {
        const value = typeof raw === 'string' ? raw : control.defaultValue
        return (
          <KitColor
            key={control.id}
            control={control}
            value={value}
            disabled={disabled}
            inputId={inputId}
            onChange={(next) => onChange(control.id, next)}
          />
        )
      }
      default: {
        const exhaustive: never = control
        return exhaustive
      }
    }
  }

  return (
    <section className="kit-customize" aria-labelledby={headingId}>
      <header className="kit-customize__head">
        <h2 className="kit-customize__title" id={headingId}>
          Customize
        </h2>
        <button
          type="button"
          className="kit-customize__reset"
          onClick={onReset}
          disabled={!dirty}
          aria-hidden={dirty ? undefined : true}
          tabIndex={dirty ? 0 : -1}
        >
          <RotateCw size={13} strokeWidth={1.8} aria-hidden="true" />
          Reset
        </button>
      </header>
      <div className="kit-customize__grid">{controls.map(renderControl)}</div>
    </section>
  )
}
