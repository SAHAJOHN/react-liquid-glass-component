import { roundedClipContainsRect } from './clip-geometry'
import { MAX_SCENE_CLIPS, sceneClips } from './clip-stack'
import type { SceneClip, SceneFrame, SceneItem, SceneOpacityGroupPaint, SceneRect } from './types'

type Sprite = Extract<SceneItem, { kind: 'sprite' }>
type Paint = SceneOpacityGroupPaint
type DynamicGroup = Extract<SceneItem, { kind: 'opacity-group' }>

const MAX_OPACITY_BITMAP_PIXELS = 2_000_000
const MAX_OPACITY_BITMAP_SIDE = 4096
const MAX_NESTED_STATIC_BITMAP_PIXELS = 500_000

type AxisScale = { x: number; y: number }

/** Prove that the overlap scan cannot affect promotion or antialiasing. */
function mayShareClipEdge(
  stacks: readonly (readonly SceneClip[])[],
  owner: Element,
  space: SceneClip['space'],
  padded: SceneRect
) {
  const seen = new Map<string, Set<Element | undefined>>()
  for (const stack of stacks) {
    for (const clip of stack) {
      const { rect, radius, roundness = 2 } = clip
      // A real ancestor may still need promotion. Other clips cannot affect
      // any pair when they contain the entire group plus the AA margin.
      if (
        clip.space === space &&
        (!clip.owner || clip.owner === owner || !clip.owner.contains(owner)) &&
        roundedClipContainsRect(rect, radius, roundness, padded)
      )
        continue
      const key = [clip.space, rect.x, rect.y, rect.width, rect.height, radius, roundness].join('|')
      const owners = seen.get(key)
      if (!owners) seen.set(key, new Set([clip.owner]))
      else if (!clip.owner || owners.has(undefined) || owners.has(clip.owner)) return true
      else owners.add(clip.owner)
    }
  }
  return false
}

function axisScale(transform: string | undefined): AxisScale | null {
  if (!transform || transform === 'none') return { x: 1, y: 1 }
  const match = transform.match(/^matrix\(([^)]+)\)$/)
  if (!match?.[1]) return null
  const values = match[1].split(',').map((value) => Number(value.trim()))
  if (values.length !== 6 || values.some((value) => !Number.isFinite(value))) return null
  const [a = 0, b = 0, c = 0, d = 0] = values
  if (Math.abs(b) > 0.00001 || Math.abs(c) > 0.00001 || a <= 0 || d <= 0) return null
  return { x: a, y: d }
}

function ancestorAxisScale(element: Element): AxisScale | null {
  let x = 1
  let y = 1
  for (let current: Element | null = element; current; current = current.parentElement) {
    const style = getComputedStyle(current)
    const zoom = (
      style.getPropertyValue('zoom') ||
      (current instanceof HTMLElement ? current.style.getPropertyValue('zoom') : '')
    )
      .trim()
      .toLowerCase()
    if (
      (zoom && zoom !== 'normal' && zoom !== '1' && zoom !== '100%') ||
      (style.rotate && style.rotate !== 'none') ||
      (style.scale && style.scale !== 'none') ||
      (style.perspective && style.perspective !== 'none')
    )
      return null
    const scale = axisScale(style.transform)
    if (!scale) return null
    x *= scale.x
    y *= scale.y
    if (![x, y].every(Number.isFinite) || x <= 0 || y <= 0) return null
  }
  return { x, y }
}

function zeroRadius(value: string): boolean {
  const components = value.trim().split(/\s+/)
  return (
    components.length > 0 &&
    components.length <= 2 &&
    components.every((component) => /^[+-]?0(?:\.0+)?(?:px|%)?$/i.test(component))
  )
}

