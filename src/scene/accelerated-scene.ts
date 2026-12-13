import type { GlassScene, SceneRenderer } from './types'
import { promotionBudgetMs } from './frame-cadence'
import type { createWebGpuRenderer } from './webgpu-renderer'

const marker = 'data-liquid-glass-scene-canvas'
type Active = {
  canvas: HTMLCanvasElement
  renderer: NonNullable<Awaited<ReturnType<typeof createWebGpuRenderer>>>
}
type State = 'measuring' | 'warming' | 'disabled' | 'disposed' | Active

// A single slow allocation is common during startup. Only pay the extra
// context and shader cost after sustained pressure on the frame budget.
function expensiveCanvas(scene: GlassScene) {
  return (
    scene.samplingRegion &&
    scene.items.some(
      (item) =>
        item.kind === 'media' &&
        item.fit === 'fill' &&
        item.source instanceof HTMLCanvasElement &&
        item.source.width * item.source.height >= 1_000_000
    ) &&
    scene.items.some((item) => item.kind === 'glass' && item.studio?.shadowFactor === 0)
  )
}

/** A canvas cannot switch its context type. Keep the WebGL owner alive
 * until the optional pipeline submits a complete current frame. */
export function accelerateScene(
  output: HTMLCanvasElement,
  gl: SceneRenderer,
  invalidate: () => void
): SceneRenderer {
  if (!navigator.gpu || typeof VideoFrame === 'undefined') return gl
  let state: State = 'measuring'
  let scene: GlassScene | undefined
  let dirty = false
  let slowFrames = 0
  let lost = false
  const initialVisibility = output.style.visibility

  const warm = async () => {
    const { createWebGpuRenderer } = await import('./webgpu-renderer')
    if (state !== 'warming') return
    const canvas = output.cloneNode(false) as HTMLCanvasElement
    canvas.dataset.liquidGlassWebgpu = ''
    const renderer = await createWebGpuRenderer(canvas, () => {
      lost = true
      if (typeof state === 'object') invalidate()
    })
    if (state !== 'warming' || lost || !renderer) {
      renderer?.dispose()
      if (state === 'warming') state = 'disabled'
      return
    }
    state = { renderer, canvas }
  }

  function showWebGl() {
    if (typeof state !== 'object') return
    if (state.canvas.parentNode) {
      state.canvas.remove()
      output.setAttribute(marker, '')
      output.style.visibility = initialVisibility
    }
    if (lost) {
      state.renderer.dispose()
      state = 'disabled'
    }
  }

  return {
    get surface() {
      return typeof state === 'object' && state.canvas.parentNode ? state.canvas : output
    },
    setScene(next) {
      if (state === 'disposed') return
      scene = next
      dirty = typeof state === 'object'
      if (!dirty) gl.setScene(next)
    },
    render(frame) {
      if (state === 'disposed' || !scene) return false
      if (typeof state === 'object' && !lost) {
        const { canvas, renderer } = state
        try {
          if (renderer.render(scene, frame)) {
            for (const key of ['left', 'top', 'width', 'height', 'clipPath', 'opacity'] as const) {
              const value = output.style[key]
              if (canvas.style[key] !== value) canvas.style[key] = value
            }
            if (!canvas.parentNode) {
              output.before(canvas)
              output.removeAttribute(marker)
              output.style.visibility = 'hidden'
            }
            return true
          }
        } catch {
          // A device or source can disappear after the plan was accepted.
          lost = true
        }
      }

      // Replay the latest scene before revealing the WebGL surface again.
      if (dirty) {
        gl.setScene(scene)
        dirty = false
      }
      const start = state === 'measuring' ? performance.now() : 0
      const success = gl.render(frame)
      showWebGl()
      if (state === 'measuring') {
        const slow =
          success &&
          performance.now() - start >= promotionBudgetMs(frame.frameIntervalMs) &&
          expensiveCanvas(scene)
        slowFrames = slow ? slowFrames + 1 : 0
        if (slowFrames >= 4) {
          state = 'warming'
          // One attempt per mount. A failed import, adapter or shader must
          // not start a request loop on every frame.
          void warm().catch(() => {
            if (state === 'warming') state = 'disabled'
          })
        }
      }
      return success
    },
    dispose() {
      if (state === 'disposed') return
      lost = true
      showWebGl()
      state = 'disposed'
      gl.dispose()
    },
  }
}
