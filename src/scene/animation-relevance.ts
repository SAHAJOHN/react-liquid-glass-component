import { samplingRelationToRegions, validSamplingRegion } from './sampling-boundary'
import { getBoundedRelativePaintRect } from './stacking-bounds'
import { isSupportedIndividualTranslate } from './translate'
import type { SceneRect } from './types'

interface AnimationRelevanceInput {
  source: HTMLElement
  animations: readonly Animation[]
  /** Conservative viewport-space source regions from the last successful compile. */
  regions: readonly SceneRect[] | undefined
  panes: Iterable<HTMLElement>
  /** Captures validate this same world-space coverage both when built and reused. */
  allowMovingClip?: boolean
  measurements?: ReturnType<typeof createAnimationMeasurements> | undefined
}

const metadata = new Set(['offset', 'computedOffset', 'easing', 'composite'])
const number = '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)'
const length = `(?:[+-]?0(?:\\.0+)?|${number}(?:px|%))`
const translate = new RegExp(`^translate(?:X|Y)\\(\\s*${length}\\s*\\)$`, 'i')
const translate2d = new RegExp(`^translate\\(\\s*${length}(?:\\s*,\\s*${length})?\\s*\\)$`, 'i')
const matrix = /^matrix\(([^()]*)\)$/i

/** Only visual changes that cannot alter normal-flow layout are candidates. */
function safeTransform(value: string): boolean {
  const text = value.trim()
  if (text === 'none') return true
  if (translate.test(text) || translate2d.test(text)) return true
  const match = matrix.exec(text)
  if (!match?.[1]) return false
  const parts = match[1].split(',').map((part) => part.trim())
  if (parts.some((part) => !part)) return false
  const values = parts.map(Number)
  return (
    values.length === 6 &&
    values.every(Number.isFinite) &&
    values[0] === 1 &&
    values[1] === 0 &&
    values[2] === 0 &&
    values[3] === 1
  )
}

function safeKeyframes(effect: KeyframeEffect): boolean {
  if (effect.pseudoElement) return false
  const frames = effect.getKeyframes()
  if (!frames.length) return false
  let sawProperty = false
  for (const frame of frames) {
    for (const [name, value] of Object.entries(frame)) {
      if (metadata.has(name)) continue
      sawProperty = true
      if (typeof value !== 'string' && typeof value !== 'number') return false
      if (name === 'transform') {
        if (typeof value !== 'string' || !safeTransform(value)) return false
      } else if (name === 'translate') {
        if (typeof value !== 'string' || !isSupportedIndividualTranslate(value)) return false
      } else if (name === 'opacity') {
        if (typeof value === 'string' && !value.trim()) return false
        const opacity = Number(value)
        if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) return false
      } else return false
    }
  }
  return sawProperty
}

const scaleNumber = '[+]?(?:\\d+\\.?\\d*|\\.\\d+)'
const scaleFunction = new RegExp(
  `^scale(?:X|Y)?\\(\\s*${scaleNumber}(?:\\s*,\\s*${scaleNumber})?\\s*\\)$`,
  'i'
)
const scaleValue = new RegExp(`^${scaleNumber}$`)

function safeScale(value: string): boolean {
  if (value.trim() === 'none') return true
  const values = value.trim().split(/\s+/)
  return values.length > 0 && values.length <= 2 && values.every((part) => {
    if (!scaleValue.test(part)) return false
    const parsed = Number(part)
    return Number.isFinite(parsed) && parsed > 0
  })
}

function safeAnchorTransform(value: string): boolean {
  if (safeTransform(value)) return true
  const parts = value.trim().match(/[a-zA-Z]+\([^()]*\)/g)
  if (!parts?.length || parts.join('').replace(/\s+/g, '') !== value.replace(/\s+/g, ''))
    return false
  return parts.every((part) => {
    if (safeTransform(part)) return true
    const match = matrix.exec(part)
    if (match?.[1]) {
      const values = match[1].split(',').map((item) => item.trim())
      if (values.length !== 6 || values.some((item) => !item)) return false
      const [a, b, c, d, e, f] = values.map(Number)
      return (
        a !== undefined &&
        d !== undefined &&
        [a, b, c, d, e, f].every(Number.isFinite) &&
        a > 0 &&
        d > 0 &&
        b === 0 &&
        c === 0
      )
    }
    if (!scaleFunction.test(part)) return false
    const values = part.slice(part.indexOf('(') + 1, -1).split(',').join(' ')
    if (/^scale[xy]/i.test(part) && values.trim().split(/\s+/).length !== 1) return false
    return safeScale(values)
  })
}

