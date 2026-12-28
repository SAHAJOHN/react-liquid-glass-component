import { useEffect, useState, type RefObject } from 'react'

export interface GlassTint {
  r: number
  g: number
  b: number
  a: number
}

const FALLBACK: GlassTint = { r: 255, g: 255, b: 255, a: 0.35 }

function parseHex(value: string): GlassTint | null {
  if (!value.startsWith('#')) return null
  const hex = value.slice(1)
  if (hex.length === 3 || hex.length === 4) {
    const channels = hex.split('').map((part) => Number.parseInt(part + part, 16))
    if (channels.some(Number.isNaN)) return null
    return {
      r: channels[0] ?? 255,
      g: channels[1] ?? 255,
      b: channels[2] ?? 255,
      a: (channels[3] ?? 255) / 255,
    }
  }
  if (hex.length === 6 || hex.length === 8) {
    const channels = [0, 2, 4, 6].map((offset) =>
      hex.length >= offset + 2 ? Number.parseInt(hex.slice(offset, offset + 2), 16) : 255
    )
    if (channels.some(Number.isNaN)) return null
    return {
      r: channels[0] ?? 255,
      g: channels[1] ?? 255,
      b: channels[2] ?? 255,
      a: (channels[3] ?? 255) / 255,
    }
  }
  return null
}

export function parseColorToTint(value: string): GlassTint | null {
  const trimmed = value.trim()
  if (trimmed === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  if (trimmed === 'white') return { r: 255, g: 255, b: 255, a: 1 }
  if (trimmed === 'black') return { r: 0, g: 0, b: 0, a: 1 }
  const hex = parseHex(trimmed)
  if (hex) return hex
  const match = /^rgba?\(([^)]+)\)$/i.exec(trimmed)
  if (!match?.[1]) return null
  const parts = match[1].split(/[,\s/]+/).filter(Boolean)
  if (parts.length < 3) return null
  const channel = (part: string | undefined) => {
    if (!part) return 0
    const parsed = Number.parseFloat(part)
    return part.endsWith('%') ? (parsed / 100) * 255 : parsed
  }
  const r = channel(parts[0])
  const g = channel(parts[1])
  const b = channel(parts[2])
  const a = parts[3]
    ? parts[3].endsWith('%')
      ? Number.parseFloat(parts[3]) / 100
      : Number.parseFloat(parts[3])
    : 1
  if (![r, g, b, a].every(Number.isFinite)) return null
  return { r, g, b, a }
}

export function useLensTint(root: RefObject<HTMLElement | null> | { current: HTMLElement | null }): GlassTint {
  const [tint, setTint] = useState<GlassTint>(FALLBACK)
  useEffect(() => {
    const element = root.current
    if (!element || typeof getComputedStyle !== 'function') return
    const update = () => {
      const raw = getComputedStyle(element).getPropertyValue('--liquid-glass-lens-tint').trim()
      if (!raw) return
      const parsed = parseColorToTint(raw)
      if (!parsed) return
      setTint((previous) =>
        previous.r === parsed.r &&
        previous.g === parsed.g &&
        previous.b === parsed.b &&
        Math.abs(previous.a - parsed.a) < 0.0001
          ? previous
          : parsed
      )
    }
    update()
    const observer = new MutationObserver(update)
    observer.observe(element, { attributes: true, attributeFilter: ['style', 'class'] })
    return () => observer.disconnect()
  }, [root])
  return tint
}
