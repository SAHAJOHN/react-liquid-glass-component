import { isSupportedBackdropOps, type BackdropOperation } from './backdrop-filter'
import { mixBlendOperation, type MixBlendMode } from './mix-blend-plan'
import { roundedClipContainsRect } from './clip-geometry'
import { MAX_SCENE_CLIPS, sceneClips } from './clip-stack'
import { planSpriteBlur } from './sprite-blur-pass'
import type { SceneClip, SceneFilteredGroup, SceneItem, SceneRect } from './types'

type FilteredChild = SceneFilteredGroup['items'][number]
type PaintNode = { kind: 'paint'; item: FilteredChild }
type ClipNode = { kind: 'clip'; clip: SceneClip; children: Node[] }
type Node = PaintNode | ClipNode

interface FilteredGroupPlanInput {
  items: readonly SceneItem[]
  /** Blur radius; 0 is allowed only with a non-empty `filterOps` color pass. */
  sigma: number
  /** Ordered color operations for the group target; absent means blur-only. */
  filterOps?: readonly BackdropOperation[]
  /** Proven mix-blend-mode for a zero-sigma or filtered group; normal is omitted. */
  blendMode?: MixBlendMode
  /** Internal: caller attaches a proven group transform after planning. */
  allowZeroSigma?: boolean
  rasterScale: number
  opacity: number
  space: 'document' | 'viewport'
  clips?: readonly SceneClip[]
  maxTextureSize: number
  /** Root and clip owners already proved by the compiler to be internal overflow clips. */
  owner?: Element
  validatedInnerClipOwners?: ReadonlySet<Element>
}

type FilteredGroupPlan = { status: 'ready'; item: SceneFilteredGroup } | { status: 'unsupported' }
type FilteredGroupAttempt = FilteredGroupPlan | { status: 'capacity' }

/** Prepare ordered filtered paints and proven internal overflow clips. */
export function planFilteredGroup(input: FilteredGroupPlanInput): FilteredGroupPlan {
  let scale = input.rasterScale
  const minimumScale = Math.min(scale, 0.25)
  for (;;) {
    const attempt = planFilteredGroupAtScale({ ...input, rasterScale: scale })
    if (attempt.status !== 'capacity') return attempt
    if (scale <= minimumScale) return { status: 'unsupported' }
    scale = Math.max(minimumScale, scale * 0.8)
  }
}

