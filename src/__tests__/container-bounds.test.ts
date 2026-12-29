import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  measureContainerPaintBounds,
  planContainerRegionSnapshot,
  planRegionSnapshot,
  type ContainerBoundsOptions,
  type ContainerBoundsStyle,
} from '../container-bounds'

function defaultStyle(overrides: ContainerBoundsStyle = {}): ContainerBoundsStyle {
  return {
    overflowX: 'visible',
    overflowY: 'visible',
    boxShadow: 'none',
    textShadow: 'none',
    outlineStyle: 'none',
    outlineWidth: '0px',
    outlineOffset: '0px',
    color: 'rgb(0, 0, 0)',
    transform: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    perspective: 'none',
    transformStyle: 'flat',
    filter: 'none',
    backdropFilter: 'none',
    visibility: 'visible',
    display: 'block',
    position: 'static',
    contain: 'none',
    willChange: 'auto',
    getPropertyValue: (name) => (name === '-webkit-backdrop-filter' ? 'none' : ''),
    ...overrides,
  }
}

function rect(x: number, y: number, width: number, height: number) {
  return new DOMRect(x, y, width, height)
}

function measure(
  root: HTMLElement,
  rects: Map<Element, DOMRect>,
  styles: Map<Element, ContainerBoundsStyle> = new Map(),
  budget?: ContainerBoundsOptions['budget']
) {
  return measureContainerPaintBounds(root, {
    ...(budget === undefined ? {} : { budget }),
    readRect: (element) => rects.get(element) ?? new DOMRect(0, 0, 0, 0),
    readStyle: (element) => styles.get(element) ?? defaultStyle(),
  })
}

function tree(rects: Map<Element, DOMRect>, ...children: HTMLElement[]) {
  const root = document.createElement('div')
  for (const child of children) root.append(child)
  document.body.append(root)
  return root
}

function child() {
  return document.createElement('span')
}