/** A nonpainting anchor may animate only 2D translation and positive scale. */
function anchorKeyframes(effect: KeyframeEffect): boolean {
  if (effect.pseudoElement) return false
  const frames = effect.getKeyframes()
  if (!frames.length) return false
  let sawProperty = false
  for (const frame of frames) {
    for (const [name, value] of Object.entries(frame)) {
      if (metadata.has(name)) continue
      sawProperty = true
      if (name === 'transform') {
        if (typeof value !== 'string' || !safeAnchorTransform(value)) return false
      } else if (name === 'translate') {
        if (typeof value !== 'string' || !isSupportedIndividualTranslate(value)) return false
      } else if (name === 'scale') {
        if ((typeof value !== 'string' && typeof value !== 'number') || !safeScale(String(value)))
          return false
      } else return false
    }
  }
  return sawProperty
}

function keyframeEffect(effect: AnimationEffect | null): effect is KeyframeEffect {
  return (
    !!effect &&
    'target' in effect &&
    'getKeyframes' in effect &&
    typeof effect.getKeyframes === 'function'
  )
}

export function createAnimationMeasurements(source: HTMLElement) {
  const styles = new WeakMap<Element, Map<string, CSSStyleDeclaration>>()
  const bounds = new WeakMap<Element, SceneRect | null>()
  const readStyle: typeof getComputedStyle = (element, pseudo) => {
    let entry = styles.get(element)
    if (!entry) {
      entry = new Map()
      styles.set(element, entry)
    }
    const key = pseudo ?? ''
    const cached = entry.get(key)
    if (cached) return cached
    const value = getComputedStyle(element, pseudo)
    entry.set(key, value)
    return value
  }
  const readBounds = (element: Element): SceneRect | null => {
    if (bounds.has(element)) return bounds.get(element) ?? null
    const value = getBoundedRelativePaintRect(element, source, readStyle)
    bounds.set(element, value)
    return value
  }
  return { source, readStyle, readBounds }
}

/**
 * Only an explicit, empty native i element can be an animation-only geometry
 * anchor. Divs and custom elements can have an undetectable closed shadow tree,
 * including content promoted into the top layer, so they are not eligible.
 */
function nonpaintingAnchor(
  target: Element,
  source: HTMLElement,
  animations: readonly Animation[],
  readStyle: typeof getComputedStyle
): boolean {
  if (
    !(target instanceof HTMLElement) ||
    target.tagName !== 'I' ||
    target === source ||
    !target.isConnected ||
    !target.hasAttribute('data-liquid-glass-nonpainting-anchor') ||
    target.getAttribute('aria-hidden') !== 'true' ||
    target.hasAttribute('is') ||
    target.hasAttribute('popover') ||
    target.hasAttribute('tabindex') ||
    target.hasAttribute('contenteditable') ||
    target.hasChildNodes() ||
    target.closest('[data-liquid-glass-ignore]') ||
    (document.fullscreenElement && target.contains(document.fullscreenElement))
  )
    return false

  const style = readStyle(target)
  if (
    !style.opacity?.trim() ||
    Number(style.opacity) !== 0 ||
    !['block', 'flow-root', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid'].includes(
      style.display
    ) ||
    style.pointerEvents !== 'none' ||
    (style.filter && style.filter !== 'none') ||
    (style.backdropFilter && style.backdropFilter !== 'none') ||
    (style.getPropertyValue('-webkit-backdrop-filter') &&
      style.getPropertyValue('-webkit-backdrop-filter') !== 'none') ||
    (style.mixBlendMode && style.mixBlendMode !== 'normal')
  )
    return false
  for (const pseudo of ['::before', '::after']) {
    const content = readStyle(target, pseudo).content
    if (typeof content !== 'string' || (content !== 'none' && content !== 'normal')) return false
  }

  // Recheck both the supplied animation list and the platform's own list on
  // the anchor and every ancestor. A pending/active opacity effect can make
  // the anchor (or an ancestor) visible without a DOM mutation.
  const nodes = new Set<Element>()
  for (let node: Element | null = target; node; node = node.parentElement) nodes.add(node)
  const activeOpacityOrUnknown = (animation: Animation): boolean => {
    if (typeof animation.pending !== 'boolean') return true
    if ((animation.playState === 'idle' || animation.playState === 'finished') && !animation.pending)
      return false
    const effect = animation.effect
    if (!keyframeEffect(effect) || !effect.target || !(effect.target instanceof Element)) return true
    if (!nodes.has(effect.target)) return false
    if (effect.pseudoElement) return true
    const frames = effect.getKeyframes()
    if (!frames.length) return true
    if (effect.target === target && !anchorKeyframes(effect)) return true
    // Animated custom properties can feed `opacity: var(--...)` on an
    // ancestor; their effect cannot be inferred without evaluating CSS.
    return frames.some((frame) =>
      Object.keys(frame).some((key) => key === 'opacity' || key.startsWith('--'))
    )
  }
  if (animations.some(activeOpacityOrUnknown)) return false
  for (const node of nodes) {
    if (typeof node.getAnimations !== 'function') return false
    if (node.getAnimations().some(activeOpacityOrUnknown)) return false
  }
  return true
}

