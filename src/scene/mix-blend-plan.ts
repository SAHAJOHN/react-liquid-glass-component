/** Canvas composite operations for the exact `mix-blend-mode` values the renderer can prove. */
export type MixBlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'

export type MixBlendIsolation = 'leaf' | 'group'

export interface MixBlendPlanInput {
  mode: string
  isolation: MixBlendIsolation
  /**
   * True only when the caller proved the destination holds exactly the
   * backdrop this blend must see: for a leaf, the already painted scene in
   * the same stacking context; for a group, an isolated stacking context
   * whose whole group composites as one unit. A glass pane, backdrop item,
   * mask or nested blend between the target and that backdrop keeps this
   * false.
   */
  isolatedBackdrop: boolean
  /** Required for groups: caller proved the offscreen target fits the allocation budgets. */
  bounded?: boolean
}

export interface MixBlendPlan {
  mode: string
  isolation: MixBlendIsolation
  status: 'ready' | 'unsupported'
  operation: GlobalCompositeOperation | null
  reason?: string
}

const operations: Record<MixBlendMode, GlobalCompositeOperation> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  'color-dodge': 'color-dodge',
  'color-burn': 'color-burn',
  'hard-light': 'hard-light',
  'soft-light': 'soft-light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
}

/** Map one computed `mix-blend-mode` keyword to its Canvas operation, or `null` when unproven. */
export function mixBlendOperation(mode: string): GlobalCompositeOperation | null {
  if (typeof mode !== 'string') return null
  const normalized = mode.trim().toLowerCase()
  return (operations as Record<string, GlobalCompositeOperation>)[normalized] ?? null
}

/**
 * Validate one leaf or bounded-group blend. `normal` needs no isolated
 * backdrop or offscreen target. Every other mode stays on native fallback
 * unless the caller proved isolation, and groups must also prove their
 * offscreen bounds.
 */
export function planMixBlend(input: MixBlendPlanInput): MixBlendPlan {
  const mode = typeof input?.mode === 'string' ? input.mode.trim().toLowerCase() : ''
  const isolation: MixBlendIsolation = input?.isolation === 'group' ? 'group' : 'leaf'
  const unsupported = (reason: string): MixBlendPlan => ({
    mode,
    isolation,
    status: 'unsupported',
    operation: null,
    reason,
  })
  if (input?.isolation !== 'leaf' && input?.isolation !== 'group')
    return unsupported('Unknown blend isolation')
  const operation = (operations as Record<string, GlobalCompositeOperation>)[mode]
  if (!operation) return unsupported(`Unsupported mix-blend-mode '${mode || '(empty)'}'`)
  if (mode === 'normal') return { mode, isolation, status: 'ready', operation }
  if (!input.isolatedBackdrop) return unsupported('Blend requires an isolated backdrop')
  if (isolation === 'group' && input.bounded !== true)
    return unsupported('Blend group exceeds safe size')
  return { mode, isolation, status: 'ready', operation }
}
