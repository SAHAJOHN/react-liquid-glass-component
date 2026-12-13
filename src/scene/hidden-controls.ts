type NativeControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLButtonElement
type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

interface HiddenControlInput {
  readonly element: Element
  readonly root: HTMLElement
  readonly readStyle: StyleReader
}

/** This proof is valid only for the current synchronous capture. */
export interface HiddenNativeControl {
  readonly root: NativeControl
}

/** Prove a disabled native control and its descendants cannot contribute paint. */
export function proveHiddenNativeControl({
  element,
  root,
  readStyle,
}: HiddenControlInput): HiddenNativeControl | null {
  try {
    if (
      !(
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement ||
        element instanceof HTMLSelectElement ||
        element instanceof HTMLButtonElement
      ) ||
      !root.isConnected ||
      !element.isConnected ||
      element === root ||
      !root.contains(element) ||
      (!element.disabled && !element.matches(':disabled')) ||
      element.shadowRoot ||
      element.hasAttribute('is') ||
      Boolean(
        element.closest(
          '[data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable], [popover]'
        )
      ) ||
      (document.activeElement && element.contains(document.activeElement)) ||
      (element.matches(':hover') && Boolean(element.closest('[title]'))) ||
      (document.fullscreenElement &&
        (element.contains(document.fullscreenElement) ||
          document.fullscreenElement.contains(element)))
    )
      return null

    // Do not inspect a native control's value, label, placeholder, option state,
    // or generated content, even when the control is currently invisible.
    const descendants = element.querySelectorAll('*')
    for (const descendant of descendants) {
      if (
        descendant.shadowRoot ||
        descendant.localName.includes('-') ||
        descendant.hasAttribute('is') ||
        descendant.matches(
          'input, textarea, select, button, [data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable], [popover], dialog[open]'
        )
      )
        return null
    }

    const style = readStyle(element)
    const opacity = style.opacity?.trim() ?? ''
    if (style.display !== 'none' && !/^0(?:\.0+)?$/.test(opacity)) return null
    return { root: element }
  } catch {
    return null
  }
}
