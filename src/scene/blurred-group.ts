import { roundedClipContainsRect } from './clip-geometry'
import { MAX_SCENE_CLIPS, sceneClips } from './clip-stack'
import { planSpriteBlur } from './sprite-blur-pass'
import { proveHiddenNativeControl } from './hidden-controls'
import type { SceneClip, SceneItem, SceneRect } from './types'

type Sprite = Extract<SceneItem, { kind: 'sprite' }>
type Paint = Extract<SceneItem, { kind: 'sprite' | 'solid' }>
type PaintNode = { kind: 'paint'; paint: Paint }
type ClipNode = { kind: 'clip'; clip: SceneClip; children: Node[] }
type Node = PaintNode | ClipNode

const MAX_GROUP_CANVAS_PIXELS = 2_000_000
const composedBitmaps = new WeakMap<
  Element,
  { revision: object; key: string; bitmap: HTMLCanvasElement }
>()
const bitmapIds = new WeakMap<HTMLCanvasElement, number>()
let nextBitmapId = 1

function bitmapId(bitmap: HTMLCanvasElement): number {
  const current = bitmapIds.get(bitmap)
  if (current !== undefined) return current
  const id = nextBitmapId++
  bitmapIds.set(bitmap, id)
  return id
}

/** Release only the source owned by the disposing compiler revision. */
export function clearBlurredGroupCache(owner: Element, revision: object): void {
  if (composedBitmaps.get(owner)?.revision === revision) composedBitmaps.delete(owner)
}

export interface BlurredGroupInput {
  owner: Element
  /** Full, isolated subtree paint in CSS stacking order, without region culling. */
  items: readonly SceneItem[]
  inheritedOpacity: number
  groupOpacity: number
  /** Gaussian radius in the paint coordinate space, including any proven scale. */
  sigma: number
  rasterScale: number
  maxTextureSize: number
  /** Overflow clips proved by the compiler to apply inside the filtered subtree. */
  validatedInnerClipOwners: ReadonlySet<Element>
  /** Change identity before any input bitmap is mutated, including pixel-only changes. */
  immutableRevision?: object
}

export type BlurredGroupResult =
  | { status: 'ready'; item: Sprite }
  | { status: 'empty' }
  | { status: 'unsupported'; reason: string }

/**
 * The compiler must isolate a complete subtree, reject all unresolved descendant
 * issues, preserve glyph bounds and asset lifetimes, and prove paint order before
 * calling this function. Nested opacity groups must already be isolated into
 * single paints. No child contributing to the blur halo may be excluded by
 * the scene's ordinary sampling-region culling.
 */
