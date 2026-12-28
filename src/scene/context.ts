import { createContext } from 'react'
import type { GlassOptions } from './types'

export interface SceneController {
  /** Whether opt-in layered panes can render native content over a per-pane image. */
  layered: boolean
  /** Attach the shader output to every DOM pane, preserving its original stacking order. */
  attached?: boolean
  register(element: HTMLElement, options: GlassOptions): () => void
  update(element: HTMLElement, options: GlassOptions): void
  repaint(): void
  /** Re-measure a `data-liquid-glass-fast-pane` pane without recompiling the scene. */
  refresh?(element: HTMLElement): void
}

export const LiquidGlassSceneContext = createContext<SceneController | null>(null)
