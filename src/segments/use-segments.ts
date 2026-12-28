import {
  useEffect,
  useRef,
  useState,
  type KeyboardEventHandler,
  type PointerEventHandler,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { indexForKey, indexOfValue, type SegmentDirection, type SegmentOrientation } from './selection'
import { nearestSlotIndex, scrubRatio, type PointerTrack } from './pointer'
import { SPRING_PRESETS } from './spring'
import { useSpring } from './use-spring'

export interface ScrubSample {
  phase: 'idle' | 'pressed' | 'scrubbing' | 'settling'
  ratio: number
  lift: number
}

export interface UseSegmentsOptions {
  values: readonly string[]
  value?: string | null | undefined
  defaultValue?: string | null | undefined
  onValueChange?: ((value: string) => void) | undefined
  orientation?: SegmentOrientation
  direction?: SegmentDirection | undefined
  /** Inset between the track edge and its slots, in pixels. Default 0. */
  paddingPx?: number
  onSample?: ((sample: ScrubSample) => void) | undefined
}

export interface UseSegmentsResult {
  index: number
  selectedValue: string | null
  select(index: number, reason: 'click' | 'keyboard'): void
  handlers: {
    onPointerDown: PointerEventHandler<HTMLElement>
    onPointerMove: PointerEventHandler<HTMLElement>
    onPointerUp: PointerEventHandler<HTMLElement>
    onPointerCancel: PointerEventHandler<HTMLElement>
  }
  onKeyDown: KeyboardEventHandler<HTMLElement>
  ratio: number
  lift: number
  pressed: boolean
  scrubbing: boolean
}

const LIFT_MIN_HOLD_MS = 235
const SCRUB_THRESHOLD_PX = 8

function resolveDirection(element: Element, direction: SegmentDirection | undefined): SegmentDirection {
  if (direction) return direction
  const declared = element.closest('[dir]')?.getAttribute('dir')
  if (declared === 'rtl') return 'rtl'
  try {
    if (getComputedStyle(element).direction === 'rtl') return 'rtl'
  } catch {
    // Computed style is unavailable in non-DOM test environments.
  }
  return 'ltr'
}

export function useSegments(options: UseSegmentsOptions): UseSegmentsResult {
  const {
    values,
    value,
    defaultValue,
    orientation = 'horizontal',
    direction,
    paddingPx = 0,
  } = options
  const count = values.length
  const controlled = value !== undefined
  const [uncontrolled, setUncontrolled] = useState<string | null>(() =>
    defaultValue !== undefined ? defaultValue : (values[0] ?? null)
  )
  const currentValue = controlled ? (value ?? null) : uncontrolled
  const index = indexOfValue(values, currentValue)
  const targetIndex = index >= 0 ? index : 0
  const initialRatio = targetIndex * 100

  const [pressed, setPressed] = useState(false)
  const [scrubbing, setScrubbing] = useState(false)
  const [liftOn, setLiftOn] = useState(false)
  const [scrubTarget, setScrubTarget] = useState<number | null>(null)
  const [phase, setPhase] = useState<ScrubSample['phase']>('idle')

  const pressedRef = useRef(false)
  const scrubbingRef = useRef(false)
  const phaseRef = useRef<ScrubSample['phase']>('idle')
  const downXRef = useRef(0)
  const liftStartRef = useRef(0)
  const liftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ratioRef = useRef(initialRatio)
  const liftRef = useRef(0)
  const onValueChangeRef = useRef(options.onValueChange)
  const onSampleRef = useRef(options.onSample)
  const latestIndexRef = useRef(index)
  const latestValueRef = useRef(currentValue)
  const countRef = useRef(count)
  const valuesRef = useRef(values)
  const controlledRef = useRef(controlled)
  const selectRef = useRef<(index: number, reason: 'click' | 'keyboard') => void>(() => {})

  latestIndexRef.current = index
  latestValueRef.current = currentValue
  countRef.current = count
  valuesRef.current = values
  controlledRef.current = controlled

  useEffect(() => {
    onValueChangeRef.current = options.onValueChange
    onSampleRef.current = options.onSample
  }, [options.onValueChange, options.onSample])

  useEffect(
    () => () => {
      if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    },
    []
  )

  const emitSample = () => {
    onSampleRef.current?.({
      phase: phaseRef.current,
      ratio: ratioRef.current,
      lift: liftRef.current,
    })
  }

  const updatePhase = (next: ScrubSample['phase']) => {
    if (phaseRef.current === next) return
    phaseRef.current = next
    setPhase(next)
    emitSample()
  }

  const pillTarget = scrubTarget ?? targetIndex * 100
  const pillConfig = scrubbing
    ? SPRING_PRESETS.scrub
    : phase === 'settling'
      ? SPRING_PRESETS.settle
      : SPRING_PRESETS.idle
  const ratio = useSpring({
    target: pillTarget,
    config: pillConfig,
    initial: initialRatio,
    onValue: (next) => {
      ratioRef.current = next
      emitSample()
    },
  })
  const lift = useSpring({
    target: liftOn ? 1 : 0,
    config: liftOn ? SPRING_PRESETS.liftOn : SPRING_PRESETS.liftOff,
    initial: 0,
    onValue: (next) => {
      liftRef.current = next
      emitSample()
    },
  })

  useEffect(() => {
    if (phase !== 'settling') return
    const goal = scrubTarget ?? targetIndex * 100
    if (Math.abs(ratio - goal) < 0.1 && !liftOn && Math.abs(lift) < 0.01) {
      phaseRef.current = 'idle'
      setPhase('idle')
      onSampleRef.current?.({
        phase: 'idle',
        ratio: ratioRef.current,
        lift: liftRef.current,
      })
    }
  }, [phase, ratio, lift, liftOn, scrubTarget, targetIndex])

  const commitIndex = (nextIndex: number) => {
    const nextValue = valuesRef.current[nextIndex]
    if (nextValue === undefined) return
    const changed = nextValue !== latestValueRef.current
    if (!controlledRef.current) {
      latestValueRef.current = nextValue
      setUncontrolled(nextValue)
    }
    if (changed) onValueChangeRef.current?.(nextValue)
  }

  const select = (nextIndex: number, reason: 'click' | 'keyboard') => {
    void reason
    if (countRef.current === 0) return
    const clamped = Math.min(countRef.current - 1, Math.max(0, nextIndex))
    commitIndex(clamped)
  }
  selectRef.current = select

  const trackFor = (event: ReactPointerEvent<HTMLElement>): PointerTrack => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { left: rect.left, width: rect.width, count: countRef.current, paddingPx }
  }

  const setScrub = (next: number | null) => setScrubTarget(next)

  const releaseLift = () => {
    if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    const remaining = Math.max(0, liftStartRef.current + LIFT_MIN_HOLD_MS - performance.now())
    liftTimerRef.current = setTimeout(() => {
      liftTimerRef.current = null
      setLiftOn(false)
    }, remaining)
  }

  const onPointerDown: PointerEventHandler<HTMLElement> = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (countRef.current === 0) return
    pressedRef.current = true
    setPressed(true)
    downXRef.current = event.clientX
    if (liftTimerRef.current !== null) {
      clearTimeout(liftTimerRef.current)
      liftTimerRef.current = null
    }
    liftStartRef.current = performance.now()
    setLiftOn(true)
    updatePhase('pressed')
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic pointers have nothing to capture.
    }
    const track = trackFor(event)
    const slot = nearestSlotIndex(event.clientX, track)
    if (slot !== latestIndexRef.current) setScrub(scrubRatio(event.clientX, track))
  }

  const onPointerMove: PointerEventHandler<HTMLElement> = (event) => {
    if (!pressedRef.current) return
    if (!scrubbingRef.current) {
      if (Math.abs(event.clientX - downXRef.current) <= SCRUB_THRESHOLD_PX) return
      scrubbingRef.current = true
      setScrubbing(true)
      updatePhase('scrubbing')
    }
    setScrub(scrubRatio(event.clientX, trackFor(event)))
  }

  const finishPointer = (event: ReactPointerEvent<HTMLElement>, cancelled: boolean) => {
    if (!pressedRef.current) return
    pressedRef.current = false
    setPressed(false)
    releaseLift()
    if (!cancelled) {
      const slot = nearestSlotIndex(event.clientX, trackFor(event))
      commitIndex(slot)
    }
    if (scrubbingRef.current) {
      scrubbingRef.current = false
      setScrubbing(false)
    }
    setScrub(null)
    updatePhase('settling')
  }

  const onPointerUp: PointerEventHandler<HTMLElement> = (event) => finishPointer(event, false)
  const onPointerCancel: PointerEventHandler<HTMLElement> = (event) => finishPointer(event, true)

  const onKeyDown: KeyboardEventHandler<HTMLElement> = (event) => {
    const next = indexForKey(event.key, {
      index: targetIndex,
      count: countRef.current,
      orientation,
      direction: resolveDirection(event.currentTarget, direction),
    })
    if (next === null) return
    event.preventDefault()
    selectRef.current(next, 'keyboard')
    const items = event.currentTarget.querySelectorAll<HTMLElement>('[data-segment-value]')
    items[next]?.focus()
  }

  return {
    index,
    selectedValue: currentValue,
    select,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
    onKeyDown,
    ratio,
    lift,
    pressed,
    scrubbing,
  }
}
