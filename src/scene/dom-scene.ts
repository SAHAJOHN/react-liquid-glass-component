import { createDisplacementMapSvg } from '../displacement-map'
import { isEmptyLegacyClip, roundedClipContainsRect } from './clip-geometry'
import { MAX_SCENE_CLIPS } from './clip-stack'
import { paintLucide } from './paint-lucide'
import { paintEllipsis } from './paint-ellipsis'
import { samplingRelation, samplingRelationToRegions, validSamplingRegion } from './sampling-boundary'
import { expandBackdropRelevance } from './backdrop-relevance'
import type {
  CompiledScene,
  SceneCompiler,
  SceneFrame,
  SceneItem,
  SceneRect,
  SceneTarget,
  SamplingWatch,
} from './types'
import { backgroundUrl, boxRadii, createColorReader, length, paintBox, splitCss } from './paint-box'
import { paintBoxShadows, parseBoxShadows } from './paint-shadow'
import type { BoxShadowPaint, BoxShadowSprite } from './paint-shadow'
import { measurePseudoBox, paintPseudoBox, type PseudoName } from './paint-pseudo'
import { paintBackdropMask } from './backdrop-mask'
import { hasIntersectingSubtreeMask, paintSubtreeMask } from './subtree-mask'
import { createNativeBorderSource, paintNativeBorder } from './native-border'
import { parseBackdropFilter } from './backdrop-filter'
import { createStackingHoistPlan } from './stacking-hoist'
import { getBoundedRelativePaintRect, getClippedElementPaintRect } from './stacking-bounds'
import {
  proveMaskedImageBounds,
  proveTransformPaintBounds,
  proveUnsupportedSubtreeBounds,
} from './foreground-region-proof'
import {
  inspectTextEffect,
  paintTextEffect,
  textEffectGeometry,
  textEffectRasterRatio,
  type SupportedTextEffect,
} from './text-effects'
import { inspectImageFilter, paintImageFilter, type SupportedImageFilter } from './image-filter'
import { createBlurredImageSource, type BlurredImageSource } from './blurred-image'
import { inspectQuarterTurnImage, paintQuarterTurnImage } from './quarter-turn-image'
import { inspectAffineImageWrapper, paintAffineImageWrapper } from './affine-image-wrapper'
import { inspectAffineIcon, paintAffineIcon } from './affine-icon'
import { paintSimpleSvg } from './paint-simple-svg'
import { inspectImageOutline, paintImageOutline } from './image-outline'
import { proveNativeControlPaintBounds } from './native-control-bounds'
import { inspectBlurredText, paintBlurredText } from './blurred-text-plan'
import { clearBlurredGroupCache, composeBlurredGroup } from './blurred-group'
import { planFilteredGroup } from './filtered-group-plan'
import { proveHiddenNativeControl } from './hidden-controls'
import { planSpriteBlur } from './sprite-blur-pass'
import { parseCssBlur } from './css-blur'
import { isSupportedIndividualTranslate } from './translate'
import { createOpacityGroupPainter } from './opacity-group'
import {
  createAssetCache,
  canReuseLoadedImage,
  canStretchSvg,
  inspectSimpleUnderline,
  paintControlText,
  paintImage,
  paintText,
  serializeSvg,
  stableSvgRasterDimension,
  validateSvg,
} from './paint-content'

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

type Space = 'document' | 'viewport'
type Clip = NonNullable<SceneItem['clip']>
interface Geometry {
  space: Space
  scaleX: number
  scaleY: number
  opacity: number
  brightness: number
  filtered: boolean
  transformed: boolean
  masked?: boolean
  clips?: readonly Clip[]
}
interface CachedPaint {
  key: string
  bitmap: HTMLCanvasElement
  issues: string[]
}
interface SvgRasterSize {
  layoutWidth: number
  layoutHeight: number
  width: number
  height: number
  ratio: number
  dpr: number
}
const omitted = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE'])
const excludedSvgDescendants =
  '[data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable]'
const editableInputTypes = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number'])
const deferrableActiveInputTypes = new Set(['text', 'search', 'email', 'url', 'tel'])
const filterError = 'CSS filters outside LiquidGlass require native HTML rendering'
const maskError = 'CSS masks and clip paths require native HTML rendering'
const textShadowError = 'CSS text shadows require native HTML rendering'
const clippedBackgroundError =
  'Text-clipped and fixed CSS backgrounds require native HTML rendering'
const textStrokeError = 'CSS text strokes require native HTML rendering'
const activeEditingError = 'Active text editing requires native HTML rendering'
const transformError =
  'Rotated, skewed, mirrored or perspective transforms require native HTML rendering'
const individualTransformError =
  'Individual CSS transform properties require native HTML rendering; use transform instead'

type Filter =
  | { kind: 'none' }
  | { kind: 'identity' }
  | { kind: 'brightness'; factor: number }
  | { kind: 'unsupported' }

const NO_FILTER: Filter = { kind: 'none' }
const IDENTITY_FILTER: Filter = { kind: 'identity' }

