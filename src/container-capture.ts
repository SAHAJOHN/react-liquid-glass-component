import {
  createContainerBackdropPainter,
  type ContainerBackdropPainter,
  type ContainerBackdropRegion,
  type ContainerBackdropStatus,
} from './container-backdrop'
import {
  acquireContainerSnapshot,
  type ContainerSnapshotLease,
} from './container-snapshot'

export type ContainerCaptureRoute = 'css-background' | 'snapshot' | 'unsupported'

export interface ContainerCaptureResult {
  status: ContainerBackdropStatus
  route: ContainerCaptureRoute
  issues?: readonly string[]
}

export interface ContainerCapture {
  draw(context: CanvasRenderingContext2D, region: ContainerBackdropRegion): ContainerCaptureResult
  isLive(): boolean
  dispose(): void
}

export function containerHasVisualContent(element: HTMLElement): boolean {
  if (element.childElementCount > 0) return true
  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType === 3 && (node.textContent ?? '').trim().length > 0) return true
  }
  return false
}

function hasComplexContainerStyle(element: HTMLElement): boolean {
  try {
    const style = getComputedStyle(element)
    const maskImage =
      style.maskImage || style.getPropertyValue('-webkit-mask-image') || ''
    const clip =
      style.clipPath && style.clipPath !== 'none'
        ? true
        : (style.position === 'absolute' || style.position === 'fixed') &&
          Boolean(style.clip) &&
          style.clip !== 'auto'
    const backgroundImage = style.backgroundImage || ''
    const complexBackground =
      Boolean(backgroundImage && backgroundImage !== 'none') &&
      (/repeating-|radial-gradient|conic-gradient/.test(backgroundImage) ||
        Boolean(
          style.backgroundSize &&
            style.backgroundSize !== 'auto' &&
            style.backgroundSize !== 'auto auto'
        ) ||
        Boolean(
          style.backgroundPosition &&
            style.backgroundPosition !== '0% 0%' &&
            style.backgroundPosition !== '0px 0px'
        ) ||
        Boolean(style.backgroundRepeat && style.backgroundRepeat !== 'repeat'))
    const transformed =
      [style.transform, style.translate, style.rotate, style.scale, style.perspective].some(
        (value) => Boolean(value && value !== 'none')
      ) || style.transformStyle === 'preserve-3d'
    return Boolean(
      clip ||
        transformed ||
        (Boolean(maskImage) && maskImage !== 'none') ||
        (style.backgroundBlendMode &&
          style.backgroundBlendMode.split(',').some((value) => value.trim() !== 'normal')) ||
        (Boolean(style.boxShadow) && style.boxShadow !== 'none') ||
        complexBackground
    )
  } catch {
    return false
  }
}

export function createContainerCapture(element: HTMLElement, onUpdate: () => void): ContainerCapture {
  let disposed = false
  let snapshotBlocked = false
  let snapshot: ContainerSnapshotLease | null = null
  let painter: ContainerBackdropPainter | null = null
  const ensureSnapshot = () => {
    if (disposed) return null
    snapshot ??= acquireContainerSnapshot(element, () => {
      snapshotBlocked = false
      if (!disposed) onUpdate()
    })
    return snapshot
  }
  if (containerHasVisualContent(element) || hasComplexContainerStyle(element)) ensureSnapshot()
  const getPainter = () => {
    painter ??= createContainerBackdropPainter(element, () => {
      if (!disposed) onUpdate()
    })
    return painter
  }
  return {
    draw(context, region) {
      if (disposed) return { status: 'unsupported', route: 'unsupported' }
      if (snapshot && !snapshotBlocked) {
        const result = snapshot.draw(context, region)
        if (result.status !== 'unsupported') {
          return {
            status: result.status,
            route: 'snapshot',
            ...(result.issues.length ? { issues: result.issues } : {}),
          }
        }
        snapshotBlocked = true
      }
      const status = getPainter().paint(context, region)
      if (status !== 'unsupported') {
        return { status, route: 'css-background' }
      }
      if (!snapshot && !snapshotBlocked) {
        const lease = ensureSnapshot()
        if (lease) {
          const result = lease.draw(context, region)
          if (result.status !== 'unsupported') {
            return {
              status: result.status,
              route: 'snapshot',
              ...(result.issues.length ? { issues: result.issues } : {}),
            }
          }
          snapshotBlocked = true
        }
      }
      return { status: 'unsupported', route: 'unsupported' }
    },
    isLive() {
      if (disposed || snapshotBlocked || !snapshot) return false
      return snapshot.isLive()
    },
    dispose() {
      disposed = true
      snapshot?.dispose()
      snapshot = null
      painter?.dispose()
      painter = null
    },
  }
}