function planFilteredGroupAtScale(input: FilteredGroupPlanInput): FilteredGroupAttempt {
  const {
    items,
    sigma,
    filterOps,
    blendMode,
    allowZeroSigma,
    rasterScale,
    opacity,
    space,
    clips,
    maxTextureSize,
  } = input
  const hasColorOps =
    filterOps !== undefined && filterOps.length > 0 && isSupportedBackdropOps(filterOps)
  const hasBlend = blendMode !== undefined && blendMode !== 'normal'
  if (
    !items.length ||
    (filterOps !== undefined && (!filterOps.length || !isSupportedBackdropOps(filterOps))) ||
    (blendMode !== undefined &&
      (typeof blendMode !== 'string' || blendMode === 'normal' || mixBlendOperation(blendMode) === null)) ||
    ![sigma, rasterScale, opacity].every(Number.isFinite) ||
    sigma < 0 ||
    (sigma === 0 && !hasColorOps && !hasBlend && allowZeroSigma !== true) ||
    rasterScale <= 0 ||
    !Number.isSafeInteger(maxTextureSize) ||
    maxTextureSize <= 0 ||
    opacity <= 0 ||
    opacity > 1
  )
    return { status: 'unsupported' }

  const sameClip = (a: SceneClip, b: SceneClip) =>
    a.owner === b.owner &&
    a.space === b.space &&
    a.radius === b.radius &&
    (a.roundness ?? 2) === (b.roundness ?? 2) &&
    a.rect.x === b.rect.x &&
    a.rect.y === b.rect.y &&
    a.rect.width === b.rect.width &&
    a.rect.height === b.rect.height
  const clipByOwner = new Map<Element, SceneClip>()
  const nodes: Node[] = []
  const margin = 2 / rasterScale
  const validClip = (clip: SceneClip): boolean =>
    clip.space === space &&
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
  // A shared clip must stay in the same ordered subtree even when it does not
  // cut every individual paint; otherwise that subtree would be reopened.
  const cuttingOwners = new Set<Element>()
  for (const item of items) {
    const { x, y, width, height } = item.rect
    if (
      ![x, y, width, height, x + width, y + height].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0
    )
      return { status: 'unsupported' }
    const bounds = {
      x: x - margin,
      y: y - margin,
      width: width + margin * 2,
      height: height + margin * 2,
    }
    const stack = sceneClips(item)
    if (stack.length > MAX_SCENE_CLIPS) return { status: 'unsupported' }
    for (const clip of stack) {
      if (!validClip(clip)) return { status: 'unsupported' }
      if (!roundedClipContainsRect(clip.rect, clip.radius, clip.roundness ?? 2, bounds)) {
        if (!clip.owner) return { status: 'unsupported' }
        cuttingOwners.add(clip.owner)
      }
    }
  }
  let hasCutClip = false
  for (const item of items) {
    if (
      item.kind !== 'sprite' &&
      item.kind !== 'solid' &&
      item.kind !== 'backdrop' &&
      item.kind !== 'filtered-group'
    )
      return { status: 'unsupported' }
    if (
      item.kind === 'backdrop' &&
      (!Number.isFinite(item.sigma) ||
        item.sigma < 0 ||
        !Number.isFinite(item.radius) ||
        item.radius < 0 ||
        (item.filterOps !== undefined && !isSupportedBackdropOps(item.filterOps)) ||
        (item.filterSaturation !== undefined &&
          (!Number.isFinite(item.filterSaturation) ||
            item.filterSaturation < 0 ||
            item.filterSaturation > 4)) ||
        (item.filterBrightness !== undefined &&
          (!Number.isFinite(item.filterBrightness) ||
            item.filterBrightness < 0 ||
            item.filterBrightness > 4)) ||
        item.bitmap.width <= 0 ||
        item.bitmap.height <= 0)
    )
      return { status: 'unsupported' }
    if (
      item.kind === 'filtered-group' &&
      ((item.filterOps !== undefined &&
        (!item.filterOps.length ||
          !isSupportedBackdropOps(item.filterOps) ||
          !Number.isFinite(item.sigma) ||
          item.sigma < 0)) ||
        (item.blendMode !== undefined &&
          (item.blendMode === 'normal' || mixBlendOperation(item.blendMode) === null)) ||
        item.transform !== undefined)
    )
      return { status: 'unsupported' }
    const { x, y, width, height } = item.rect
    if (
      item.space !== space ||
      ![x, y, width, height, x + width, y + height, item.opacity].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0 ||
      item.opacity < 0 ||
      item.opacity > 1 ||
      (item.brightness !== undefined && item.brightness !== 1)
    )
      return { status: 'unsupported' }
    const stack = sceneClips(item)
    if (stack.length > MAX_SCENE_CLIPS) return { status: 'unsupported' }
    let children = nodes
    let parentOwner = input.owner
    let parentClipOwner: Element | undefined
    for (const clip of stack) {
      if (!validClip(clip)) return { status: 'unsupported' }
      if (!clip.owner || !cuttingOwners.has(clip.owner)) continue
      hasCutClip = true
      if (
        !input.owner ||
        !clip.owner ||
        !input.owner.contains(clip.owner) ||
        !input.validatedInnerClipOwners?.has(clip.owner) ||
        !parentOwner ||
        parentClipOwner === clip.owner ||
        (parentOwner !== clip.owner && !parentOwner.contains(clip.owner))
      )
        return { status: 'unsupported' }
      const previous = clipByOwner.get(clip.owner)
      if (previous && !sameClip(previous, clip)) return { status: 'unsupported' }
      clipByOwner.set(clip.owner, clip)
      const last = children[children.length - 1]
      let node: ClipNode
      if (last?.kind === 'clip' && sameClip(last.clip, clip)) node = last
      else {
        if (children.some((child) => child.kind === 'clip' && sameClip(child.clip, clip)))
          return { status: 'unsupported' }
        node = { kind: 'clip', clip, children: [] }
        children.push(node)
      }
      children = node.children
      parentOwner = clip.owner
      parentClipOwner = clip.owner
    }
    const child = { ...item }
    delete child.clip
    delete child.clips
    children.push({ kind: 'paint', item: child })
  }

  let capacityExceeded = false
  const pixelBounds = (rectangles: readonly SceneRect[]): SceneRect | null => {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity
    for (const rect of rectangles) {
      left = Math.min(left, rect.x)
      top = Math.min(top, rect.y)
      right = Math.max(right, rect.x + rect.width)
      bottom = Math.max(bottom, rect.y + rect.height)
    }
    const pixelLeft = Math.floor(left * rasterScale) - 1
    const pixelTop = Math.floor(top * rasterScale) - 1
    const pixelWidth = Math.ceil(right * rasterScale) + 1 - pixelLeft
    const pixelHeight = Math.ceil(bottom * rasterScale) + 1 - pixelTop
    if (
      ![pixelLeft, pixelTop, pixelWidth, pixelHeight].every(Number.isSafeInteger) ||
      pixelWidth <= 0 ||
      pixelHeight <= 0
    )
      return null
    if (pixelWidth > maxTextureSize || pixelHeight > maxTextureSize) {
      capacityExceeded = true
      return null
    }
    const logicalSize = (pixels: number) => {
      const size = pixels / rasterScale
      return Math.ceil(size * rasterScale) > pixels ? size - size * Number.EPSILON : size
    }
    return {
      x: pixelLeft / rasterScale,
      y: pixelTop / rasterScale,
      width: logicalSize(pixelWidth),
      height: logicalSize(pixelHeight),
    }
  }
  const bitmapBounds = (children: readonly FilteredChild[]): SceneRect | null =>
    pixelBounds(children.map((child) => child.rect))
  const containsBackdrop = (item: FilteredChild): boolean =>
    item.kind === 'backdrop' ||
    ((item.kind === 'filtered-group' || item.kind === 'clip-group') &&
      item.items.some(containsBackdrop))
  const backdropClipCount = (item: FilteredChild): number => {
    if (item.kind !== 'filtered-group' && item.kind !== 'clip-group') return 0
    return (
      (item.kind === 'clip-group' && item.items.some(containsBackdrop) ? 1 : 0) +
      item.items.reduce((sum, child) => sum + backdropClipCount(child), 0)
    )
  }
  const containsClipOwner = (item: FilteredChild, owner: Element): boolean =>
    sceneClips(item).some((clip) => clip.owner === owner) ||
    ((item.kind === 'filtered-group' || item.kind === 'clip-group') &&
      item.items.some((child) => containsClipOwner(child, owner)))
  const backdropBounds = (items: readonly FilteredChild[]): SceneRect[] | null => {
    const rectangles: SceneRect[] = []
    for (const item of items) {
      if (item.space !== space) return null
      if (item.kind === 'backdrop') rectangles.push(item.rect)
      else if (item.kind === 'filtered-group' || item.kind === 'clip-group') {
        const nested = backdropBounds(item.items)
        if (!nested) return null
        rectangles.push(...nested)
      }
    }
    return rectangles
  }
  const inside = (rect: SceneRect, outer: SceneRect): boolean =>
    rect.x >= outer.x &&
    rect.y >= outer.y &&
    rect.x + rect.width <= outer.x + outer.width &&
    rect.y + rect.height <= outer.y + outer.height
  const flatten = (nodesToFlatten: readonly Node[]): FilteredChild[] | null => {
    const result: FilteredChild[] = []
    for (const node of nodesToFlatten) {
      if (node.kind === 'paint') {
        result.push(node.item)
        continue
      }
      const children = flatten(node.children)
      const clipOwner = node.clip.owner
      if (!children || !clipOwner || children.some((child) => containsClipOwner(child, clipOwner)))
        return null
      const backdrop = children.some(containsBackdrop)
      // Only raw paints can be safely clipped by the smaller FBO viewport. A
      // nested blur must retain its complete output, including the halo.
      const backdrops = backdrop ? backdropBounds(children) : null
      const reduced = backdrops ? pixelBounds([node.clip.rect, ...backdrops]) : null
      const requiresFullBounds =
        !reduced ||
        children.some(
          (child) =>
            child.kind !== 'solid' &&
            !(child.kind === 'sprite' && !child.blur) &&
            !inside(child.rect, reduced)
        )
      const rect = backdrop && !requiresFullBounds ? reduced : bitmapBounds(children)
      if (!rect) return null
      const base = {
        rect,
        sourceRect: rect,
        space,
        opacity: 1,
        rasterScale,
        items: children,
        clips: [node.clip],
      }
      if (backdrop) result.push({ ...base, kind: 'clip-group' })
      else result.push({ ...base, kind: 'filtered-group', sigma: 0 })
    }
    return result
  }
  const children = flatten(nodes)
  if (!children?.length) return { status: capacityExceeded ? 'capacity' : 'unsupported' }
  if (children.reduce((sum, child) => sum + backdropClipCount(child), 0) > 1)
    return { status: 'unsupported' }
  const sourceRect = bitmapBounds(children)
  if (!sourceRect) return { status: capacityExceeded ? 'capacity' : 'unsupported' }
  const pixelWidth = Math.ceil(sourceRect.width * rasterScale)
  const pixelHeight = Math.ceil(sourceRect.height * rasterScale)
  let result: SceneFilteredGroup
  if (sigma === 0) {
    // Color-only groups skip the blur plan entirely: no halo is added, so the
    // output rect is the source rect. The same-size color output stays under
    // the shared pixel limit; scale retry handles larger sources.
    if (
      !Number.isSafeInteger(pixelWidth) ||
      !Number.isSafeInteger(pixelHeight) ||
      pixelWidth * pixelHeight > 2_000_000
    )
      return { status: 'capacity' }
    result = {
      kind: 'filtered-group',
      sourceRect,
      rect: sourceRect,
      space,
      opacity,
      sigma,
      ...(filterOps?.length ? { filterOps } : {}),
      ...(hasBlend ? { blendMode } : {}),
      rasterScale,
      items: children,
      ...(clips?.length ? { clips } : {}),
    }
  } else {
    const plan = planSpriteBlur({
      width: sourceRect.width,
      height: sourceRect.height,
      textureWidth: pixelWidth,
      textureHeight: pixelHeight,
      sigma,
      rasterScale,
      maxTextureSize,
    })
    if (plan.status !== 'ready')
      return {
        status: plan.reason === 'Sprite blur target exceeds safe size' ? 'capacity' : 'unsupported',
      }
    if (plan.kind !== 'blur') return { status: 'unsupported' }
    // The color pass adds one same-size output on top of the blur targets
    // already budgeted by `planSpriteBlur`.
    if (
      hasColorOps &&
      plan.textureWidth * plan.textureHeight * 3 + pixelWidth * pixelHeight * 2 + 32 > 2_000_000
    )
      return { status: 'capacity' }
    result = {
      kind: 'filtered-group',
      sourceRect,
      rect: {
        x: sourceRect.x - plan.insetX,
        y: sourceRect.y - plan.insetY,
        width: plan.width,
        height: plan.height,
      },
      space,
      opacity,
      sigma,
      ...(filterOps?.length ? { filterOps } : {}),
      ...(hasBlend ? { blendMode } : {}),
      rasterScale,
      items: children,
      ...(clips?.length ? { clips } : {}),
    }
  }
  // The renderer has one offscreen target per nested level.
  const targets: number[] = []
  let maxWork = 0
  let maxInput = 0
  const extraTargets: number[] = []
  const colorTargets: number[] = []
  const blendSnapshots: number[] = []
  const inspect = (item: FilteredChild, depth: number, parentScale: number): boolean => {
    if (item.kind === 'backdrop') {
      maxInput = Math.max(maxInput, item.bitmap.width * item.bitmap.height)
      return true
    }
    if (item.kind === 'sprite') {
      if (!item.blur) return true
      const p = planSpriteBlur({
        width: item.blur.sourceRect.width,
        height: item.blur.sourceRect.height,
        textureWidth: item.bitmap.width,
        textureHeight: item.bitmap.height,
        sigma: item.blur.sigma,
        rasterScale: item.blur.rasterScale,
        maxTextureSize,
      })
      if (p.status !== 'ready') return false
      if (p.kind === 'blur') maxWork = Math.max(maxWork, p.textureWidth * p.textureHeight * 3 + 32)
      maxInput = Math.max(maxInput, item.bitmap.width * item.bitmap.height)
      return true
    }
    if (item.kind !== 'filtered-group' && item.kind !== 'clip-group') return true
    if (depth >= 3 || (item.kind === 'clip-group' && item.rasterScale !== parentScale)) return false
    const width = Math.ceil(item.sourceRect.width * item.rasterScale)
    const height = Math.ceil(item.sourceRect.height * item.rasterScale)
    const p = planSpriteBlur({
      width: item.sourceRect.width,
      height: item.sourceRect.height,
      textureWidth: width,
      textureHeight: height,
      sigma: item.kind === 'filtered-group' ? item.sigma : 0,
      rasterScale: item.rasterScale,
      maxTextureSize,
    })
    if (p.status !== 'ready') return false
    const pixels = width * height
    targets[depth] = Math.max(targets[depth] ?? 0, pixels)
    // Sigma 0 plans as identity, not blur; a color pass still owns a
    // same-size output at this depth on top of the group target.
    if (item.kind === 'filtered-group' && item.filterOps !== undefined) {
      if (!item.filterOps.length || !isSupportedBackdropOps(item.filterOps)) return false
      colorTargets[depth] = Math.max(colorTargets[depth] ?? 0, pixels)
    }
    if (item.kind === 'filtered-group' && item.blendMode !== undefined) {
      if (item.blendMode === 'normal' || mixBlendOperation(item.blendMode) === null)
        return false
      blendSnapshots[depth] = Math.max(blendSnapshots[depth] ?? 0, pixels + 3200)
    }
    if (item.kind === 'clip-group') {
      if (item.opacity !== 1 || sceneClips(item).length !== 1) return false
      extraTargets[depth] = Math.max(extraTargets[depth] ?? 0, pixels * 4 + 3200)
    } else if (item.items.some((child) => child.kind === 'backdrop')) {
      extraTargets[depth] = Math.max(extraTargets[depth] ?? 0, pixels * 3 + 3200)
    }
    if (p.kind === 'blur') maxWork = Math.max(maxWork, p.textureWidth * p.textureHeight * 3 + 32)
    return item.items.every((child) => inspect(child, depth + 1, item.rasterScale))
  }
  const hasGroupExtras = (item: FilteredChild): boolean =>
    (item.kind === 'filtered-group' && (Boolean(item.filterOps?.length) || Boolean(item.blendMode))) ||
    ((item.kind === 'filtered-group' || item.kind === 'clip-group') &&
      item.items.some(hasGroupExtras))
  // Legacy trees keep the cut-clip-only inspection gate. A color or blend tree
  // always inspects so nested outputs count toward the shared budget.
  if (hasCutClip || hasGroupExtras(result)) {
    if (!inspect(result, 0, rasterScale)) return { status: 'unsupported' }
    const targetPixels = targets.reduce((sum, value) => sum + value, 0)
    const extraPixels = extraTargets.reduce((sum, value) => sum + value, 0)
    const colorPixels = colorTargets.reduce((sum, value) => sum + value, 0)
    const blendPixels = blendSnapshots.reduce((sum, value) => sum + value, 0)
    if (targetPixels + extraPixels + maxWork + maxInput + colorPixels + blendPixels > 2_000_000)
      return { status: 'capacity' }
  }
  return { status: 'ready', item: result }
}
