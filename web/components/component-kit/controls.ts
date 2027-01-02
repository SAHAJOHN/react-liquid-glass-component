export type KitControlValue = string | number | boolean

export type KitControlValues = Record<string, KitControlValue>

export interface KitControlOption {
  value: string
  label: string
}

interface KitControlBase {
  id: string
  label: string
  enabledWhen?: { id: string; equals: KitControlValue }
  disabledWhen?: { id: string; equals: KitControlValue }
}

export interface KitSliderControl extends KitControlBase {
  kind: 'slider'
  defaultValue: number
  min: number
  max: number
  step: number
  unit?: string
  displayScale?: number
}

export interface KitToggleControl extends KitControlBase {
  kind: 'toggle'
  defaultValue: boolean
}

export interface KitSelectControl extends KitControlBase {
  kind: 'select'
  defaultValue: string
  options: KitControlOption[]
}

export interface KitTextControl extends KitControlBase {
  kind: 'text'
  defaultValue: string
  maxLength?: number
}

export interface KitColorControl extends KitControlBase {
  kind: 'color'
  defaultValue: string
  alpha?: number
  alphaExpression?: string
  alphaControlId?: string
  format?: 'tint' | 'css' | 'rgba' | 'rgb'
}

export type KitControl =
  | KitSliderControl
  | KitToggleControl
  | KitSelectControl
  | KitTextControl
  | KitColorControl

export function getKitControlDefaults(controls: readonly KitControl[]): KitControlValues {
  const values: KitControlValues = {}
  for (const control of controls) {
    values[control.id] = control.defaultValue
  }
  return values
}

export function isControlEnabled(control: KitControl, values: KitControlValues): boolean {
  if (control.enabledWhen && values[control.enabledWhen.id] !== control.enabledWhen.equals) {
    return false
  }
  if (control.disabledWhen && values[control.disabledWhen.id] === control.disabledWhen.equals) {
    return false
  }
  return true
}

export function parseHexColor(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex.trim())
  if (!match) return null
  const value = Number.parseInt(match[1], 16)
  if (!Number.isFinite(value)) return null
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  }
}

function decimalPlaces(step: number): number {
  const text = String(step)
  const dot = text.indexOf('.')
  return dot === -1 ? 0 : text.length - dot - 1
}

export function formatSliderValue(
  value: number,
  step: number,
  unit?: string,
  displayScale = 1
): string {
  const decimals = Math.min(
    4,
    Math.max(decimalPlaces(step), decimalPlaces(step * displayScale))
  )
  const formatted = String(Number((value * displayScale).toFixed(decimals)))
  return unit ? `${formatted}${unit}` : formatted
}

function escapeJsxText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;')
}

function formatCodeValue(
  control: KitControl,
  value: KitControlValue,
  values: KitControlValues
): string {
  switch (control.kind) {
    case 'slider':
      return typeof value === 'number' ? String(value) : String(control.defaultValue)
    case 'toggle':
      return (typeof value === 'boolean' ? value : control.defaultValue) ? 'true' : 'false'
    case 'select':
      return typeof value === 'string' ? value : control.defaultValue
    case 'text':
      return escapeJsxText(typeof value === 'string' ? value : control.defaultValue)
    case 'color': {
      const hex = typeof value === 'string' ? value : control.defaultValue
      const rgb =
        parseHexColor(hex) ??
        parseHexColor(control.defaultValue) ?? { r: 255, g: 255, b: 255 }
      const format = control.format ?? 'tint'
      if (format === 'css') {
        return parseHexColor(hex) ? hex.toLowerCase() : control.defaultValue.toLowerCase()
      }
      const alphaValue = control.alphaControlId ? values[control.alphaControlId] : undefined
      const alpha =
        control.alphaExpression ??
        (typeof alphaValue === 'number' ? alphaValue : control.alpha ?? 1)
      if (format === 'rgb') {
        return `{ r: ${rgb.r}, g: ${rgb.g}, b: ${rgb.b} }`
      }
      if (format === 'rgba') {
        return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`
      }
      return `{ r: ${rgb.r}, g: ${rgb.g}, b: ${rgb.b}, a: ${alpha} }`
    }
    default: {
      const exhaustive: never = control
      return exhaustive
    }
  }
}

export function renderKitCode(
  code: string,
  controls: readonly KitControl[],
  values: KitControlValues
): string {
  const byId = new Map(controls.map((control) => [control.id, control]))
  return code.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (match, id: string) => {
    const control = byId.get(id)
    if (!control) return match
    const value = values[id] ?? control.defaultValue
    return formatCodeValue(control, value, values)
  })
}

export function readNumber(values: KitControlValues, id: string, fallback: number): number {
  const value = values[id]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function readBoolean(values: KitControlValues, id: string, fallback: boolean): boolean {
  const value = values[id]
  return typeof value === 'boolean' ? value : fallback
}

export function readString(values: KitControlValues, id: string, fallback: string): string {
  const value = values[id]
  return typeof value === 'string' ? value : fallback
}

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === 'string' && options.some((option) => option === value)
}

export function readEnum<T extends string>(
  values: KitControlValues,
  id: string,
  options: readonly T[],
  fallback: T
): T {
  const value = values[id]
  return isOneOf(value, options) ? value : fallback
}