export function composeBlurredGroup(input: BlurredGroupInput): BlurredGroupResult {
  const unsupported = (reason: string): BlurredGroupResult => ({ status: 'unsupported', reason })
  const { owner, items, inheritedOpacity, groupOpacity, sigma, maxTextureSize } = input
  const requestedScale = input.rasterScale
  if (!items.length) return { status: 'empty' }
  if (
    ![inheritedOpacity, groupOpacity, sigma, requestedScale].every(Number.isFinite) ||
    inheritedOpacity <= 0 ||
    inheritedOpacity > 1 ||
    groupOpacity <= 0 ||
    groupOpacity > 1 ||
    sigma <= 0 ||
    requestedScale <= 0 ||
    !Number.isSafeInteger(maxTextureSize) ||
    maxTextureSize <= 0
  )
    return unsupported('Invalid blurred group opacity, radius or scale')
  const descendants = [owner, ...Array.from(owner.querySelectorAll('*'))]
  if (!(owner instanceof HTMLElement) || descendants.length > 256)
    return unsupported('Blurred group contains native or protected content')
  const hiddenControls: Element[] = []
  for (const element of descendants) {
    if (hiddenControls.some((control) => control.contains(element))) continue
    if (
      element.shadowRoot ||
      element.matches(
        'canvas,video,audio,iframe,object,embed,[contenteditable],[role="textbox"],[role="combobox"],[role="searchbox"],[data-liquid-glass-ignore],[data-liquid-glass-foreground],[data-liquid-glass-scene],[data-liquid-glass-scene-canvas]'
      )
    )
      return unsupported('Blurred group contains native or protected content')
    if (element.matches('input,textarea,select,option,button')) {
      const hidden = proveHiddenNativeControl({ element, root: owner, readStyle: getComputedStyle })
      if (!hidden) return unsupported('Blurred group contains native or protected content')
      hiddenControls.push(hidden.root)
    }
  }

  const opacity = inheritedOpacity * groupOpacity
  if (opacity <= 0) return unsupported('Invalid blurred group combined opacity')
  const space = items[0]?.space
  if (!space) return unsupported('Blurred group has no coordinate space')
  const paints: Paint[] = []
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const item of items) {
    if (item.kind !== 'sprite' && item.kind !== 'solid')
      return unsupported('Blurred group requires isolated static paint')
    const { x, y, width, height } = item.rect
    if (
      item.space !== space ||
      !Number.isFinite(item.opacity) ||
      item.opacity < 0 ||
      !Number.isFinite(item.opacity / opacity) ||
      item.opacity / opacity > 1 + 1e-8 ||
      (item.brightness !== undefined && item.brightness !== 1) ||
      ![x, y, width, height, x + width, y + height].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0
    )
      return unsupported('Blurred group contains unsupported geometry, alpha or brightness')
    if (item.kind === 'sprite' && (item.blur || item.bitmap.width <= 0 || item.bitmap.height <= 0))
      return unsupported('Blurred group contains an invalid or filtered bitmap')
    if (
      item.kind === 'solid' &&
      (item.radius !== 0 ||
        item.color.some((channel) => !Number.isFinite(channel) || channel < 0 || channel > 1))
    )
      return unsupported('Blurred group contains an unsupported solid')
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + width)
    bottom = Math.max(bottom, y + height)
    paints.push(item)
  }
  const validClip = (clip: SceneClip) =>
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
    (clip.roundness ?? 2) === 2
  const sameClip = (a: SceneClip, b: SceneClip) =>
    a.owner === b.owner &&
    a.space === b.space &&
    a.radius === b.radius &&
    (a.roundness ?? 2) === (b.roundness ?? 2) &&
    a.rect.x === b.rect.x &&
    a.rect.y === b.rect.y &&
    a.rect.width === b.rect.width &&
    a.rect.height === b.rect.height
  const stacks = paints.map(sceneClips)
  if (
    stacks.some((stack) => stack.length > MAX_SCENE_CLIPS || stack.some((clip) => !validClip(clip)))
  )
    return unsupported('Blurred group has invalid clips')
  const common: SceneClip[] = []
  for (const clip of stacks[0] ?? []) {
    if (
      !clip.owner ||
      clip.owner === owner ||
      !clip.owner.contains(owner) ||
      !stacks.every((stack) => stack[common.length] && sameClip(clip, stack[common.length]!))
    )
      break
    common.push(clip)
  }
  const rootNodes: Node[] = []
  const clipByOwner = new Map<Element, SceneClip>()
  for (const [index, paint] of paints.entries()) {
    let children = rootNodes
    let parentOwner: Element = owner
    let parentClipOwner: Element | undefined
    for (const clip of stacks[index]?.slice(common.length) ?? []) {
      if (
        !clip.owner ||
        !owner.contains(clip.owner) ||
        !input.validatedInnerClipOwners.has(clip.owner)
      )
        return unsupported('Blurred group has ambiguous clip provenance')
      if (
        parentClipOwner === clip.owner ||
        (parentOwner !== clip.owner && !parentOwner.contains(clip.owner))
      )
        return unsupported('Blurred group has a cross-layer clip stack')
      const previous = clipByOwner.get(clip.owner)
      if (previous && !sameClip(previous, clip))
        return unsupported('Blurred group has inconsistent clip geometry')
      clipByOwner.set(clip.owner, clip)
      const last = children[children.length - 1]
      let node: ClipNode
      if (last?.kind === 'clip' && sameClip(last.clip, clip)) node = last
      else {
        if (children.some((child) => child.kind === 'clip' && sameClip(child.clip, clip)))
          return unsupported('Blurred group has a cross-layer clip stack')
        node = { kind: 'clip', clip, children: [] }
        children.push(node)
      }
      children = node.children
      parentOwner = clip.owner
      parentClipOwner = clip.owner
    }
    children.push({ kind: 'paint', paint })
  }

  const clipDepth = (
    node: ClipNode,
    margin: number,
    cutsClip: WeakMap<ClipNode, boolean>
  ): { bounds: SceneRect; depth: number } => {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    let depth = 0
    for (const child of node.children) {
      const result =
        child.kind === 'paint'
          ? { bounds: child.paint.rect, depth: 0 }
          : clipDepth(child, margin, cutsClip)
      minX = Math.min(minX, result.bounds.x)
      minY = Math.min(minY, result.bounds.y)
      maxX = Math.max(maxX, result.bounds.x + result.bounds.width)
      maxY = Math.max(maxY, result.bounds.y + result.bounds.height)
      depth = Math.max(depth, result.depth)
    }
    const bounds = { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
    const expanded = {
      x: minX - margin,
      y: minY - margin,
      width: bounds.width + margin * 2,
      height: bounds.height + margin * 2,
    }
    const cuts = !roundedClipContainsRect(node.clip.rect, node.clip.radius, 2, expanded)
    cutsClip.set(node, cuts)
    return { bounds, depth: depth + (cuts ? 1 : 0) }
  }
  // Oversized groups can retain the same CSS-space blur at a lower raster
  // resolution. Keep the requested resolution whenever it fits the budgets.
  let rasterScale = requestedScale
  const minimumScale = Math.min(requestedScale, 0.25)
  let prepared:
    | {
        width: number
        height: number
        sourceRect: SceneRect
        plan: Extract<ReturnType<typeof planSpriteBlur>, { status: 'ready'; kind: 'blur' }>
        cutsClip: WeakMap<ClipNode, boolean>
      }
    | undefined
  let failure = 'Blurred group bitmap has invalid dimensions'
  for (let attempt = 0; ; attempt++) {
    const pixelLeft = Math.floor(left * rasterScale) - 1
    const pixelTop = Math.floor(top * rasterScale) - 1
    const width = Math.ceil(right * rasterScale) + 1 - pixelLeft
    const height = Math.ceil(bottom * rasterScale) + 1 - pixelTop
    if (
      [pixelLeft, pixelTop, width, height].every(Number.isSafeInteger) &&
      width > 0 &&
      height > 0
    ) {
      // Avoid fractional rounding increasing a bitmap's logical dimensions.
      const logicalSize = (pixels: number) => {
        const size = pixels / rasterScale
        return Math.ceil(size * rasterScale) > pixels ? size - size * Number.EPSILON : size
      }
      const sourceRect = {
        x: pixelLeft / rasterScale,
        y: pixelTop / rasterScale,
        width: logicalSize(width),
        height: logicalSize(height),
      }
      const plan = planSpriteBlur({
        width: sourceRect.width,
        height: sourceRect.height,
        textureWidth: width,
        textureHeight: height,
        sigma,
        rasterScale,
        maxTextureSize,
      })
      if (plan.status === 'ready' && plan.kind === 'blur') {
        const cutsClip = new WeakMap<ClipNode, boolean>()
        let depth = 0
        for (const node of rootNodes)
          if (node.kind === 'clip')
            depth = Math.max(depth, clipDepth(node, 2 / rasterScale, cutsClip).depth)
        if (width * height * (depth + 1) <= MAX_GROUP_CANVAS_PIXELS) {
          prepared = { width, height, sourceRect, plan, cutsClip }
          break
        }
        failure = 'Blurred group nested clip bitmaps exceed safe size'
      } else failure = plan.status === 'unsupported' ? plan.reason : 'Blurred group requires blur'
    }
    if (rasterScale <= minimumScale) return unsupported(failure)
    const textureLimitScale = maxTextureSize / Math.max(1, right - left, bottom - top)
    rasterScale =
      attempt >= 23
        ? minimumScale
        : Math.max(minimumScale, Math.min(rasterScale * 0.8, textureLimitScale))
  }
  const { width, height, sourceRect, plan, cutsClip } = prepared

  const descriptor = (node: Node): unknown => {
    if (node.kind === 'clip')
      return [
        'clip',
        node.clip.rect.x - sourceRect.x,
        node.clip.rect.y - sourceRect.y,
        node.clip.rect.width,
        node.clip.rect.height,
        node.clip.radius,
        node.clip.roundness ?? 2,
        node.children.map(descriptor),
      ]
    const { paint } = node
    return [
      paint.kind,
      paint.rect.x - sourceRect.x,
      paint.rect.y - sourceRect.y,
      paint.rect.width,
      paint.rect.height,
      Math.min(1, paint.opacity / opacity),
      ...(paint.kind === 'sprite'
        ? [bitmapId(paint.bitmap), paint.bitmap.width, paint.bitmap.height, paint.revision ?? null]
        : paint.color),
    ]
  }
  const revision = input.immutableRevision
  const key = revision
    ? JSON.stringify([width, height, rasterScale, rootNodes.map(descriptor)])
    : ''
  const cached = revision ? composedBitmaps.get(owner) : undefined
  let bitmap =
    cached && cached.revision === revision && cached.key === key ? cached.bitmap : undefined
  if (!bitmap) {
    bitmap = document.createElement('canvas')
    bitmap.width = width
    bitmap.height = height
    const context = bitmap.getContext('2d')
    if (!context) return unsupported('Blurred group canvas is unavailable')
    try {
      const draw = (target: CanvasRenderingContext2D, nodes: readonly Node[]) => {
        for (const node of nodes) {
          if (node.kind === 'paint') {
            const { paint } = node
            const x = (paint.rect.x - sourceRect.x) * rasterScale
            const y = (paint.rect.y - sourceRect.y) * rasterScale
            const w = paint.rect.width * rasterScale
            const h = paint.rect.height * rasterScale
            target.globalAlpha = Math.min(1, paint.opacity / opacity)
            if (paint.kind === 'sprite') target.drawImage(paint.bitmap, x, y, w, h)
            else {
              const [r, g, b, a] = paint.color
              target.fillStyle = `rgba(${r * 255}, ${g * 255}, ${b * 255}, ${a})`
              target.fillRect(x, y, w, h)
            }
            target.globalAlpha = 1
            continue
          }
          if (!cutsClip.get(node)) {
            draw(target, node.children)
            continue
          }
          const clipped = document.createElement('canvas')
          clipped.width = width
          clipped.height = height
          try {
            const child = clipped.getContext('2d')
            if (!child) throw new Error('Clipped group canvas unavailable')
            draw(child, node.children)
            const { clip } = node
            const x = (clip.rect.x - sourceRect.x) * rasterScale
            const y = (clip.rect.y - sourceRect.y) * rasterScale
            const w = clip.rect.width * rasterScale
            const h = clip.rect.height * rasterScale
            target.save()
            target.beginPath()
            if (clip.radius === 0) target.rect(x, y, w, h)
            else if (typeof target.roundRect === 'function')
              target.roundRect(
                x,
                y,
                w,
                h,
                Math.min(clip.radius, clip.rect.width / 2, clip.rect.height / 2) * rasterScale
              )
            else throw new Error('Rounded clipping unavailable')
            target.clip()
            target.drawImage(clipped, 0, 0)
            target.restore()
          } finally {
            clipped.width = 0
            clipped.height = 0
          }
        }
      }
      draw(context, rootNodes)
    } catch {
      return unsupported('Blurred group paint could not be composed')
    }
    if (revision) composedBitmaps.set(owner, { revision, key, bitmap })
  }
  return {
    status: 'ready',
    item: {
      kind: 'sprite',
      bitmap,
      space,
      opacity,
      rect: {
        x: sourceRect.x - plan.insetX,
        y: sourceRect.y - plan.insetY,
        width: plan.width,
        height: plan.height,
      },
      blur: { kind: 'gaussian', sigma, sourceRect, rasterScale },
      ...(common.length ? { clips: common } : {}),
    },
  }
}
