import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createContainerCapture, containerHasVisualContent } from '../container-capture'
import * as snapshots from '../container-snapshot'

vi.mock('../container-snapshot', () => ({
  acquireContainerSnapshot: vi.fn(),
}))

const drawSnapshot = vi.fn()
const isLiveSnapshot = vi.fn(() => false)
const disposeSnapshot = vi.fn()
let snapshotUpdate: (() => void) | null = null

function context() {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillStyle: '',
  } as unknown as CanvasRenderingContext2D
}

function container(withChild: boolean, background = 'rgb(12, 34, 56)') {
  const element = document.createElement('div')
  if (withChild) {
    const child = document.createElement('span')
    child.textContent = 'Child'
    element.append(child)
  }
  document.body.append(element)
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 200, 100))
  vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
    backgroundColor: background,
    backgroundImage: 'none',
    backgroundSize: 'auto',
    backgroundPosition: '50% 50%',
    backgroundRepeat: 'repeat',
  } as unknown as CSSStyleDeclaration)
  return element
}

describe('container capture routing', () => {
  beforeEach(() => {
    drawSnapshot.mockReset()
    isLiveSnapshot.mockReset()
    isLiveSnapshot.mockReturnValue(false)
    disposeSnapshot.mockReset()
    snapshotUpdate = null
    vi.mocked(snapshots.acquireContainerSnapshot).mockReset()
    vi.mocked(snapshots.acquireContainerSnapshot).mockImplementation((_element, onUpdate) => {
      snapshotUpdate = onUpdate
      return {
        draw: drawSnapshot,
        isLive: isLiveSnapshot,
        dispose: disposeSnapshot,
      }
    })
  })

  afterEach(() => {
    document.body.replaceChildren()
    vi.restoreAllMocks()
  })

  it('keeps simple background containers on the CSS background fast path', () => {
    const element = container(false)
    expect(containerHasVisualContent(element)).toBe(false)
    const capture = createContainerCapture(element, vi.fn())
    expect(snapshots.acquireContainerSnapshot).not.toHaveBeenCalled()
    const result = capture.draw(context(), { x: 0, y: 0, width: 260, height: 160 })
    expect(result).toEqual({ status: 'ready', route: 'css-background' })
    capture.dispose()
  })

  it('selects the snapshot route when the container has visible descendants', () => {
    const element = container(true)
    expect(containerHasVisualContent(element)).toBe(true)
    drawSnapshot.mockReturnValue({ status: 'ready', issues: [] })
    const capture = createContainerCapture(element, vi.fn())
    expect(snapshots.acquireContainerSnapshot).toHaveBeenCalledOnce()
    const ctx = context()
    expect(capture.draw(ctx, { x: 0, y: 0, width: 260, height: 160 })).toEqual({
      status: 'ready',
      route: 'snapshot',
    })
    expect(drawSnapshot).toHaveBeenCalledWith(ctx, { x: 0, y: 0, width: 260, height: 160 })
    capture.dispose()
    expect(disposeSnapshot).toHaveBeenCalledOnce()
  })

  it('falls back to the own background painter and retries after snapshot invalidation', () => {
    const element = container(true)
    drawSnapshot.mockReturnValue({ status: 'unsupported', issues: ['CSS filter unsupported'] })
    const onUpdate = vi.fn()
    const capture = createContainerCapture(element, onUpdate)
    expect(capture.draw(context(), { x: 0, y: 0, width: 260, height: 160 })).toEqual({
      status: 'ready',
      route: 'css-background',
    })
    expect(capture.isLive()).toBe(false)
    capture.draw(context(), { x: 0, y: 0, width: 260, height: 160 })
    expect(drawSnapshot).toHaveBeenCalledTimes(1)
    expect(onUpdate).not.toHaveBeenCalled()
    snapshotUpdate?.()
    expect(onUpdate).toHaveBeenCalledOnce()
    drawSnapshot.mockReturnValue({ status: 'ready', issues: [] })
    expect(capture.draw(context(), { x: 0, y: 0, width: 260, height: 160 })).toEqual({
      status: 'ready',
      route: 'snapshot',
    })
    expect(drawSnapshot).toHaveBeenCalledTimes(2)
    capture.dispose()
  })

  it('reports unsupported when both snapshot and CSS background fail', () => {
    const element = container(true, 'rgba(0, 0, 0, 0)')
    vi.mocked(globalThis.getComputedStyle).mockReturnValue({
      backgroundColor: 'rgba(0, 0, 0, 0)',
      backgroundImage: 'radial-gradient(circle, red, blue)',
      backgroundSize: 'auto',
      backgroundPosition: '50% 50%',
      backgroundRepeat: 'repeat',
    } as unknown as CSSStyleDeclaration)
    drawSnapshot.mockReturnValue({ status: 'unsupported', issues: ['Unsupported'] })
    const capture = createContainerCapture(element, vi.fn())
    expect(capture.draw(context(), { x: 0, y: 0, width: 260, height: 160 })).toEqual({
      status: 'unsupported',
      route: 'unsupported',
    })
    capture.dispose()
  })

  it('delegates live state while the snapshot route is active', () => {
    const element = container(true)
    drawSnapshot.mockReturnValue({ status: 'ready', issues: [] })
    isLiveSnapshot.mockReturnValue(true)
    const capture = createContainerCapture(element, vi.fn())
    capture.draw(context(), { x: 0, y: 0, width: 260, height: 160 })
    expect(capture.isLive()).toBe(true)
    capture.dispose()
    expect(capture.isLive()).toBe(false)
  })

  it('tries the snapshot route when a background-only container exceeds CSS painter support', () => {
    const element = container(false, 'rgba(0, 0, 0, 0)')
    vi.mocked(globalThis.getComputedStyle).mockReturnValue({
      backgroundColor: 'rgba(0, 0, 0, 0)',
      backgroundImage: 'conic-gradient(red, blue)',
      backgroundSize: 'auto',
      backgroundPosition: '50% 50%',
      backgroundRepeat: 'repeat',
    } as unknown as CSSStyleDeclaration)
    drawSnapshot.mockReturnValue({ status: 'ready', issues: [] })
    const capture = createContainerCapture(element, vi.fn())
    expect(snapshots.acquireContainerSnapshot).not.toHaveBeenCalled()
    expect(capture.draw(context(), { x: 0, y: 0, width: 260, height: 160 })).toEqual({
      status: 'ready',
      route: 'snapshot',
    })
    expect(snapshots.acquireContainerSnapshot).toHaveBeenCalledOnce()
    capture.dispose()
  })
})