/** A rectangular overflow clip on a contained group's real DOM ancestor. */
function isProvenAncestorClip(owner: Element, clip: SceneClip, frame: SceneFrame): boolean {
  if (clip.owner === owner || clip.radius !== 0 || (clip.roundness ?? 2) !== 2) return false
  try {
    const ownerStyle = getComputedStyle(owner)
    const establishesContainingBlock =
      owner instanceof HTMLElement &&
      ['block', 'flow-root', 'flex', 'grid', 'inline-block', 'inline-flex', 'inline-grid'].includes(
        ownerStyle.display
      ) &&
      Boolean(
        (ownerStyle.transform && ownerStyle.transform !== 'none') ||
        (ownerStyle.translate && ownerStyle.translate !== 'none')
      )
    // Transforms and individual translations contain fixed descendants.
    // Absolute and fixed owners can themselves escape the ancestor clip.
    if (
      !['relative', 'sticky', 'static'].includes(ownerStyle.position) ||
      ownerStyle.display === 'contents'
    )
      return false
    if (ownerStyle.position === 'static' && !establishesContainingBlock) {
      // A static subtree stays inside an ancestor's overflow clip only when
      // neither elements nor generated content can escape their containing block.
      const descendants = owner.querySelectorAll('*')
      if (descendants.length >= 128) return false
      const elements = [owner, ...Array.from(descendants)]
      for (const current of elements) {
        if (
          current.shadowRoot ||
          current.hasAttribute('data-liquid-glass-ignore') ||
          current.hasAttribute('popover') ||
          (current.tagName === 'DIALOG' && current.hasAttribute('open'))
        )
          return false
        const style = current === owner ? ownerStyle : getComputedStyle(current)
        if (current !== owner && ['absolute', 'fixed'].includes(style.position)) return false
      }
      for (const current of elements) {
        for (const pseudo of ['::before', '::after'] as const) {
          const pseudoStyle = getComputedStyle(current, pseudo)
          if (
            pseudoStyle.content &&
            pseudoStyle.content !== 'none' &&
            pseudoStyle.content !== 'normal' &&
            ['absolute', 'fixed'].includes(pseudoStyle.position)
          )
            return false
        }
      }
    }
    if (!establishesContainingBlock) {
      for (const descendant of owner.querySelectorAll('*')) {
        const style = getComputedStyle(descendant)
        if (style.display !== 'none' && style.position === 'fixed') return false
      }
    }
    for (let ancestor = owner.parentElement; ancestor; ancestor = ancestor.parentElement) {
      if (clip.owner !== ancestor) continue
      const style = getComputedStyle(ancestor)
      if (
        !['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowX) ||
        !['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowY)
      )
        continue
      const borders = [
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
      ].map(Number.parseFloat)
      const radii = [
        style.borderTopLeftRadius,
        style.borderTopRightRadius,
        style.borderBottomRightRadius,
        style.borderBottomLeftRadius,
      ]
      const margin = style.getPropertyValue('overflow-clip-margin').trim()
      if (
        !borders.every((value) => Number.isFinite(value) && value >= 0) ||
        !radii.every(zeroRadius) ||
        (margin && !/^(?:0|0px)$/.test(margin))
      )
        continue
      const scale = ancestorAxisScale(ancestor)
      if (!scale) continue
      const rect = ancestor.getBoundingClientRect()
      const [top = 0, right = 0, bottom = 0, left = 0] = borders
      const x = rect.left + left * scale.x + (clip.space === 'document' ? frame.scrollX : 0)
      const y = rect.top + top * scale.y + (clip.space === 'document' ? frame.scrollY : 0)
      const width = rect.width - (left + right) * scale.x
      const height = rect.height - (top + bottom) * scale.y
      if (
        [x, y, width, height].every(Number.isFinite) &&
        width > 0 &&
        height > 0 &&
        Math.abs(x - clip.rect.x) < 0.001 &&
        Math.abs(y - clip.rect.y) < 0.001 &&
        Math.abs(width - clip.rect.width) < 0.001 &&
        Math.abs(height - clip.rect.height) < 0.001
      )
        return true
    }
  } catch {
    // Detached or otherwise unmeasurable content cannot establish provenance.
  }
  return false
}

export type OpacityGroupResult =
  | { status: 'ready'; item: Sprite | DynamicGroup }
  | { status: 'empty' }
  | { status: 'unsupported'; reason: string }

export interface OpacityGroupInput {
  /** The element establishing this opacity group; used only for bitmap caching. */
  owner: Element
  /** Ordered paint emitted by that element and its descendants. */
  items: readonly SceneItem[]
  /** Combined opacity inherited from outer elements, excluding this group. */
  inheritedOpacity: number
  /** This element's opacity. Zero is handled by the compiler before painting. */
  groupOpacity: number
  frame: SceneFrame
  /** Use the viewport-sized GPU group target instead of allocating a content-sized bitmap. */
  preferGpu?: boolean
  /** The caller has already isolated any nested opacity groups in these flat paints. */
  preserveFlatOpacities?: boolean
  /** Apply this group's alpha to the completed bitmap before composing its parent. */
  bakeOpacity?: boolean
}

export interface NestedStaticOpacityGroupInput extends Omit<
  OpacityGroupInput,
  'preferGpu' | 'preserveFlatOpacities'
> {
  /** A visible native focus indicator cannot be represented in the snapshot. */
  focused: boolean
}

/**
 * Isolate a group's paints before applying its opacity and shared clip.
 * Flat paints can reuse their bitmap across opacity changes unless a parent
 * needs the alpha baked in. Dynamic paints require the viewport GPU target.
 */
export function createOpacityGroupPainter() {
  let cache = new WeakMap<Element, { key: string; bitmap: HTMLCanvasElement }>()
  let nestedCache = new WeakMap<
    Element,
    { source: HTMLCanvasElement; opacity: number; bitmap: HTMLCanvasElement }
  >()
  let bitmapIds = new WeakMap<HTMLCanvasElement, number>()
  let nextBitmapId = 1

  function bitmapId(bitmap: HTMLCanvasElement): number {
    const existing = bitmapIds.get(bitmap)
    if (existing !== undefined) return existing
    const id = nextBitmapId++
    bitmapIds.set(bitmap, id)
    return id
  }

  function compose({
    owner,
    items,
    inheritedOpacity,
    groupOpacity,
    frame,
    preferGpu = false,
    preserveFlatOpacities = false,
    bakeOpacity = false,
  }: OpacityGroupInput): OpacityGroupResult {
    const unsupported = (reason: string): OpacityGroupResult => ({ status: 'unsupported', reason })
    if (!items.length) return { status: 'empty' }
    if (
      ![inheritedOpacity, groupOpacity, frame.width, frame.height, frame.pixelRatio].every(
        Number.isFinite
      ) ||
      inheritedOpacity <= 0 ||
      inheritedOpacity > 1 ||
      groupOpacity <= 0 ||
      groupOpacity > 1 ||
      frame.width <= 0 ||
      frame.height <= 0 ||
      frame.pixelRatio <= 0
    )
      return unsupported('Invalid opacity group geometry or opacity')
    const opacity = inheritedOpacity * groupOpacity
    const space = items[0]?.space
    if (!space) return unsupported('Opacity group has no coordinate space')
    if (
      preserveFlatOpacities &&
      (!preferGpu ||
        inheritedOpacity !== 1 ||
        groupOpacity !== 1 ||
        items.some((item) => item.kind !== 'sprite' && item.kind !== 'solid'))
    )
      return unsupported('Independent opacity requires a precomposed flat GPU group')
    // Multiple paints may keep their individual alpha only when their caller
    // already isolated nested opacity groups before composing this group.
    const preservePaintAlpha =
      preferGpu &&
      inheritedOpacity === 1 &&
      groupOpacity === 1 &&
      (items.length === 1 || preserveFlatOpacities) &&
      items.every((item) => item.kind === 'sprite' || item.kind === 'solid')
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    const paints: Paint[] = []
    for (const [index, item] of items.entries()) {
      if (item.kind === 'sprite' && item.blur)
        return unsupported('Opacity group contains an uncomposited blurred sprite')
      if (
        item.kind !== 'sprite' &&
        item.kind !== 'solid' &&
        item.kind !== 'media' &&
        item.kind !== 'glass' &&
        item.kind !== 'backdrop'
      )
        return unsupported('Opacity group contains dynamic or unsupported paint')
      // The optical pass samples the scene as it stood before the group. If
      // any group paint preceded the lens, it would need an additional backdrop
      // compositing pass; leave those cases native until supported.
      if (item.kind === 'glass' && (index !== 0 || !item.studio || item.studio.shadowFactor !== 0))
        return unsupported('Opacity group requires one first, shadowless Studio glass pane')
      if (item.kind === 'backdrop' && index !== 0)
        return unsupported('Opacity group requires one first backdrop layer')
      if (
        item.kind === 'backdrop' &&
        (item.bitmap.width <= 0 ||
          item.bitmap.height <= 0 ||
          !Number.isFinite(item.sigma) ||
          item.sigma < 0)
      )
        return unsupported('Opacity group contains an invalid backdrop layer')
      if (
        item.space !== space ||
        !Number.isFinite(item.opacity) ||
        (preservePaintAlpha
          ? item.opacity < 0 || item.opacity > 1
          : Math.abs(item.opacity - opacity) > 1e-8) ||
        (item.brightness !== undefined && item.brightness !== 1)
      )
        return unsupported('Opacity group contains nested alpha, brightness or mixed coordinates')
      const { x, y, width, height } = item.rect
      if (
        ![x, y, width, height, x + width, y + height].every(Number.isFinite) ||
        width <= 0 ||
        height <= 0
      )
        return unsupported('Opacity group contains invalid paint bounds')
      if (item.kind === 'sprite' && (item.bitmap.width <= 0 || item.bitmap.height <= 0))
        return unsupported('Opacity group contains an empty bitmap')
      if (
        item.kind === 'media' &&
        item.source instanceof HTMLCanvasElement &&
        item.source.getAttribute('data-liquid-glass-canvas') !== '2d'
      )
        return unsupported('Opacity group canvas requires a declared 2D context')
      if (
        item.kind === 'solid' &&
        (item.radius !== 0 ||
          item.color.some((channel) => !Number.isFinite(channel) || channel < 0 || channel > 1))
      )
        return unsupported('Opacity group contains an unsupported solid')
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x + width)
      maxY = Math.max(maxY, y + height)
      paints.push(item)
    }
    const dynamic = paints.some(
      (item) => item.kind === 'media' || item.kind === 'glass' || item.kind === 'backdrop'
    )
    let scaleX = Math.max(1, Math.round(frame.width * frame.pixelRatio)) / frame.width
    let scaleY = Math.max(1, Math.round(frame.height * frame.pixelRatio)) / frame.height
    const measureBounds = () => {
      const left = Math.floor(minX * scaleX) - 1
      const top = Math.floor(minY * scaleY) - 1
      const right = Math.ceil(maxX * scaleX) + 1
      const bottom = Math.ceil(maxY * scaleY) + 1
      return { left, top, right, bottom, pixelWidth: right - left, pixelHeight: bottom - top }
    }
    let bitmapBounds = measureBounds()
    const oversized = (width: number, height: number) =>
      width > MAX_OPACITY_BITMAP_SIDE ||
      height > MAX_OPACITY_BITMAP_SIDE ||
      width * height > MAX_OPACITY_BITMAP_PIXELS
    // Full-viewport groups can exceed the bitmap budget by a few edge pixels
    // even when the scene DPR was chosen to exactly fill its canvas budget.
    // Rasterize only this static group a little smaller; WebGL scales it back
    // into the original bounds and keeps the glass scene active.
    if (
      !preferGpu &&
      !dynamic &&
      bitmapBounds.pixelWidth <= MAX_OPACITY_BITMAP_SIDE &&
      bitmapBounds.pixelHeight <= MAX_OPACITY_BITMAP_SIDE &&
      bitmapBounds.pixelWidth * bitmapBounds.pixelHeight > MAX_OPACITY_BITMAP_PIXELS
    ) {
      const fitScale = Math.min(
        (MAX_OPACITY_BITMAP_SIDE - 2) / bitmapBounds.pixelWidth,
        (MAX_OPACITY_BITMAP_SIDE - 2) / bitmapBounds.pixelHeight,
        Math.sqrt(
          (MAX_OPACITY_BITMAP_PIXELS - 10_000) /
            (bitmapBounds.pixelWidth * bitmapBounds.pixelHeight)
        )
      )
      if (Number.isFinite(fitScale) && fitScale > 0 && fitScale < 1) {
        scaleX *= fitScale
        scaleY *= fitScale
        bitmapBounds = measureBounds()
      }
    }
    const { left, top, right, bottom, pixelWidth, pixelHeight } = bitmapBounds
    if (
      ![scaleX, scaleY].every(Number.isFinite) ||
      ![left, top, right, bottom].every(Number.isSafeInteger) ||
      ![pixelWidth, pixelHeight].every(Number.isSafeInteger) ||
      pixelWidth <= 0 ||
      pixelHeight <= 0
    )
      return unsupported('Opacity group bitmap exceeds safe size')
    const bitmapTooLarge = oversized(pixelWidth, pixelHeight)
    const viewportWidth = Math.max(1, Math.round(frame.width * frame.pixelRatio))
    const viewportHeight = Math.max(1, Math.round(frame.height * frame.pixelRatio))
    const viewportTooLarge =
      !Number.isSafeInteger(viewportWidth) ||
      !Number.isSafeInteger(viewportHeight) ||
      viewportWidth > MAX_OPACITY_BITMAP_SIDE ||
      viewportHeight > MAX_OPACITY_BITMAP_SIDE ||
      frame.width * frame.height * frame.pixelRatio * frame.pixelRatio >
        MAX_OPACITY_BITMAP_PIXELS + 0.01
    const needsViewportBudget = preferGpu || (dynamic && bitmapTooLarge)
    if (needsViewportBudget ? viewportTooLarge : bitmapTooLarge)
      return unsupported('Opacity group bitmap exceeds safe size')
    const bounds: SceneRect = {
      x: left / scaleX,
      y: top / scaleY,
      width: pixelWidth / scaleX,
      height: pixelHeight / scaleY,
    }
    const stacks = paints.map(sceneClips)
    const validClip = (clip: SceneClip) =>
      (clip.space === 'document' || clip.space === 'viewport') &&
      [
        clip.rect.x,
        clip.rect.y,
        clip.rect.width,
        clip.rect.height,
        clip.rect.x + clip.rect.width,
        clip.rect.y + clip.rect.height,
        clip.radius,
        clip.roundness ?? 2,
      ].every(Number.isFinite) &&
      clip.rect.width > 0 &&
      clip.rect.height > 0 &&
      clip.radius >= 0 &&
      (clip.roundness ?? 2) >= 2
    if (
      stacks.some(
        (stack) => stack.length > MAX_SCENE_CLIPS || stack.some((clip) => !validClip(clip))
      )
    )
      return unsupported('Opacity group has invalid clips')

    const sameGeometry = (a: SceneClip, b: SceneClip) =>
      a.space === b.space &&
      a.rect.x === b.rect.x &&
      a.rect.y === b.rect.y &&
      a.rect.width === b.rect.width &&
      a.rect.height === b.rect.height &&
      a.radius === b.radius &&
      (a.roundness ?? 2) === (b.roundness ?? 2)
    // Geometry alone cannot distinguish two sibling overflow clips with
    // identical bounds. Factor only provenance established by the compiler.
    const sameClip = (a: SceneClip, b: SceneClip) =>
      Boolean(a.owner && a.owner === b.owner && a.owner.contains(owner) && sameGeometry(a, b))
    const firstStack = stacks[0] ?? []
    let prefixLength = 0
    while (prefixLength < firstStack.length) {
      const reference = firstStack[prefixLength]
      if (
        !reference ||
        !stacks.every((stack) => {
          const clip = stack[prefixLength]
          return clip !== undefined && sameClip(clip, reference)
        })
      )
        break
      prefixLength += 1
    }
    const common = firstStack.slice(0, prefixLength)
    const shared = stacks.every((stack) => stack.length === prefixLength)
    const remainingStacks =
      prefixLength && !shared ? stacks.map((stack) => stack.slice(prefixLength)) : stacks
    // Differing clips may only be discarded if they cannot clip any pixel of
    // the group. Do not mix document and viewport bounds for this proof.
    const cutsGroup =
      !shared &&
      remainingStacks.some((stack) =>
        stack.some(
          (clip) =>
            clip.space !== space ||
            !roundedClipContainsRect(clip.rect, clip.radius, clip.roundness ?? 2, bounds)
        )
      )
    if (preferGpu || dynamic || cutsGroup) {
      if (bakeOpacity) return unsupported('Nested opacity requires an isolated bitmap')
      // If multiple overlapping paint operations share a remaining clip, it
      // might be a nested clipping group. Clipping them individually would
      // apply antialiasing before compositing and can change edge opacity.
      const margin = 2 / Math.min(scaleX, scaleY)
      const promoted: SceneClip[] = []
      if (
        !shared &&
        mayShareClipEdge(remainingStacks, owner, space, {
          x: bounds.x - margin,
          y: bounds.y - margin,
          width: bounds.width + margin * 2,
          height: bounds.height + margin * 2,
        })
      ) {
        for (let i = 0; i < paints.length; i += 1) {
          const a = paints[i]
          if (!a) return unsupported('Opacity group has invalid paint')
          for (let j = i + 1; j < paints.length; j += 1) {
            const b = paints[j]
            if (!b) return unsupported('Opacity group has invalid paint')
            const overlaps =
              a.rect.x < b.rect.x + b.rect.width + margin &&
              a.rect.x + a.rect.width + margin > b.rect.x &&
              a.rect.y < b.rect.y + b.rect.height + margin &&
              a.rect.y + a.rect.height + margin > b.rect.y
            if (overlaps) {
              for (const clip of remainingStacks[i] ?? []) {
                const matching = remainingStacks[j]?.find(
                  (other) =>
                    sameGeometry(clip, other) &&
                    (!clip.owner || !other.owner || clip.owner === other.owner)
                )
                if (!matching) continue
                // If the shared clip cannot touch the overlap, applying it to
                // each paint cannot compound antialiasing at that boundary.
                const overlap = {
                  x: Math.max(a.rect.x, b.rect.x) - margin,
                  y: Math.max(a.rect.y, b.rect.y) - margin,
                  width:
                    Math.min(a.rect.x + a.rect.width, b.rect.x + b.rect.width) -
                    Math.max(a.rect.x, b.rect.x) +
                    margin * 2,
                  height:
                    Math.min(a.rect.y + a.rect.height, b.rect.y + b.rect.height) -
                    Math.max(a.rect.y, b.rect.y) +
                    margin * 2,
                }
                const sharedAncestor = sameClip(clip, matching)
                if (sharedAncestor && promoted.some((other) => sameClip(clip, other))) continue
                if (
                  sharedAncestor &&
                  common.length + promoted.length < MAX_SCENE_CLIPS &&
                  isProvenAncestorClip(owner, clip, frame)
                ) {
                  promoted.push(clip)
                  continue
                }
                if (
                  (!sharedAncestor || clip.owner === owner) &&
                  clip.space === space &&
                  roundedClipContainsRect(clip.rect, clip.radius, clip.roundness ?? 2, overlap)
                )
                  continue
                return unsupported('Opacity group has an ambiguous nested clip')
              }
            }
          }
        }
      }
      // Keep the original browser canvas/video as a GPU media source. Reading
      // its context to determine a type can create one on a canvas that has not
      // yet initialized, and drawImage can diverge from WebGL uploads.
      const groupItems = paints.map((item, index) => {
        const unclipped = { ...item, opacity: preservePaintAlpha ? item.opacity : 1 }
        delete unclipped.clip
        delete unclipped.clips
        const remaining = shared
          ? []
          : (remainingStacks[index] ?? []).filter(
              (clip) => !promoted.some((outer) => sameClip(outer, clip))
            )
        if (remaining.length) unclipped.clips = remaining
        return unclipped
      })
      return {
        status: 'ready',
        item: {
          kind: 'opacity-group',
          items: groupItems,
          rect: bounds,
          space,
          opacity,
          ...(common.length || promoted.length ? { clips: [...common, ...promoted] } : {}),
        },
      }
    }
    const descriptors = paints.map((item) => [
      item.kind,
      (item.rect.x - bounds.x) * scaleX,
      (item.rect.y - bounds.y) * scaleY,
      item.rect.width * scaleX,
      item.rect.height * scaleY,
      ...(item.kind === 'sprite'
        ? [bitmapId(item.bitmap), item.revision ?? null]
        : item.kind === 'solid'
          ? [...item.color]
          : []),
    ])
    const key = JSON.stringify([
      pixelWidth,
      pixelHeight,
      bakeOpacity ? groupOpacity : 1,
      descriptors,
    ])
    let bitmap = cache.get(owner)?.key === key ? cache.get(owner)?.bitmap : undefined
    if (!bitmap) {
      const canvas = document.createElement('canvas')
      canvas.width = pixelWidth
      canvas.height = pixelHeight
      const context = canvas.getContext('2d')
      if (!context) return unsupported('Opacity group canvas is unavailable')
      try {
        for (const item of paints) {
          const x = (item.rect.x - bounds.x) * scaleX
          const y = (item.rect.y - bounds.y) * scaleY
          const width = item.rect.width * scaleX
          const height = item.rect.height * scaleY
          if (item.kind === 'sprite') context.drawImage(item.bitmap, x, y, width, height)
          else if (item.kind === 'solid') {
            const [r, g, b, a] = item.color
            context.fillStyle = `rgba(${r * 255}, ${g * 255}, ${b * 255}, ${a})`
            context.fillRect(x, y, width, height)
          }
        }
        if (bakeOpacity) {
          // Fade the isolated result once, including overlap between text, fill
          // and shadow. The parent's own opacity is applied after composition.
          context.globalCompositeOperation = 'destination-in'
          context.globalAlpha = groupOpacity
          context.fillStyle = '#000'
          context.fillRect(0, 0, pixelWidth, pixelHeight)
        }
      } catch {
        return unsupported('Opacity group paint could not be composed')
      }
      bitmap = canvas
      cache.set(owner, { key, bitmap })
    }
    return {
      status: 'ready',
      item: {
        kind: 'sprite',
        bitmap,
        rect: bounds,
        space,
        opacity: bakeOpacity ? inheritedOpacity : opacity,
        ...(common.length ? { clips: common } : {}),
      },
    }
  }

  function composeNestedStatic(input: NestedStaticOpacityGroupInput): OpacityGroupResult {
    if (input.focused) return { status: 'unsupported', reason: 'visible focus' }
    if (
      !Number.isFinite(input.inheritedOpacity) ||
      input.inheritedOpacity <= 0 ||
      input.inheritedOpacity >= 1 ||
      !Number.isFinite(input.groupOpacity) ||
      input.groupOpacity <= 0 ||
      input.groupOpacity >= 1 ||
      input.items.some((item) => item.kind !== 'sprite' && item.kind !== 'solid')
    )
      return { status: 'unsupported', reason: 'Nested opacity requires static bounded paint' }

    if (input.items.length) {
      let left = Infinity
      let top = Infinity
      let right = -Infinity
      let bottom = -Infinity
      for (const item of input.items) {
        left = Math.min(left, item.rect.x)
        top = Math.min(top, item.rect.y)
        right = Math.max(right, item.rect.x + item.rect.width)
        bottom = Math.max(bottom, item.rect.y + item.rect.height)
      }
      const scaleX =
        Math.max(1, Math.round(input.frame.width * input.frame.pixelRatio)) / input.frame.width
      const scaleY =
        Math.max(1, Math.round(input.frame.height * input.frame.pixelRatio)) / input.frame.height
      const width = Math.ceil((right - left) * scaleX) + 2
      const height = Math.ceil((bottom - top) * scaleY) + 2
      if (
        ![width, height].every(Number.isFinite) ||
        width <= 0 ||
        height <= 0 ||
        width * height > MAX_NESTED_STATIC_BITMAP_PIXELS
      )
        return { status: 'unsupported', reason: 'Nested opacity bitmap exceeds safe size' }
    }

    const composed = compose({ ...input, preferGpu: false, preserveFlatOpacities: false })
    if (composed.status !== 'ready') return composed
    if (composed.item.kind !== 'sprite')
      return { status: 'unsupported', reason: 'Nested opacity requires an isolated static bitmap' }

    const source = composed.item.bitmap
    if (
      source.width <= 0 ||
      source.height <= 0 ||
      source.width > MAX_OPACITY_BITMAP_SIDE ||
      source.height > MAX_OPACITY_BITMAP_SIDE ||
      source.width * source.height > MAX_NESTED_STATIC_BITMAP_PIXELS
    )
      return { status: 'unsupported', reason: 'Nested opacity bitmap exceeds safe size' }
    const cached = nestedCache.get(input.owner)
    let bitmap =
      cached?.source === source && cached.opacity === input.groupOpacity ? cached.bitmap : undefined
    if (!bitmap) {
      try {
        bitmap = document.createElement('canvas')
        bitmap.width = source.width
        bitmap.height = source.height
        const context = bitmap.getContext('2d')
        if (!context)
          return { status: 'unsupported', reason: 'Nested opacity canvas is unavailable' }
        context.globalAlpha = input.groupOpacity
        context.drawImage(source, 0, 0)
        nestedCache.set(input.owner, { source, opacity: input.groupOpacity, bitmap })
      } catch {
        return { status: 'unsupported', reason: 'Nested opacity paint could not be composed' }
      }
    }
    return {
      status: 'ready',
      item: { ...composed.item, bitmap, opacity: input.inheritedOpacity },
    }
  }

  return {
    compose,
    composeNestedStatic,
    dispose() {
      cache = new WeakMap()
      nestedCache = new WeakMap()
      bitmapIds = new WeakMap()
    },
  }
}