/** Darkening commutes with source-over compositing; brightening can clip per layer. */
function readFilter(value: string | undefined): Filter {
  if (!value || value === 'none') return NO_FILTER
  const input = value.trim()
  if (!input || input === 'none') return NO_FILTER
  if (parseCssBlur(input) === 0) return IDENTITY_FILTER
  const match = /^brightness\(\s*([+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(%)?\s*\)$/i.exec(
    input
  )
  if (!match?.[1]) return { kind: 'unsupported' }
  const factor = Number(match[1]) / (match[2] ? 100 : 1)
  return Number.isFinite(factor) && factor >= 0 && factor <= 1
    ? { kind: 'brightness', factor }
    : { kind: 'unsupported' }
}

function isDeferrableActiveEditor(element: Element): boolean {
  if (document.activeElement !== element) return false
  return (
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLInputElement && deferrableActiveInputTypes.has(element.type))
  )
}

function toRect(bounds: DOMRect, space: Space, frame: SceneFrame): SceneRect {
  return {
    x: bounds.left + (space === 'document' ? frame.scrollX : 0),
    y: bounds.top + (space === 'document' ? frame.scrollY : 0),
    width: bounds.width,
    height: bounds.height,
  }
}
function logicalSize(bounds: DOMRect, geometry: Geometry) {
  return { width: bounds.width / geometry.scaleX, height: bounds.height / geometry.scaleY }
}
function rasterRatio(width: number, height: number, ratio: number) {
  return Math.min(
    ratio,
    4096 / Math.max(1, width),
    4096 / Math.max(1, height),
    Math.sqrt(2_000_000 / Math.max(1, width * height))
  )
}

function sceneSamplingRelation(
  rect: SceneRect,
  space: Space,
  frame: SceneFrame,
  regions: readonly SceneRect[] | undefined
): ReturnType<typeof samplingRelationToRegions> {
  return samplingRelationToRegions(
    {
      x: rect.x - (space === 'document' ? frame.scrollX : 0),
      y: rect.y - (space === 'document' ? frame.scrollY : 0),
      width: rect.width,
      height: rect.height,
    },
    regions
  )
}
function base(rect: SceneRect, geometry: Geometry) {
  return {
    rect,
    space: geometry.space,
    opacity: geometry.opacity,
    ...(geometry.brightness !== 1 ? { brightness: geometry.brightness } : {}),
    ...(geometry.clips?.length ? { clips: geometry.clips } : {}),
  }
}
function appendClip(
  previous: readonly Clip[] | undefined,
  next: Clip,
  issues: Set<string>
): readonly Clip[] {
  const result: Clip[] = []
  for (const clip of previous ?? []) {
    if (clip.space !== next.space) {
      result.push(clip)
      continue
    }
    const a = clip.rect
    const b = next.rect
    const same =
      a.x === b.x &&
      a.y === b.y &&
      a.width === b.width &&
      a.height === b.height &&
      clip.radius === next.radius &&
      (clip.roundness ?? 2) === (next.roundness ?? 2)
    if (same || roundedClipContainsRect(b, next.radius, next.roundness ?? 2, a)) return previous!
    if (!roundedClipContainsRect(a, clip.radius, clip.roundness ?? 2, b)) result.push(clip)
  }
  result.push(next)
  if (result.length > MAX_SCENE_CLIPS)
    issues.add(`More than ${MAX_SCENE_CLIPS} nested clips require native HTML rendering`)
  return result
}

function boundedLeafEffects(element: HTMLElement, style: CSSStyleDeclaration): boolean {
  if (
    Array.from(element.childNodes).some(
      (node) => node instanceof Element || node.textContent?.trim()
    )
  )
    return false
  if (
    (style.filter && style.filter !== 'none') ||
    (style.boxShadow && style.boxShadow !== 'none') ||
    (style.textShadow && style.textShadow !== 'none') ||
    (style.outlineStyle && style.outlineStyle !== 'none')
  )
    return false
  return (['::before', '::after'] as const).every(
    (pseudo) => measurePseudoBox(element, pseudo).status === 'none'
  )
}

function isolatedImageFilter(
  element: HTMLImageElement,
  style: CSSStyleDeclaration,
  color: (value: string) => readonly number[]
): SupportedImageFilter | undefined {
  const filter = inspectImageFilter(style.filter)
  if (
    !filter ||
    element.childNodes.length > 0 ||
    hasBoxPaint(style, color) ||
    (style.boxShadow && style.boxShadow !== 'none') ||
    (style.textShadow && style.textShadow !== 'none') ||
    (style.outlineStyle && style.outlineStyle !== 'none') ||
    hasBackdropFilter(style) ||
    (style.clipPath && style.clipPath !== 'none') ||
    hasMaskImage(style) ||
    (style.mixBlendMode && style.mixBlendMode !== 'normal') ||
    (style.opacity && Number.parseFloat(style.opacity) !== 1) ||
    (document.fullscreenElement && element.contains(document.fullscreenElement)) ||
    !(['::before', '::after'] as const).every(
      (pseudo) => measurePseudoBox(element, pseudo).status === 'none'
    )
  )
    return undefined
  return filter
}

function blurRadius(value: string | undefined): number | null {
  const radius = parseCssBlur(value)
  return radius !== null && radius > 0 ? radius : null
}

function translationOnlyTransform(style: CSSStyleDeclaration): boolean {
  if (
    (style.rotate && style.rotate !== 'none') ||
    (style.scale && style.scale !== 'none') ||
    (style.perspective && style.perspective !== 'none')
  )
    return false
  const transform = style.transform?.trim() ?? ''
  if (!transform || transform === 'none') return true
  const match = /^matrix\(([^()]*)\)$/.exec(transform)
  if (!match?.[1]) return false
  const values = match[1].split(',').map((value) => Number(value.trim()))
  return (
    values.length === 6 &&
    values.every(Number.isFinite) &&
    values[0] === 1 &&
    values[1] === 0 &&
    values[2] === 0 &&
    values[3] === 1
  )
}

/** Box-clipped gradient masks and an overflow clip bound the entire subtree. */
function boundedMaskedSubtree(
  element: HTMLElement,
  style: CSSStyleDeclaration,
  readStyle: StyleReader,
  shouldSkip: (element: Element) => boolean
): boolean {
  const maxProofNodes = 128
  const initial = (value: string | undefined, expected: string) => !value || value === expected
  const property = (name: string) => style.getPropertyValue(name).trim()
  const standard = style.maskImage?.trim() ?? ''
  const prefixed = property('-webkit-mask-image')
  const mask = standard && standard !== 'none' ? standard : prefixed
  const isIntersecting = splitCss(mask).length === 2 && hasIntersectingSubtreeMask(style)
  if (
    !mask ||
    mask === 'none' ||
    (standard && standard !== 'none' && prefixed && prefixed !== 'none' && standard !== prefixed) ||
    (splitCss(mask).length !== 1 && !isIntersecting) ||
    !/^linear-gradient\(/i.test(mask) ||
    /url\s*\(/i.test(mask) ||
    (!isIntersecting && !initial(property('mask-clip'), 'border-box')) ||
    (!isIntersecting && !initial(property('-webkit-mask-clip'), 'border-box')) ||
    (!isIntersecting && !initial(property('mask-composite'), 'add')) ||
    (!isIntersecting && !['', 'add', 'source-over'].includes(property('-webkit-mask-composite'))) ||
    !initial(property('mask-border-source'), 'none') ||
    !initial(property('-webkit-mask-box-image-source'), 'none') ||
    !initial(property('overflow-clip-margin'), '0px') ||
    !['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowX) ||
    !['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowY) ||
    !['static', 'relative'].includes(style.position) ||
    style.display === 'contents' ||
    !initial(style.clipPath, 'none') ||
    !initial(style.transform, 'none') ||
    !initial(style.translate, 'none') ||
    !initial(style.rotate, 'none') ||
    !initial(style.scale, 'none') ||
    !initial(style.filter, 'none') ||
    hasBackdropFilter(style) ||
    !initial(style.boxShadow, 'none') ||
    !initial(style.textShadow, 'none') ||
    !initial(style.outlineStyle, 'none') ||
    !initial(style.mixBlendMode, 'normal') ||
    !initial(style.opacity, '1') ||
    (document.fullscreenElement && element.contains(document.fullscreenElement))
  )
    return false

  try {
    // Refuse large groups before measuring descendant styles. This proof can
    // run during animation frames, so it must have a predictable cost.
    if (element.querySelectorAll('*').length >= maxProofNodes) return false
    const pending: Element[] = [element]
    let count = 0
    while (pending.length) {
      const current = pending.pop()
      if (!current || ++count > maxProofNodes) return false
      if (current !== element && shouldSkip(current)) continue
      if (current.shadowRoot) return false
      if (
        (current.tagName === 'DIALOG' && current.hasAttribute('open')) ||
        current.hasAttribute('popover')
      )
        return false
      if (current !== element) {
        const childStyle = readStyle(current)
        if (childStyle.display === 'none' || current.hasAttribute('hidden')) continue
        if (childStyle.position === 'fixed' || childStyle.position === 'absolute') return false
      }
      for (const pseudo of ['::before', '::after'] as const) {
        const pseudoStyle = readStyle(current, pseudo)
        if (
          pseudoStyle.content &&
          pseudoStyle.content !== 'none' &&
          pseudoStyle.content !== 'normal' &&
          (pseudoStyle.position === 'fixed' || pseudoStyle.position === 'absolute')
        )
          return false
      }
      pending.push(...Array.from(current.children))
    }
    return true
  } catch {
    return false
  }
}

function backdropRadius(style: CSSStyleDeclaration, width: number, height: number): number | null {
  const values = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ]
  if (
    !values.every((value) =>
      /^(?:\d+(?:\.\d+)?)(?:px|%)(?:\s+(?:\d+(?:\.\d+)?)(?:px|%))?$/.test(value)
    )
  )
    return null
  const radii = boxRadii(style, width, height)
  const radius = radii[0]?.[0]
  if (radius === undefined || !Number.isFinite(radius) || radius > Math.min(width, height) / 2)
    return null
  return radii.every(([x, y]) => x === radius && y === radius) ? radius : null
}

// A filtered ancestor limits the backdrop that can be sampled. This renderer
// currently holds a single flattened scene, so such groups must stay native.
function hasBackdropRootBetween(
  element: Element,
  root: Element,
  readStyle: StyleReader,
  isolatedRoot = false
): boolean {
  for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
    if (isolatedRoot && ancestor === root) return false
    const style = readStyle(ancestor)
    const effect = (value: string) => Boolean(value && value !== 'none')
    if (
      effect(style.filter) ||
      hasBackdropFilter(style) ||
      Number.parseFloat(style.opacity) < 1 ||
      effect(style.maskImage) ||
      effect(style.getPropertyValue('-webkit-mask-image')) ||
      effect(style.clipPath) ||
      (style.mixBlendMode && style.mixBlendMode !== 'normal') ||
      style.willChange
        .split(',')
        .some((value) =>
          [
            'filter',
            'backdrop-filter',
            'opacity',
            'mask',
            'mask-image',
            'clip-path',
            'mix-blend-mode',
          ].includes(value.trim())
        )
    )
      return true
    if (ancestor === root) return false
  }
  return true
}

/** Reads ordinary DOM; callers never annotate text, media, or paint primitives. */
export function createSceneCompiler(
  invalidate: () => void,
  nativeForegroundRoot?: HTMLElement | null,
  allowSensitiveIgnore = false,
  isolatedBlurRoot = false,
  isolatedGeometry?: { space: Space; scaleX: number; scaleY: number }
): SceneCompiler {
  const readColor = createColorReader()
  const assets = createAssetCache(invalidate)
  const boxCache = new WeakMap<Element, CachedPaint>()
  const nativeBorderCache = new WeakMap<
    Element,
    { key: string; bitmap: HTMLCanvasElement | null }
  >()
  const borderCache = new WeakMap<Element, CachedPaint>()
  const imageOutlineCache = new WeakMap<
    HTMLImageElement,
    { key: string; bitmap: HTMLCanvasElement }
  >()
  const shadowCache = new WeakMap<Element, { key: string; paint: BoxShadowPaint }>()
  const pseudoCache = new WeakMap<HTMLElement, Partial<Record<PseudoName, CachedPaint>>>()
  const backdropMaskCache = new WeakMap<HTMLElement, { key: string; bitmap: HTMLCanvasElement }>()
  const subtreeMaskCache = new WeakMap<HTMLElement, { key: string; bitmap: HTMLCanvasElement }>()
  const opacityGroups = createOpacityGroupPainter()
  const blurredGroupCompilers = new Map<
    HTMLElement,
    { compiler: SceneCompiler; geometry: { space: Space; scaleX: number; scaleY: number } }
  >()
  let opaqueMask: HTMLCanvasElement | undefined
  let textCache = new WeakMap<Text, CachedPaint>()
  let imageCache = new WeakMap<Element, CachedPaint>()
  const blurInputCache = new WeakMap<HTMLImageElement, CachedPaint>()
  const blurredSourceCache = new WeakMap<HTMLElement, { key: string; value: BlurredImageSource }>()
  const bitmapIds = new WeakMap<HTMLCanvasElement, number>()
  let nextBitmapId = 1
  const bitmapId = (bitmap: HTMLCanvasElement) => {
    const previous = bitmapIds.get(bitmap)
    if (previous !== undefined) return previous
    const result = nextBitmapId++
    bitmapIds.set(bitmap, result)
    return result
  }
  const rejectedDomImages = new WeakMap<HTMLImageElement, string>()
  const svgSizes = new WeakMap<SVGSVGElement, SvgRasterSize>()
  const primedGroups = new WeakSet<Element>()
  const mapBitmaps = new Map<string, HTMLCanvasElement>()
  const channelIndexes = { R: 0, G: 1, B: 2 } as const
  let disposed = false
  const fonts = document.fonts
  const onFontsChanged = () => {
    textCache = new WeakMap()
    imageCache = new WeakMap()
    invalidate()
  }
  fonts?.addEventListener('loadingdone', onFontsChanged)
  fonts?.addEventListener('loadingerror', onFontsChanged)

  const paintCached = <T extends Element | Text>(
    cache: WeakMap<T, CachedPaint>,
    node: T,
    key: string,
    paint: (issues: Set<string>) => HTMLCanvasElement,
    issues: Set<string>
  ) => {
    const previous = cache.get(node)
    if (previous?.key === key) {
      previous.issues.forEach((issue) => issues.add(issue))
      return previous.bitmap
    }
    const paintIssues = new Set<string>()
    const bitmap = paint(paintIssues)
    const result: CachedPaint = { key, bitmap, issues: Array.from(paintIssues) }
    cache.set(node, result)
    result.issues.forEach((issue) => issues.add(issue))
    return bitmap
  }

  return {
    compile(
      root,
      glasses,
      frame,
      background,
      samplingRegion,
      samplingRegions,
      fixedContainer
    ): CompiledScene {
      if (disposed) throw new Error('Scene compiler is disposed')
      const items: SceneItem[] = []
      const targets: SceneTarget[] = []
      const issues = new Set<string>()
      const usedBlurredGroupCompilers = new Set<HTMLElement>()
      // A protected subtree is excluded from *every* capture pass even if the
      // exclusion cannot be proven safe. In that case the scene falls back to
      // native HTML; protected values must never be read to decide whether to
      // fall back.
      const protectedRoots = new Set<Element>(root.querySelectorAll('[data-liquid-glass-ignore]'))
      if (root.hasAttribute('data-liquid-glass-ignore')) protectedRoots.add(root)
      const protectedCache = new WeakMap<Element, boolean>()
      const isProtected = (element: Element): boolean => {
        if (!protectedRoots.size) return false
        const cached = protectedCache.get(element)
        if (cached !== undefined) return cached
        let current: Element | null = element
        while (current && root.contains(current)) {
          if (protectedRoots.has(current)) {
            protectedCache.set(element, true)
            return true
          }
          if (current === root) break
          current = current.parentElement
        }
        protectedCache.set(element, false)
        return false
      }
      if (root.closest('[data-liquid-glass-foreground-mode="layered"]')) {
        let nativePanes = false
        let canvasPanes = false
        for (const [pane, options] of glasses) {
          if (!root.contains(pane)) continue
          if (options.nativeLayer) nativePanes = true
          else canvasPanes = true
        }
        // A native pane is composited above the single scene canvas. Without
        // separate layers for every pane, DOM stacking can disagree with the
        // canvas paint order when panes overlap. Preserve the native fallback
        // rather than silently showing the wrong pane or its contents on top.
        if (nativePanes && canvasPanes)
          issues.add('Layered foreground requires nativeContent on every managed pane')
      }
      const foregroundMarkers = new Set<Element>()
      if (nativeForegroundRoot) {
        for (const marker of nativeForegroundRoot.querySelectorAll(
          '[data-liquid-glass-foreground]'
        )) {
          if ([...glasses.keys()].some((pane) => marker === pane || marker.contains(pane))) {
            issues.add('Native foreground cannot contain a managed glass pane')
          } else foregroundMarkers.add(marker)
        }
      }
      // Check the ancestor chain instead of only the marker itself: hoisted
      // descendants and cached geometry queries can start inside a subtree.
      const foregroundCache = new WeakMap<Element, boolean>()
      const isNativeForeground = (element: Element): boolean => {
        if (!foregroundMarkers.size) return false
        const cached = foregroundCache.get(element)
        if (cached !== undefined) return cached
        if (!nativeForegroundRoot?.contains(element)) {
          foregroundCache.set(element, false)
          return false
        }
        let result = false
        for (
          let current: Element | null = element;
          current && current !== nativeForegroundRoot;
          current = current.parentElement
        ) {
          if (foregroundMarkers.has(current)) {
            result = true
            break
          }
        }
        foregroundCache.set(element, result)
        return result
      }
      const shouldSkipCapture = (element: Element): boolean =>
        isProtected(element) || isNativeForeground(element)
      assets.begin()
      const usedMapKeys = new Set<string>()
      const media: (HTMLVideoElement | HTMLCanvasElement)[] = []
      let liveGeometry = false
      let incompleteCapture = false
      const transformProofBudget = { remaining: 512 }
      const deferredActiveEditors = new WeakSet<Element>()
      const samplingWatches: SamplingWatch[] = []
      let shadowPaintCount = 0
      // Layered output temporarily raises native panes over the scene canvas.
      // Sample the authored stacking levels in one synchronous batch with
      // only that internal boost disabled; otherwise its z-index enters the
      // captured scene and may create a false escaping-stacking error. Reading
      // fresh each compile also preserves author styles that change later.
      const unboostedZ = new WeakMap<Element, string>()
      const layerHost = root.closest(
        '[data-liquid-glass-foreground-mode="layered"][data-liquid-glass-scene-ready="true"]'
      )
      if (layerHost) {
        const panes = [...glasses].filter(
          ([pane, options]) => options.nativeLayer && root.contains(pane)
        )
        if (panes.length) {
          const attribute = 'data-liquid-glass-measuring-layers'
          const previous = layerHost.getAttribute(attribute)
          layerHost.setAttribute(attribute, '')
          try {
            for (const [pane] of panes) unboostedZ.set(pane, getComputedStyle(pane).zIndex)
          } finally {
            if (previous === null) layerHost.removeAttribute(attribute)
            else layerHost.setAttribute(attribute, previous)
          }
        }
      }
      const styleCache = new WeakMap<Element, CSSStyleDeclaration>()
      const pseudoStyles = new Map<string, WeakMap<Element, CSSStyleDeclaration>>()
      const readStyle: StyleReader = (element, pseudo) => {
        const key = pseudo ?? ''
        let cache = key ? pseudoStyles.get(key) : styleCache
        if (!cache) {
          cache = new WeakMap()
          pseudoStyles.set(key, cache)
        }
        const cached = cache.get(element)
        if (cached) return cached
        const computed = getComputedStyle(element, pseudo)
        const zIndex = pseudo ? undefined : unboostedZ.get(element)
        const isolatedRoot = isolatedBlurRoot && element === root && !pseudo
        const style =
          zIndex === undefined && !isolatedRoot
            ? computed
            : new Proxy(computed, {
                get(target, property) {
                  if (property === 'zIndex' && zIndex !== undefined) return zIndex
                  if (isolatedRoot && property === 'filter') return 'none'
                  if (isolatedRoot && property === 'opacity') return '1'
                  if (property === 'getPropertyValue') {
                    return (name: string) =>
                      name === 'z-index' && zIndex !== undefined
                        ? zIndex
                        : isolatedRoot && name === 'filter'
                          ? 'none'
                          : isolatedRoot && name === 'opacity'
                            ? '1'
                            : target.getPropertyValue(name)
                  }
                  const value = Reflect.get(target, property, target)
                  return typeof value === 'function' ? value.bind(target) : value
                },
              })
        cache.set(element, style)
        return style
      }
      const layeredHost = root.closest('[data-liquid-glass-foreground-mode="layered"]')
      // Before the first successful frame, the scene's own content wrapper has
      // z-index:0. Layered CSS removes that context only when the scene is
      // ready. Probe that exact future state instead of treating the internal
      // wrapper as an unsafe author-created ancestor. User overrides still
      // count: if the wrapper remains a context in the ready state, fallback.
      let readyContent: Element | undefined
      let readyContentStacking: boolean | undefined
      if (
        layeredHost &&
        !layeredHost.hasAttribute('data-liquid-glass-scene-ready') &&
        [...glasses].some(([pane, options]) => options.nativeLayer && root.contains(pane))
      ) {
        readyContent = [...layeredHost.children].find((child) =>
          child.classList.contains('liquid-glass-scene__content')
        )
        if (readyContent && readyContent !== root && root.contains(readyContent)) {
          layeredHost.setAttribute('data-liquid-glass-scene-ready', 'true')
          try {
            readyContentStacking = createsStackingContext(
              readyContent,
              getComputedStyle(readyContent),
              getComputedStyle
            )
          } finally {
            layeredHost.removeAttribute('data-liquid-glass-scene-ready')
          }
        }
      }
      if (layeredHost) {
        for (const [pane, options] of glasses) {
          if (!options.nativeLayer || !root.contains(pane)) continue
          const style = readStyle(pane)
          const borders = [
            style.borderTopWidth,
            style.borderRightWidth,
            style.borderBottomWidth,
            style.borderLeftWidth,
          ]
          if (
            borders.some(
              (value) =>
                value &&
                (!Number.isFinite(Number.parseFloat(value)) || Number.parseFloat(value) !== 0)
            )
          )
            issues.add('Layered foreground requires panes without borders')
          if (
            (style.transform && style.transform !== 'none') ||
            (style.translate && style.translate !== 'none') ||
            (style.rotate && style.rotate !== 'none') ||
            (style.scale && style.scale !== 'none') ||
            (style.perspective && style.perspective !== 'none')
          )
            issues.add('Layered foreground requires untransformed panes')
          if (
            (style.opacity && Number.parseFloat(style.opacity) < 1) ||
            (style.filter && style.filter !== 'none') ||
            (style.mixBlendMode && style.mixBlendMode !== 'normal')
          )
            issues.add('Layered foreground requires opaque, unfiltered panes')
          const parent = pane.parentElement
          const parentDisplay = parent ? readStyle(parent).display : ''
          const z = style.zIndex?.trim()
          if (
            (z && z !== 'auto' && (!/^-?\d+$/.test(z) || Number(z) < 2)) ||
            (style.position === 'static' &&
              !parentDisplay.includes('flex') &&
              !parentDisplay.includes('grid'))
          )
            issues.add('Layered foreground requires pane stacking above the scene canvas')
          for (
            let ancestor = parent;
            ancestor && ancestor !== root;
            ancestor = ancestor.parentElement
          ) {
            const stackingContext =
              ancestor === readyContent && readyContentStacking !== undefined
                ? readyContentStacking
                : createsStackingContext(ancestor, readStyle(ancestor), readStyle)
            if (stackingContext) {
              issues.add('Layered foreground cannot use stacking-context ancestors')
              break
            }
          }
        }
      }
      const stacking = createStackingHoistPlan(
        root,
        (element, style) => createsStackingContext(element, style, readStyle),
        readStyle,
        shouldSkipCapture
      )
      // Compilation is synchronous and does not mutate the source DOM. Reuse
      // layout reads within this pass, but discard them before the next frame.
      const rectCache = new WeakMap<Element, DOMRect>()
      const descendantCache = new WeakMap<Element, Element[]>()
      const readDescendants = (element: Element): Element[] => {
        const cached = descendantCache.get(element)
        if (cached) return cached
        const descendants = Array.from(element.querySelectorAll('*')).filter(
          (descendant) => !shouldSkipCapture(descendant)
        )
        descendantCache.set(element, descendants)
        return descendants
      }
      const readRect = (element: Element): DOMRect => {
        const cached = rectCache.get(element)
        if (cached) return cached
        const rect = element.getBoundingClientRect()
        rectCache.set(element, rect)
        return rect
      }
      type Edges = { left: number; top: number; right: number; bottom: number }
      const descendantBounds = new WeakMap<Element, { bounds?: Edges; uncertain: boolean }>()
      const hasOverlappingDescendant = (element: Element, target: Edges): boolean => {
        const disjoint = (r: Edges) =>
          r.left >= target.right ||
          r.top >= target.bottom ||
          r.right <= target.left ||
          r.bottom <= target.top
        // Step through single-child wrappers only while their own paint is
        // disjoint. Skipping the subtree still requires a complete clip proof.
        while (element.childElementCount) {
          const clip = readBoundedPaintRect(element)
          if (clip) {
            if (
              !disjoint({
                left: clip.x,
                top: clip.y,
                right: clip.x + clip.width,
                bottom: clip.y + clip.height,
              })
            )
              break
            liveGeometry = true
            return false
          }
          const child = element.firstElementChild
          if (!child || child.nextElementSibling) break
          if (shouldSkipCapture(child)) return false
          if (!disjoint(readRect(child))) break
          element = child
        }
        if (!element.childElementCount) return false
        let cached = descendantBounds.get(element)
        const descendants = readDescendants(element)
        if (!cached) {
          let left = Infinity,
            top = Infinity,
            right = -Infinity,
            bottom = -Infinity
          let uncertain = false
          for (const child of descendants) {
            const rect = readRect(child)
            if (rect.width <= 0 || rect.height <= 0) continue
            if (
              ![rect.left, rect.top, rect.right, rect.bottom, rect.width, rect.height].every(
                Number.isFinite
              )
            ) {
              uncertain = true
              continue
            }
            left = Math.min(left, rect.left)
            top = Math.min(top, rect.top)
            right = Math.max(right, rect.right)
            bottom = Math.max(bottom, rect.bottom)
          }
          cached = {
            uncertain,
            ...(left !== Infinity ? { bounds: { left, top, right, bottom } } : {}),
          }
          descendantBounds.set(element, cached)
        }
        const overlaps = (rect: Edges) =>
          target.left < rect.right &&
          target.right > rect.left &&
          target.top < rect.bottom &&
          target.bottom > rect.top
        if (!cached.uncertain && (!cached.bounds || !overlaps(cached.bounds))) return false
        return descendants.some((child) => {
          const rect = readRect(child)
          if (rect.width <= 0 || rect.height <= 0 || !overlaps(rect)) return false
          // Raw descendant boxes may lie outside their scroll viewport. Only
          // narrow the overlap when the complete overflow clip chain is proven.
          const clipped = getClippedElementPaintRect(child, root, readStyle)
          if (!clipped) return true
          return (
            clipped.width > 0 &&
            clipped.height > 0 &&
            overlaps({
              left: clipped.x,
              top: clipped.y,
              right: clipped.x + clipped.width,
              bottom: clipped.y + clipped.height,
            })
          )
        })
      }
      const orderedChildren = new WeakMap<
        Element,
        { children: Element[]; levels: Map<Element, number> }
      >()
      const readOrderedChildren = (container: Element) => {
        const cached = orderedChildren.get(container)
        if (cached) return cached
        const layout = readStyle(container).display
        const levels = new Map<Element, number>()
        const children = Array.from(container.children).filter((child) => !shouldSkipCapture(child))
        for (const child of children) {
          const childStyle = readStyle(child)
          levels.set(
            child,
            childStyle.position === 'static' && !layout.includes('flex') && !layout.includes('grid')
              ? 0
              : Number.parseInt(childStyle.zIndex, 10) || 0
          )
        }
        children.sort((a, b) => (levels.get(a) ?? 0) - (levels.get(b) ?? 0))
        const result = { children, levels }
        orderedChildren.set(container, result)
        return result
      }
      // Blur can sample content outside the glass optics. Expand relevance
      // before skipping unresolved media or unsupported effects.
      const relevance = samplingRegion
        ? expandBackdropRelevance({
            root,
            regions: samplingRegions ?? [samplingRegion],
            frame,
            readStyle,
            readRect,
            shouldSkip: shouldSkipCapture,
          })
        : { regions: undefined, hasBackdrop: false }
      const sourceRegions = relevance.regions
      const boundedPaintRects = new WeakMap<Element, SceneRect | null>()
      const readBoundedPaintRect = (element: Element): SceneRect | null => {
        if (boundedPaintRects.has(element)) return boundedPaintRects.get(element) ?? null
        const bounded = getBoundedRelativePaintRect(element, root, readStyle)
        boundedPaintRects.set(element, bounded)
        return bounded
      }
      const outsideClippedStacking = (element: Element): boolean => {
        if (!sourceRegions) return false
        const raw = readRect(element)
        if (
          sceneSamplingRelation(
            toRect(raw, 'viewport', frame),
            'viewport',
            frame,
            sourceRegions
          ) !== 'outside'
        )
          return false
        for (
          let ancestor: Element | null = element;
          ancestor && ancestor !== root;
          ancestor = ancestor.parentElement
        ) {
          const style = readStyle(ancestor)
          if (
            style.position !== 'relative' ||
            !['hidden', 'clip'].includes(style.overflowX) ||
            !['hidden', 'clip'].includes(style.overflowY)
          )
            continue
          const bounded = readBoundedPaintRect(ancestor)
          if (
            bounded &&
            sceneSamplingRelation(bounded, 'viewport', frame, sourceRegions) === 'outside'
          ) {
            liveGeometry = true
            return true
          }
        }
        return false
      }
      const warmMargin = Math.max(frame.width, frame.height) * 1.5
      const warmSourceRegions = sourceRegions?.map((region) => ({
        x: region.x - warmMargin,
        y: region.y - warmMargin,
        width: region.width + warmMargin * 2,
        height: region.height + warmMargin * 2,
      }))
      const nativeRatio = frame.pixelRatio > 1.5 ? 2 : 1
      const borderSource = (style: CSSStyleDeclaration, width: number, height: number) =>
        style.borderBottomWidth === '1px'
          ? createNativeBorderSource(
              style,
              stableSvgRasterDimension(width),
              stableSvgRasterDimension(height),
              nativeRatio
            )
          : null

      // A delayed fade can first become visible directly under the lens. Only prime
      // self-contained SVGs. Visible paint still validates the current source and size.
      const primeHiddenGroup = (element: Element, bounds: DOMRect) => {
        if (
          !warmSourceRegions ||
          primedGroups.has(element) ||
          samplingRelationToRegions(bounds, warmSourceRegions) !== 'inside'
        )
          return
        primedGroups.add(element)
        const descendants = element.getElementsByTagName('*')
        if (descendants.item(64)) return
        for (const child of [element, ...Array.from(descendants)]) {
          if (shouldSkipCapture(child)) continue
          if (child instanceof SVGSVGElement) {
            if (child.querySelector(excludedSvgDescendants)) continue
            const rect = readRect(child)
            if (!validSamplingRegion(rect)) continue
            const width = stableSvgRasterDimension(rect.width)
            const height = stableSvgRasterDimension(rect.height)
            const svgIssues = new Set<string>()
            const source = serializeSvg(child, width, height, svgIssues)
            if (!svgIssues.size) assets.prime(source, width, height)
          } else if (child instanceof HTMLElement) {
            const style = readStyle(child)
            if (style.borderBottomWidth !== '1px') continue
            const rect = readRect(child)
            if (!validSamplingRegion(rect)) continue
            const spec = borderSource(style, rect.width, rect.height)
            if (spec) assets.prime(spec.source, spec.sourceWidth, spec.sourceHeight)
          }
        }
      }
      const focusVisiblePaintBounds = (
        { element, rect }: SceneTarget,
        inspectPseudoContent = true
      ): SceneRect | null => {
        const allowAncestorBackdrop = isDeferrableActiveEditor(element)
        for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
          const style = readStyle(ancestor)
          const filter = readFilter(style.filter)
          if (
            !translationOnlyTransform(style) ||
            (filter.kind !== 'none' && filter.kind !== 'identity') ||
            (hasBackdropFilter(style) && (ancestor === element || !allowAncestorBackdrop))
          )
            return null
          if (ancestor === root) break
          if (!ancestor.parentElement) return null
        }

        const style = readStyle(element)
        if (
          element.shadowRoot ||
          (document.fullscreenElement && element.contains(document.fullscreenElement)) ||
          (style.clipPath && style.clipPath !== 'none') ||
          hasMaskImage(style) ||
          (style.mixBlendMode && style.mixBlendMode !== 'normal') ||
          (style.borderImageSource && style.borderImageSource !== 'none') ||
          (style.backgroundAttachment && style.backgroundAttachment !== 'scroll') ||
          (inspectPseudoContent &&
            (['::before', '::after'] as const).some((pseudo) => {
              const content = readStyle(element, pseudo).content
              return content && content !== 'none' && content !== 'normal'
            }))
        )
          return null

        const length = (value: string): number | null => {
          const input = value.trim()
          if (/^[+-]?0(?:\.0+)?$/.test(input)) return 0
          if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)px$/i.test(input)) return null
          const result = Number.parseFloat(input)
          return Number.isFinite(result) ? result : null
        }
        const outsets = { top: 3, right: 3, bottom: 3, left: 3 }
        if (style.outlineStyle && style.outlineStyle !== 'none') {
          const width = length(style.outlineWidth)
          const offset = length(style.outlineOffset)
          if (width === null || offset === null || width < 0) return null
          const extent = Math.max(0, width + offset) + 2
          outsets.top =
            outsets.right =
            outsets.bottom =
            outsets.left =
              Math.max(outsets.top, extent)
        }
        for (const value of [style.boxShadow, style.textShadow]) {
          const parsed = parseBoxShadows(value, style.color)
          if (parsed.status === 'unsupported') return null
          if (parsed.status !== 'ready') continue
          for (const shadow of parsed.layers) {
            if (shadow.inset) continue
            const extent = Math.max(0, shadow.spread) + shadow.blur * 2 + 2
            outsets.left = Math.max(outsets.left, extent - shadow.offsetX)
            outsets.right = Math.max(outsets.right, extent + shadow.offsetX)
            outsets.top = Math.max(outsets.top, extent - shadow.offsetY)
            outsets.bottom = Math.max(outsets.bottom, extent + shadow.offsetY)
          }
        }
        return {
          x: rect.x - outsets.left,
          y: rect.y - outsets.top,
          width: rect.width + outsets.left + outsets.right,
          height: rect.height + outsets.top + outsets.bottom,
        }
      }
      const focusVisibleAffectsGlass = ({ element, rect, space }: SceneTarget): boolean => {
        if (!element.matches(':focus-visible')) return false
        const paintBounds = focusVisiblePaintBounds({ element, rect, space })
        if (!paintBounds) return true
        return sceneSamplingRelation(paintBounds, space, frame, sourceRegions) !== 'outside'
      }
      // A protected input may hold a password even when its `type` is text.
      // Read geometry and styles only; never inspect text, placeholder or value.
      // Only native text controls are treated as atomic leaves. Arbitrary
      // elements can have a closed shadow root even when `shadowRoot` is null,
      // so a protected wrapper cannot establish a safe paint bound.
      const protectedBounds = (marker: Element): SceneRect | null => {
        if (!(marker instanceof HTMLInputElement) && !(marker instanceof HTMLTextAreaElement))
          return null
        if (
          marker.hasAttribute('is') ||
          marker.hasAttribute('popover') ||
          (marker instanceof HTMLInputElement &&
            !['text', 'search', 'email', 'url', 'tel', 'password'].includes(marker.type))
        )
          return null
        // `getBoundingClientRect()` includes CSS zoom but computed paint
        // outsets are in CSS pixels. Do not mix those coordinate systems.
        for (let ancestor: Element | null = marker; ancestor; ancestor = ancestor.parentElement) {
          const zoom = readStyle(ancestor).getPropertyValue('zoom').trim()
          if (zoom && zoom !== 'normal' && zoom !== '1' && zoom !== '100%') return null
          if (ancestor === root) break
          if (!ancestor.parentElement) return null
        }
        const style = readStyle(marker)
        if (style.display === 'none' || marker.hasAttribute('hidden')) return null
        // Paint containment bounds generated children, including pseudos,
        // without reading their computed `content` (which can resolve a
        // sensitive attr(value)). Non-atomic inline and unusual boxes do not
        // establish a paint-containment box. A nonzero clip margin can let
        // descendants paint outside the element and is not provable here.
        const contain = style.contain?.split(/\s+/) ?? []
        const atomicDisplay = [
          'block',
          'flow-root',
          'inline-block',
          'flex',
          'inline-flex',
          'grid',
          'inline-grid',
        ]
        const clipMargin = style.getPropertyValue('overflow-clip-margin').trim()
        if (
          !contain.some(
            (value) => value === 'paint' || value === 'content' || value === 'strict'
          ) ||
          !atomicDisplay.includes(style.display) ||
          (clipMargin && clipMargin !== '0' && clipMargin !== '0px')
        )
          return null
        // Input text is atomic and clipped by the native control. A CSS
        // pseudo-element with its own shadow can paint beyond that box;
        // conservatively fall back without inspecting its content.
        for (const pseudo of ['::placeholder', '::selection'] as const) {
          const shadow = readStyle(marker, pseudo).textShadow
          if (shadow && shadow !== 'none') return null
        }
        const bounds = readRect(marker)
        const rect = { x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height }
        if (
          ![
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            rect.x + rect.width,
            rect.y + rect.height,
          ].every(Number.isFinite) ||
          rect.width <= 0 ||
          rect.height <= 0
        )
          return null
        return focusVisiblePaintBounds({ element: marker, rect, space: 'viewport' }, false)
      }
      if (protectedRoots.size) {
        // Scroll, focus, animation, zoom and nested scroll can change whether
        // a protected element overlaps the glass. Never reuse a certificate.
        liveGeometry = true
        incompleteCapture = true
        for (const marker of protectedRoots) {
          let bounds: SceneRect | null = null
          try {
            if (
              allowSensitiveIgnore &&
              marker !== root &&
              ![...glasses.keys()].some((pane) => marker === pane || marker.contains(pane)) &&
              sourceRegions?.length &&
              sourceRegions.every(validSamplingRegion)
            )
              bounds = protectedBounds(marker)
          } catch {
            // A detached, unreadable or otherwise uncertain subtree fails closed.
          }
          if (!bounds || samplingRelationToRegions(bounds, sourceRegions) !== 'outside')
            issues.add('Protected native content cannot be safely excluded from glass sampling')
        }
      }
      // The GPU culling regions are viewport-relative; scrolling must rebuild
      // them even when no sticky or backdrop elements are present.
      if (relevance.hasBackdrop || sourceRegions) liveGeometry = true

      interface BlurImagePlan {
        image: HTMLImageElement
        imageStyle: CSSStyleDeclaration
        radius: number
      }
      const blurImagePlan = (
        element: HTMLElement,
        style: CSSStyleDeclaration,
        bounds: DOMRect,
        geometry: Geometry
      ): BlurImagePlan | undefined => {
        const radius = blurRadius(style.filter)
        if (
          radius === null ||
          geometry.scaleX !== 1 ||
          geometry.scaleY !== 1 ||
          geometry.opacity !== 1 ||
          !translationOnlyTransform(style) ||
          !['hidden', 'clip'].includes(style.overflowX) ||
          !['hidden', 'clip'].includes(style.overflowY) ||
          hasBoxPaint(style, readColor) ||
          (style.boxShadow && style.boxShadow !== 'none') ||
          (style.textShadow && style.textShadow !== 'none') ||
          (style.outlineStyle && style.outlineStyle !== 'none') ||
          hasBackdropFilter(style) ||
          (style.clipPath && style.clipPath !== 'none') ||
          hasMaskImage(style) ||
          (style.mixBlendMode && style.mixBlendMode !== 'normal') ||
          (document.fullscreenElement && element.contains(document.fullscreenElement)) ||
          [...glasses.keys()].some((pane) => element === pane || element.contains(pane)) ||
          !(['::before', '::after'] as const).every(
            (pseudo) => measurePseudoBox(element, pseudo).status === 'none'
          )
        )
          return undefined
        for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
          if (!translationOnlyTransform(readStyle(ancestor))) return undefined
          if (ancestor === root) break
          if (!ancestor.parentElement) return undefined
        }
        const children = Array.from(element.childNodes).filter(
          (node) => !(node instanceof Text) || Boolean(node.data.trim())
        )
        if (children.length !== 1 || !(children[0] instanceof HTMLImageElement)) return undefined
        const image = children[0]
        if (shouldSkipCapture(image)) return undefined
        const imageStyle = readStyle(image)
        const imageBounds = readRect(image)
        if (
          ![bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isFinite) ||
          bounds.width <= 0 ||
          bounds.height <= 0 ||
          Math.abs(bounds.left - imageBounds.left) > 0.5 ||
          Math.abs(bounds.top - imageBounds.top) > 0.5 ||
          Math.abs(bounds.width - imageBounds.width) > 0.5 ||
          Math.abs(bounds.height - imageBounds.height) > 0.5 ||
          image.childNodes.length > 0 ||
          (imageStyle.opacity && Number.parseFloat(imageStyle.opacity) !== 1) ||
          (imageStyle.filter && imageStyle.filter !== 'none') ||
          !translationOnlyTransform(imageStyle) ||
          hasBoxPaint(imageStyle, readColor) ||
          (imageStyle.boxShadow && imageStyle.boxShadow !== 'none') ||
          (imageStyle.textShadow && imageStyle.textShadow !== 'none') ||
          (imageStyle.outlineStyle && imageStyle.outlineStyle !== 'none') ||
          hasBackdropFilter(imageStyle) ||
          (imageStyle.clipPath && imageStyle.clipPath !== 'none') ||
          hasMaskImage(imageStyle) ||
          (imageStyle.mixBlendMode && imageStyle.mixBlendMode !== 'normal') ||
          !(['::before', '::after'] as const).every(
            (pseudo) => measurePseudoBox(image, pseudo).status === 'none'
          )
        )
          return undefined
        return { image, imageStyle, radius }
      }

      type BlurredImagePreparation =
        | { status: 'ready'; bitmap: HTMLCanvasElement; rect: SceneRect }
        | { status: 'pending' | 'error'; reason: string }
      const prepareBlurredImage = (
        element: HTMLElement,
        style: CSSStyleDeclaration,
        bounds: DOMRect,
        plan: BlurImagePlan
      ): BlurredImagePreparation => {
        const { image, imageStyle, radius } = plan
        const source = image.currentSrc || image.src
        if (!source) return { status: 'error', reason: 'Blurred image has no source' }
        const logicalWidth = bounds.width
        const logicalHeight = bounds.height
        const ratio = rasterRatio(logicalWidth, logicalHeight, frame.pixelRatio)
        const radii = new Set([
          'borderTopLeftRadius',
          'borderTopRightRadius',
          'borderBottomRightRadius',
          'borderBottomLeftRadius',
        ])
        // The parent's overflow radius clips the source alpha before CSS blur.
        const clippedStyle = new Proxy(imageStyle, {
          get(target, property) {
            return typeof property === 'string' && radii.has(property)
              ? Reflect.get(style, property)
              : Reflect.get(target, property)
          },
        })
        const sourceKey = (variant: 'dom' | 'anonymous') =>
          [
            'blur-source',
            source,
            variant,
            logicalWidth.toFixed(3),
            logicalHeight.toFixed(3),
            ratio,
            imageStyle.objectFit,
            imageStyle.objectPosition,
            style.borderTopLeftRadius,
            style.borderTopRightRadius,
            style.borderBottomRightRadius,
            style.borderBottomLeftRadius,
          ].join('|')
        const unavailable = (status: 'loading' | 'error'): BlurredImagePreparation => ({
          status: status === 'loading' ? 'pending' : 'error',
          reason:
            status === 'loading'
              ? 'Image is loading'
              : 'Blurred image source could not be read; check its URL and CORS permission',
        })
        const reuseDomImage =
          rejectedDomImages.get(image) !== source && canReuseLoadedImage(image, source)
        let asset = reuseDomImage ? { image, status: 'ready' as const } : assets.get(source)
        if (asset.status !== 'ready') return unavailable(asset.status)
        let variant: 'dom' | 'anonymous' = reuseDomImage ? 'dom' : 'anonymous'
        let cached = blurInputCache.get(image)
        let sourceBitmap: HTMLCanvasElement
        if (cached?.key === sourceKey(variant)) {
          if (cached.issues.length)
            return { status: 'error', reason: cached.issues[0] ?? filterError }
          sourceBitmap = cached.bitmap
        } else {
          let paintIssues = new Set<string>()
          sourceBitmap = paintImage(
            asset.image,
            logicalWidth,
            logicalHeight,
            ratio,
            clippedStyle,
            paintIssues
          )
          if (reuseDomImage && paintIssues.has('Cross-origin image requires CORS permission')) {
            rejectedDomImages.set(image, source)
            asset = assets.get(source)
            if (asset.status !== 'ready') return unavailable(asset.status)
            variant = 'anonymous'
            cached = blurInputCache.get(image)
            if (cached?.key === sourceKey(variant)) {
              if (cached.issues.length)
                return { status: 'error', reason: cached.issues[0] ?? filterError }
              sourceBitmap = cached.bitmap
            } else {
              paintIssues = new Set<string>()
              sourceBitmap = paintImage(
                asset.image,
                logicalWidth,
                logicalHeight,
                ratio,
                clippedStyle,
                paintIssues
              )
            }
          }
          const result = {
            key: sourceKey(variant),
            bitmap: sourceBitmap,
            issues: Array.from(paintIssues),
          }
          blurInputCache.set(image, result)
          if (result.issues.length)
            return { status: 'error', reason: result.issues[0] ?? filterError }
        }

        const blurredKey = `${bitmapId(sourceBitmap)}|${logicalWidth}|${logicalHeight}|${radius}`
        let blurred = blurredSourceCache.get(element)
        if (blurred?.key !== blurredKey) {
          const value = createBlurredImageSource(sourceBitmap, logicalWidth, logicalHeight, radius)
          if (!value) return { status: 'error', reason: filterError }
          blurred = { key: blurredKey, value }
          blurredSourceCache.set(element, blurred)
        }
        const blurredAsset = assets.get(blurred.value.source)
        if (blurredAsset.status !== 'ready')
          return {
            status: blurredAsset.status === 'loading' ? 'pending' : 'error',
            reason:
              blurredAsset.status === 'loading'
                ? 'SVG is loading'
                : 'Blurred image could not be rendered',
          }
        const outputRatio = rasterRatio(blurred.value.width, blurred.value.height, frame.pixelRatio)
        const outputKey = `${blurred.value.source}|${outputRatio}`
        const previousOutput = imageCache.get(element)
        let bitmap = previousOutput?.key === outputKey ? previousOutput.bitmap : undefined
        if (!bitmap) {
          const outputStyle = {
            paddingLeft: '0px',
            paddingTop: '0px',
            paddingRight: '0px',
            paddingBottom: '0px',
            borderLeftWidth: '0px',
            borderTopWidth: '0px',
            borderRightWidth: '0px',
            borderBottomWidth: '0px',
            borderTopLeftRadius: '0px',
            borderTopRightRadius: '0px',
            borderBottomRightRadius: '0px',
            borderBottomLeftRadius: '0px',
            objectFit: 'fill',
            objectPosition: '50% 50%',
          } as CSSStyleDeclaration
          const outputIssues = new Set<string>()
          bitmap = paintImage(
            blurredAsset.image,
            blurred.value.width,
            blurred.value.height,
            outputRatio,
            outputStyle,
            outputIssues
          )
          const result = { key: outputKey, bitmap, issues: Array.from(outputIssues) }
          imageCache.set(element, result)
          if (result.issues.length)
            return { status: 'error', reason: result.issues[0] ?? filterError }
        }
        return {
          status: 'ready',
          bitmap,
          rect: {
            x: bounds.left - blurred.value.insetX,
            y: bounds.top - blurred.value.insetY,
            width: blurred.value.width,
            height: blurred.value.height,
          },
        }
      }

      const preparedTextEffects = new WeakMap<
        Text,
        {
          bitmap: HTMLCanvasElement
          rect: SceneRect
          kind: SupportedTextEffect['kind']
        }
      >()
      const failedTextEffects = new WeakSet<Text>()
      const textKey = (
        node: Text,
        parent: HTMLElement,
        bounds: DOMRect,
        style: CSSStyleDeclaration,
        ratio: number,
        extra = ''
      ) =>
        [
          node.data,
          bounds.width.toFixed(3),
          bounds.height.toFixed(3),
          ratio,
          style.font,
          style.fontFamily,
          style.fontSize,
          style.fontWeight,
          style.fontStyle,
          style.letterSpacing,
          style.lineHeight,
          style.textTransform,
          style.textDecorationLine,
          style.color,
          parent.clientWidth,
          extra,
        ].join('|')

      const text = (node: Text, parent: HTMLElement, geometry: Geometry) => {
        if (!node.data.trim()) return
        const range = document.createRange()
        range.selectNodeContents(node)
        const bounds = range.getBoundingClientRect()
        if (!bounds.width || !bounds.height) return
        const style = readStyle(parent)
        if (style.visibility !== 'visible') return
        const prepared = preparedTextEffects.get(node)
        if (prepared) {
          items.push({
            kind: 'sprite',
            ...base(
              {
                ...prepared.rect,
                x: prepared.rect.x + (geometry.space === 'document' ? frame.scrollX : 0),
                y: prepared.rect.y + (geometry.space === 'document' ? frame.scrollY : 0),
              },
              geometry
            ),
            bitmap: prepared.bitmap,
          })
          return
        }
        if (failedTextEffects.has(node)) return
        const { width, height } = logicalSize(bounds, geometry)
        const ratio = rasterRatio(width, height, frame.pixelRatio)
        if (isolatedBlurRoot) {
          const fontSize = Number.parseFloat(style.fontSize)
          const wordSpacing = style.wordSpacing?.trim()
          const decorated = Boolean(style.textDecorationLine && style.textDecorationLine !== 'none')
          const underline = decorated ? inspectSimpleUnderline(node, parent, root, readStyle) : null
          if (
            !Number.isFinite(fontSize) ||
            fontSize <= 0 ||
            fontSize > 256 ||
            (decorated && !underline) ||
            (wordSpacing && !['normal', '0px'].includes(wordSpacing))
          ) {
            issues.add('Blurred group text bounds cannot be verified')
            return
          }
          const inset = Math.ceil(
            fontSize + 2 + (underline ? Math.abs(underline.offset) + underline.thickness : 0)
          )
          const insets = { left: inset, top: inset, right: inset, bottom: inset }
          const key = textKey(
            node,
            parent,
            bounds,
            style,
            ratio,
            `group|${geometry.scaleX}|${geometry.scaleY}|${inset}|${JSON.stringify(underline)}`
          )
          try {
            const bitmap = paintCached(
              textCache,
              node,
              key,
              () =>
                paintText(node, bounds, style, ratio, geometry.scaleX, geometry.scaleY, {
                  insets,
                  verifyBounds: true,
                  ...(underline ? { underline } : {}),
                }),
              issues
            )
            const rect = toRect(bounds, geometry.space, frame)
            items.push({
              kind: 'sprite',
              ...base(
                {
                  x: rect.x - inset * geometry.scaleX,
                  y: rect.y - inset * geometry.scaleY,
                  width: rect.width + inset * geometry.scaleX * 2,
                  height: rect.height + inset * geometry.scaleY * 2,
                },
                geometry
              ),
              bitmap,
            })
          } catch {
            issues.add('Blurred group text bounds cannot be verified')
          }
          return
        }
        const rect = toRect(bounds, geometry.space, frame)
        const paint = () =>
          paintCached(
            textCache,
            node,
            textKey(node, parent, bounds, style, ratio, `${geometry.scaleX}|${geometry.scaleY}`),
            () => paintText(node, bounds, style, ratio, geometry.scaleX, geometry.scaleY),
            issues
          )
        if (
          geometry.opacity < 1 &&
          !geometry.masked &&
          !fixedContainer &&
          sceneSamplingRelation(rect, geometry.space, frame, sourceRegions) === 'outside'
        ) {
          // The enclosing opacity group decides visibility from every paint's
          // bounds, including shadows. Only a retained group needs the glyphs.
          // Both group compositors consume the bitmap synchronously.
          let bitmap: HTMLCanvasElement | undefined
          items.push({
            kind: 'sprite',
            ...base(rect, geometry),
            get bitmap() {
              return (bitmap ??= paint())
            },
          })
        } else items.push({ kind: 'sprite', ...base(rect, geometry), bitmap: paint() })
      }

      const walk = (element: Element, inherited: Geometry) => {
        if (shouldSkipCapture(element)) return
        if (stacking.defer(element, () => walk(element, inherited))) return
        if (
          omitted.has(element.tagName) ||
          element.hasAttribute('data-liquid-glass-scene-canvas') ||
          element.classList.contains('liquid-glass-scene__canvas')
        )
          return
        if (element !== root && element.hasAttribute('data-liquid-glass-scene')) {
          issues.add('Nested LiquidGlassScene wrappers require native HTML rendering')
          return
        }
        if (!(element instanceof HTMLElement) && !(element instanceof SVGSVGElement)) return
        if (element instanceof SVGSVGElement && element.querySelector(excludedSvgDescendants)) {
          issues.add('Protected SVG descendants require native HTML rendering')
          return
        }
        const style = readStyle(element)
        if (style.display === 'none' || element.hasAttribute('hidden')) return
        // A zero-area clip suppresses the element and all of its descendants.
        // This common screen-reader-only pattern still remains in the native DOM.
        if (/^inset\(50%\)$/.test(style.clipPath) || isEmptyLegacyClip(style)) return
        if (
          sourceRegions?.length &&
          (element instanceof HTMLSelectElement ||
            (element instanceof HTMLInputElement && element.type === 'checkbox'))
        ) {
          const proof = proveNativeControlPaintBounds({ element, root, readStyle, readRect })
          if (proof && samplingRelationToRegions(proof.rect, sourceRegions) === 'outside') {
            incompleteCapture = true
            liveGeometry = true
            return
          }
        }
        const bounds = readRect(element)
        const quarterTurn =
          element instanceof HTMLImageElement && style.transform && style.transform !== 'none'
            ? inspectQuarterTurnImage({ element, style, root, bounds, readStyle })
            : null
        if (
          warmSourceRegions &&
          style.position === 'relative' &&
          ['hidden', 'clip'].includes(style.overflowX) &&
          ['hidden', 'clip'].includes(style.overflowY) &&
          sceneSamplingRelation(
            toRect(bounds, 'viewport', frame),
            'viewport',
            frame,
            warmSourceRegions
          ) === 'outside'
        ) {
          const bounded = readBoundedPaintRect(element)
          // Keep nearby subtrees warm. A distant subtree can be omitted only
          // when its entire paint is clipped away from every source region.
          if (
            bounded &&
            sceneSamplingRelation(bounded, 'viewport', frame, warmSourceRegions) === 'outside'
          )
            return
        }
        const filter = readFilter(style.filter)
        const ownOpacity = Number.parseFloat(style.opacity) || 0
        const geometry: Geometry = {
          ...inherited,
          opacity: inherited.opacity * ownOpacity,
          brightness: inherited.brightness * (filter.kind === 'brightness' ? filter.factor : 1),
          filtered: inherited.filtered || filter.kind === 'brightness',
        }
        if (style.position === 'fixed' && !inherited.transformed) geometry.space = 'viewport'
        if (style.position === 'sticky') liveGeometry = true
        // A CSS filter creates a containing block for fixed descendants, even at brightness(1).
        if (filter.kind === 'brightness' || filter.kind === 'identity') geometry.transformed = true
        if (style.translate && style.translate !== 'none') geometry.transformed = true
        let deferredTransformIssue: string | undefined
        if (style.transform !== 'none') {
          geometry.transformed = true
          let mA = 1
          let mB = 0
          let mC = 0
          let mD = 1
          let mE = 0
          let mF = 0
          let mIs2d = true
          const transformText = style.transform
          if (transformText.startsWith('matrix(')) {
            const parts = transformText.slice(7, -1).split(',')
            mA = Number(parts[0])
            mB = Number(parts[1])
            mC = Number(parts[2])
            mD = Number(parts[3])
            mE = Number(parts[4])
            mF = Number(parts[5])
          } else {
            const matrix = new DOMMatrixReadOnly(transformText)
            mA = matrix.a
            mB = matrix.b
            mC = matrix.c
            mD = matrix.d
            mE = matrix.e
            mF = matrix.f
            mIs2d = matrix.is2D
          }
          if (!mIs2d || Math.abs(mB) > 0.00001 || Math.abs(mC) > 0.00001 || mA <= 0 || mD <= 0) {
            if (!quarterTurn) {
              const finite2d =
                mIs2d && [mA, mB, mC, mD, mE, mF].every(Number.isFinite)
              if (finite2d) deferredTransformIssue = transformError
              else issues.add(transformError)
            }
          } else {
            geometry.scaleX *= mA
            geometry.scaleY *= mD
          }
        }
        if (geometry.opacity <= 0) {
          primeHiddenGroup(element, bounds)
          return
        }
        if (
          element instanceof HTMLElement &&
          !glasses.has(element) &&
          blurRadius(style.filter) !== null &&
          (!style.zIndex || style.zIndex === 'auto')
        ) {
          const localIssues = new Set<string>()
          inspectUnsupported(element, style, localIssues, filter)
          const inspected = Array.from(localIssues).every((issue) => issue === filterError)
            ? inspectBlurredText({
                element,
                root,
                rasterScale: frame.pixelRatio,
                readStyle,
                shouldSkip: shouldSkipCapture,
              })
            : null
          if (inspected) {
            const key = `gpu-blurred-text|${inspected.cacheKey}`
            const cached = textCache.get(inspected.node)
            const painted = paintBlurredText(
              inspected,
              cached?.key === key
                ? { node: inspected.node, cacheKey: inspected.cacheKey, bitmap: cached.bitmap }
                : undefined
            )
            if (painted) {
              const planned = planSpriteBlur({
                width: painted.sourceRect.width,
                height: painted.sourceRect.height,
                textureWidth: painted.bitmap.width,
                textureHeight: painted.bitmap.height,
                sigma: painted.sigma,
                rasterScale: painted.rasterScale,
                maxTextureSize: 2048,
              })
              if (planned.status === 'ready' && planned.kind === 'blur') {
                const sourceRect = {
                  ...painted.sourceRect,
                  x: painted.sourceRect.x + (geometry.space === 'document' ? frame.scrollX : 0),
                  y: painted.sourceRect.y + (geometry.space === 'document' ? frame.scrollY : 0),
                }
                textCache.set(inspected.node, { key, bitmap: painted.bitmap, issues: [] })
                items.push({
                  kind: 'sprite',
                  ...base(
                    {
                      x: sourceRect.x - planned.insetX,
                      y: sourceRect.y - planned.insetY,
                      width: planned.width,
                      height: planned.height,
                    },
                    geometry
                  ),
                  bitmap: painted.bitmap,
                  blur: {
                    kind: 'gaussian',
                    sigma: painted.sigma,
                    sourceRect,
                    rasterScale: painted.rasterScale,
                  },
                })
                incompleteCapture = true
                liveGeometry = true
                return
              }
            }
          }
        }
        const imageBlurPlan =
          element instanceof HTMLElement
            ? blurImagePlan(element, style, bounds, geometry)
            : undefined
        if (
          (!isolatedBlurRoot || element !== root) &&
          !imageBlurPlan &&
          element instanceof HTMLElement &&
          element.hasChildNodes() &&
          !glasses.has(element) &&
          inherited.opacity === 1 &&
          Number.isFinite(inherited.scaleX) &&
          Number.isFinite(inherited.scaleY) &&
          inherited.scaleX > 0 &&
          Math.abs(inherited.scaleX - inherited.scaleY) < 0.00001 &&
          inherited.brightness === 1 &&
          !inherited.filtered &&
          // The isolated root resolves its own fixed position. It cannot
          // reconstruct a containing block or a clip outside that capture.
          (style.position !== 'fixed' || (!inherited.transformed && !inherited.clips?.length)) &&
          geometry.scaleX > 0 &&
          Math.abs(geometry.scaleX - geometry.scaleY) < 0.00001 &&
          !deferredTransformIssue
        ) {
          const radius = blurRadius(style.filter)
          if (radius !== null && radius > 0) {
            const ownerIssues = new Set<string>()
            inspectUnsupported(element, style, ownerIssues, filter)
            const descendants = [element, ...Array.from(element.querySelectorAll('*'))]
            const clips = new Set<Element>()
            const hiddenControls: Element[] = []
            const safe =
              descendants.length <= 256 &&
              ![...glasses.keys()].some((pane) => element.contains(pane)) &&
              !(document.activeElement && element.contains(document.activeElement)) &&
              Array.from(ownerIssues).every((issue) => issue === filterError) &&
              descendants.every((descendant) => {
                if (hiddenControls.some((control) => control.contains(descendant))) return true
                if (
                  shouldSkipCapture(descendant) ||
                  descendant.shadowRoot ||
                  descendant.localName.includes('-') ||
                  descendant.matches(
                    'canvas,video,audio,iframe,object,embed,[contenteditable],[role="textbox"],[role="combobox"],[role="searchbox"],[data-liquid-glass-ignore],[data-liquid-glass-foreground],[data-liquid-glass-scene],[data-liquid-glass-scene-canvas]'
                  )
                )
                  return false
                if (descendant.matches('input,textarea,select,option,button')) {
                  const hidden = proveHiddenNativeControl({
                    element: descendant,
                    root: element,
                    readStyle,
                  })
                  if (!hidden) return false
                  hiddenControls.push(hidden.root)
                  return true
                }
                const descendantStyle = readStyle(descendant)
                if (descendantStyle.display === 'none') return true
                if (
                  descendant !== element &&
                  (isEmptyLegacyClip(descendantStyle) ||
                    /^inset\(50%\)$/.test(descendantStyle.clipPath))
                )
                  return true
                if (
                  (descendant !== element &&
                    (descendantStyle.position === 'fixed' ||
                      (!['none', 'identity'].includes(readFilter(descendantStyle.filter).kind) &&
                        blurRadius(descendantStyle.filter) === null))) ||
                  (hasBackdropFilter(descendantStyle) &&
                    (descendant === element ||
                      !parseBackdropFilter(backdropFilterValue(descendantStyle)))) ||
                  hasMaskImage(descendantStyle) ||
                  (descendantStyle.clipPath && descendantStyle.clipPath !== 'none') ||
                  (descendantStyle.mixBlendMode && descendantStyle.mixBlendMode !== 'normal') ||
                  (descendantStyle.contentVisibility &&
                    descendantStyle.contentVisibility !== 'visible')
                )
                  return false
                if (
                  ['hidden', 'clip', 'auto', 'scroll'].includes(descendantStyle.overflowX) ||
                  ['hidden', 'clip', 'auto', 'scroll'].includes(descendantStyle.overflowY)
                )
                  clips.add(descendant)
                return true
              })
            if (safe) {
              let capture = blurredGroupCompilers.get(element)
              if (!capture) {
                const initial = {
                  space: inherited.space,
                  scaleX: inherited.scaleX,
                  scaleY: inherited.scaleY,
                }
                capture = {
                  compiler: createSceneCompiler(invalidate, null, false, true, initial),
                  geometry: initial,
                }
                blurredGroupCompilers.set(element, capture)
              }
              capture.geometry.space = inherited.space
              capture.geometry.scaleX = inherited.scaleX
              capture.geometry.scaleY = inherited.scaleY
              const compiler = capture.compiler
              usedBlurredGroupCompilers.add(element)
              try {
                const captured = compiler.compile(element, new Map(), frame, 'transparent')
                const safeTargets = captured.targets.every(
                  (target) => target.element instanceof HTMLAnchorElement
                )
                if (!captured.issues.length && !captured.media.length && safeTargets) {
                  const capturedItems = captured.scene.items
                  const hasNestedFilter = capturedItems.some(
                    (item) =>
                      item.kind === 'filtered-group' ||
                      item.kind === 'backdrop' ||
                      (item.kind === 'sprite' && Boolean(item.blur))
                  )
                  if (hasNestedFilter) {
                    const nested = planFilteredGroup({
                      owner: element,
                      validatedInnerClipOwners: clips,
                      items: capturedItems,
                      sigma: radius * geometry.scaleX,
                      rasterScale: frame.pixelRatio,
                      opacity: geometry.opacity,
                      space: geometry.space,
                      ...(inherited.clips ? { clips: inherited.clips } : {}),
                      maxTextureSize: 2048,
                    })
                    if (nested.status === 'ready') {
                      items.push(nested.item)
                      targets.push(...captured.targets)
                      incompleteCapture = true
                      liveGeometry = true
                      return
                    }
                  } else {
                    const group = composeBlurredGroup({
                      owner: element,
                      items:
                        geometry.opacity === 1
                          ? capturedItems
                          : capturedItems.map((item) => ({
                              ...item,
                              opacity: geometry.opacity * item.opacity,
                            })),
                      inheritedOpacity: inherited.opacity,
                      groupOpacity: ownOpacity,
                      sigma: radius * geometry.scaleX,
                      rasterScale: frame.pixelRatio,
                      maxTextureSize: 2048,
                      validatedInnerClipOwners: clips,
                      immutableRevision: compiler,
                    })
                    if (group.status === 'ready') {
                      items.push({
                        ...group.item,
                        ...(inherited.clips?.length ? { clips: inherited.clips } : {}),
                      })
                      targets.push(...captured.targets)
                      incompleteCapture = true
                      liveGeometry = true
                      return
                    }
                  }
                }
              } catch {
                // Native fallback remains authoritative if an isolated capture fails.
              }
              clearBlurredGroupCache(element, compiler)
            }
          }
        }
        const affinePlan =
          element instanceof HTMLElement &&
          !glasses.has(element) &&
          (deferredTransformIssue ||
            hasMaskImage(style) ||
            (style.rotate && style.rotate !== 'none') ||
            (style.scale && style.scale !== 'none'))
            ? inspectAffineImageWrapper({ element, root, readStyle, readRect })
            : null
        const affineIcon =
          !affinePlan &&
          element instanceof HTMLElement &&
          !glasses.has(element) &&
          (deferredTransformIssue ||
            (style.rotate && style.rotate !== 'none') ||
            (style.scale && style.scale !== 'none'))
            ? inspectAffineIcon({ element, root, readStyle, readRect })
            : null
        if (
          affineIcon &&
          sceneSamplingRelation(
            toRect(bounds, geometry.space, frame),
            geometry.space,
            frame,
            sourceRegions
          ) === 'outside'
        ) {
          samplingWatches.push({ element, relation: 'outside' })
          liveGeometry = true
          return
        }
        const affineIconBitmap = affineIcon
          ? paintAffineIcon({
              plan: affineIcon,
              ratio: rasterRatio(bounds.width, bounds.height, frame.pixelRatio),
            })
          : null
        let preparedTextEffect: SupportedTextEffect | undefined
        if (element instanceof HTMLElement) {
          const inspected = inspectTextEffect(element, style)
          if (inspected.kind !== 'none' && inspected.kind !== 'unsupported') {
            const node = Array.from(element.childNodes).find(
              (child): child is Text => child instanceof Text && Boolean(child.data.trim())
            )
            if (node) {
              try {
                const range = document.createRange()
                range.selectNodeContents(node)
                const textBounds = range.getBoundingClientRect()
                const effectRatio = textEffectRasterRatio(
                  textBounds,
                  geometry.scaleX,
                  geometry.scaleY,
                  frame.pixelRatio,
                  inspected
                )
                const effectGeometry = effectRatio
                  ? textEffectGeometry(
                      textBounds,
                      element,
                      effectRatio,
                      geometry.scaleX,
                      geometry.scaleY,
                      inspected
                    )
                  : null
                if (effectRatio && effectGeometry) {
                  const key = textKey(
                    node,
                    element,
                    textBounds,
                    style,
                    effectRatio,
                    `${geometry.scaleX}|${geometry.scaleY}|${effectGeometry.cacheKey}`
                  )
                  const cached = textCache.get(node)
                  let bitmap = cached?.key === key ? cached.bitmap : undefined
                  if (!bitmap) {
                    const painted = paintTextEffect(
                      node,
                      textBounds,
                      element,
                      style,
                      effectRatio,
                      geometry.scaleX,
                      geometry.scaleY,
                      inspected
                    )
                    if (painted) {
                      bitmap = painted.bitmap
                      textCache.set(node, { key, bitmap, issues: [] })
                    }
                  }
                  if (bitmap) {
                    preparedTextEffect = inspected
                    preparedTextEffects.set(node, {
                      bitmap,
                      rect: effectGeometry.rect,
                      kind: inspected.kind,
                    })
                  } else failedTextEffects.add(node)
                }
              } catch {
                // Retain the native fallback issue when text geometry cannot be measured.
                failedTextEffects.add(node)
              }
              if (!preparedTextEffects.has(node)) failedTextEffects.add(node)
            }
          }
        }
        const preparedImageFilter =
          element instanceof HTMLImageElement
            ? isolatedImageFilter(element, style, readColor)
            : undefined
        const blurHalo = imageBlurPlan ? imageBlurPlan.radius * 3 + 2 : 0
        const blurRelevant =
          !sourceRegions ||
          !imageBlurPlan ||
          samplingRelationToRegions(
            {
              x: bounds.left - blurHalo,
              y: bounds.top - blurHalo,
              width: bounds.width + blurHalo * 2,
              height: bounds.height + blurHalo * 2,
            },
            sourceRegions
          ) !== 'outside'
        const preparedImageBlur =
          imageBlurPlan && blurRelevant
            ? prepareBlurredImage(element as HTMLElement, style, bounds, imageBlurPlan)
            : undefined
        const groupStart = items.length
        const targetStart = targets.length
        const shadowStart = shadowPaintCount
        let subtreeMask: { bitmap: HTMLCanvasElement; rect: SceneRect; space: Space } | undefined
        try {
          const glass = element instanceof HTMLElement ? glasses.get(element) : undefined
          if (glass && deferredTransformIssue) issues.add(deferredTransformIssue)
          const rect = toRect(bounds, geometry.space, frame)
          const size = logicalSize(bounds, geometry)
          const ratio = rasterRatio(size.width, size.height, frame.pixelRatio)
          const imageOutline =
            element instanceof HTMLImageElement &&
            style.visibility === 'visible' &&
            size.width > 0 &&
            size.height > 0
              ? inspectImageOutline({
                  element,
                  root,
                  style,
                  width: size.width,
                  height: size.height,
                  ratio,
                })
              : { status: 'none' as const }
          if (imageOutline.status === 'unsupported') issues.add(imageOutline.reason)
          const outlineRect =
            imageOutline.status === 'ready'
              ? {
                  x: rect.x - imageOutline.plan.outsets.left * geometry.scaleX,
                  y: rect.y - imageOutline.plan.outsets.top * geometry.scaleY,
                  width:
                    rect.width +
                    (imageOutline.plan.outsets.left + imageOutline.plan.outsets.right) *
                      geometry.scaleX,
                  height:
                    rect.height +
                    (imageOutline.plan.outsets.top + imageOutline.plan.outsets.bottom) *
                      geometry.scaleY,
                }
              : undefined
          let backdrop:
            | {
                bitmap: HTMLCanvasElement
                sigma: number
                radius: number
                filterSaturation: number
                filterBrightness: number
              }
            | undefined
          if (!glass) {
            const elementIssues = new Set<string>()
            inspectUnsupported(element, style, elementIssues, filter)
            if (deferredTransformIssue) elementIssues.add(deferredTransformIssue)
            if (affinePlan) {
              elementIssues.delete(transformError)
              elementIssues.delete(individualTransformError)
              if (affinePlan.maskStyle) elementIssues.delete(maskError)
            }
            if (affineIconBitmap) {
              elementIssues.delete(transformError)
              elementIssues.delete(individualTransformError)
            }
            if (preparedImageFilter) elementIssues.delete(filterError)
            if (preparedImageBlur?.status === 'ready') elementIssues.delete(filterError)
            else if (preparedImageBlur?.status === 'pending') {
              elementIssues.delete(filterError)
              elementIssues.add(preparedImageBlur.reason)
            } else if (preparedImageBlur) elementIssues.add(preparedImageBlur.reason)
            if (preparedTextEffect?.kind === 'shadow') elementIssues.delete(textShadowError)
            if (preparedTextEffect?.kind === 'gradient')
              elementIssues.delete(clippedBackgroundError)
            if (preparedTextEffect?.kind === 'stroke') elementIssues.delete(textStrokeError)
            const boundedIssue = (issue: string) =>
              issue === filterError ||
              issue === textShadowError ||
              issue === clippedBackgroundError ||
              issue === activeEditingError ||
              issue === transformError ||
              issue === individualTransformError
            const clippedTransformIssue = (issue: string) =>
              boundedIssue(issue) || issue === maskError
            const deferrableActiveEditing =
              elementIssues.has(activeEditingError) && isDeferrableActiveEditor(element)
            const hasUnsupportedTransform =
              elementIssues.has(transformError) || elementIssues.has(individualTransformError)
            const maskImageCandidate =
              elementIssues.has(maskError) &&
              Array.from(elementIssues).every(
                (issue) =>
                  issue === maskError ||
                  issue === transformError ||
                  issue === individualTransformError
              )
            const transformProof =
              hasUnsupportedTransform &&
              sourceRegions?.length &&
              elementIssues.size > 0 &&
              (!elementIssues.has(activeEditingError) || deferrableActiveEditing) &&
              Array.from(elementIssues).every(clippedTransformIssue)
                ? proveTransformPaintBounds({
                    element,
                    root,
                    readStyle,
                    readRect,
                    shouldSkip: shouldSkipCapture,
                    containsGlass: (candidate) =>
                      [...glasses.keys()].some(
                        (pane) => candidate === pane || candidate.contains(pane)
                      ),
                    budget: transformProofBudget,
                  })
                : undefined
            const maskedImageProof =
              transformProof?.status !== 'proven' && sourceRegions?.length && maskImageCandidate
                ? proveMaskedImageBounds({
                    element,
                    root,
                    readStyle,
                    readRect,
                    shouldSkip: shouldSkipCapture,
                    containsGlass: (candidate) =>
                      [...glasses.keys()].some(
                        (pane) => candidate === pane || candidate.contains(pane)
                      ),
                    budget: transformProofBudget,
                  })
                : undefined
            const proof = transformProof?.status === 'proven' ? transformProof : maskedImageProof
            const needsBoundedProof =
              hasUnsupportedTransform || maskedImageProof?.status === 'proven'
            if (
              sourceRegions?.length &&
              elementIssues.size > 0 &&
              (!elementIssues.has(activeEditingError) || deferrableActiveEditing) &&
              Array.from(elementIssues).every(
                needsBoundedProof ? clippedTransformIssue : boundedIssue
              )
            ) {
              let paintBounds = deferrableActiveEditing
                ? element instanceof HTMLElement && elementIssues.size === 1
                  ? focusVisiblePaintBounds({ element, rect, space: geometry.space })
                  : null
                : needsBoundedProof
                  ? proof?.status === 'proven'
                    ? proof.rect
                    : null
                  : proveUnsupportedSubtreeBounds({
                      element,
                      root,
                      readStyle,
                      readRect,
                      shouldSkip: shouldSkipCapture,
                      containsGlass: (candidate) =>
                        [...glasses.keys()].some(
                          (pane) => candidate === pane || candidate.contains(pane)
                        ),
                      canInclude: (candidate, candidateStyle) => {
                        if (hasBackdropFilter(candidateStyle)) return false
                        const candidateIssues = new Set<string>()
                        inspectUnsupported(
                          candidate,
                          candidateStyle,
                          candidateIssues,
                          readFilter(candidateStyle.filter)
                        )
                        if (
                          candidateIssues.has(activeEditingError) &&
                          !isDeferrableActiveEditor(candidate)
                        )
                          return false
                        return Array.from(candidateIssues).every(boundedIssue)
                      },
                    })
              let sourceRelation = paintBounds
                ? deferrableActiveEditing
                  ? sceneSamplingRelation(paintBounds, geometry.space, frame, sourceRegions)
                  : samplingRelationToRegions(paintBounds, sourceRegions)
                : 'invalid'
              let clippedFilterProof: ReturnType<typeof proveTransformPaintBounds> | undefined
              if (
                sourceRelation !== 'outside' &&
                !needsBoundedProof &&
                !deferrableActiveEditing &&
                elementIssues.has(filterError)
              ) {
                clippedFilterProof = proveTransformPaintBounds({
                  element,
                  root,
                  readStyle,
                  readRect,
                  shouldSkip: shouldSkipCapture,
                  containsGlass: (candidate) =>
                    [...glasses.keys()].some(
                      (pane) => candidate === pane || candidate.contains(pane)
                    ),
                  budget: transformProofBudget,
                })
                if (
                  clippedFilterProof.status === 'proven' &&
                  clippedFilterProof.strategy === 'clipped-subtree' &&
                  samplingRelationToRegions(clippedFilterProof.rect, sourceRegions) === 'outside'
                ) {
                  paintBounds = clippedFilterProof.rect
                  sourceRelation = 'outside'
                }
              }
              if (paintBounds && sourceRelation === 'outside') {
                // The effect cannot influence glass yet. Keep nearby descendants
                // traversable for asset warmup, but omit distant paint entirely.
                for (const issue of Array.from(elementIssues))
                  if ((needsBoundedProof ? clippedTransformIssue : boundedIssue)(issue))
                    elementIssues.delete(issue)
                if (deferrableActiveEditing) deferredActiveEditors.add(element)
                const usedProof =
                  clippedFilterProof?.status === 'proven' && paintBounds === clippedFilterProof.rect
                    ? clippedFilterProof
                    : proof
                if (usedProof?.status === 'proven') {
                  samplingWatches.push({ element: usedProof.watch, relation: 'outside' })
                } else incompleteCapture = true
                liveGeometry = true
                if (proof?.status === 'proven' && proof.strategy === 'masked-image') return
                const warmRelation = warmSourceRegions
                  ? deferrableActiveEditing
                    ? sceneSamplingRelation(paintBounds, geometry.space, frame, warmSourceRegions)
                    : samplingRelationToRegions(paintBounds, warmSourceRegions)
                  : 'invalid'
                if (warmSourceRegions && warmRelation === 'outside') return
              }
            }
            const relation = sceneSamplingRelation(
              toRect(bounds, geometry.space, frame),
              geometry.space,
              frame,
              sourceRegions
            )
            const outside = sourceRegions && relation === 'outside'
            const maskOrClip = elementIssues.has(maskError)
            const boundedBackdrop =
              elementIssues.has(filterError) &&
              (filter.kind === 'none' || filter.kind === 'identity') &&
              hasBackdropFilter(style)
            const backdropFilter =
              !outside && boundedBackdrop ? parseBackdropFilter(backdropFilterValue(style)) : null
            const corner = backdropFilter ? backdropRadius(style, size.width, size.height) : null
            const plainBackdrop =
              !!backdropFilter &&
              !maskOrClip &&
              (!style.getPropertyValue('-webkit-mask-image') ||
                style.getPropertyValue('-webkit-mask-image') === 'none') &&
              (!style.getPropertyValue('mask-border-source') ||
                style.getPropertyValue('mask-border-source') === 'none') &&
              (!style.getPropertyValue('-webkit-mask-box-image-source') ||
                style.getPropertyValue('-webkit-mask-box-image-source') === 'none')
            if (
              backdropFilter &&
              element instanceof HTMLElement &&
              inherited.opacity === 1 &&
              (geometry.scaleX === 1 || isolatedBlurRoot) &&
              geometry.scaleX > 0 &&
              Math.abs(geometry.scaleX - geometry.scaleY) < 0.00001 &&
              (!style.clipPath || style.clipPath === 'none') &&
              !hasBackdropRootBetween(element, root, readStyle, isolatedBlurRoot) &&
              corner !== null &&
              (plainBackdrop ||
                (maskOrClip &&
                  corner === 0 &&
                  boundedLeafEffects(element, style) &&
                  !hasBoxPaint(style, readColor)))
            ) {
              const properties = [
                'mask-image',
                '-webkit-mask-image',
                'mask-mode',
                'mask-position',
                '-webkit-mask-position',
                'mask-size',
                '-webkit-mask-size',
                'mask-repeat',
                '-webkit-mask-repeat',
                'mask-origin',
                '-webkit-mask-origin',
                'mask-clip',
                '-webkit-mask-clip',
                'mask-composite',
                '-webkit-mask-composite',
                'mask-border-source',
                '-webkit-mask-box-image-source',
              ]
              const key = [
                size.width,
                size.height,
                ratio,
                ...properties.map((name) => style.getPropertyValue(name)),
              ].join('|')
              const cached = backdropMaskCache.get(element)
              if (plainBackdrop && !opaqueMask) {
                const canvas = document.createElement('canvas')
                canvas.width = canvas.height = 1
                const context = canvas.getContext('2d')
                if (context) {
                  context.fillStyle = '#fff'
                  context.fillRect(0, 0, 1, 1)
                  opaqueMask = canvas
                }
              }
              const bitmap = plainBackdrop
                ? opaqueMask
                : cached?.key === key
                  ? cached.bitmap
                  : paintBackdropMask(style, size.width, size.height, ratio)
              if (bitmap) {
                if (!plainBackdrop && cached?.key !== key)
                  backdropMaskCache.set(element, { key, bitmap })
                backdrop = {
                  bitmap,
                  sigma: backdropFilter.sigma * geometry.scaleX,
                  radius: corner * geometry.scaleX,
                  filterSaturation: backdropFilter.saturation,
                  filterBrightness: backdropFilter.brightness,
                }
                elementIssues.delete(filterError)
                elementIssues.delete(maskError)
                liveGeometry = true
              }
            }
            // Backdrop-filter writes only inside the element's border box. Its
            // descendants still compile normally, so only defer this one effect.
            if (outside && boundedBackdrop) {
              elementIssues.delete(filterError)
              samplingWatches.push({ element, relation })
            }
            const onlyBoundedEffects =
              elementIssues.size > 0 &&
              Array.from(elementIssues).every((issue) => issue === maskError)
            if (
              outside &&
              maskOrClip &&
              onlyBoundedEffects &&
              element instanceof HTMLElement &&
              (boundedLeafEffects(element, style) ||
                boundedMaskedSubtree(element, style, readStyle, shouldSkipCapture))
            ) {
              // A masked carousel can reach the lens before its lazy images finish.
              // Use only the URL already selected by the browser, never the srcset fallback.
              if (samplingRelationToRegions(bounds, warmSourceRegions) === 'inside') {
                for (const image of element.getElementsByTagName('img')) {
                  if (shouldSkipCapture(image)) continue
                  if (image.complete || !image.currentSrc || !image.naturalWidth) continue
                  if (samplingRelationToRegions(readRect(image), warmSourceRegions) === 'inside')
                    assets.prime(image.currentSrc, image.naturalWidth, image.naturalHeight)
                }
              }
              if (!boundedBackdrop) samplingWatches.push({ element, relation })
              return
            }
            if (
              !outside &&
              onlyBoundedEffects &&
              maskOrClip &&
              element instanceof HTMLElement &&
              inherited.opacity === 1 &&
              geometry.scaleX === 1 &&
              geometry.scaleY === 1 &&
              boundedMaskedSubtree(element, style, readStyle, shouldSkipCapture)
            ) {
              const properties = [
                'mask-image',
                '-webkit-mask-image',
                'mask-mode',
                'mask-position',
                '-webkit-mask-position',
                'mask-size',
                '-webkit-mask-size',
                'mask-repeat',
                '-webkit-mask-repeat',
                'mask-origin',
                '-webkit-mask-origin',
                'mask-clip',
                '-webkit-mask-clip',
                'mask-composite',
                '-webkit-mask-composite',
                'mask-border-source',
                '-webkit-mask-box-image-source',
              ]
              const key = [
                size.width,
                size.height,
                ratio,
                style.maskImage,
                ...properties.map((name) => style.getPropertyValue(name)),
              ].join('|')
              const previous = subtreeMaskCache.get(element)
              const bitmap =
                previous?.key === key
                  ? previous.bitmap
                  : paintSubtreeMask(style, size.width, size.height, ratio)
              if (bitmap) {
                if (previous?.key !== key) subtreeMaskCache.set(element, { key, bitmap })
                subtreeMask = { bitmap, rect, space: geometry.space }
                elementIssues.delete(maskError)
                liveGeometry = true
              }
            }
            elementIssues.forEach((issue) => issues.add(issue))
          } else if (filter.kind === 'unsupported' || geometry.brightness !== 1)
            issues.add(filterError)
          // Group opacity can make separately painted overlapping items differ from native CSS.
          if (geometry.filtered && geometry.opacity < 1) issues.add(filterError)
          if (!stacking.isHoisted(element))
            inspectStackingOrder(
              element,
              style,
              root,
              issues,
              readRect,
              readStyle,
              hasOverlappingDescendant,
              readOrderedChildren,
              readBoundedPaintRect,
              () => outsideClippedStacking(element),
              () => {
                liveGeometry = true
              }
            )
          if (affineIcon && affineIconBitmap) {
            items.push({ kind: 'sprite', ...base(rect, geometry), bitmap: affineIconBitmap })
            liveGeometry = true
            return
          }
          if (affinePlan && element instanceof HTMLElement) {
            const image = affinePlan.image
            const source = image.currentSrc || image.src
            if (!source) return
            const relation = sceneSamplingRelation(rect, geometry.space, frame, sourceRegions)
            if (relation === 'outside') {
              samplingWatches.push({ element, relation })
              liveGeometry = true
              return
            }
            const reuseDomImage =
              rejectedDomImages.get(image) !== source && canReuseLoadedImage(image, source)
            let asset = reuseDomImage ? { image, status: 'ready' as const } : assets.get(source)
            if (asset.status !== 'ready') {
              issues.add(
                asset.status === 'loading'
                  ? 'Image is loading'
                  : 'Image could not be read; check its URL and CORS permission'
              )
              return
            }
            const key = (variant: 'dom' | 'anonymous') =>
              JSON.stringify([
                'affine-wrapper',
                source,
                variant,
                ratio,
                affinePlan.width,
                affinePlan.height,
                affinePlan.imageX,
                affinePlan.imageY,
                affinePlan.imageWidth,
                affinePlan.imageHeight,
                affinePlan.matrix,
                affinePlan.minX,
                affinePlan.minY,
                affinePlan.outputWidth,
                affinePlan.outputHeight,
                affinePlan.clipShape,
                affinePlan.imageStyle.objectFit,
                affinePlan.imageStyle.objectPosition,
                [affinePlan.maskStyle, affinePlan.imageMaskStyle].map(
                  (maskStyle) =>
                    maskStyle &&
                    [
                      'mask-image',
                      '-webkit-mask-image',
                      'mask-mode',
                      'mask-position',
                      '-webkit-mask-position',
                      'mask-size',
                      '-webkit-mask-size',
                      'mask-repeat',
                      '-webkit-mask-repeat',
                      'mask-origin',
                      '-webkit-mask-origin',
                      'mask-clip',
                      '-webkit-mask-clip',
                      'mask-composite',
                      '-webkit-mask-composite',
                    ].map((name) => maskStyle.getPropertyValue(name))
                ),
                image.naturalWidth,
                image.naturalHeight,
              ])
            let variant: 'dom' | 'anonymous' = reuseDomImage ? 'dom' : 'anonymous'
            let previous = imageCache.get(element)
            if (previous?.key !== key(variant)) {
              let paintIssues = new Set<string>()
              let bitmap = paintAffineImageWrapper({
                plan: affinePlan,
                image: asset.image,
                ratio,
                issues: paintIssues,
              })
              if (reuseDomImage && paintIssues.has('Cross-origin image requires CORS permission')) {
                rejectedDomImages.set(image, source)
                asset = assets.get(source)
                if (asset.status !== 'ready') {
                  issues.add(
                    asset.status === 'loading'
                      ? 'Image is loading'
                      : 'Image could not be read; check its URL and CORS permission'
                  )
                  return
                }
                variant = 'anonymous'
                paintIssues = new Set<string>()
                bitmap = paintAffineImageWrapper({
                  plan: affinePlan,
                  image: asset.image,
                  ratio,
                  issues: paintIssues,
                })
              }
              if (!bitmap) {
                if (!paintIssues.size)
                  paintIssues.add(affinePlan.maskStyle ? maskError : transformError)
                paintIssues.forEach((issue) => issues.add(issue))
                return
              }
              previous = { key: key(variant), bitmap, issues: Array.from(paintIssues) }
              imageCache.set(element, previous)
            }
            previous.issues.forEach((issue) => issues.add(issue))
            items.push({ kind: 'sprite', ...base(rect, geometry), bitmap: previous.bitmap })
            liveGeometry = true
            return
          }
          const visible = style.visibility === 'visible' && bounds.width > 0 && bounds.height > 0
          let shadows: BoxShadowPaint = { status: 'none' }
          if (visible && style.boxShadow && style.boxShadow !== 'none') {
            const key = [
              size.width,
              size.height,
              ratio,
              style.boxShadow,
              style.color,
              style.borderTopWidth,
              style.borderRightWidth,
              style.borderBottomWidth,
              style.borderLeftWidth,
              style.borderTopLeftRadius,
              style.borderTopRightRadius,
              style.borderBottomRightRadius,
              style.borderBottomLeftRadius,
            ].join('|')
            const cached = shadowCache.get(element)
            shadows =
              cached?.key === key
                ? cached.paint
                : paintBoxShadows(style, size.width, size.height, ratio)
            if (cached?.key !== key) shadowCache.set(element, { key, paint: shadows })
            if (shadows.status === 'unsupported') issues.add(`CSS box shadow: ${shadows.reason}`)
            if (shadows.status === 'ready') shadowPaintCount += 1
          }
          const appendShadow = (sprite: BoxShadowSprite | undefined) => {
            if (!sprite) return
            items.push({
              kind: 'sprite',
              ...base(
                {
                  x: rect.x + sprite.offsetX * geometry.scaleX,
                  y: rect.y + sprite.offsetY * geometry.scaleY,
                  width: sprite.width * geometry.scaleX,
                  height: sprite.height * geometry.scaleY,
                },
                geometry
              ),
              bitmap: sprite.bitmap,
            })
          }
          if (backdrop && visible) {
            items.push({ kind: 'backdrop', ...base(rect, geometry), ...backdrop })
          }
          const separateInset = Boolean(backdrop && shadows.status === 'ready' && shadows.inset)
          let borderBitmap: HTMLCanvasElement | undefined
          if (shadows.status === 'ready') {
            if (backdrop && shadows.inset && !separateInset)
              issues.add('Inset shadows on backdrop-filter elements require native HTML rendering')
            appendShadow(shadows.outer)
          }
          let radius =
            length(
              style.borderTopLeftRadius.split(/\s+/)[0] ?? '0',
              Math.min(size.width, size.height)
            ) * Math.min(geometry.scaleX, geometry.scaleY)
          if (visible && glass) {
            const glassColor = glass.color.startsWith('var(')
              ? style.getPropertyValue('--glass-color').trim() || style.color
              : glass.color === 'currentColor'
                ? style.color
                : glass.color
            const tint = readColor(glassColor)
            const studio = glass.studio
              ? {
                  ...glass.studio,
                  ...(glass.legacyTint
                    ? {
                        tint: {
                          r: tint[0] * 255,
                          g: tint[1] * 255,
                          b: tint[2] * 255,
                          a: tint[3] * glass.opacity,
                        },
                      }
                    : {}),
                  ...(glass.legacyRadius
                    ? {
                        shapeRadius: Math.min(
                          100,
                          Math.max(
                            0,
                            (glass.radius / Math.max(1, Math.min(size.width, size.height) * 0.5)) *
                              100
                          )
                        ),
                      }
                    : {}),
                }
              : undefined
            if (studio)
              radius = (Math.min(rect.width, rect.height) * 0.5 * studio.shapeRadius) / 100
            let map: Extract<SceneItem, { kind: 'glass' }>['map']
            if (glass.map && !studio) {
              // Keep the exact SVG optics shared with standalone LiquidGlass. Scroll
              // and channel selection do not change the immutable map's pixels.
              const mapWidth = Number(size.width.toFixed(3))
              const mapHeight = Number(size.height.toFixed(3))
              const source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(createDisplacementMapSvg(mapWidth, mapHeight, glass.map))}`
              const mapRatio = rasterRatio(mapWidth, mapHeight, Math.min(frame.pixelRatio, 1))
              const key = `${mapRatio}|${source}`
              usedMapKeys.add(key)
              const asset = assets.get(source)
              if (asset.status !== 'ready') {
                issues.add(
                  asset.status === 'loading'
                    ? 'LiquidGlass displacement map is loading'
                    : 'LiquidGlass displacement map could not be rendered'
                )
              } else {
                let bitmap = mapBitmaps.get(key)
                if (!bitmap) {
                  bitmap = document.createElement('canvas')
                  bitmap.width = Math.max(1, Math.ceil(mapWidth * mapRatio))
                  bitmap.height = Math.max(1, Math.ceil(mapHeight * mapRatio))
                  const context = bitmap.getContext('2d')
                  if (!context) throw new Error('Displacement map canvas unavailable')
                  context.drawImage(asset.image, 0, 0, bitmap.width, bitmap.height)
                  mapBitmaps.set(key, bitmap)
                }
                map = {
                  bitmap,
                  xChannel: channelIndexes[glass.map.xChannel],
                  yChannel: channelIndexes[glass.map.yChannel],
                }
              }
            }
            items.push({
              kind: 'glass',
              ...base(rect, geometry),
              radius: studio ? radius : glass.radius * Math.min(geometry.scaleX, geometry.scaleY),
              displacement: glass.displacement,
              blur: glass.blur,
              saturation: glass.saturation,
              tint: [tint[0], tint[1], tint[2], tint[3] * glass.opacity],
              ...(glass.thickness !== undefined ? { thickness: glass.thickness } : {}),
              ...(glass.magnification !== undefined ? { magnification: glass.magnification } : {}),
              ...(glass.lensProfile ? { lensProfile: glass.lensProfile } : {}),
              ...(glass.lensMaterial ? { lensMaterial: glass.lensMaterial } : {}),
              ...(map ? { map } : {}),
              ...(studio ? { studio } : {}),
              ...(glass.nativeLayer ? { nativeLayer: glass.nativeLayer } : {}),
              ...(glass.glareOffset ? { glareOffset: glass.glareOffset } : {}),
              ...(element instanceof HTMLElement &&
              element.hasAttribute('data-liquid-glass-fast-pane')
                ? { owner: element }
                : {}),
            })
          } else if (
            visible &&
            preparedTextEffect?.kind !== 'gradient' &&
            hasBoxPaint(style, readColor)
          ) {
            const backgroundImages = new Map<string, HTMLImageElement>()
            let backgroundsReady = true
            for (const layer of splitCss(style.backgroundImage)) {
              const source = backgroundUrl(layer)
              if (!source) continue
              const asset = assets.get(source)
              if (asset.status === 'ready') backgroundImages.set(source, asset.image)
              else {
                backgroundsReady = false
                issues.add(
                  asset.status === 'loading'
                    ? 'Background image is loading'
                    : 'Background image could not be read; check its URL and CORS permission'
                )
              }
            }
            if (backgroundsReady) {
              const boxIssues = new Set<string>()
              const relation = sceneSamplingRelation(rect, geometry.space, frame, sourceRegions)
              const nativeBorder =
                element instanceof HTMLElement && !backdrop && !separateInset
                  ? borderSource(style, size.width, size.height)
                  : null
              let nativeBitmap: HTMLCanvasElement | null = null
              let nativeLoading = false
              if (nativeBorder) {
                if (relation === 'outside') {
                  const warmRelation = sceneSamplingRelation(
                    rect,
                    geometry.space,
                    frame,
                    warmSourceRegions
                  )
                  if (warmRelation !== 'outside')
                    assets.prime(
                      nativeBorder.source,
                      nativeBorder.sourceWidth,
                      nativeBorder.sourceHeight
                    )
                } else {
                  const asset = assets.get(nativeBorder.source)
                  nativeLoading = asset.status === 'loading'
                  if (asset.status === 'ready') {
                    const cached = nativeBorderCache.get(element)
                    const nativeKey = `${nativeBorder.source}|${nativeBorder.ratio}`
                    if (cached?.key === nativeKey) nativeBitmap = cached.bitmap
                    else {
                      nativeBitmap = paintNativeBorder(asset.image, nativeBorder)
                      nativeBorderCache.set(element, {
                        key: nativeKey,
                        bitmap: nativeBitmap,
                      })
                    }
                  }
                }
              }
              const key = [
                size.width.toFixed(3),
                size.height.toFixed(3),
                ratio,
                style.backgroundColor,
                style.backgroundImage,
                style.backgroundSize,
                style.backgroundPosition,
                style.backgroundRepeat,
                style.borderWidth,
                style.borderStyle,
                style.borderColor,
                style.borderRadius,
              ].join('|')
              const bitmap =
                nativeBitmap ??
                paintCached(
                  boxCache,
                  element,
                  `${key}|${separateInset ? 'background' : 'all'}`,
                  (paintIssues) =>
                    paintBox(
                      style,
                      size.width,
                      size.height,
                      ratio,
                      paintIssues,
                      backgroundImages,
                      separateInset ? 'background' : 'all'
                    ),
                  boxIssues
                )
              items.push({ kind: 'sprite', ...base(rect, geometry), bitmap })
              if (separateInset) {
                borderBitmap = paintCached(
                  borderCache,
                  element,
                  `${key}|border`,
                  (paintIssues) =>
                    paintBox(
                      style,
                      size.width,
                      size.height,
                      ratio,
                      paintIssues,
                      backgroundImages,
                      'border'
                    ),
                  boxIssues
                )
              }
              // Border paint is confined to the border box. Retain unsupported
              // diagnostics when that box can reach a lens or backdrop blur.
              const roundedBorderIssue = 'Unequal rounded borders require native HTML rendering'
              if (nativeLoading && boxIssues.has(roundedBorderIssue)) {
                boxIssues.delete(roundedBorderIssue)
                issues.add('SVG is loading')
              }
              if (boxIssues.has(roundedBorderIssue) && relation === 'outside') {
                boxIssues.delete(roundedBorderIssue)
                samplingWatches.push({ element, relation })
              }
              boxIssues.forEach((issue) => issues.add(issue))
            }
          }
          if (shadows.status === 'ready') appendShadow(shadows.inset)
          if (borderBitmap)
            items.push({ kind: 'sprite', ...base(rect, geometry), bitmap: borderBitmap })
          if (
            visible &&
            element instanceof HTMLElement &&
            element.matches('a[href],button,input,select,textarea,[role="button"],[tabindex]') &&
            !element.matches(':disabled')
          )
            targets.push({
              element,
              rect,
              space: geometry.space,
              ...(geometry.brightness !== 1 ? { brightness: geometry.brightness } : {}),
            })

          if (preparedImageBlur?.status === 'ready') {
            items.push({
              kind: 'sprite',
              ...base(
                {
                  ...preparedImageBlur.rect,
                  x: preparedImageBlur.rect.x + (geometry.space === 'document' ? frame.scrollX : 0),
                  y: preparedImageBlur.rect.y + (geometry.space === 'document' ? frame.scrollY : 0),
                },
                geometry
              ),
              bitmap: preparedImageBlur.bitmap,
            })
            return
          }

          if (subtreeMask) geometry.masked = true
          let childrenGeometry = geometry
          const clipsX = style.overflowX !== 'visible' && style.overflowX !== 'unset'
          const clipsY = style.overflowY !== 'visible' && style.overflowY !== 'unset'
          if (clipsX || clipsY) {
            // Window scrolling translates this clip and its content together. Only
            // an actual nested scroll changes their relationship; useScene listens
            // for that event. Overflow alone must not recompile the entire page.
            const borderLeft = (Number.parseFloat(style.borderLeftWidth) || 0) * geometry.scaleX
            const borderTop = (Number.parseFloat(style.borderTopWidth) || 0) * geometry.scaleY
            const borderRight = (Number.parseFloat(style.borderRightWidth) || 0) * geometry.scaleX
            const borderBottom = (Number.parseFloat(style.borderBottomWidth) || 0) * geometry.scaleY
            const clipRect = {
              x: rect.x + borderLeft,
              y: rect.y + borderTop,
              width: Math.max(0, rect.width - borderLeft - borderRight),
              height: Math.max(0, rect.height - borderTop - borderBottom),
            }
            if (!clipsX) {
              clipRect.x = -1_000_000
              clipRect.width = 2_000_000
            }
            if (!clipsY) {
              clipRect.y = -1_000_000
              clipRect.height = 2_000_000
            }
            childrenGeometry = {
              ...geometry,
              clips: appendClip(
                geometry.clips,
                {
                  rect: clipRect,
                  space: geometry.space,
                  owner: element,
                  radius:
                    clipsX && clipsY ? Math.max(0, radius - Math.max(borderLeft, borderTop)) : 0,
                  ...(glass?.studio ? { roundness: glass.studio.shapeRoundness } : {}),
                },
                issues
              ),
            }
          }
          if (visible && element instanceof HTMLImageElement) {
            const imagePaintRect = outlineRect ?? rect
            const outsets =
              imageOutline.status === 'ready'
                ? {
                    top: imageOutline.plan.outsets.top * geometry.scaleY,
                    right: imageOutline.plan.outsets.right * geometry.scaleX,
                    bottom: imageOutline.plan.outsets.bottom * geometry.scaleY,
                    left: imageOutline.plan.outsets.left * geometry.scaleX,
                  }
                : undefined
            const watchImage = (relation: 'inside' | 'outside' | 'invalid') =>
              samplingWatches.push({ element, relation, ...(outsets ? { outsets } : {}) })
            const relation = sceneSamplingRelation(
              imagePaintRect,
              geometry.space,
              frame,
              sourceRegions
            )
            // Until selection, src can be the largest srcset candidate. The
            // native load or error event will invalidate the unpainted image.
            if (
              sourceRegions &&
              element.loading === 'lazy' &&
              element.srcset &&
              !element.currentSrc &&
              !element.complete &&
              !element.naturalWidth
            ) {
              watchImage(relation)
              return
            }
            const source = element.currentSrc || element.src
            // The optical apron may extend past an overflow clip. The box and
            // shadow have already been painted. Only the image pixels are clipped.
            const clipped =
              relation === 'inside' &&
              geometry.clips?.some(
                (clip) =>
                  clip.space === geometry.space && samplingRelation(imagePaintRect, clip.rect) === 'outside'
              )
            if (sourceRegions && (relation === 'outside' || (clipped && !fixedContainer))) {
              // Keep the asynchronous asset warm so it can be drawn as soon as
              // it approaches a pane, without eagerly loading an entire page.
              const near =
                sceneSamplingRelation(imagePaintRect, geometry.space, frame, warmSourceRegions) !==
                'outside'
              if (
                near &&
                source &&
                (rejectedDomImages.get(element) === source || !canReuseLoadedImage(element, source))
              )
                assets.get(source)
              watchImage(relation)
              return
            }
            if (!source) return
            const reportUnavailable = (status: 'loading' | 'error') => {
              if (sourceRegions) watchImage(relation)
              // Keep complete paints for scroll reuse. If a clipped source
              // is still loading, this frame alone can safely omit it.
              if (clipped) {
                incompleteCapture = true
                return
              }
              issues.add(
                status === 'loading'
                  ? 'Image is loading'
                  : 'Image could not be read; check its URL and CORS permission'
              )
            }
            // With no decoded dimensions, the DOM image has no image pixels to
            // mirror yet. Keep its box paint and wait for the native load event
            // before painting, even if a speculative copy finishes first.
            if (
              !element.complete &&
              element.naturalWidth === 0 &&
              rejectedDomImages.get(element) !== source
            ) {
              const asset = assets.get(source)
              if (asset.status === 'error') reportUnavailable('error')
              else if (sourceRegions) watchImage(relation)
              return
            }
            // A loaded same-origin DOM image is already a valid CanvasImageSource.
            // Reusing it avoids a second asynchronous load when a lazy image first
            // intersects the viewport. paintImage still performs the taint check,
            // so a no-CORS cross-origin image continues to fail closed.
            const reuseDomImage =
              rejectedDomImages.get(element) !== source && canReuseLoadedImage(element, source)
            let asset = reuseDomImage
              ? { image: element, status: 'ready' as const }
              : assets.get(source)
            if (asset.status !== 'ready') {
              reportUnavailable(asset.status)
              return
            }
            const key = (variant: 'dom' | 'anonymous') =>
              [
                source,
                variant,
                size.width.toFixed(3),
                size.height.toFixed(3),
                ratio,
                style.objectFit,
                style.objectPosition,
                style.borderRadius,
                preparedImageFilter ?? 'none',
                quarterTurn ? `quarter:${quarterTurn.direction}` : 'unrotated',
              ].join('|')
            const rasterImage = (image: HTMLImageElement, paintIssues: Set<string>) => {
              if (!quarterTurn)
                return paintImage(image, size.width, size.height, ratio, style, paintIssues)
              const rotated = paintQuarterTurnImage({
                image,
                plan: quarterTurn,
                ratio,
                style,
                issues: paintIssues,
              })
              if (rotated) return rotated
              if (!paintIssues.size) paintIssues.add('Quarter-turn image could not be rendered')
              return document.createElement('canvas')
            }
            const applyImageFilter = (
              sourceBitmap: HTMLCanvasElement,
              paintIssues: Set<string>
            ) => {
              if (!preparedImageFilter || paintIssues.size) return sourceBitmap
              const filtered = paintImageFilter(sourceBitmap, preparedImageFilter)
              if (filtered) return filtered
              paintIssues.add(filterError)
              return sourceBitmap
            }
            let variant: 'dom' | 'anonymous' = reuseDomImage ? 'dom' : 'anonymous'
            let bitmap: HTMLCanvasElement
            let previous = imageCache.get(element)
            if (previous?.key === key(variant)) {
              previous.issues.forEach((issue) => issues.add(issue))
              bitmap = previous.bitmap
            } else {
              let paintIssues = new Set<string>()
              bitmap = applyImageFilter(rasterImage(asset.image, paintIssues), paintIssues)
              if (reuseDomImage && paintIssues.has('Cross-origin image requires CORS permission')) {
                // A same-origin URL can redirect to a no-CORS CDN. The DOM image
                // then taints canvas even though its requested URL looked reusable.
                // Retry through a fresh anonymous request, and never cache the
                // tainted bitmap or its issue under the anonymous variant.
                rejectedDomImages.set(element, source)
                asset = assets.get(source)
                if (asset.status !== 'ready') {
                  reportUnavailable(asset.status)
                  return
                }
                variant = 'anonymous'
                previous = imageCache.get(element)
                if (previous?.key === key(variant)) {
                  previous.issues.forEach((issue) => issues.add(issue))
                  bitmap = previous.bitmap
                } else {
                  paintIssues = new Set<string>()
                  bitmap = applyImageFilter(rasterImage(asset.image, paintIssues), paintIssues)
                  const result = {
                    key: key(variant),
                    bitmap,
                    issues: Array.from(paintIssues),
                  }
                  imageCache.set(element, result)
                  result.issues.forEach((issue) => issues.add(issue))
                }
              } else {
                const result = { key: key(variant), bitmap, issues: Array.from(paintIssues) }
                imageCache.set(element, result)
                result.issues.forEach((issue) => issues.add(issue))
              }
            }
            // Keep a separate decoded image warm across route unmounts. The DOM
            // element itself can be reused by React with a different src; only
            // prime after the rendered bitmap passed its origin-clean check.
            if (variant === 'dom' && imageCache.get(element)?.issues.length === 0)
              assets.prime(source, element.naturalWidth, element.naturalHeight)
            items.push({ kind: 'sprite', ...base(rect, geometry), bitmap })
            if (imageOutline.status === 'ready' && outlineRect) {
              const previousOutline = imageOutlineCache.get(element)
              const outlineBitmap =
                previousOutline?.key === imageOutline.plan.key
                  ? previousOutline.bitmap
                  : paintImageOutline(imageOutline.plan)
              if (!outlineBitmap) issues.add('Image outline could not be rendered')
              else {
                if (previousOutline?.key !== imageOutline.plan.key)
                  imageOutlineCache.set(element, {
                    key: imageOutline.plan.key,
                    bitmap: outlineBitmap,
                  })
                items.push({
                  kind: 'sprite',
                  ...base(outlineRect, geometry),
                  bitmap: outlineBitmap,
                })
              }
            }
            return
          }
          if (visible && element instanceof SVGSVGElement) {
            let svgSize = { ...size, ratio }
            if (canStretchSvg(element, style)) {
              const cachedSize = svgSizes.get(element)
              const dpr = window.devicePixelRatio || 1
              const width = Number(size.width.toFixed(3))
              if (
                !cachedSize ||
                cachedSize.layoutWidth !== width ||
                cachedSize.dpr !== dpr ||
                size.height > cachedSize.layoutHeight * 1.5
              ) {
                // Bound the SVG image's intrinsic viewport as well as its raster.
                const scale = rasterRatio(width, size.height, 1)
                svgSize = {
                  width: width * scale,
                  height: size.height * scale,
                  ratio: rasterRatio(width * scale, size.height * scale, frame.pixelRatio),
                }
                svgSizes.set(element, {
                  ...svgSize,
                  layoutWidth: width,
                  layoutHeight: size.height,
                  dpr,
                })
              } else svgSize = cachedSize
            } else svgSizes.delete(element)
            // Motion can leave sub-millipixel noise in getBoundingClientRect even
            // after the inherited transform is divided out. Embedding that noise
            // in the SVG data URL creates a different Image on every frame.
            svgSize = {
              ...svgSize,
              width: stableSvgRasterDimension(svgSize.width),
              height: stableSvgRasterDimension(svgSize.height),
            }
            if (
              svgSize.width > 4096 ||
              svgSize.height > 4096 ||
              svgSize.width * svgSize.height > 2_000_001
            ) {
              issues.add('SVG viewport exceeds the safe raster size')
              return
            }
            const icon = paintLucide(element, svgSize.width, svgSize.height, svgSize.ratio)
            if (icon.status === 'ready') {
              validateSvg(element, issues)
              items.push({ kind: 'sprite', ...base(rect, geometry), bitmap: icon.bitmap })
              return
            }
            const simple = paintSimpleSvg(element, svgSize.width, svgSize.height, svgSize.ratio)
            if (simple.status === 'ready') {
              validateSvg(element, issues)
              items.push({
                kind: 'sprite',
                ...base(rect, geometry),
                bitmap: simple.bitmap,
                revision: simple.revision,
              })
              return
            }
            const source = serializeSvg(element, svgSize.width, svgSize.height, issues)
            const asset = assets.get(source)
            if (asset.status !== 'ready') {
              const clipped =
                ['hidden', 'clip'].includes(style.overflowX) &&
                ['hidden', 'clip'].includes(style.overflowY)
              const boundedEffects =
                (!style.filter || style.filter === 'none') &&
                !hasBackdropFilter(style) &&
                (!style.outlineStyle || style.outlineStyle === 'none') &&
                shadows.status !== 'unsupported'
              const relation = sceneSamplingRelation(rect, geometry.space, frame, sourceRegions)
              if (sourceRegions && clipped && boundedEffects)
                samplingWatches.push({ element, relation })
              if (clipped && boundedEffects && relation === 'outside') return
              issues.add(
                asset.status === 'loading' ? 'SVG is loading' : 'SVG could not be rendered'
              )
              return
            }
            const key = [
              source,
              svgSize.ratio,
              style.padding,
              style.borderWidth,
              style.borderRadius,
              style.objectFit,
              style.objectPosition,
            ].join('|')
            const bitmap = paintCached(
              imageCache,
              element,
              key,
              (paintIssues) =>
                paintImage(
                  asset.image,
                  svgSize.width,
                  svgSize.height,
                  svgSize.ratio,
                  style,
                  paintIssues
                ),
              issues
            )
            items.push({ kind: 'sprite', ...base(rect, geometry), bitmap })
            return
          }
          if (
            visible &&
            (element instanceof HTMLVideoElement || element instanceof HTMLCanvasElement)
          ) {
            const relation = sceneSamplingRelation(rect, geometry.space, frame, sourceRegions)
            if (sourceRegions && relation === 'outside') {
              samplingWatches.push({ element, relation })
              return
            }
            const fit = style.objectFit
            if (fit !== 'fill' && fit !== 'contain' && fit !== 'cover')
              issues.add(`Unsupported media object-fit: ${fit}`)
            const position = style.objectPosition.split(/\s+/)
            const percentages = position.every((value) => value.endsWith('%'))
            if (!percentages)
              issues.add('Video and canvas object-position currently require percentage values')
            const left =
              (Number.parseFloat(style.paddingLeft) || 0) +
              (Number.parseFloat(style.borderLeftWidth) || 0)
            const top =
              (Number.parseFloat(style.paddingTop) || 0) +
              (Number.parseFloat(style.borderTopWidth) || 0)
            const right =
              (Number.parseFloat(style.paddingRight) || 0) +
              (Number.parseFloat(style.borderRightWidth) || 0)
            const bottom =
              (Number.parseFloat(style.paddingBottom) || 0) +
              (Number.parseFloat(style.borderBottomWidth) || 0)
            const mediaRect = {
              x: rect.x + left * geometry.scaleX,
              y: rect.y + top * geometry.scaleY,
              width: Math.max(0, rect.width - (left + right) * geometry.scaleX),
              height: Math.max(0, rect.height - (top + bottom) * geometry.scaleY),
            }
            if (
              element instanceof HTMLCanvasElement &&
              element.closest('[data-liquid-glass-static]') !== null
            ) {
              const contentWidth = Math.max(0, mediaRect.width / geometry.scaleX)
              const contentHeight = Math.max(0, mediaRect.height / geometry.scaleY)
              const intrinsicWidth = element.width
              const intrinsicHeight = element.height
              if (
                contentWidth <= 0 ||
                contentHeight <= 0 ||
                intrinsicWidth <= 0 ||
                intrinsicHeight <= 0
              ) {
                issues.add('Static canvas has no pixels to paint')
                return
              }
              const ratio = rasterRatio(contentWidth, contentHeight, frame.pixelRatio)
              const bitmap = document.createElement('canvas')
              bitmap.width = Math.max(1, Math.ceil(contentWidth * ratio))
              bitmap.height = Math.max(1, Math.ceil(contentHeight * ratio))
              const context = bitmap.getContext('2d')
              if (!context) {
                issues.add('Static canvas paint context unavailable')
                return
              }
              context.scale(ratio, ratio)
              let drawWidth = contentWidth
              let drawHeight = contentHeight
              if (fit !== 'fill') {
                const scaleX = contentWidth / intrinsicWidth
                const scaleY = contentHeight / intrinsicHeight
                const contain = Math.min(scaleX, scaleY)
                const scale =
                  fit === 'cover'
                    ? Math.max(scaleX, scaleY)
                    : fit === 'none'
                      ? 1
                      : fit === 'scale-down'
                        ? Math.min(1, contain)
                        : contain
                drawWidth = intrinsicWidth * scale
                drawHeight = intrinsicHeight * scale
              }
              const x = ((Number.parseFloat(position[0] ?? '50') || 0) / 100) * (contentWidth - drawWidth)
              const y = ((Number.parseFloat(position[1] ?? '50') || 0) / 100) * (contentHeight - drawHeight)
              try {
                context.drawImage(element, x, y, drawWidth, drawHeight)
                context.getImageData(0, 0, 1, 1)
              } catch {
                issues.add('Static canvas pixels could not be read; check its CORS permission')
                return
              }
              items.push({ kind: 'sprite', ...base(mediaRect, geometry), bitmap })
              return
            }
            media.push(element)
            items.push({
              kind: 'media',
              ...base(mediaRect, geometry),
              source: element,
              fit: fit === 'cover' || fit === 'contain' ? fit : 'fill',
              position: [
                (Number.parseFloat(position[0] ?? '50') || 0) / 100,
                (Number.parseFloat(position[1] ?? '50') || 0) / 100,
              ],
              radius: Math.max(0, radius - Math.max(left, top)),
            })
            return
          }
          if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
            if (!visible) return
            if (element instanceof HTMLInputElement && element.type === 'password') {
              issues.add('Password fields retain native HTML rendering')
              return
            }
            if (document.activeElement === element) {
              if (deferredActiveEditors.has(element)) return
              issues.add(activeEditingError)
              return
            }
            if (element.scrollTop || element.scrollLeft) {
              issues.add('Internally scrolled form fields retain native HTML rendering')
              return
            }
            if (
              element instanceof HTMLInputElement &&
              !editableInputTypes.has(element.type) &&
              !['button', 'submit', 'reset'].includes(element.type)
            ) {
              issues.add(`Native ${element.type} inputs require HTML rendering`)
              return
            }
            if (
              element instanceof HTMLInputElement &&
              element.type === 'number' &&
              style.appearance !== 'none'
            ) {
              issues.add('Native number-input controls require HTML rendering')
              return
            }
            const value = element.value || element.placeholder
            const contentStyle = element.value ? style : readStyle(element, '::placeholder')
            const insetX =
              (Number.parseFloat(style.borderLeftWidth) || 0) +
              (Number.parseFloat(style.paddingLeft) || 0)
            const insetY =
              (Number.parseFloat(style.borderTopWidth) || 0) +
              (Number.parseFloat(style.paddingTop) || 0)
            const width = Math.max(
              0,
              size.width -
                insetX -
                (Number.parseFloat(style.borderRightWidth) || 0) -
                (Number.parseFloat(style.paddingRight) || 0)
            )
            const height = Math.max(
              0,
              size.height -
                insetY -
                (Number.parseFloat(style.borderBottomWidth) || 0) -
                (Number.parseFloat(style.paddingBottom) || 0)
            )
            if (width && height && value) {
              const rendered =
                element instanceof HTMLInputElement && element.type === 'password'
                  ? '•'.repeat(value.length)
                  : value
              const key = [
                rendered,
                width,
                height,
                ratio,
                contentStyle.font,
                contentStyle.color,
                style.textAlign,
                element.scrollTop,
                element.scrollLeft,
              ].join('|')
              const bitmap = paintCached(
                imageCache,
                element,
                key,
                () =>
                  paintControlText(
                    rendered,
                    width,
                    height,
                    ratio,
                    contentStyle,
                    element instanceof HTMLTextAreaElement
                  ),
                issues
              )
              items.push({
                kind: 'sprite',
                ...base(
                  {
                    x: rect.x + insetX * geometry.scaleX,
                    y: rect.y + insetY * geometry.scaleY,
                    width: width * geometry.scaleX,
                    height: height * geometry.scaleY,
                  },
                  geometry
                ),
                bitmap,
              })
            }
            return
          }
          if (element instanceof HTMLSelectElement) {
            if (visible) issues.add('Native select controls require HTML rendering')
            return
          }
          if (element instanceof HTMLElement) {
            type ChildPaint =
              | { kind: 'node'; node: Node; z: number }
              | {
                  kind: 'pseudo'
                  bitmap: HTMLCanvasElement
                  rect: SceneRect
                  opacity: number
                  z: number
                }
            const pseudo = (name: PseudoName): ChildPaint | undefined => {
              const measured = measurePseudoBox(element, name, readStyle)
              if (measured.status === 'none') return undefined
              if (measured.status === 'unsupported') {
                if (
                  measured.detail === 'PSEUDO_BLEND' &&
                  sourceRegions?.length &&
                  bounds.width > 0 &&
                  bounds.height > 0 &&
                  [bounds.left, bounds.top, bounds.right, bounds.bottom].every(Number.isFinite)
                ) {
                  const pseudoStyle = readStyle(element, name)
                  const maskImages = [
                    pseudoStyle.maskImage,
                    pseudoStyle.getPropertyValue('-webkit-mask-image'),
                  ]
                    .map((value) => value.trim())
                    .filter((value) => value && value !== 'none')
                  const maskClips = [
                    pseudoStyle.maskClip,
                    pseudoStyle.getPropertyValue('-webkit-mask-clip'),
                  ]
                    .flatMap((value) => value.split(',').map((part) => part.trim()))
                    .filter(Boolean)
                  const maskBorders = [
                    pseudoStyle.getPropertyValue('mask-border-source'),
                    pseudoStyle.getPropertyValue('-webkit-mask-box-image-source'),
                  ]
                    .map((value) => value.trim())
                    .filter((value) => value && value !== 'none')
                  const boundedUrlMask =
                    maskImages.length > 0 &&
                    maskImages.every((value) => /^url\(\s*["'][^"']+["']\s*\)$/i.test(value)) &&
                    maskClips.length > 0 &&
                    maskClips.every((value) => value === 'border-box') &&
                    maskBorders.length === 0
                  const backgroundLayers = splitCss(pseudoStyle.backgroundImage).map((value) =>
                    value.trim()
                  )
                  const backgroundClips = splitCss(pseudoStyle.backgroundClip).map((value) =>
                    value.trim()
                  )
                  const boundedGradient =
                    backgroundLayers.length === 1 &&
                    /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(
                      backgroundLayers[0] ?? ''
                    ) &&
                    backgroundClips.length > 0 &&
                    backgroundClips.every((value) =>
                      ['border-box', 'padding-box', 'content-box'].includes(value)
                    )
                  const bounded = measurePseudoBox(element, name, (target, pseudoName) => {
                    const candidate = readStyle(target, pseudoName)
                    if (target !== element || pseudoName !== name) return candidate
                    return new Proxy(candidate, {
                      get(styleTarget, property) {
                        if (property === 'mixBlendMode') return 'normal'
                        if (boundedUrlMask && property === 'maskImage') return 'none'
                        if (boundedGradient && property === 'backgroundSize') return 'auto'
                        if (property === 'getPropertyValue') {
                          return (propertyName: string) =>
                            boundedUrlMask && propertyName === '-webkit-mask-image'
                              ? 'none'
                              : styleTarget.getPropertyValue(propertyName)
                        }
                        const value = Reflect.get(styleTarget, property, styleTarget)
                        return typeof value === 'function' ? value.bind(styleTarget) : value
                      },
                    })
                  })
                  if (
                    bounded.status === 'ready' &&
                    samplingRelationToRegions(bounded.rect, sourceRegions) === 'outside'
                  ) {
                    const outsets = {
                      top: Math.max(0, bounds.top - bounded.rect.y),
                      right: Math.max(0, bounded.rect.x + bounded.rect.width - bounds.right),
                      bottom: Math.max(0, bounded.rect.y + bounded.rect.height - bounds.bottom),
                      left: Math.max(0, bounds.left - bounded.rect.x),
                    }
                    const watchRect = {
                      x: bounds.left - outsets.left,
                      y: bounds.top - outsets.top,
                      width: bounds.width + outsets.left + outsets.right,
                      height: bounds.height + outsets.top + outsets.bottom,
                    }
                    if (
                      Object.values(outsets).every(Number.isFinite) &&
                      samplingRelationToRegions(watchRect, sourceRegions) === 'outside'
                    ) {
                      samplingWatches.push({ element, relation: 'outside', outsets })
                      incompleteCapture = true
                      liveGeometry = true
                      return undefined
                    }
                  }
                }
                issues.add(measured.reason)
                if (measured.detail) issues.add(measured.detail)
                return undefined
              }
              if (measured.zIndex !== 0 && !createsStackingContext(element, style, readStyle)) {
                issues.add('Escaping pseudo-element stacking order requires native HTML rendering')
                return undefined
              }
              const pseudoRatio = rasterRatio(
                measured.rect.width,
                measured.rect.height,
                frame.pixelRatio
              )
              const pseudoStyle = measured.style
              const key = [
                measured.rect.width,
                measured.rect.height,
                measured.localSize.width,
                measured.localSize.height,
                measured.scale.x,
                measured.scale.y,
                pseudoRatio,
                pseudoStyle.backgroundColor,
                pseudoStyle.backgroundImage,
                pseudoStyle.backgroundSize,
                pseudoStyle.backgroundPosition,
                pseudoStyle.backgroundRepeat,
                pseudoStyle.paddingTop,
                pseudoStyle.paddingRight,
                pseudoStyle.paddingBottom,
                pseudoStyle.paddingLeft,
                pseudoStyle.maskImage,
                pseudoStyle.maskClip,
                pseudoStyle.maskOrigin,
                pseudoStyle.maskComposite,
                pseudoStyle.maskSize,
                pseudoStyle.maskRepeat,
                pseudoStyle.maskPosition,
                pseudoStyle.maskMode,
                pseudoStyle.getPropertyValue('-webkit-mask-image'),
                pseudoStyle.getPropertyValue('-webkit-mask-clip'),
                pseudoStyle.getPropertyValue('-webkit-mask-origin'),
                pseudoStyle.getPropertyValue('-webkit-mask-composite'),
                pseudoStyle.getPropertyValue('-webkit-mask-size'),
                pseudoStyle.getPropertyValue('-webkit-mask-repeat'),
                pseudoStyle.getPropertyValue('-webkit-mask-position'),
                pseudoStyle.borderWidth,
                pseudoStyle.borderStyle,
                pseudoStyle.borderColor,
                pseudoStyle.borderRadius,
                pseudoStyle.borderTopWidth,
                pseudoStyle.borderRightWidth,
                pseudoStyle.borderBottomWidth,
                pseudoStyle.borderLeftWidth,
                pseudoStyle.borderTopStyle,
                pseudoStyle.borderRightStyle,
                pseudoStyle.borderBottomStyle,
                pseudoStyle.borderLeftStyle,
                pseudoStyle.borderTopColor,
                pseudoStyle.borderRightColor,
                pseudoStyle.borderBottomColor,
                pseudoStyle.borderLeftColor,
                pseudoStyle.borderTopLeftRadius,
                pseudoStyle.borderTopRightRadius,
                pseudoStyle.borderBottomRightRadius,
                pseudoStyle.borderBottomLeftRadius,
              ].join('|')
              const entry = pseudoCache.get(element) ?? {}
              let cached = entry[name]
              if (cached?.key !== key) {
                const painted = paintPseudoBox(element, name, pseudoRatio, readStyle)
                if (painted.status !== 'ready') {
                  if (painted.status === 'unsupported') {
                    issues.add(painted.reason)
                    if (painted.detail) issues.add(painted.detail)
                  }
                  return undefined
                }
                cached = { key, bitmap: painted.bitmap, issues: [] }
                entry[name] = cached
                pseudoCache.set(element, entry)
              }
              return {
                kind: 'pseudo',
                bitmap: cached.bitmap,
                rect: {
                  ...measured.rect,
                  x: measured.rect.x + (geometry.space === 'document' ? frame.scrollX : 0),
                  y: measured.rect.y + (geometry.space === 'document' ? frame.scrollY : 0),
                },
                opacity: measured.opacity,
                z: measured.zIndex,
              }
            }
            const z = (node: Node) => {
              if (!(node instanceof Element)) return 0
              const childStyle = readStyle(node)
              return childStyle.position === 'static' &&
                style.display !== 'flex' &&
                style.display !== 'grid'
                ? 0
                : Number.parseInt(childStyle.zIndex, 10) || 0
            }
            const children: ChildPaint[] = []
            const ellipsis =
              style.textOverflow === 'ellipsis' && element.scrollWidth > element.clientWidth
                ? paintEllipsis(element, frame.pixelRatio)
                : { status: 'none' as const }
            if (ellipsis.status === 'unsupported') issues.add(ellipsis.reason)
            const before = pseudo('::before')
            if (before) children.push(before)
            if (ellipsis.status === 'ready') {
              children.push({
                kind: 'pseudo',
                bitmap: ellipsis.bitmap,
                rect: {
                  ...ellipsis.rect,
                  x: ellipsis.rect.x + (geometry.space === 'document' ? frame.scrollX : 0),
                  y: ellipsis.rect.y + (geometry.space === 'document' ? frame.scrollY : 0),
                },
                opacity: 1,
                z: 0,
              })
            } else {
              for (const node of element.childNodes) {
                if (node instanceof Element && shouldSkipCapture(node)) continue
                children.push({ kind: 'node', node, z: z(node) })
              }
            }
            const after = pseudo('::after')
            if (after) children.push(after)
            children.sort((a, b) => a.z - b.z)
            for (const child of children) {
              if (child.kind === 'pseudo') {
                items.push({
                  kind: 'sprite',
                  ...base(child.rect, {
                    ...childrenGeometry,
                    opacity: geometry.opacity * child.opacity,
                  }),
                  bitmap: child.bitmap,
                })
              } else if (child.node instanceof Text) text(child.node, element, childrenGeometry)
              else if (child.node instanceof Element) walk(child.node, childrenGeometry)
            }
          }
          stacking.flush(element)
        } finally {
          if (subtreeMask) {
            const paints = items.slice(groupStart)
            const safe =
              paints.every((item) => item.kind === 'sprite' || item.kind === 'solid') &&
              !targets.slice(targetStart).some(focusVisibleAffectsGlass)
            const group = safe
              ? opacityGroups.compose({
                  owner: element,
                  items: paints,
                  inheritedOpacity: 1,
                  groupOpacity: 1,
                  frame,
                  preferGpu: true,
                  preserveFlatOpacities: true,
                })
              : { status: 'unsupported' as const, reason: 'dynamic or nested masked paint' }
            if (group.status === 'ready') {
              const item = group.item
              const child = item.kind === 'sprite' ? { ...item, opacity: 1 } : undefined
              if (child) {
                delete child.clip
                delete child.clips
              }
              items.splice(
                groupStart,
                items.length - groupStart,
                item.kind === 'opacity-group'
                  ? { ...item, mask: subtreeMask }
                  : {
                      ...item,
                      kind: 'opacity-group',
                      items: child ? [child] : [],
                      mask: subtreeMask,
                    }
              )
            } else if (group.status === 'unsupported') issues.add(maskError)
          }
          if (ownOpacity < 1) {
            const nested = inherited.opacity < 1
            const focused = targets.slice(targetStart).some(focusVisibleAffectsGlass)
            const paints = items.slice(groupStart)
            const outside =
              !focused &&
              !!sourceRegions?.length &&
              paints.length > 0 &&
              paints.every(
                (paint) =>
                  (paint.kind === 'sprite' || paint.kind === 'solid') &&
                  sceneSamplingRelation(paint.rect, paint.space, frame, sourceRegions) === 'outside'
              )
            // Keep complete groups when building a reusable scroll capture. A live frame
            // can omit isolated paints, including their shadows, before rasterizing them.
            const defer = outside && (nested || !fixedContainer)
            const input = {
              owner: element,
              items: paints,
              inheritedOpacity: inherited.opacity,
              groupOpacity: ownOpacity,
              frame,
            }
            const group = (() => {
              if (defer) return { status: 'deferred' as const }
              if (focused) return { status: 'unsupported' as const, reason: 'visible focus' }
              if (!nested) return opacityGroups.compose(input)
              if (sourceRegions?.length && !inherited.masked)
                return opacityGroups.compose({ ...input, bakeOpacity: true })
              if (samplingRegion && !validSamplingRegion(samplingRegion))
                return { status: 'unsupported' as const, reason: 'invalid sampling region' }
              return opacityGroups.composeNestedStatic({ ...input, focused })
            })()
            if (group.status === 'ready')
              items.splice(groupStart, items.length - groupStart, group.item)
            else if (
              group.status === 'deferred' ||
              (group.status === 'unsupported' &&
                group.reason === 'Opacity group has an ambiguous nested clip' &&
                outside)
            ) {
              items.length = groupStart
              incompleteCapture = true
              liveGeometry = true
            } else if (group.status === 'unsupported') {
              issues.add('CSS group opacity requires native HTML rendering')
              issues.add(`CSS group opacity: ${group.reason}`)
              if (shadowPaintCount > shadowStart)
                issues.add('CSS box shadows with opacity require native HTML rendering')
            }
          }
        }
      }

      walk(root, {
        space: isolatedGeometry?.space ?? 'document',
        scaleX: isolatedGeometry?.scaleX ?? 1,
        scaleY: isolatedGeometry?.scaleY ?? 1,
        opacity: 1,
        brightness: 1,
        filtered: false,
        transformed: false,
      })
      const focused = targets.find(focusVisibleAffectsGlass)
      if (focused) {
        const { rect, space } = focused
        const edges: SceneRect[] = [
          { x: rect.x - 3, y: rect.y - 3, width: rect.width + 6, height: 2 },
          { x: rect.x - 3, y: rect.y + rect.height + 1, width: rect.width + 6, height: 2 },
          { x: rect.x - 3, y: rect.y - 3, width: 2, height: rect.height + 6 },
          { x: rect.x + rect.width + 1, y: rect.y - 3, width: 2, height: rect.height + 6 },
        ]
        edges.forEach((edge) =>
          items.push({
            kind: 'solid',
            rect: edge,
            space,
            opacity: 1,
            ...(focused.brightness !== undefined ? { brightness: focused.brightness } : {}),
            radius: 1,
            color: [0.55, 0.86, 1, 1],
          })
        )
      }
      assets.end()
      for (const [owner, capture] of blurredGroupCompilers) {
        if (!usedBlurredGroupCompilers.has(owner)) {
          clearBlurredGroupCache(owner, capture.compiler)
          capture.compiler.dispose()
          blurredGroupCompilers.delete(owner)
        }
      }
      for (const key of mapBitmaps.keys()) {
        if (!usedMapKeys.has(key)) mapBitmaps.delete(key)
      }
      const certifyScrollTranslation = (): boolean => {
        if (
          issues.size ||
          incompleteCapture ||
          !fixedContainer?.isConnected ||
          fixedContainer === root ||
          !root.contains(fixedContainer) ||
          !glasses.size ||
          [...glasses.keys()].some((pane) => !pane.isConnected || !fixedContainer.contains(pane)) ||
          !validSamplingRegion(samplingRegion) ||
          (samplingRegions !== undefined &&
            (!samplingRegions.length ||
              samplingRegions.some((region) => !validSamplingRegion(region)))) ||
          !sourceRegions?.length ||
          sourceRegions.some((region) => !validSamplingRegion(region)) ||
          (document.fullscreenElement && root.contains(document.fullscreenElement))
        )
          return false
        try {
          if (readStyle(fixedContainer).position !== 'fixed') return false
          // Regional paint culling can omit sticky/fixed nodes. Check the whole
          // DOM using this compile's styles before certifying pure translation.
          for (const element of [root, ...Array.from(root.querySelectorAll('*'))]) {
            if (
              shouldSkipCapture(element) ||
              omitted.has(element.tagName) ||
              element.hasAttribute('data-liquid-glass-scene-canvas') ||
              element.classList.contains('liquid-glass-scene__canvas') ||
              (!(element instanceof HTMLElement) && !(element instanceof SVGSVGElement))
            )
              continue
            if (
              element.shadowRoot ||
              (element !== root && element.hasAttribute('data-liquid-glass-scene')) ||
              element.hasAttribute('popover') ||
              (element.tagName === 'DIALOG' && element.hasAttribute('open'))
            )
              return false
            const baseStyle = readStyle(element)
            if (
              baseStyle.display === 'none' ||
              element.hasAttribute('hidden') ||
              Number.parseFloat(baseStyle.opacity) === 0 ||
              isEmptyLegacyClip(baseStyle) ||
              /^inset\(50%\)$/.test(baseStyle.clipPath)
            )
              continue
            const inFixedBranch = fixedContainer.contains(element)
            for (const pseudo of [undefined, '::before', '::after']) {
              const style = readStyle(element, pseudo)
              if (pseudo && (!style.content || ['none', 'normal'].includes(style.content))) continue
              if (
                style.position === 'sticky' ||
                (style.position === 'fixed' && !inFixedBranch) ||
                (style.containerType && style.containerType !== 'normal') ||
                style.contentVisibility === 'auto' ||
                style.backgroundAttachment
                  .split(',')
                  .some((value) => value.trim() && value.trim() !== 'scroll') ||
                (inFixedBranch &&
                  hasBackdropFilter(style) &&
                  !(element instanceof HTMLElement && glasses.has(element)))
              )
                return false
            }
          }
          return items.every((item) => {
            const paints = item.kind === 'opacity-group' ? item.items : [item]
            if (
              item.kind === 'opacity-group' &&
              (item.items.some((paint) => paint.space !== item.space) ||
                (item.mask && item.mask.space !== item.space))
            )
              return false
            return paints.every((paint) => paint.kind !== 'backdrop' || paint.space === 'document')
          })
        } catch {
          return false
        }
      }
      return {
        scene: {
          background: readColor(background),
          items,
          ...(samplingRegion ? { samplingRegion } : {}),
          ...(samplingRegions ? { samplingRegions } : {}),
          ...(sourceRegions ? { renderRegions: sourceRegions } : {}),
        },
        targets,
        issues: Array.from(issues),
        liveGeometry,
        ...(certifyScrollTranslation() ? { scrollTranslationSafe: true } : {}),
        samplingWatches,
        media,
      }
    },
    dispose() {
      disposed = true
      fonts?.removeEventListener('loadingdone', onFontsChanged)
      fonts?.removeEventListener('loadingerror', onFontsChanged)
      assets.dispose()
      blurredGroupCompilers.forEach((capture, owner) => {
        clearBlurredGroupCache(owner, capture.compiler)
        capture.compiler.dispose()
      })
      blurredGroupCompilers.clear()
      opacityGroups.dispose()
      mapBitmaps.clear()
    },
  }
}

function hasBoxPaint(style: CSSStyleDeclaration, color: (value: string) => readonly number[]) {
  return (
    (color(style.backgroundColor)[3] ?? 0) > 0 ||
    style.backgroundImage !== 'none' ||
    [
      style.borderTopWidth,
      style.borderRightWidth,
      style.borderBottomWidth,
      style.borderLeftWidth,
    ].some((value) => Number.parseFloat(value) > 0)
  )
}

function inspectUnsupported(
  element: HTMLElement | SVGSVGElement,
  style: CSSStyleDeclaration,
  issues: Set<string>,
  filter: Filter
) {
  if (
    element instanceof HTMLIFrameElement ||
    element instanceof HTMLObjectElement ||
    element instanceof HTMLEmbedElement
  )
    issues.add('Embedded documents require native HTML rendering')
  if (isDeferrableActiveEditor(element)) issues.add(activeEditingError)
  else if (
    element instanceof HTMLInputElement &&
    editableInputTypes.has(element.type) &&
    document.activeElement === element
  )
    issues.add(activeEditingError)
  if (filter.kind === 'unsupported' || hasBackdropFilter(style)) issues.add(filterError)
  if (style.textShadow !== 'none') issues.add(textShadowError)
  const textStrokeWidth = style.getPropertyValue('-webkit-text-stroke-width').trim()
  if (
    textStrokeWidth &&
    (!Number.isFinite(Number.parseFloat(textStrokeWidth)) || Number.parseFloat(textStrokeWidth) > 0)
  )
    issues.add(textStrokeError)
  if (style.borderImageSource !== 'none')
    issues.add('CSS border images require native HTML rendering')
  if (style.backgroundBlendMode.split(',').some((value) => value.trim() !== 'normal'))
    issues.add('Background blending requires native HTML rendering')
  if (style.perspective !== 'none') issues.add('CSS perspective requires native HTML rendering')
  if (style.display === 'list-item' && style.listStyleType !== 'none')
    issues.add('Native list markers require HTML rendering')
  if ((style.clipPath && style.clipPath !== 'none') || hasMaskImage(style)) issues.add(maskError)
  if (
    (style.position === 'absolute' || style.position === 'fixed') &&
    style.clip &&
    style.clip !== 'auto'
  )
    issues.add('CSS clip requires native HTML rendering')
  if (style.mixBlendMode !== 'normal') issues.add('CSS blend modes require native HTML rendering')
  if (style.backgroundClip === 'text' || style.backgroundAttachment === 'fixed')
    issues.add(clippedBackgroundError)
  if (
    !(element instanceof HTMLElement) ||
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  ) {
    if (style.textOverflow === 'ellipsis' && element.scrollWidth > element.clientWidth)
      issues.add('Ellipsized controls require native HTML rendering')
  }
  if (
    (style.rotate && style.rotate !== 'none') ||
    (style.scale && style.scale !== 'none') ||
    !isSupportedIndividualTranslate(style.translate)
  )
    issues.add(individualTransformError)
  if (element.shadowRoot) issues.add('Shadow DOM content requires native HTML rendering')
  if (style.writingMode !== 'horizontal-tb')
    issues.add('Vertical text requires native HTML rendering')
}

function hasBackdropFilter(style: CSSStyleDeclaration): boolean {
  return Boolean(backdropFilterValue(style))
}

function hasMaskImage(style: CSSStyleDeclaration): boolean {
  const standard = style.maskImage?.trim()
  const prefixed = style.getPropertyValue('-webkit-mask-image').trim()
  return Boolean((standard && standard !== 'none') || (prefixed && prefixed !== 'none'))
}

function backdropFilterValue(style: CSSStyleDeclaration): string {
  const standard = style.backdropFilter?.trim()
  const prefixed = style.getPropertyValue('-webkit-backdrop-filter').trim()
  if (standard && standard !== 'none') {
    if (prefixed && prefixed !== 'none' && prefixed !== standard)
      return 'unsupported backdrop-filter'
    return standard
  }
  return prefixed === 'none' ? '' : prefixed
}

function createsStackingContext(
  element: Element,
  style: CSSStyleDeclaration,
  readStyle: StyleReader = getComputedStyle
): boolean {
  const parentDisplay = element.parentElement ? readStyle(element.parentElement).display : ''
  const positioned = style.position !== 'static'
  const flexOrGridItem = parentDisplay.includes('flex') || parentDisplay.includes('grid')
  return (
    style.isolation === 'isolate' ||
    style.position === 'fixed' ||
    style.position === 'sticky' ||
    ((positioned || flexOrGridItem) && style.zIndex !== 'auto') ||
    Number.parseFloat(style.opacity) < 1 ||
    style.transform !== 'none' ||
    Boolean(style.translate && style.translate !== 'none') ||
    Boolean(style.rotate && style.rotate !== 'none') ||
    Boolean(style.scale && style.scale !== 'none') ||
    style.filter !== 'none' ||
    hasBackdropFilter(style) ||
    style.perspective !== 'none' ||
    style.mixBlendMode !== 'normal' ||
    style.clipPath !== 'none' ||
    hasMaskImage(style) ||
    /(?:^|\s)(?:paint|layout|strict|content)(?:\s|$)/.test(style.contain) ||
    style.willChange
      .split(',')
      .some((value) => ['transform', 'opacity', 'filter', 'perspective'].includes(value.trim()))
  )
}

function inspectStackingOrder(
  element: Element,
  style: CSSStyleDeclaration,
  root: HTMLElement,
  issues: Set<string>,
  readRect: (element: Element) => DOMRect,
  readStyle: StyleReader,
  hasOverlappingDescendant: (
    element: Element,
    target: { left: number; top: number; right: number; bottom: number }
  ) => boolean,
  readOrderedChildren: (element: Element) => { children: Element[]; levels: Map<Element, number> },
  readBoundedPaintRect: (element: Element) => SceneRect | null,
  outsideClippedStacking: () => boolean,
  markLiveGeometry: () => void
) {
  const parent = element.parentElement
  if (element === root || !parent || parent === root || style.zIndex === 'auto') return
  const parentStyle = readStyle(parent)
  const parentLayout = parentStyle.display
  if (
    style.position === 'static' &&
    !parentLayout.includes('flex') &&
    !parentLayout.includes('grid')
  )
    return
  const zIndex = Number.parseInt(style.zIndex, 10) || 0
  if (!zIndex || createsStackingContext(parent, parentStyle, readStyle)) return
  // The compiler paints sibling subtrees atomically. A positioned descendant of
  // a non-stacking ancestor participates in a more distant stacking context and
  // may need to interleave with an uncle's paint. Preserve HTML when that order
  // cannot be represented by this traversal instead of silently covering it.
  if (zIndex < 0) {
    issues.add('Escaping negative stacking order requires native HTML rendering')
    return
  }
  if (outsideClippedStacking()) return
  const clipped = readBoundedPaintRect(element)
  if (clipped) markLiveGeometry()
  const raw = readRect(element)
  const bounds = clipped
    ? {
        left: clipped.x,
        top: clipped.y,
        right: clipped.x + clipped.width,
        bottom: clipped.y + clipped.height,
      }
    : raw
  const overlaps = (other: Element) => {
    const candidate = readRect(other)
    return (
      candidate.width > 0 &&
      candidate.height > 0 &&
      bounds.left < candidate.right &&
      bounds.right > candidate.left &&
      bounds.top < candidate.bottom &&
      bounds.bottom > candidate.top
    )
  }
  let branch: Element = parent
  while (branch !== root && branch.parentElement) {
    const container = branch.parentElement
    const containerStyle = readStyle(container)
    const { children: siblings, levels } = readOrderedChildren(container)
    const level = (child: Element) => levels.get(child) ?? 0
    const index = siblings.indexOf(branch)
    for (let i = index + 1; i < siblings.length; i += 1) {
      const sibling = siblings[i]
      if (!sibling || level(sibling) >= zIndex || readStyle(sibling).visibility !== 'visible')
        continue
      if (overlaps(sibling) || hasOverlappingDescendant(sibling, bounds)) {
        issues.add('Escaping descendant stacking order requires native HTML rendering')
        return
      }
    }
    if (container === root || createsStackingContext(container, containerStyle, readStyle)) return
    branch = container
  }
}