describe('container paint bounds', () => {
  afterEach(() => {
    document.body.replaceChildren()
    vi.restoreAllMocks()
  })

  it('returns the border box when descendant paint stays inside', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(50, 60, 50, 30)],
    ])
    expect(measure(root, rects)).toEqual({
      rect: { x: 30, y: 40, width: 200, height: 100 },
      source: 'border-box',
      clipped: false,
      status: 'ready',
    })
  })

  it('unions an overflowing badge under visible overflow', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(210, 30, 60, 40)],
    ])
    expect(measure(root, rects)).toEqual({
      rect: { x: 30, y: 30, width: 240, height: 110 },
      source: 'paint-bounds',
      clipped: false,
      status: 'ready',
    })
  })

  it('keeps border-box bounds under root overflow hidden', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(210, 30, 60, 40)],
    ])
    const styles = new Map<Element, ContainerBoundsStyle>([
      [root, defaultStyle({ overflowX: 'hidden', overflowY: 'hidden' })],
    ])
    expect(measure(root, rects, styles)).toEqual({
      rect: { x: 30, y: 40, width: 200, height: 100 },
      source: 'border-box',
      clipped: true,
      status: 'ready',
    })
  })

  it('clips only the hidden axis', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(210, 20, 60, 40)],
    ])
    const styles = new Map<Element, ContainerBoundsStyle>([
      [root, defaultStyle({ overflowX: 'hidden', overflowY: 'visible' })],
    ])
    expect(measure(root, rects, styles)).toEqual({
      rect: { x: 30, y: 20, width: 200, height: 120 },
      source: 'paint-bounds',
      clipped: true,
      status: 'ready',
    })
  })

  it('clips descendant paint at an inner overflow wrapper', () => {
    const badge = child()
    const wrapper = document.createElement('div')
    wrapper.append(badge)
    const root = tree(new Map(), wrapper)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [wrapper, rect(40, 50, 100, 80)],
      [badge, rect(100, 60, 80, 20)],
    ])
    const styles = new Map<Element, ContainerBoundsStyle>([
      [wrapper, defaultStyle({ overflowX: 'hidden', overflowY: 'hidden' })],
    ])
    expect(measure(root, rects, styles)).toEqual({
      rect: { x: 30, y: 40, width: 200, height: 100 },
      source: 'border-box',
      clipped: true,
      status: 'ready',
    })
  })

  it('clips paint at a scrollport ancestor', () => {
    const item = child()
    const scroller = document.createElement('div')
    scroller.append(item)
    const root = tree(new Map(), scroller)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 300, 200)],
      [scroller, rect(40, 50, 100, 80)],
      [item, rect(120, 60, 60, 20)],
    ])
    const styles = new Map<Element, ContainerBoundsStyle>([
      [scroller, defaultStyle({ overflowX: 'auto', overflowY: 'auto' })],
    ])
    expect(measure(root, rects, styles)).toEqual({
      rect: { x: 30, y: 40, width: 300, height: 200 },
      source: 'border-box',
      clipped: true,
      status: 'ready',
    })
  })

  it('includes fixed paint outside a scroll wrapper and sticky paint at its stuck rect', () => {
    const fixed = child()
    const wrapper = document.createElement('div')
    wrapper.append(fixed)
    const root = tree(new Map(), wrapper)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 300, 200)],
      [wrapper, rect(40, 50, 100, 100)],
      [fixed, rect(320, 230, 40, 30)],
    ])
    const styles = new Map<Element, ContainerBoundsStyle>([
      [wrapper, defaultStyle({ overflowX: 'hidden', overflowY: 'hidden' })],
      [fixed, defaultStyle({ position: 'fixed' })],
    ])
    expect(measure(root, rects, styles)).toEqual({
      rect: { x: 30, y: 40, width: 330, height: 220 },
      source: 'paint-bounds',
      clipped: false,
      status: 'ready',
    })

    const stickyRoot = tree(new Map())
    const sticky = child()
    stickyRoot.append(sticky)
    const stickyRects = new Map<Element, DOMRect>([
      [stickyRoot, rect(30, 40, 200, 100)],
      [sticky, rect(220, 130, 30, 20)],
    ])
    const stickyStyles = new Map<Element, ContainerBoundsStyle>([
      [sticky, defaultStyle({ position: 'sticky' })],
    ])
    expect(measure(stickyRoot, stickyRects, stickyStyles)).toEqual({
      rect: { x: 30, y: 40, width: 220, height: 110 },
      source: 'paint-bounds',
      clipped: false,
      status: 'ready',
    })
  })

  it('expands for a proven box shadow outset', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(190, 120, 40, 20)],
    ])
    const styles = new Map<Element, ContainerBoundsStyle>([
      [badge, defaultStyle({ boxShadow: '10px 5px 2px black' })],
    ])
    expect(measure(root, rects, styles).rect).toEqual({ x: 30, y: 40, width: 216, height: 111 })
  })

  it('expands for a proven outline outset and falls back for outline auto', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(35, 60, 20, 20)],
    ])
    const styles = new Map<Element, ContainerBoundsStyle>([
      [
        badge,
        defaultStyle({ outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '3px' }),
      ],
    ])
    expect(measure(root, rects, styles).rect).toEqual({ x: 28, y: 40, width: 202, height: 100 })

    const autoStyles = new Map<Element, ContainerBoundsStyle>([
      [
        badge,
        defaultStyle({ outlineStyle: 'auto', outlineWidth: '2px', outlineOffset: '0px' }),
      ],
    ])
    expect(measure(root, rects, autoStyles)).toEqual({
      rect: { x: 30, y: 40, width: 200, height: 100 },
      source: 'border-box',
      clipped: false,
      status: 'unsupported',
      reason: 'Unproven outline',
    })
  })

  it('keeps the root shadow outside root overflow hidden', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(50, 60, 20, 20)],
    ])
    const styles = new Map<Element, ContainerBoundsStyle>([
      [
        root,
        defaultStyle({
          overflowX: 'hidden',
          overflowY: 'hidden',
          boxShadow: '0px 10px 0px black',
        }),
      ],
    ])
    expect(measure(root, rects, styles)).toEqual({
      rect: { x: 28, y: 40, width: 204, height: 112 },
      source: 'paint-bounds',
      clipped: true,
      status: 'ready',
    })
  })

  it('uses transformed border boxes and scales shadow outsets', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const styles = new Map<Element, ContainerBoundsStyle>([
      [badge, defaultStyle({ transform: 'rotate(45deg)' })],
    ])
    const rotated = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(20, 30, 80, 60)],
    ])
    expect(measure(root, rotated, styles).rect).toEqual({ x: 20, y: 30, width: 210, height: 110 })

    const scaledStyles = new Map<Element, ContainerBoundsStyle>([
      [badge, defaultStyle({ transform: 'scale(2)', boxShadow: '5px 0px 0px black' })],
    ])
    const scaled = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(200, 60, 80, 40)],
    ])
    expect(measure(root, scaled, scaledStyles).rect).toEqual({
      x: 30,
      y: 40,
      width: 264,
      height: 100,
    })

    const threeDimensional = new Map<Element, ContainerBoundsStyle>([
      [badge, defaultStyle({ transform: 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)' })],
    ])
    expect(measure(root, rotated, threeDimensional)).toMatchObject({
      rect: { x: 30, y: 40, width: 200, height: 100 },
      source: 'border-box',
      status: 'unsupported',
      reason: 'Unproven transform',
    })
  })

  it('reports a proven union over the pixel budget without clipping it to the border box', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const rects = new Map<Element, DOMRect>([
      [root, rect(0, 0, 200, 100)],
      [badge, rect(2000, 40, 300, 50)],
    ])
    expect(measure(root, rects)).toEqual({
      rect: { x: 0, y: 0, width: 2300, height: 100 },
      source: 'paint-bounds',
      clipped: false,
      status: 'unsupported',
      reason: 'Pixel budget',
    })
  })

  it('enforces the node budget before measuring descendants', () => {
    const root = tree(
      new Map(),
      child(),
      child(),
      child(),
      child()
    )
    const rects = new Map<Element, DOMRect>([[root, rect(0, 0, 200, 100)]])
    expect(measure(root, rects, new Map(), { maxNodes: 3 })).toMatchObject({
      rect: { x: 0, y: 0, width: 200, height: 100 },
      source: 'border-box',
      status: 'unsupported',
      reason: 'Node budget',
    })
  })

  it('falls back to the border box for unproven filter paint', () => {
    const badge = child()
    const root = tree(new Map(), badge)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [badge, rect(210, 30, 60, 40)],
    ])
    const styles = new Map<Element, ContainerBoundsStyle>([
      [badge, defaultStyle({ filter: 'blur(2px)' })],
    ])
    expect(measure(root, rects, styles)).toEqual({
      rect: { x: 30, y: 40, width: 200, height: 100 },
      source: 'border-box',
      clipped: false,
      status: 'unsupported',
      reason: 'Unproven filter',
    })
  })

  it('does not measure form values or protected subtrees', () => {
    const input = document.createElement('input')
    input.value = 'secret'
    const root = tree(new Map(), input)
    const rects = new Map<Element, DOMRect>([
      [root, rect(30, 40, 200, 100)],
      [input, rect(210, 30, 60, 40)],
    ])
    expect(measure(root, rects)).toMatchObject({
      rect: { x: 30, y: 40, width: 200, height: 100 },
      status: 'unsupported',
      reason: 'Unproven content',
    })

    const badge = child()
    badge.setAttribute('data-liquid-glass-ignore', '')
    const protectedRoot = tree(new Map(), badge)
    const protectedRects = new Map<Element, DOMRect>([
      [protectedRoot, rect(30, 40, 200, 100)],
      [badge, rect(210, 30, 60, 40)],
    ])
    expect(measure(protectedRoot, protectedRects)).toEqual({
      rect: { x: 30, y: 40, width: 200, height: 100 },
      source: 'border-box',
      clipped: false,
      status: 'ready',
    })
  })

  it('reports empty root bounds', () => {
    const root = tree(new Map())
    const rects = new Map<Element, DOMRect>([[root, rect(10, 10, 0, 0)]])
    expect(measure(root, rects)).toEqual({
      rect: { x: 10, y: 10, width: 0, height: 0 },
      source: 'border-box',
      clipped: false,
      status: 'unsupported',
      reason: 'Empty bounds',
    })
  })

  it('plans region snapshots from bounds', () => {
    const ready = {
      rect: { x: 30, y: 30, width: 240, height: 110 },
      source: 'paint-bounds' as const,
      clipped: false,
      status: 'ready' as const,
    }
    expect(planRegionSnapshot(ready)).toEqual({
      rect: ready.rect,
      rasterRatio: 1,
      budgetStatus: 'ready',
    })
    expect(planContainerRegionSnapshot).toBe(planRegionSnapshot)
    expect(
      planRegionSnapshot({
        rect: { x: 0, y: 0, width: 2300, height: 100 },
        source: 'paint-bounds',
        clipped: false,
        status: 'unsupported',
        reason: 'Pixel budget',
      })
    ).toEqual({
      rect: { x: 0, y: 0, width: 2300, height: 100 },
      rasterRatio: 1,
      budgetStatus: 'unsupported',
      reason: 'Pixel budget',
    })
  })
})
