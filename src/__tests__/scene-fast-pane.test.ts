import { afterEach, describe, expect, it, vi } from 'vitest'
import { patchFastClipScene, patchFastPaneScene } from '../scene/fast-pane'
import { GLASS_STUDIO_DEFAULTS } from '../studio-props'
import type { CompiledScene, GlassOptions, SceneClip, SceneItem } from '../scene/types'

function options(overrides: Partial<GlassOptions> = {}): GlassOptions {
  return {
    radius: 9999,
    displacement: [-180, -180, -180],
    blur: 1,
    saturation: 1.8,
    color: '#fff',
    opacity: 0.93,
    thickness: 20,
    magnification: 1,
    ...overrides,
  }
}

function compiledWith(owner: Element): CompiledScene {
  const item = {
    kind: 'glass',
    rect: { x: 0, y: 0, width: 40, height: 20 },
    space: 'viewport',
    opacity: 1,
    radius: 10,
    displacement: [-180, -180, -180],
    blur: 1,
    saturation: 1.8,
    tint: [1, 1, 1, 0.9],
    owner,
  } satisfies SceneItem
  return {
    scene: { background: [0, 0, 0, 1], items: [item] },
    targets: [],
    issues: [],
    liveGeometry: false,
    media: [],
  }
}

describe('fast pane scene patch', () => {
  afterEach(() => {
    document.body.replaceChildren()
    vi.restoreAllMocks()
  })

  it('updates pane rectangle, radius and optics in place', () => {
    const element = document.createElement('div')
    document.body.append(element)
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(12, 34, 60, 30))
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      transform: 'translateX(10px)',
      color: '#fff',
      getPropertyValue: () => '',
    } as unknown as CSSStyleDeclaration)
    const compiled = compiledWith(element)
    const studio = { ...GLASS_STUDIO_DEFAULTS, refThickness: 5, refDistance: 0.004 }
    const updated = patchFastPaneScene(compiled, element, options({ studio }), {
      scrollX: 0,
      scrollY: 0,
      pixelRatio: 2,
    })
    expect(updated).not.toBeNull()
    expect(updated).not.toBe(compiled)
    const item = updated?.scene.items[0]
    if (!item || item.kind !== 'glass') throw new Error('Expected glass item')
    expect(item.rect).toEqual({ x: 12, y: 34, width: 60, height: 30 })
    expect(item.radius).toBe((Math.min(60, 30) * 0.5 * studio.shapeRadius) / 100)
    expect(item.studio?.refThickness).toBe(5)
    expect(item.tint[3]).toBeCloseTo(0.93)
    expect(compiled.scene.items[0]).not.toBe(item)
  })

  it('returns null when no marked owner is present', () => {
    const element = document.createElement('div')
    const other = document.createElement('div')
    const compiled = compiledWith(other)
    expect(
      patchFastPaneScene(compiled, element, options(), { scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBeNull()
  })

  it('returns null for scenes that need region or scroll-translation certification', () => {
    const element = document.createElement('div')
    document.body.append(element)
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 20, 20))
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      transform: 'none',
      color: '#fff',
      getPropertyValue: () => '',
    } as unknown as CSSStyleDeclaration)
    const regioned = compiledWith(element)
    regioned.scene = {
      ...regioned.scene,
      renderRegions: [{ x: 0, y: 0, width: 100, height: 100 }],
    }
    expect(
      patchFastPaneScene(regioned, element, options(), { scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBeNull()
    const certified = compiledWith(element)
    certified.scrollTranslationSafe = true
    expect(
      patchFastPaneScene(certified, element, options(), { scrollX: 0, scrollY: 0, pixelRatio: 1 })
    ).toBeNull()
  })

  it('returns null for scaled transforms and zero rectangles', () => {
    const element = document.createElement('div')
    document.body.append(element)
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 20, 20))
    const style = vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      transform: 'scaleX(1.2)',
      color: '#fff',
      getPropertyValue: () => '',
    } as unknown as CSSStyleDeclaration)
    expect(
      patchFastPaneScene(compiledWith(element), element, options(), {
        scrollX: 0,
        scrollY: 0,
        pixelRatio: 1,
      })
    ).toBeNull()
    style.mockReturnValue({
      transform: 'translateX(0px)',
      color: '#fff',
      getPropertyValue: () => '',
    } as unknown as CSSStyleDeclaration)
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 0, 0))
    expect(
      patchFastPaneScene(compiledWith(element), element, options(), {
        scrollX: 0,
        scrollY: 0,
        pixelRatio: 1,
      })
    ).toBeNull()
  })

  it('updates fast clip rectangles and radius without recompiling', () => {
    const clipOwner = document.createElement('div')
    document.body.append(clipOwner)
    vi.spyOn(clipOwner, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 12, 60, 30))
    const compiled: CompiledScene = {
      scene: {
        background: [0, 0, 0, 1],
        items: [
          {
            kind: 'sprite',
            rect: { x: 0, y: 0, width: 10, height: 10 },
            space: 'viewport',
            opacity: 1,
            bitmap: document.createElement('canvas'),
            clips: [
              {
                rect: { x: 0, y: 0, width: 20, height: 20 },
                space: 'viewport',
                radius: 10,
                owner: clipOwner,
              },
            ],
          },
          {
            kind: 'opacity-group',
            rect: { x: 0, y: 0, width: 80, height: 80 },
            space: 'viewport',
            opacity: 0.5,
            items: [
              {
                kind: 'sprite',
                rect: { x: 0, y: 0, width: 5, height: 5 },
                space: 'viewport',
                opacity: 1,
                bitmap: document.createElement('canvas'),
                clips: [
                  {
                    rect: { x: 0, y: 0, width: 20, height: 20 },
                    space: 'viewport',
                    radius: 10,
                    owner: clipOwner,
                  },
                ],
              },
            ],
          },
        ],
      },
      targets: [],
      issues: [],
      liveGeometry: false,
      media: [],
    }
    const updated = patchFastClipScene(compiled, [clipOwner], {
      scrollX: 0,
      scrollY: 0,
      pixelRatio: 1,
    })
    expect(updated).not.toBeNull()
    const first = updated?.scene.items[0]
    if (!first || first.kind !== 'sprite') throw new Error('Expected sprite')
    expect(first.clips?.[0]?.rect).toEqual({ x: 40, y: 12, width: 60, height: 30 })
    expect(first.clips?.[0]?.radius).toBe(15)
    const group = updated?.scene.items[1]
    if (!group || group.kind !== 'opacity-group') throw new Error('Expected group')
    const child = group.items[0]
    if (!child || child.kind !== 'sprite') throw new Error('Expected nested sprite')
    expect(child.clips?.[0]?.rect.x).toBe(40)
  })

  it('updates multiple fast clip owners across nested opacity groups', () => {
    const firstOwner = document.createElement('div')
    const secondOwner = document.createElement('div')
    document.body.append(firstOwner, secondOwner)
    vi.spyOn(firstOwner, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 40, 20))
    vi.spyOn(secondOwner, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 50, 60, 30))
    const clip = (owner: Element): SceneClip => ({
      rect: { x: 0, y: 0, width: 20, height: 20 },
      space: 'document',
      radius: 10,
      owner,
    })
    const compiled: CompiledScene = {
      scene: {
        background: [0, 0, 0, 1],
        items: [
          {
            kind: 'sprite',
            rect: { x: 0, y: 0, width: 10, height: 10 },
            space: 'viewport',
            opacity: 1,
            bitmap: document.createElement('canvas'),
            clips: [clip(firstOwner), clip(secondOwner)],
          },
          {
            kind: 'opacity-group',
            rect: { x: 0, y: 0, width: 100, height: 100 },
            space: 'viewport',
            opacity: 0.5,
            items: [
              {
                kind: 'sprite',
                rect: { x: 0, y: 0, width: 10, height: 10 },
                space: 'viewport',
                opacity: 1,
                bitmap: document.createElement('canvas'),
                clip: clip(secondOwner),
              },
            ],
          },
        ],
      },
      targets: [],
      issues: [],
      liveGeometry: false,
      media: [],
    }
    const updated = patchFastClipScene(compiled, [firstOwner, secondOwner], {
      scrollX: 5,
      scrollY: 7,
      pixelRatio: 1,
    })
    expect(updated).not.toBeNull()
    const sprite = updated?.scene.items[0]
    if (!sprite || sprite.kind !== 'sprite') throw new Error('Expected sprite')
    expect(sprite.clips?.map((entry) => entry.rect)).toEqual([
      { x: 15, y: 17, width: 40, height: 20 },
      { x: 85, y: 57, width: 60, height: 30 },
    ])
    expect(sprite.clips?.map((entry) => entry.radius)).toEqual([10, 15])
    const group = updated?.scene.items[1]
    if (!group || group.kind !== 'opacity-group') throw new Error('Expected group')
    const child = group.items[0]
    if (!child || child.kind !== 'sprite') throw new Error('Expected nested sprite')
    expect(child.clip?.rect).toEqual({ x: 85, y: 57, width: 60, height: 30 })
    expect(patchFastClipScene(updated!, [], { scrollX: 0, scrollY: 0, pixelRatio: 1 })).toBeNull()
  })

  it('updates glass items nested in an opacity group and keeps other items intact', () => {
    const element = document.createElement('div')
    document.body.append(element)
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(5, 6, 20, 10))
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      transform: 'none',
      color: '#fff',
      getPropertyValue: () => '',
    } as unknown as CSSStyleDeclaration)
    const compiled = compiledWith(element)
    const glass = compiled.scene.items[0]
    if (!glass || glass.kind !== 'glass') throw new Error('Missing glass')
    const sprite = {
      kind: 'sprite',
      rect: { x: 0, y: 0, width: 5, height: 5 },
      space: 'viewport',
      opacity: 1,
      bitmap: document.createElement('canvas'),
    } satisfies SceneItem
    compiled.scene = {
      ...compiled.scene,
      items: [sprite, { kind: 'opacity-group', rect: { x: 0, y: 0, width: 50, height: 50 }, space: 'viewport', opacity: 0.5, items: [glass] }],
    }
    const updated = patchFastPaneScene(compiled, element, options(), {
      scrollX: 0,
      scrollY: 0,
      pixelRatio: 1,
    })
    expect(updated).not.toBeNull()
    expect(updated?.scene.items[0]).toBe(sprite)
    const group = updated?.scene.items[1]
    if (!group || group.kind !== 'opacity-group') throw new Error('Expected opacity group')
    expect(group.items[0]?.kind).toBe('glass')
    expect(group.items[0]?.rect.width).toBe(20)
  })
})
