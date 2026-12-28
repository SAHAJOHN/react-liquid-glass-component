export interface PointerTrack {
  left: number
  width: number
  count: number
  /** Inset between the track edge and its slots, in pixels. */
  paddingPx?: number
}

export interface RubberBand {
  maxPx: number
  factor: number
}

export const DEFAULT_RUBBER_BAND: RubberBand = { maxPx: 12, factor: 0.55 }

interface TrackGeometry {
  innerLeft: number
  innerWidth: number
  itemWidth: number
}

function geometry(track: PointerTrack): TrackGeometry | null {
  if (track.count <= 0 || track.width <= 0) return null
  const padding = Math.max(0, track.paddingPx ?? 0)
  const innerWidth = track.width - padding * 2
  if (innerWidth <= 0) return null
  return {
    innerLeft: track.left + padding,
    innerWidth,
    itemWidth: innerWidth / track.count,
  }
}

export function nearestSlotIndex(x: number, track: PointerTrack): number {
  const base = geometry(track)
  if (!base) return 0
  const raw = Math.floor((x - base.innerLeft) / base.itemWidth)
  return Math.min(track.count - 1, Math.max(0, raw))
}

export function scrubRatio(
  x: number,
  track: PointerTrack,
  rubberBand: RubberBand = DEFAULT_RUBBER_BAND
): number {
  const base = geometry(track)
  if (!base) return 0
  const raw = x - base.innerLeft
  const low = base.itemWidth / 2
  const high = base.innerWidth - base.itemWidth / 2
  const overflow = raw < low ? low - raw : raw > high ? raw - high : 0
  const maxPx = Math.max(0, rubberBand.maxPx)
  const factor = Math.max(0, rubberBand.factor)
  const rubber =
    maxPx > 0 && overflow > 0
      ? maxPx * (1 - 1 / ((overflow * factor) / maxPx + 1))
      : 0
  const center = raw < low ? low - rubber : raw > high ? high + rubber : raw
  return (center / base.itemWidth - 0.5) * 100
}
