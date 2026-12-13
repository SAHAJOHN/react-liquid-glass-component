import { parseBoxShadows } from './paint-shadow'
import { isSupportedIndividualTranslate } from './translate'
import type { SceneRect } from './types'

type NativeControl = HTMLInputElement | HTMLSelectElement
type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

export interface NativeControlPaintBounds {
  readonly space: 'viewport'
  readonly rect: SceneRect
  readonly watch: NativeControl
}

interface NativeControlBoundsInput {
  readonly element: Element
  readonly root: HTMLElement
  readonly readStyle: StyleReader
  readonly readRect: (element: Element) => DOMRect
}

function initial(value: string | undefined, expected: string): boolean {
  return !value || value === expected
}

function translationOnly(style: CSSStyleDeclaration): boolean {
  if (
    !initial(style.rotate, 'none') ||
    !initial(style.scale, 'none') ||
    !initial(style.perspective, 'none') ||
    style.transformStyle === 'preserve-3d' ||
    !isSupportedIndividualTranslate(style.translate)
  )
    return false
  const value = style.transform?.trim() ?? ''
  if (!value || value === 'none') return true
  const match = /^matrix\(([^()]*)\)$/.exec(value)
  if (!match?.[1]) return false
  const parts = match[1].split(',').map((part) => part.trim())
  if (parts.length !== 6 || parts.some((part) => !part)) return false
  const numbers = parts.map(Number)
  return (
    numbers.every(Number.isFinite) &&
    numbers[0] === 1 &&
    numbers[1] === 0 &&
    numbers[2] === 0 &&
    numbers[3] === 1
  )
}

function length(value: string | undefined): number | null {
  const input = value?.trim() ?? ''
  if (/^[+-]?0(?:\.0+)?$/.test(input)) return 0
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)px$/i.test(input)) return null
  const result = Number.parseFloat(input)
  return Number.isFinite(result) ? result : null
}

function closedNativeControl(element: Element): element is NativeControl {
  if (element instanceof HTMLInputElement) return element.type === 'checkbox'
  if (!(element instanceof HTMLSelectElement) || element.multiple || element.size > 1) return false
  if (element.disabled || element.matches(':disabled')) return true
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false
  if (!CSS.supports('selector(:open)')) return false
  return !element.matches(':open')
}

function containedPaint(style: CSSStyleDeclaration): boolean {
  // Paint containment bounds generated content without resolving attr(value).
  const contain = style.contain?.trim().split(/\s+/) ?? []
  if (!contain.some((value) => ['paint', 'content', 'strict'].includes(value))) return false
  if (
    !['block', 'flow-root', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid'].includes(
      style.display
    )
  )
    return false
  const clipMargin = style.getPropertyValue('overflow-clip-margin').trim()
  return (
    !clipMargin ||
    clipMargin
      .split(/\s+/)
      .every((part) => /^(?:0(?:\.0+)?(?:px)?|content-box|padding-box|border-box)$/.test(part))
  )
}

/** Return an expanded viewport bound without reading native values or labels. */
export function proveNativeControlPaintBounds({
  element,
  root,
  readStyle,
  readRect,
}: NativeControlBoundsInput): NativeControlPaintBounds | null {
  try {
    if (
      !root.isConnected ||
      !element.isConnected ||
      element === root ||
      !root.contains(element) ||
      !closedNativeControl(element) ||
      element.hasAttribute('is') ||
      element.hasAttribute('popover') ||
      Boolean(element.closest('[data-liquid-glass-ignore]')) ||
      element.shadowRoot ||
      (document.activeElement && element.contains(document.activeElement)) ||
      element.matches(':hover') ||
      (document.fullscreenElement &&
        (document.fullscreenElement.contains(element) ||
          element.contains(document.fullscreenElement)))
    )
      return null

    for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
      const style = readStyle(ancestor)
      const zoom = style.getPropertyValue('zoom').trim()
      const contentVisibility =
        style.contentVisibility || style.getPropertyValue('content-visibility').trim()
      const prefixedBackdrop = style.getPropertyValue('-webkit-backdrop-filter').trim()
      if (
        !translationOnly(style) ||
        (zoom && !['normal', '1', '100%'].includes(zoom)) ||
        (contentVisibility && contentVisibility !== 'visible') ||
        !initial(style.filter, 'none') ||
        !initial(style.backdropFilter, 'none') ||
        !initial(prefixedBackdrop, 'none') ||
        !initial(style.mixBlendMode, 'normal') ||
        ancestor.hasAttribute('popover') ||
        (ancestor instanceof HTMLDialogElement && ancestor.open) ||
        (ancestor !== element && (ancestor.shadowRoot || ancestor.localName.includes('-')))
      )
        return null
      if (ancestor === root) break
      if (!ancestor.parentElement) return null
    }

    const style = readStyle(element)
    if (
      !containedPaint(style) ||
      style.visibility !== 'visible' ||
      element.hasAttribute('hidden') ||
      !initial(style.clipPath, 'none') ||
      !initial(style.getPropertyValue('-webkit-clip-path').trim(), 'none') ||
      !initial(style.maskImage, 'none') ||
      !initial(style.getPropertyValue('-webkit-mask-image').trim(), 'none') ||
      !initial(style.borderImageSource, 'none') ||
      !initial(style.textShadow, 'none') ||
      (style.backgroundAttachment && style.backgroundAttachment !== 'scroll')
    )
      return null
    let top = 3
    let right = 3
    let bottom = 3
    let left = 3
    if (style.outlineStyle && style.outlineStyle !== 'none') {
      // The browser controls the geometry of `outline: auto`.
      if (style.outlineStyle === 'auto') return null
      const width = length(style.outlineWidth)
      const offset = length(style.outlineOffset)
      if (width === null || width < 0 || offset === null) return null
      const extent = Math.max(0, width + offset) + 2
      top = Math.max(top, extent)
      right = Math.max(right, extent)
      bottom = Math.max(bottom, extent)
      left = Math.max(left, extent)
    }
    const shadows = parseBoxShadows(style.boxShadow, style.color)
    if (shadows.status === 'unsupported') return null
    if (shadows.status === 'ready') {
      for (const shadow of shadows.layers) {
        if (shadow.inset) continue
        // CSS does not define a finite ink extent for blurred shadows.
        if (shadow.blur !== 0) return null
        const extent = Math.max(0, shadow.spread) + 2
        left = Math.max(left, extent - shadow.offsetX)
        right = Math.max(right, extent + shadow.offsetX)
        top = Math.max(top, extent - shadow.offsetY)
        bottom = Math.max(bottom, extent + shadow.offsetY)
      }
    }
    const bounds = readRect(element)
    const rect = {
      x: bounds.left - left,
      y: bounds.top - top,
      width: bounds.width + left + right,
      height: bounds.height + top + bottom,
    }
    if (
      ![rect.x, rect.y, rect.width, rect.height, rect.x + rect.width, rect.y + rect.height].every(
        Number.isFinite
      ) ||
      bounds.width <= 0 ||
      bounds.height <= 0
    )
      return null
    return { space: 'viewport', rect, watch: element }
  } catch {
    return null
  }
}
