import { afterEach, describe, expect, it, vi } from 'vitest'
import { classifyBackdrop, resolveBackdropSource } from '../backdrop-target'

function rect(element: Element, left: number, top: number, width: number, height: number) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(left, top, width, height)
  )
}

describe('backdrop marker contract', () => {
  afterEach(() => {
    document.body.replaceChildren()
    vi.restoreAllMocks()
  })

  it('classifies image, video, canvas and generic elements', () => {
    const image = document.createElement('img')
    const video = document.createElement('video')
    const canvas = document.createElement('canvas')
    const div = document.createElement('div')
    expect(classifyBackdrop(image)).toEqual({ kind: 'image', element: image })
    expect(classifyBackdrop(video)).toEqual({ kind: 'video', element: video })
    expect(classifyBackdrop(canvas)).toEqual({ kind: 'canvas', element: canvas })
    expect(classifyBackdrop(div)).toEqual({ kind: 'element', element: div })
  })

  it('picks the marked element whose box contains the glass center', () => {
    const image = document.createElement('img')
    image.setAttribute('data-liquid-glass-backdrop', '')
    rect(image, 0, 0, 400, 400)
    const glass = document.createElement('div')
    rect(glass, 150, 150, 100, 100)
    document.body.append(image, glass)
    expect(resolveBackdropSource(glass)).toEqual({ kind: 'image', element: image })
  })

  it('ignores marked elements that do not overlap the glass center', () => {
    const image = document.createElement('img')
    image.setAttribute('data-liquid-glass-backdrop', '')
    rect(image, 0, 0, 100, 100)
    const glass = document.createElement('div')
    rect(glass, 300, 300, 100, 100)
    document.body.append(image, glass)
    expect(resolveBackdropSource(glass)).toBeNull()
  })

  it('chooses deterministically when several marked boxes overlap', () => {
    const first = document.createElement('img')
    first.setAttribute('data-liquid-glass-backdrop', '')
    rect(first, 0, 0, 400, 400)
    const second = document.createElement('canvas')
    second.setAttribute('data-liquid-glass-backdrop', '')
    rect(second, 0, 0, 400, 400)
    const glass = document.createElement('div')
    rect(glass, 100, 100, 100, 100)
    document.body.append(first, second, glass)
    expect(resolveBackdropSource(glass)).toEqual({ kind: 'canvas', element: second })
  })

  it('keeps legacy canvas and video marker values resolving', () => {
    const canvas = document.createElement('canvas')
    canvas.dataset.liquidGlassBackdrop = 'canvas'
    rect(canvas, 0, 0, 400, 400)
    const glass = document.createElement('div')
    rect(glass, 100, 100, 40, 40)
    document.body.append(canvas, glass)
    expect(resolveBackdropSource(glass)).toEqual({ kind: 'canvas', element: canvas })

    canvas.remove()
    const video = document.createElement('video')
    video.dataset.liquidGlassBackdrop = 'video'
    rect(video, 0, 0, 400, 400)
    document.body.prepend(video)
    expect(resolveBackdropSource(glass)).toEqual({ kind: 'video', element: video })
  })
})