/**
 * Decide whether currently running animations can change pixels needed by the
 * glass. The caller must keep requesting frames for *all* running animations,
 * even when this function returns false, so a moving clip is rechecked.
 *
 * An animation is ignored only when it changes a supported non-layout
 * property and a stable, independently clipped relative ancestor bounds its
 * whole subtree outside every backdrop-expanded source region. Any uncertainty
 * keeps the animation relevant.
 */
export function hasRelevantAnimations({
  source,
  animations,
  regions,
  panes,
  allowMovingClip = false,
  measurements,
}: AnimationRelevanceInput): boolean {
  const running = animations.filter((animation) => animation.playState === 'running')
  if (!running.length) return false
  if (!regions?.length || regions.some((region) => !validSamplingRegion(region))) return true
  try {
    const targets: Element[] = []
    for (const animation of running) {
      const effect = animation.effect
      if (
        !keyframeEffect(effect) ||
        !effect.target ||
        (!safeKeyframes(effect) &&
          !(effect.target instanceof Element &&
            effect.target.hasAttribute('data-liquid-glass-nonpainting-anchor') &&
            anchorKeyframes(effect)))
      ) return true
      const target = effect.target
      if (!(target instanceof Element) || !source.contains(target)) return true
      targets.push(target)
    }
    const glass = Array.from(panes).filter((pane) => pane.isConnected && source.contains(pane))
    const { readStyle, readBounds } =
      measurements?.source === source ? measurements : createAnimationMeasurements(source)
    const stableCache = new WeakMap<Element, boolean>()
    const clipIsStable = (clip: Element) => {
      const cached = stableCache.get(clip)
      if (cached !== undefined) return cached
      if (targets.some((target) => target === clip || target.contains(clip))) return false
      for (let node: Element | null = clip; node; node = node.parentElement) {
        if (typeof node.getAnimations !== 'function') {
          stableCache.set(clip, false)
          return false
        }
        if (
          node
            .getAnimations()
            .some(
              (animation) => animation.playState !== 'idle' && animation.playState !== 'finished'
            )
        ) {
          stableCache.set(clip, false)
          return false
        }
      }
      stableCache.set(clip, true)
      return true
    }
    for (const target of targets) {
      if (glass.some((pane) => pane.contains(target) || target.contains(pane))) return true
      if (target.hasAttribute('data-liquid-glass-nonpainting-anchor')) {
        if (
          nonpaintingAnchor(target, source, animations, readStyle) &&
          running
            .filter((animation) => keyframeEffect(animation.effect) && animation.effect.target === target)
            .every((animation) => keyframeEffect(animation.effect) && anchorKeyframes(animation.effect))
        )
          continue
        return true
      }
      if (allowMovingClip) {
        const bounds = readBounds(target)
        if (bounds && samplingRelationToRegions(bounds, regions) === 'outside') continue
      }
      let irrelevant = false
      for (let clip = target.parentElement; clip && clip !== source; clip = clip.parentElement) {
        if (glass.some((pane) => clip.contains(pane) || pane.contains(clip))) continue
        const style = readStyle(clip)
        if (
          style.position !== 'relative' ||
          !['hidden', 'clip'].includes(style.overflowX) ||
          !['hidden', 'clip'].includes(style.overflowY) ||
          !clipIsStable(clip)
        )
          continue
        const bounds = readBounds(clip)
        if (bounds && samplingRelationToRegions(bounds, regions) === 'outside') {
          irrelevant = true
          break
        }
      }
      if (!irrelevant) return true
    }
    return false
  } catch {
    // Unavailable CSSOM, keyframes, geometry, or animation state stays live.
    return true
  }
}
