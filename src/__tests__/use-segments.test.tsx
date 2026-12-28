import { act, fireEvent, render, renderHook, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  useSegments,
  type UseSegmentsOptions,
  type UseSegmentsResult,
} from '../segments/use-segments'

function Harness({
  options,
  onResult,
}: {
  options: UseSegmentsOptions
  onResult: (result: UseSegmentsResult) => void
}) {
  const result = useSegments(options)
  onResult(result)
  return (
    <div
      data-testid="track"
      style={{ width: '300px' }}
      {...result.handlers}
      onKeyDown={result.onKeyDown}
    >
      {options.values.map((value, index) => (
        <button
          key={value}
          type="button"
          data-segment-value={value}
          onClick={() => result.select(index, 'click')}
        >
          {value}
        </button>
      ))}
    </div>
  )
}

describe('useSegments engine', () => {
  let frames: Map<number, FrameRequestCallback>
  let nextId: number
  let now: number
  const tick = (delta = 16) =>
    act(() => {
      now += delta
      const pending = [...frames.values()]
      frames.clear()
      pending.forEach((callback) => callback(now))
    })

  beforeEach(() => {
    frames = new Map()
    nextId = 0
    now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++nextId, callback)
      return nextId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('updates uncontrolled selection and fires the callback only on changes', () => {
    const onValueChange = vi.fn()
    const { result } = renderHook(() =>
      useSegments({ values: ['a', 'b', 'c'], defaultValue: 'a', onValueChange })
    )
    expect(result.current.selectedValue).toBe('a')
    act(() => result.current.select(2, 'click'))
    expect(result.current.selectedValue).toBe('c')
    expect(result.current.index).toBe(2)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith('c')
    act(() => result.current.select(2, 'click'))
    expect(onValueChange).toHaveBeenCalledTimes(1)
  })

  it('lets a controlled value win over internal selection', () => {
    const onValueChange = vi.fn()
    const { result, rerender } = renderHook(
      ({ value }: { value: string }) =>
        useSegments({ values: ['a', 'b', 'c'], value, onValueChange }),
      { initialProps: { value: 'b' } }
    )
    expect(result.current.selectedValue).toBe('b')
    act(() => result.current.select(0, 'keyboard'))
    expect(onValueChange).toHaveBeenCalledWith('a')
    expect(result.current.selectedValue).toBe('b')
    rerender({ value: 'a' })
    expect(result.current.selectedValue).toBe('a')
  })

  it('lifts on press and commits the nearest slot on pointerup after the minimum hold', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const onValueChange = vi.fn()
    const onSample = vi.fn()
    const latestRef: { current: UseSegmentsResult | null } = { current: null }
    const { getByTestId } = render(
      <Harness
        options={{
          values: ['a', 'b', 'c'],
          defaultValue: 'a',
          onValueChange,
          onSample,
        }}
        onResult={(result) => {
          latestRef.current = result
        }}
      />
    )
    const track = getByTestId('track')
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 40))
    fireEvent.pointerDown(track, {
      clientX: 250,
      clientY: 20,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
    })
    expect(latestRef.current?.pressed).toBe(true)
    tick(16)
    const liftDuringPress = latestRef.current?.lift ?? 0
    expect(liftDuringPress).toBeGreaterThan(0)
    tick(16)
    expect(latestRef.current?.lift ?? 0).toBeGreaterThanOrEqual(liftDuringPress)
    fireEvent.pointerUp(track, {
      clientX: 250,
      clientY: 20,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
    })
    expect(latestRef.current?.selectedValue).toBe('c')
    expect(onValueChange).toHaveBeenCalledWith('c')
    expect(latestRef.current?.pressed).toBe(false)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    tick(16)
    const heldLift = latestRef.current?.lift ?? 0
    expect(heldLift).toBeGreaterThan(0)
    act(() => {
      vi.advanceTimersByTime(236)
    })
    for (let index = 0; index < 60; index += 1) tick(16)
    expect(latestRef.current?.lift ?? 0).toBeLessThan(Math.min(heldLift, 0.05))
    expect(onSample).toHaveBeenCalledWith(
      expect.objectContaining({ phase: expect.any(String), ratio: expect.any(Number), lift: expect.any(Number) })
    )
  })

  it('does not start scrubbing before the threshold and does not commit on cancel', () => {
    const onValueChange = vi.fn()
    const latestRef: { current: UseSegmentsResult | null } = { current: null }
    const { getByTestId } = render(
      <Harness
        options={{ values: ['a', 'b', 'c'], defaultValue: 'a', onValueChange }}
        onResult={(result) => {
          latestRef.current = result
        }}
      />
    )
    const track = getByTestId('track')
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 40))
    fireEvent.pointerDown(track, { clientX: 50, pointerId: 1, pointerType: 'mouse', button: 0 })
    fireEvent.pointerMove(track, { clientX: 55, pointerId: 1, pointerType: 'mouse' })
    expect(latestRef.current?.scrubbing).toBe(false)
    expect(latestRef.current?.selectedValue).toBe('a')
    fireEvent.pointerCancel(track, {
      clientX: 250,
      pointerId: 1,
      pointerType: 'mouse',
    })
    expect(latestRef.current?.selectedValue).toBe('a')
    expect(onValueChange).not.toHaveBeenCalled()

    fireEvent.pointerDown(track, { clientX: 50, pointerId: 2, pointerType: 'mouse', button: 0 })
    fireEvent.pointerMove(track, { clientX: 70, pointerId: 2, pointerType: 'mouse' })
    expect(latestRef.current?.scrubbing).toBe(true)
  })

  it('moves selection and focus with keyboard navigation', () => {
    const onValueChange = vi.fn()
    const latestRef: { current: UseSegmentsResult | null } = { current: null }
    const { getByTestId, rerender } = render(
      <Harness
        options={{ values: ['a', 'b', 'c'], defaultValue: 'a', onValueChange }}
        onResult={(result) => {
          latestRef.current = result
        }}
      />
    )
    const track = getByTestId('track')
    const buttons = Array.from(track.querySelectorAll('button'))
    buttons[0]?.focus()
    fireEvent.keyDown(track, { key: 'ArrowRight' })
    expect(latestRef.current?.selectedValue).toBe('b')
    expect(document.activeElement).toBe(buttons[1])
    fireEvent.keyDown(track, { key: 'End' })
    expect(latestRef.current?.selectedValue).toBe('c')
    expect(document.activeElement).toBe(buttons[2])
    fireEvent.keyDown(track, { key: 'Home' })
    expect(latestRef.current?.selectedValue).toBe('a')
    expect(document.activeElement).toBe(buttons[0])

    rerender(
      <Harness
        options={{
          values: ['a', 'b', 'c'],
          defaultValue: 'a',
          direction: 'rtl',
          onValueChange,
        }}
        onResult={(result) => {
          latestRef.current = result
        }}
      />
    )
    fireEvent.keyDown(track, { key: 'ArrowRight' })
    expect(latestRef.current?.selectedValue).toBe('c')
    expect(document.activeElement).toBe(track.querySelectorAll('button')[2])
  })
})
