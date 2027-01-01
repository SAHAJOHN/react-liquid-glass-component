/**
 * Serializable documentation data for the component kit page.
 *
 * No React elements and no client-only code live here, so the server page can
 * read entries directly. Live previews are mapped by slug in `./examples.tsx`.
 */

import type { KitControl } from './controls'

export type KitCategoryId = 'surface' | 'actions' | 'controls' | 'navigation'

export interface KitCategory {
  id: KitCategoryId
  label: string
}

export interface KitPropRow {
  name: string
  type: string
  defaultValue?: string
  description: string
}

export type KitSlug =
  | 'liquid-glass'
  | 'button'
  | 'icon-button'
  | 'switch'
  | 'segmented-control'
  | 'navbar'
  | 'tab-bar'

export interface KitEntry {
  slug: KitSlug
  name: string
  description: string
  category: KitCategoryId
  props: KitPropRow[]
  controls: KitControl[]
  code: string
  css?: string
}

export const KIT_CATEGORIES: KitCategory[] = [
  {
    id: 'surface',
    label: 'Surface',
  },
  {
    id: 'actions',
    label: 'Actions',
  },
  {
    id: 'controls',
    label: 'Controls',
  },
  {
    id: 'navigation',
    label: 'Navigation',
  },
]

function glassStudioControls(): KitControl[] {
  return [
    {
      kind: 'slider',
      id: 'refDistance',
      label: 'Background distance',
      defaultValue: 0.05,
      min: 0,
      max: 0.2,
      step: 0.01,
    },
    {
      kind: 'slider',
      id: 'refFactor',
      label: 'Refraction factor',
      defaultValue: 1.4,
      min: 1,
      max: 4,
      step: 0.1,
    },
    {
      kind: 'slider',
      id: 'refDispersion',
      label: 'Dispersion',
      defaultValue: 0,
      min: 0,
      max: 50,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'refFresnelRange',
      label: 'Fresnel size',
      defaultValue: 30,
      min: 0,
      max: 100,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'refFresnelHardness',
      label: 'Fresnel hardness',
      defaultValue: 20,
      min: 0,
      max: 100,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'refFresnelFactor',
      label: 'Fresnel intensity',
      defaultValue: 20,
      min: 0,
      max: 100,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'glareRange',
      label: 'Glare size',
      defaultValue: 30,
      min: 0,
      max: 100,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'glareHardness',
      label: 'Glare hardness',
      defaultValue: 20,
      min: 0,
      max: 100,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'glareFactor',
      label: 'Glare intensity',
      defaultValue: 90,
      min: 0,
      max: 120,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'glareConvergence',
      label: 'Glare convergence',
      defaultValue: 50,
      min: 0,
      max: 100,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'glareOppositeFactor',
      label: 'Glare opposite',
      defaultValue: 80,
      min: 0,
      max: 100,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'glareAngle',
      label: 'Glare angle',
      defaultValue: -45,
      min: -180,
      max: 180,
      step: 1,
      unit: '°',
    },
    {
      kind: 'slider',
      id: 'blurRadius',
      label: 'Blur radius',
      defaultValue: 1,
      min: 1,
      max: 200,
      step: 1,
    },
    {
      kind: 'toggle',
      id: 'blurEdge',
      label: 'Blur edge',
      defaultValue: true,
      disabledWhen: { id: 'blurRadius', equals: 1 },
    },
    {
      kind: 'slider',
      id: 'shadowExpand',
      label: 'Shadow expand',
      defaultValue: 25,
      min: 2,
      max: 100,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'shadowFactor',
      label: 'Shadow intensity',
      defaultValue: 15,
      min: 0,
      max: 100,
      step: 1,
    },
    {
      kind: 'slider',
      id: 'shadowX',
      label: 'Shadow X',
      defaultValue: 0,
      min: -20,
      max: 20,
      step: 0.5,
      unit: 'px',
    },
    {
      kind: 'slider',
      id: 'shadowY',
      label: 'Shadow Y',
      defaultValue: -10,
      min: -20,
      max: 20,
      step: 0.5,
      unit: 'px',
    },
  ]
}

const glassStudioCode = `  const studioProps = {
    refDistance: {{refDistance}},
    refFactor: {{refFactor}},
    refDispersion: {{refDispersion}},
    refFresnelRange: {{refFresnelRange}},
    refFresnelHardness: {{refFresnelHardness}},
    refFresnelFactor: {{refFresnelFactor}},
    glareRange: {{glareRange}},
    glareHardness: {{glareHardness}},
    glareFactor: {{glareFactor}},
    glareConvergence: {{glareConvergence}},
    glareOppositeFactor: {{glareOppositeFactor}},
    glareAngle: {{glareAngle}},
    blurRadius: {{blurRadius}},
    blurEdge: {{blurEdge}},
    shadowExpand: {{shadowExpand}},
    shadowFactor: {{shadowFactor}},
    shadowPosition: { x: {{shadowX}}, y: {{shadowY}} },
  }`

export const KIT_ENTRIES: KitEntry[] = [
  {
    slug: 'liquid-glass',
    name: 'Liquid Glass',
    description: 'A glass surface with refracted edges, specular glare and pointer-following light.',
    category: 'surface',
    props: [
      {
        name: 'children',
        type: 'ReactNode',
        description: 'Content rendered inside the pane.',
      },
      {
        name: 'refThickness',
        type: 'number',
        defaultValue: '20',
        description:
          'Refracting edge thickness in CSS pixels. The homepage Edge control switches it between 8, 20 and 48.',
      },
      {
        name: 'shapeRadius',
        type: 'number',
        defaultValue: '80',
        description:
          'Corner radius as a percentage of the shorter side. 100 with shapeRoundness 2 draws a capsule or circle.',
      },
      {
        name: 'shapeRoundness',
        type: 'number',
        defaultValue: '5',
        description: 'Superellipse factor. Pills, circles and the switch knob use 2.',
      },
      {
        name: 'tint',
        type: 'GlassStudioTint',
        defaultValue: '{ r: 255, g: 255, b: 255, a: 0 }',
        description: 'Tint colour and alpha laid over the refracted backdrop.',
      },
      {
        name: 'glareAngleMode',
        type: "'manual' | 'interactive'",
        defaultValue: "'manual'",
        description:
          'Interactive follows pointer and touch position for the glare. Manual uses glareAngle.',
      },
      {
        name: 'lensProfile',
        type: "'studio' | 'ios'",
        defaultValue: "'studio'",
        description:
          'Studio keeps the reference material. ios switches to the iOS lens, frost and directional rim.',
      },
      {
        name: 'lensMaterial',
        type: "'regular' | 'clear'",
        defaultValue: "'regular'",
        description: 'iOS material variant. Clear turns off the regular frost baseline.',
      },
      {
        name: 'convexity',
        type: 'number',
        defaultValue: '0',
        description: 'Body convexity inside a scene, from 0 (flat) to 1.',
      },
      {
        name: 'GLASS_STUDIO_DEFAULTS',
        type: 'GlassStudioProps',
        description:
          'Exported studio defaults. Every studio field for refraction, Fresnel, glare, blur, tint, shadow and shape is adjustable in Customize and can be spread before overrides so unused values stay in sync.',
      },
      {
        name: 'className, style, aria-*, ref',
        type: 'HTMLAttributes<HTMLDivElement>',
        description: 'Merged onto the glass root. The ref points at the root element.',
      },
    ],
    controls: [
      {
        kind: 'text',
        id: 'label',
        label: 'Label',
        defaultValue: 'Liquid Glass',
        maxLength: 18,
      },
      {
        kind: 'select',
        id: 'glareAngleMode',
        label: 'Glare',
        defaultValue: 'interactive',
        options: [
          { value: 'manual', label: 'Manual' },
          { value: 'interactive', label: 'Interactive' },
        ],
      },
      {
        kind: 'select',
        id: 'lensProfile',
        label: 'Profile',
        defaultValue: 'studio',
        options: [
          { value: 'studio', label: 'Studio' },
          { value: 'ios', label: 'iOS' },
        ],
      },
      {
        kind: 'select',
        id: 'lensMaterial',
        label: 'Material',
        defaultValue: 'regular',
        options: [
          { value: 'regular', label: 'Regular' },
          { value: 'clear', label: 'Clear' },
        ],
        enabledWhen: { id: 'lensProfile', equals: 'ios' },
      },
      {
        kind: 'slider',
        id: 'tintOpacity',
        label: 'Tint opacity',
        defaultValue: 0,
        min: 0,
        max: 1,
        step: 0.05,
        unit: '%',
        displayScale: 100,
      },
      {
        kind: 'color',
        id: 'tint',
        label: 'Tint',
        defaultValue: '#ffffff',
        alphaControlId: 'tintOpacity',
        disabledWhen: { id: 'tintOpacity', equals: 0 },
      },
      {
        kind: 'slider',
        id: 'convexity',
        label: 'Convexity',
        defaultValue: 0,
        min: 0,
        max: 1,
        step: 0.1,
      },
      {
        kind: 'slider',
        id: 'refThickness',
        label: 'Edge thickness',
        defaultValue: 20,
        min: 1,
        max: 24,
        step: 1,
        unit: 'px',
      },
      {
        kind: 'slider',
        id: 'shapeRadius',
        label: 'Corner radius',
        defaultValue: 100,
        min: 1,
        max: 100,
        step: 1,
        unit: '%',
      },
      {
        kind: 'slider',
        id: 'shapeRoundness',
        label: 'Roundness',
        defaultValue: 2,
        min: 2,
        max: 7,
        step: 0.1,
      },
      {
        kind: 'slider',
        id: 'refDistance',
        label: 'Background distance',
        defaultValue: 0.05,
        min: 0,
        max: 0.2,
        step: 0.01,
      },
      {
        kind: 'slider',
        id: 'refFactor',
        label: 'Refraction factor',
        defaultValue: 1.4,
        min: 1,
        max: 4,
        step: 0.1,
      },
      {
        kind: 'slider',
        id: 'refDispersion',
        label: 'Dispersion',
        defaultValue: 0,
        min: 0,
        max: 50,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'refFresnelRange',
        label: 'Fresnel size',
        defaultValue: 30,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'refFresnelHardness',
        label: 'Fresnel hardness',
        defaultValue: 20,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'refFresnelFactor',
        label: 'Fresnel intensity',
        defaultValue: 20,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'glareRange',
        label: 'Glare size',
        defaultValue: 30,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'glareHardness',
        label: 'Glare hardness',
        defaultValue: 20,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'glareFactor',
        label: 'Glare intensity',
        defaultValue: 90,
        min: 0,
        max: 120,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'glareConvergence',
        label: 'Glare convergence',
        defaultValue: 50,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'glareOppositeFactor',
        label: 'Glare opposite',
        defaultValue: 80,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'glareAngle',
        label: 'Glare angle',
        defaultValue: -45,
        min: -180,
        max: 180,
        step: 1,
        unit: '°',
      },
      {
        kind: 'slider',
        id: 'blurRadius',
        label: 'Blur radius',
        defaultValue: 1,
        min: 1,
        max: 200,
        step: 1,
      },
      {
        kind: 'toggle',
        id: 'blurEdge',
        label: 'Blur edge',
        defaultValue: true,
        disabledWhen: { id: 'blurRadius', equals: 1 },
      },
      {
        kind: 'slider',
        id: 'shadowExpand',
        label: 'Shadow expand',
        defaultValue: 25,
        min: 2,
        max: 100,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'shadowFactor',
        label: 'Shadow intensity',
        defaultValue: 15,
        min: 0,
        max: 100,
        step: 1,
      },
      {
        kind: 'slider',
        id: 'shadowX',
        label: 'Shadow X',
        defaultValue: 0,
        min: -20,
        max: 20,
        step: 0.5,
        unit: 'px',
      },
      {
        kind: 'slider',
        id: 'shadowY',
        label: 'Shadow Y',
        defaultValue: -10,
        min: -20,
        max: 20,
        step: 0.5,
        unit: 'px',
      },
    ],
    code: `import { GLASS_STUDIO_DEFAULTS, LiquidGlass } from 'react-liquid-glass-component'

export function LiquidGlassDemo() {
  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      tint={{{tint}}}
      refThickness={{{refThickness}}}
      refDistance={{{refDistance}}}
      refFactor={{{refFactor}}}
      refDispersion={{{refDispersion}}}
      refFresnelRange={{{refFresnelRange}}}
      refFresnelHardness={{{refFresnelHardness}}}
      refFresnelFactor={{{refFresnelFactor}}}
      glareRange={{{glareRange}}}
      glareHardness={{{glareHardness}}}
      glareFactor={{{glareFactor}}}
      glareConvergence={{{glareConvergence}}}
      glareOppositeFactor={{{glareOppositeFactor}}}
      glareAngle={{{glareAngle}}}
      blurRadius={{{blurRadius}}}
      blurEdge={{{blurEdge}}}
      shadowExpand={{{shadowExpand}}}
      shadowFactor={{{shadowFactor}}}
      shadowPosition={{ x: {{shadowX}}, y: {{shadowY}} }}
      shapeRadius={{{shapeRadius}}}
      shapeRoundness={{{shapeRoundness}}}
      glareAngleMode="{{glareAngleMode}}"
      lensProfile="{{lensProfile}}"
      lensMaterial="{{lensMaterial}}"
      convexity={{{convexity}}}
      className="kit-demo-panel"
    >
      <p className="kit-demo-panel__title">{{label}}</p>
    </LiquidGlass>
  )
}`,
    css: `  .kit-demo-panel {
    width: min(430px, 100%);
    padding: 40px 32px;
  }

  .kit-demo-panel > .liquid-glass__content {
    display: block;
    text-align: center;
  }

  .kit-demo-panel__title {
    margin: 0;
    color: #fff;
    font-size: 1.34rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.2;
  }

@media (max-width: 560px) {
    .kit-demo-panel {
    padding: 40px 20px;
  }

  .kit-demo-panel__title {
    font-size: 1.16rem;
  }
}`,
  },
  {
    slug: 'button',
    name: 'Glass button',
    description: 'A capsule glass button with a soft press spring.',
    category: 'actions',
    props: [
      {
        name: 'children',
        type: 'string',
        description: 'Button label rendered inside the glass pill.',
      },
      {
        name: 'glareAngleMode',
        type: "'manual' | 'interactive'",
        description: 'Forwarded to the glass pane.',
      },
      {
        name: 'refThickness',
        type: 'number',
        defaultValue: '12',
        description:
          'Refracting edge thickness in CSS pixels. The 48px pane caps the lens band at 12px.',
      },
      {
        name: 'tint',
        type: 'GlassStudioTint',
        defaultValue: '{ r: 92, g: 170, b: 255, a: 0.5 }',
        description: 'Blue tint that sets the action apart from the neutral hero pane.',
      },
      {
        name: 'shapeRadius, shapeRoundness',
        type: 'number',
        defaultValue: '100, 2',
        description: 'Full pill geometry.',
      },
      {
        name: 'onPointerDown, onPointerMove, onPointerUp',
        type: 'PointerEventHandler<HTMLButtonElement>',
        description: 'Drive the press highlight and the spring scale inside the native button.',
      },
      {
        name: 'type',
        type: 'string',
        defaultValue: "'button'",
        description: 'Native type of the inner button.',
      },
    ],
    controls: [
      {
        kind: 'select',
        id: 'glareAngleMode',
        label: 'Glare',
        defaultValue: 'interactive',
        options: [
          { value: 'manual', label: 'Manual' },
          { value: 'interactive', label: 'Interactive' },
        ],
      },
      {
        kind: 'text',
        id: 'label',
        label: 'Label',
        defaultValue: 'Button',
        maxLength: 18,
      },
      {
        kind: 'color',
        id: 'tint',
        label: 'Tint',
        defaultValue: '#5caaff',
        alphaControlId: 'tintOpacity',
      },
      {
        kind: 'slider',
        id: 'tintOpacity',
        label: 'Tint opacity',
        defaultValue: 0.5,
        min: 0,
        max: 1,
        step: 0.05,
        unit: '%',
        displayScale: 100,
      },
      {
        kind: 'slider',
        id: 'refThickness',
        label: 'Edge thickness',
        defaultValue: 12,
        min: 1,
        max: 12,
        step: 1,
        unit: 'px',
      },
      {
        kind: 'slider',
        id: 'shapeRadius',
        label: 'Corner radius',
        defaultValue: 100,
        min: 1,
        max: 100,
        step: 1,
        unit: '%',
      },
      {
        kind: 'slider',
        id: 'shapeRoundness',
        label: 'Roundness',
        defaultValue: 2,
        min: 2,
        max: 7,
        step: 0.1,
      },
      ...glassStudioControls(),
    ],
    code: `import { useEffect, useRef, useState } from 'react'
import { GLASS_STUDIO_DEFAULTS, LiquidGlass } from 'react-liquid-glass-component'

export function useSpring(
  targetValue: number,
  response: number,
  dampingRatio: number,
  initialValue = targetValue,
  onValue?: (value: number) => void,
  refOnly = false
) {
  const [value, setValue] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? targetValue
      : initialValue
  )
  const springRef = useRef({
    value: initialValue,
    velocity: 0,
    target: targetValue,
    response,
    dampingRatio,
  })
  const frameRef = useRef<number | null>(null)
  const onValueRef = useRef(onValue)
  const refOnlyRef = useRef(refOnly)

  useEffect(() => {
    onValueRef.current = onValue
    refOnlyRef.current = refOnly
  }, [onValue, refOnly])

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    },
    []
  )

  useEffect(() => {
    const spring = springRef.current
    spring.target = targetValue
    spring.response = response
    spring.dampingRatio = dampingRatio
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spring.value = targetValue
      spring.velocity = 0
      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = null
          onValueRef.current?.(springRef.current.target)
          setValue(springRef.current.target)
        })
      }
      return
    }
    if (frameRef.current !== null) return
    let last = performance.now()
    const tick = (now: number) => {
      const current = springRef.current
      const dt = Math.min((now - last) / 1000, 0.032)
      last = now
      const omega = (2 * Math.PI) / current.response
      const steps = Math.max(1, Math.ceil(dt / 0.004))
      const stepDt = dt / steps
      for (let i = 0; i < steps; i += 1) {
        const acceleration =
          -omega * omega * (current.value - current.target) -
          2 * current.dampingRatio * omega * current.velocity
        current.velocity += acceleration * stepDt
        current.value += current.velocity * stepDt
      }
      if (
        Math.abs(current.value - current.target) < 0.0005 &&
        Math.abs(current.velocity) < 0.0005
      ) {
        current.value = current.target
        current.velocity = 0
        frameRef.current = null
        onValueRef.current?.(current.target)
        setValue(current.target)
        return
      }
      if (onValueRef.current) onValueRef.current(current.value)
      if (!refOnlyRef.current) setValue(current.value)
      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }, [targetValue, response, dampingRatio])

  return value
}

export function GlassButtonDemo() {
  const [pressed, setPressed] = useState(false)
  const paneRef = useRef<HTMLDivElement>(null)
${glassStudioCode}

  useSpring(
    pressed ? 1.15 : 1,
    pressed ? 0.25 : 0.45,
    pressed ? 0.7 : 0.4,
    1,
    (value) => {
      const el = paneRef.current
      if (el) el.style.transform = \`scale(\${value})\`
    },
    true
  )

  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      {...studioProps}
      tint={{{tint}}}
      refThickness={{{refThickness}}}
      shapeRadius={{{shapeRadius}}}
      shapeRoundness={{{shapeRoundness}}}
      glareAngleMode="{{glareAngleMode}}"
      ref={paneRef}
      className="kit-demo-copy__pane"
    >
      <button
        type="button"
        className="kit-demo-copy__hit"
        onPointerDown={() => setPressed(true)}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          event.currentTarget.style.setProperty('--press-x', \`\${event.clientX - rect.left}px\`)
          event.currentTarget.style.setProperty('--press-y', \`\${event.clientY - rect.top}px\`)
        }}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
      >
        <span className="kit-demo-copy__highlight" aria-hidden="true" />
        <span className="kit-demo-copy__label">{{label}}</span>
      </button>
    </LiquidGlass>
  )
}`,
    css: `  .kit-demo-copy__pane {
    padding: 0;
  }

  .kit-demo-copy__pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .kit-demo-copy__hit {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    min-height: 48px;
    padding: 12px 28px;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: #fff;
    font-family: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    line-height: 1.4;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

  }

  .kit-demo-copy__highlight {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(
      circle at var(--press-x, 50%) var(--press-y, 50%),
      rgba(255, 255, 255, 0.45),
      transparent 65%
    );
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.06s linear;
  }

  .kit-demo-copy__hit:active .kit-demo-copy__highlight {
    opacity: 1;
    transition-duration: 0.15s;
  }

  .kit-demo-copy__label {
    display: inline-flex;
  }`,
  },
  {
    slug: 'icon-button',
    name: 'Icon button',
    description: 'A circular glass icon button for toggling background motion.',
    category: 'actions',
    props: [
      {
        name: 'aria-label',
        type: 'string',
        defaultValue: 'Background motion',
        description: 'Names the action for assistive tech.',
      },
      {
        name: 'aria-pressed',
        type: 'boolean',
        description: 'Reflects whether the page motion is paused.',
      },
      {
        name: 'onClick, type',
        type: 'native button attributes',
        description: 'The circular glass wraps a native button.',
      },
      {
        name: 'icon',
        type: 'ReactNode',
        description: 'Pause or Play glyph at 18px, marked aria-hidden.',
      },
      {
        name: 'refThickness',
        type: 'number',
        defaultValue: '6',
        description: 'Thin edge for a small 44px circle.',
      },
      {
        name: 'tint',
        type: 'GlassStudioTint',
        defaultValue: '{ r: 255, g: 255, b: 255, a: 0 }',
        description: 'Optional tint over the circular glass pane. Its alpha sets the tint strength.',
      },
      {
        name: 'shapeRadius, shapeRoundness',
        type: 'number',
        defaultValue: '100, 2',
        description: 'Circle geometry.',
      },
    ],
    controls: [
      {
        kind: 'select',
        id: 'glareAngleMode',
        label: 'Glare',
        defaultValue: 'interactive',
        options: [
          { value: 'manual', label: 'Manual' },
          { value: 'interactive', label: 'Interactive' },
        ],
      },
      {
        kind: 'text',
        id: 'label',
        label: 'Label',
        defaultValue: 'Background motion',
        maxLength: 24,
      },
      {
        kind: 'slider',
        id: 'tintOpacity',
        label: 'Tint opacity',
        defaultValue: 0,
        min: 0,
        max: 1,
        step: 0.05,
        unit: '%',
        displayScale: 100,
      },
      {
        kind: 'color',
        id: 'tint',
        label: 'Tint',
        defaultValue: '#ffffff',
        alphaControlId: 'tintOpacity',
        disabledWhen: { id: 'tintOpacity', equals: 0 },
      },
      {
        kind: 'slider',
        id: 'refThickness',
        label: 'Edge thickness',
        defaultValue: 6,
        min: 1,
        max: 10,
        step: 1,
        unit: 'px',
      },
      {
        kind: 'slider',
        id: 'shapeRadius',
        label: 'Corner radius',
        defaultValue: 100,
        min: 1,
        max: 100,
        step: 1,
        unit: '%',
      },
      {
        kind: 'slider',
        id: 'shapeRoundness',
        label: 'Roundness',
        defaultValue: 2,
        min: 2,
        max: 7,
        step: 0.1,
      },
      {
        kind: 'toggle',
        id: 'paused',
        label: 'Paused',
        defaultValue: false,
      },
      ...glassStudioControls(),
    ],
    code: `import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { GLASS_STUDIO_DEFAULTS, LiquidGlass } from 'react-liquid-glass-component'

export function useSpring(
  targetValue: number,
  response: number,
  dampingRatio: number,
  initialValue = targetValue,
  onValue?: (value: number) => void,
  refOnly = false
) {
  const [value, setValue] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? targetValue
      : initialValue
  )
  const springRef = useRef({
    value: initialValue,
    velocity: 0,
    target: targetValue,
    response,
    dampingRatio,
  })
  const frameRef = useRef<number | null>(null)
  const onValueRef = useRef(onValue)
  const refOnlyRef = useRef(refOnly)

  useEffect(() => {
    onValueRef.current = onValue
    refOnlyRef.current = refOnly
  }, [onValue, refOnly])

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    },
    []
  )

  useEffect(() => {
    const spring = springRef.current
    spring.target = targetValue
    spring.response = response
    spring.dampingRatio = dampingRatio
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spring.value = targetValue
      spring.velocity = 0
      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = null
          onValueRef.current?.(springRef.current.target)
          setValue(springRef.current.target)
        })
      }
      return
    }
    if (frameRef.current !== null) return
    let last = performance.now()
    const tick = (now: number) => {
      const current = springRef.current
      const dt = Math.min((now - last) / 1000, 0.032)
      last = now
      const omega = (2 * Math.PI) / current.response
      const steps = Math.max(1, Math.ceil(dt / 0.004))
      const stepDt = dt / steps
      for (let i = 0; i < steps; i += 1) {
        const acceleration =
          -omega * omega * (current.value - current.target) -
          2 * current.dampingRatio * omega * current.velocity
        current.velocity += acceleration * stepDt
        current.value += current.velocity * stepDt
      }
      if (
        Math.abs(current.value - current.target) < 0.0005 &&
        Math.abs(current.velocity) < 0.0005
      ) {
        current.value = current.target
        current.velocity = 0
        frameRef.current = null
        onValueRef.current?.(current.target)
        setValue(current.target)
        return
      }
      if (onValueRef.current) onValueRef.current(current.value)
      if (!refOnlyRef.current) setValue(current.value)
      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }, [targetValue, response, dampingRatio])

  return value
}

export function IconButtonDemo() {
  const [paused, setPaused] = useState({{paused}})
  const [pressed, setPressed] = useState(false)
  const paneRef = useRef<HTMLDivElement>(null)
${glassStudioCode}

  useSpring(
    pressed ? 1.386 : 1,
    pressed ? 0.25 : 0.45,
    pressed ? 0.7 : 0.4,
    1,
    (value) => {
      const el = paneRef.current
      if (el) el.style.transform = \`scale(\${value})\`
    },
    true
  )

  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      {...studioProps}
      tint={{{tint}}}
      refThickness={{{refThickness}}}
      shapeRadius={{{shapeRadius}}}
      shapeRoundness={{{shapeRoundness}}}
      glareAngleMode="{{glareAngleMode}}"
      ref={paneRef}
      className="kit-demo-icon__pane"
    >
      <button
        type="button"
        aria-pressed={paused}
        aria-label="{{label}}"
        className="kit-demo-icon__button"
        onPointerDown={() => setPressed(true)}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          event.currentTarget.style.setProperty('--press-x', \`\${event.clientX - rect.left}px\`)
          event.currentTarget.style.setProperty('--press-y', \`\${event.clientY - rect.top}px\`)
        }}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onClick={() => setPaused((value) => !value)}
      >
        <span className="kit-demo-icon__highlight" aria-hidden="true" />
        <span className="kit-demo-icon__glyph" aria-hidden="true">
          {paused ? <Play size={18} /> : <Pause size={18} />}
        </span>
      </button>
    </LiquidGlass>
  )
}`,
    css: `  .kit-demo-icon__highlight {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(
      circle at var(--press-x, 50%) var(--press-y, 50%),
      rgba(255, 255, 255, 0.45),
      transparent 65%
    );
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.06s linear;
  }

  .kit-demo-icon__button:active .kit-demo-icon__highlight {
    opacity: 1;
    transition-duration: 0.15s;
  }

  .kit-demo-icon__pane {
    width: 40px;
    height: 40px;
    padding: 0;
    border-radius: 50%;
  }

  .kit-demo-icon__pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .kit-demo-icon__button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: #fff;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

  }

  .kit-demo-icon__glyph {
    display: inline-flex;
  }`,
  },
  {
    slug: 'switch',
    name: 'Switch',
    description: 'A draggable glass switch with a lifting lens knob and spring settle.',
    category: 'controls',
    props: [
      {
        name: 'checked',
        type: 'boolean',
        description: 'Current state. The homepage keeps it in page state.',
      },
      {
        name: 'onColor',
        type: 'string',
        defaultValue: "'#30d158'",
        description: 'Track color while the switch is on.',
      },
      {
        name: 'offColor',
        type: 'string',
        defaultValue: "'#5a5a5e'",
        description: 'Track color while the switch is off.',
      },
      {
        name: 'glareAngleMode',
        type: "'manual' | 'interactive'",
        description: 'Forwarded to both glass panes.',
      },
      {
        name: 'onCommit',
        type: '(next: boolean) => void',
        description: 'Called with the new value after a click, drag or pointer cancel.',
      },
      {
        name: 'tint',
        type: 'GlassStudioTint',
        description:
          'The knob tint fades from 0.92 to 0.18 alpha while the knob lifts, revealing the backdrop inside it.',
      },
      {
        name: 'refThickness',
        type: 'number',
        defaultValue: '6',
        description: 'Track edge thickness. The knob thickens as it lifts.',
      },
      {
        name: 'shapeRadius, shapeRoundness',
        type: 'number',
        defaultValue: '100, 2',
        description: 'Pill track and knob geometry.',
      },
    ],
    controls: [
      {
        kind: 'color',
        id: 'onColor',
        label: 'On color',
        defaultValue: '#30d158',
        format: 'css',
        disabledWhen: { id: 'checked', equals: false },
      },
      {
        kind: 'color',
        id: 'offColor',
        label: 'Off color',
        defaultValue: '#5a5a5e',
        format: 'css',
        disabledWhen: { id: 'checked', equals: true },
      },
      {
        kind: 'color',
        id: 'tint',
        label: 'Knob tint',
        defaultValue: '#ffffff',
        alphaExpression: '0.92 - 0.74 * knobLift',
      },
      {
        kind: 'slider',
        id: 'refThickness',
        label: 'Edge thickness',
        defaultValue: 6,
        min: 1,
        max: 6,
        step: 1,
        unit: 'px',
      },
      {
        kind: 'toggle',
        id: 'checked',
        label: 'On',
        defaultValue: true,
      },
      {
        kind: 'select',
        id: 'glareAngleMode',
        label: 'Glare',
        defaultValue: 'interactive',
        options: [
          { value: 'manual', label: 'Manual' },
          { value: 'interactive', label: 'Interactive' },
        ],
      },
      ...glassStudioControls(),
    ],
    code: `import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { GLASS_STUDIO_DEFAULTS, LiquidGlass } from 'react-liquid-glass-component'

export function useSpring(
  targetValue: number,
  response: number,
  dampingRatio: number,
  initialValue = targetValue,
  onValue?: (value: number) => void,
  refOnly = false
) {
  const [value, setValue] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? targetValue
      : initialValue
  )
  const springRef = useRef({
    value: initialValue,
    velocity: 0,
    target: targetValue,
    response,
    dampingRatio,
  })
  const frameRef = useRef<number | null>(null)
  const onValueRef = useRef(onValue)
  const refOnlyRef = useRef(refOnly)

  useEffect(() => {
    onValueRef.current = onValue
    refOnlyRef.current = refOnly
  }, [onValue, refOnly])

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    },
    []
  )

  useEffect(() => {
    const spring = springRef.current
    spring.target = targetValue
    spring.response = response
    spring.dampingRatio = dampingRatio
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spring.value = targetValue
      spring.velocity = 0
      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = null
          onValueRef.current?.(springRef.current.target)
          setValue(springRef.current.target)
        })
      }
      return
    }
    if (frameRef.current !== null) return
    let last = performance.now()
    const tick = (now: number) => {
      const current = springRef.current
      const dt = Math.min((now - last) / 1000, 0.032)
      last = now
      const omega = (2 * Math.PI) / current.response
      const steps = Math.max(1, Math.ceil(dt / 0.004))
      const stepDt = dt / steps
      for (let i = 0; i < steps; i += 1) {
        const acceleration =
          -omega * omega * (current.value - current.target) -
          2 * current.dampingRatio * omega * current.velocity
        current.velocity += acceleration * stepDt
        current.value += current.velocity * stepDt
      }
      if (
        Math.abs(current.value - current.target) < 0.0005 &&
        Math.abs(current.velocity) < 0.0005
      ) {
        current.value = current.target
        current.velocity = 0
        frameRef.current = null
        onValueRef.current?.(current.target)
        setValue(current.target)
        return
      }
      if (onValueRef.current) onValueRef.current(current.value)
      if (!refOnlyRef.current) setValue(current.value)
      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }, [targetValue, response, dampingRatio])

  return value
}

export function SwitchDemo() {
  const [checked, setChecked] = useState({{checked}})
${glassStudioCode}
  const [knobDragX, setKnobDragX] = useState<number | null>(null)
  const [lensOn, setLensOn] = useState(false)
  const [visualOn, setVisualOn] = useState(checked)
  const switchDragRef = useRef<{
    startX: number
    startChecked: boolean
    armed: boolean
    didFlip: boolean
  } | null>(null)
  const switchDraggedRef = useRef(false)
  const liftStartRef = useRef(0)
  const liftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingDragXRef = useRef<number | null>(null)
  const dragFrameRef = useRef<number | null>(null)
  const knobPaneRef = useRef<HTMLDivElement>(null)
  const knobXRef = useRef(22)
  const knobLiftRef = useRef(0)

  const writeKnobStyle = () => {
    const el = knobPaneRef.current
    if (!el) return
    const lift = knobLiftRef.current
    el.style.transform = \`translateX(\${knobXRef.current}px) scale(\${1 + 0.5 * lift}, \${1 + 0.64 * lift})\`
    el.style.boxShadow = \`0 \${1 + 6 * lift}px \${3 + 3 * lift}px rgba(0, 0, 0, \${0.25 - 0.13 * lift})\`
  }

  useSpring(
    knobDragX ?? (visualOn ? 22 : 0),
    knobDragX !== null ? 0.36 : 0.3,
    1,
    22,
    (value) => {
      knobXRef.current = value
      writeKnobStyle()
    },
    true
  )
  const knobLift = useSpring(
    lensOn ? 1 : 0,
    lensOn ? 0.23 : 0.5,
    lensOn ? 0.55 : 0.7,
    0,
    (value) => {
      knobLiftRef.current = value
      writeKnobStyle()
    }
  )

  useEffect(
    () => () => {
      if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
      if (dragFrameRef.current !== null) cancelAnimationFrame(dragFrameRef.current)
    },
    []
  )

  const rubberBand = (raw: number) => {
    const d = 12
    const c = 0.55
    if (raw < 0) return -d * (1 - 1 / ((-raw * c) / d + 1))
    if (raw > 22) return 22 + d * (1 - 1 / (((raw - 22) * c) / d + 1))
    return raw
  }

  const cancelPendingDrag = () => {
    if (dragFrameRef.current !== null) {
      cancelAnimationFrame(dragFrameRef.current)
      dragFrameRef.current = null
    }
    pendingDragXRef.current = null
  }

  const onSwitchPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    liftStartRef.current = performance.now()
    setLensOn(true)
    setVisualOn(checked)
    switchDragRef.current = {
      startX: event.clientX,
      startChecked: checked,
      armed: false,
      didFlip: false,
    }
    cancelPendingDrag()
    setKnobDragX(checked ? 22 : 0)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic or already-released pointers have nothing to capture.
    }
  }

  const onSwitchPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = switchDragRef.current
    if (!drag) return
    const dx = event.clientX - drag.startX
    pendingDragXRef.current = rubberBand((drag.startChecked ? 22 : 0) + dx)
    if (dragFrameRef.current === null) {
      dragFrameRef.current = requestAnimationFrame(() => {
        dragFrameRef.current = null
        if (pendingDragXRef.current !== null) setKnobDragX(pendingDragXRef.current)
      })
    }
    const toward = drag.startChecked ? -dx : dx
    if (toward < 0) {
      drag.armed = false
      if (visualOn !== drag.startChecked) setVisualOn(drag.startChecked)
    } else if (toward >= 26) {
      if (!drag.armed) drag.armed = true
      else if (visualOn === drag.startChecked) {
        setVisualOn(!drag.startChecked)
        drag.didFlip = true
      }
    }
  }

  const endSwitchDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = switchDragRef.current
    if (!drag) return
    cancelPendingDrag()
    const dx = event.clientX - drag.startX
    const toward = drag.startChecked ? -dx : dx
    let visual = visualOn
    if (toward >= 26 && drag.armed && visual === drag.startChecked) {
      visual = !drag.startChecked
      drag.didFlip = true
    }
    const committed =
      event.type === 'pointercancel'
        ? drag.startChecked
        : drag.didFlip
          ? visual
          : !drag.startChecked
    switchDraggedRef.current = true
    switchDragRef.current = null
    setVisualOn(committed)
    setChecked(committed)
    setKnobDragX(null)
    if (liftTimerRef.current !== null) clearTimeout(liftTimerRef.current)
    const remaining = Math.max(0, liftStartRef.current + 235 - performance.now())
    liftTimerRef.current = setTimeout(() => setLensOn(false), remaining)
  }

  const onSwitchClick = () => {
    if (switchDraggedRef.current) {
      switchDraggedRef.current = false
      return
    }
    const next = !checked
    setVisualOn(next)
    setChecked(next)
  }

  return (
    <div
      className="kit-demo-switch"
      style={{ touchAction: 'none' }}
      onPointerDown={onSwitchPointerDown}
      onPointerMove={onSwitchPointerMove}
      onPointerUp={endSwitchDrag}
      onPointerCancel={endSwitchDrag}
    >
      <span
        className={\`kit-demo-switch__wrap \${visualOn ? 'kit-demo-switch__wrap--on' : ''}\`}
      >
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          {...studioProps}
          refThickness={{{refThickness}}}
          shapeRadius={100}
          shapeRoundness={2}
          glareAngleMode="{{glareAngleMode}}"
          className="kit-demo-switch__pane"
        >
          <span
            className="kit-demo-switch__track"
            style={{ backgroundColor: visualOn ? '{{onColor}}' : '{{offColor}}' }}
            aria-hidden="true"
          />
          <span className="kit-demo-switch__off-dot" aria-hidden="true" />
          <span className="kit-demo-switch__on-dash" aria-hidden="true" />
        </LiquidGlass>
        <LiquidGlass
          {...GLASS_STUDIO_DEFAULTS}
          {...studioProps}
          tint={{{tint}}}
          refThickness={Math.max(1, ({{refThickness}} / 6) * (10 - 2 * knobLift))}
          refFresnelRange={studioProps.refFresnelRange + 5 * knobLift}
          refFresnelFactor={Math.max(0, studioProps.refFresnelFactor - 14 * knobLift)}
          glareFactor={Math.max(0, studioProps.glareFactor - 75 * knobLift)}
          magnification={1 - 0.22 * knobLift}
          shapeRadius={100}
          shapeRoundness={2}
          glareAngleMode="{{glareAngleMode}}"
          ref={knobPaneRef}
          className="kit-demo-switch__knob-pane"
        >
          <span aria-hidden="true" />
        </LiquidGlass>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label="Toggle"
          className="kit-demo-switch__hit"
          onClick={onSwitchClick}
        />
      </span>
    </div>
  )
}`,
    css: `  .kit-demo-switch {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 12px;
    min-height: 44px;
  }

  .kit-demo-switch__wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }

  .kit-demo-switch__pane {
    width: 63px;
    height: 28px;
    padding: 0;
  }

  .kit-demo-switch__track {
    position: absolute;
    inset: 0;
    border-radius: 9999px;
    transition: background-color 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .kit-demo-switch__wrap--on .kit-demo-switch__track {
    transition-duration: 0.68s;
  }

  .kit-demo-switch__pane > .liquid-glass__content {
    position: relative;
    display: block;
    height: 100%;
  }

  .kit-demo-switch__hit {
    position: absolute;
    inset: -8px 0;
    width: 100%;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    cursor: pointer;
    touch-action: none;
    -webkit-tap-highlight-color: transparent;

  }

  .kit-demo-switch__off-dot {
    position: absolute;
    right: 8.5px;
    top: 50%;
    width: 9px;
    height: 9px;
    border: 1.5px solid rgba(255, 255, 255, 0.55);
    border-radius: 50%;
    transform: translateY(-50%);
    transition: opacity 0.2s ease;
  }

  .kit-demo-switch__wrap--on .kit-demo-switch__off-dot {
    opacity: 0;
  }

  .kit-demo-switch__on-dash {
    position: absolute;
    left: 13px;
    top: 50%;
    width: 3px;
    height: 13px;
    border-radius: 9999px;
    background: rgba(255, 255, 255, 0.9);
    transform: translate(-50%, -50%);
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  .kit-demo-switch__wrap--on .kit-demo-switch__on-dash {
    opacity: 1;
  }

  .kit-demo-switch__knob-pane {
    position: absolute;
    left: 2px;
    top: 10px;
    width: 37px;
    height: 24px;
    padding: 0;
    transform: translateX(22px);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  }

  .kit-demo-switch__knob-pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .kit-demo-switch__wrap:has(.kit-demo-switch__hit:active) .kit-demo-switch__knob-pane {
    box-shadow: 0 7px 6px rgba(0, 0, 0, 0.18);
  }`,
  },
  {
    slug: 'segmented-control',
    name: 'Tabs',
    description: 'A glass segmented control with a sliding lens and drag scrub.',
    category: 'controls',
    props: [
      {
        name: 'items',
        type: 'SegmentedControlItem[]',
        description: 'Options as { value, label, icon? }. Required.',
      },
      {
        name: 'value / defaultValue',
        type: 'string | null',
        description: 'Controlled value, or the starting value when uncontrolled.',
      },
      {
        name: 'onValueChange',
        type: '(value: string) => void',
        description: 'Called when click, scrub or keyboard selection changes the value.',
      },
      {
        name: 'glassProps',
        type: 'Partial<LiquidGlassProps>',
        description:
          'Forwarded to the sliding lens. The track uses GLASS_STUDIO_DEFAULTS with a 6px edge.',
      },
      {
        name: 'className, style, aria-label, aria-labelledby',
        type: 'HTMLAttributes<HTMLDivElement>',
        description: 'The label props are forwarded to the radiogroup.',
      },
      {
        name: 'ref',
        type: 'HTMLDivElement',
        description: 'Forwarded to the root element.',
      },
    ],
    controls: [
      {
        kind: 'select',
        id: 'value',
        label: 'Selected',
        defaultValue: 'bold',
        options: [
          { value: 'light', label: 'Light' },
          { value: 'bold', label: 'Bold' },
          { value: 'max', label: 'Max' },
        ],
      },
      {
        kind: 'select',
        id: 'glareAngleMode',
        label: 'Glare',
        defaultValue: 'interactive',
        options: [
          { value: 'manual', label: 'Manual' },
          { value: 'interactive', label: 'Interactive' },
        ],
      },
      {
        kind: 'color',
        id: 'accent',
        label: 'Accent',
        defaultValue: '#5ac8fa',
        format: 'css',
      },
      {
        kind: 'slider',
        id: 'refThickness',
        label: 'Edge thickness',
        defaultValue: 6,
        min: 1,
        max: 9,
        step: 1,
        unit: 'px',
      },
      {
        kind: 'color',
        id: 'lensTint',
        label: 'Lens tint',
        defaultValue: '#ffffff',
        format: 'rgba',
        alphaControlId: 'lensTintOpacity',
      },
      {
        kind: 'slider',
        id: 'lensTintOpacity',
        label: 'Lens opacity',
        defaultValue: 0.35,
        min: 0,
        max: 1,
        step: 0.05,
        unit: '%',
        displayScale: 100,
      },
      ...glassStudioControls(),
    ],
    code: `import { useState, type CSSProperties } from 'react'
import { SegmentedControl } from 'react-liquid-glass-component'

type EdgeOption = 'light' | 'bold' | 'max'
const edgeOptions: { value: EdgeOption; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'bold', label: 'Bold' },
  { value: 'max', label: 'Max' },
]

export function SegmentedDemo() {
  const [edge, setEdge] = useState<EdgeOption>('{{value}}')
${glassStudioCode}
  const segmentedStyle: CSSProperties & {
    '--liquid-glass-accent': string
    '--liquid-glass-lens-tint': string
  } = {
    '--liquid-glass-accent': '{{accent}}',
    '--liquid-glass-lens-tint': '{{lensTint}}',
  }

  return (
    <SegmentedControl
      items={edgeOptions.map((option) => ({ value: option.value, label: option.label }))}
      value={edge}
      onValueChange={(value) => setEdge(value as EdgeOption)}
      aria-label=""
      glassProps={{ ...studioProps, glareAngleMode: '{{glareAngleMode}}', refThickness: {{refThickness}} }}
      style={segmentedStyle}
      className="kit-demo-segmented__control"
    />
  )
}`,
    css: `  .kit-demo-segmented__control {
    width: 180px;
    max-width: 100%;
  }`,
  },
  {
    slug: 'navbar',
    name: 'Navbar',
    description: 'The glass navigation bar shown at the top of the homepage.',
    category: 'navigation',
    props: [
      {
        name: 'current',
        type: "'showcase' | 'demo' | 'scroll-edge' | 'components'",
        description:
          'Marks the matching link with aria-current="page" and selects the compact bottom tab.',
      },
      {
        name: 'settings',
        type: 'GlassStudioProps',
        defaultValue: 'GLASS_STUDIO_DEFAULTS',
        description: 'Forwarded to the bar and compact bottom tab bar panes.',
      },
      {
        name: 'glareAngleMode',
        type: "'manual' | 'interactive'",
        defaultValue: "'manual'",
        description: 'Forwarded to every glass pane the bar renders.',
      },
      {
        name: 'lensProfile / lensMaterial',
        type: "'studio' | 'ios' / 'regular' | 'clear'",
        defaultValue: "'studio' / 'regular'",
        description: 'Material overrides shared with the page scene.',
      },
      {
        name: 'convexity',
        type: 'number',
        defaultValue: '0',
        description: 'Body convexity forwarded to the glass bar.',
      },
      {
        name: 'standaloneBorderRadius',
        type: 'number',
        description: 'Optional corner radius when rendered outside a scene.',
      },
      {
        name: 'onMenuOpenChange',
        type: '(open: boolean) => void',
        description: 'Called when the compact menu opens or closes.',
      },
      {
        name: 'preview',
        type: 'boolean',
        defaultValue: 'false',
        description:
          'Renders the bar inline without the fixed positioning or compact bottom tab bar, for embedding in the kit preview.',
      },
    ],
    controls: [
      {
        kind: 'select',
        id: 'current',
        label: 'Current page',
        defaultValue: 'showcase',
        options: [
          { value: 'showcase', label: 'Showcase' },
          { value: 'components', label: 'Components' },
        ],
      },
      {
        kind: 'select',
        id: 'glareAngleMode',
        label: 'Glare',
        defaultValue: 'interactive',
        options: [
          { value: 'manual', label: 'Manual' },
          { value: 'interactive', label: 'Interactive' },
        ],
      },
      {
        kind: 'select',
        id: 'lensProfile',
        label: 'Profile',
        defaultValue: 'studio',
        options: [
          { value: 'studio', label: 'Studio' },
          { value: 'ios', label: 'iOS' },
        ],
      },
      {
        kind: 'select',
        id: 'lensMaterial',
        label: 'Material',
        defaultValue: 'regular',
        options: [
          { value: 'regular', label: 'Regular' },
          { value: 'clear', label: 'Clear' },
        ],
        enabledWhen: { id: 'lensProfile', equals: 'ios' },
      },
      {
        kind: 'slider',
        id: 'refThickness',
        label: 'Edge thickness',
        defaultValue: 15,
        min: 1,
        max: 15,
        step: 1,
        unit: 'px',
      },
      {
        kind: 'slider',
        id: 'tintOpacity',
        label: 'Tint opacity',
        defaultValue: 0,
        min: 0,
        max: 1,
        step: 0.05,
        unit: '%',
        displayScale: 100,
      },
      {
        kind: 'color',
        id: 'tint',
        label: 'Tint',
        defaultValue: '#ffffff',
        alphaControlId: 'tintOpacity',
        disabledWhen: { id: 'tintOpacity', equals: 0 },
      },
      {
        kind: 'slider',
        id: 'convexity',
        label: 'Convexity',
        defaultValue: 0,
        min: 0,
        max: 1,
        step: 0.1,
      },
      ...glassStudioControls(),
    ],
    code: `'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import styled from 'styled-components'
import { CodeXml, Eye, LayoutGrid } from 'lucide-react'
import {
  GLASS_STUDIO_DEFAULTS,
  LiquidGlass,
  TabBar,
  type GlassStudioProps,
  type TabBarItem,
} from 'react-liquid-glass-component'

const colors = { foreground: '#fff' } as const
const fontSize = { sm: '0.72rem', lg: '0.9rem', '2xl': '1rem' } as const
const fontWeight = { medium: 500, bold: 700 } as const

const NavbarStyled = styled(LiquidGlass)\`
  &.navbar {
    top: max(16px, env(safe-area-inset-top));
    left: max(16px, env(safe-area-inset-left));
    right: max(16px, env(safe-area-inset-right));
    max-width: 960px;
    margin-inline: auto;
    z-index: 100;
    min-width: 0;
  }

  & > .liquid-glass__content {
    display: block;
  }

  .navbar__inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    height: 62px;
    max-width: 1600px;
    margin: 0 auto;
    padding-left: 24px;
    padding-right: 24px;
  }

  .navbar__logo {
    flex-shrink: 0;
    color: \${colors.foreground};
    font-size: \${fontSize['2xl']};
    font-weight: \${fontWeight.bold};
    letter-spacing: -0.02em;
    line-height: 1.5;
    white-space: nowrap;
    padding: 4px 6px;
    margin-inline: -6px;
    border-radius: 6px;
  }

  .navbar__links {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .navbar__link,
  .navbar__toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    padding: 10px 12px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: \${colors.foreground};
    font: inherit;
    font-size: \${fontSize.sm};
    font-weight: \${fontWeight.medium};
    line-height: 1.5;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:hover {
      color: \${colors.foreground};
    }

  }

  .navbar__link[aria-current='page'] {
    color: \${colors.foreground};
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .navbar__toggle {
    display: none;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    width: 40px;
    height: 40px;
    min-width: 0;
    min-height: 0;
    padding: 11px;
    border: 0;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.08);
    color: \${colors.foreground};
    transition: background-color 0.15s ease;

    &:hover {
      background: rgba(255, 255, 255, 0.14);
      color: \${colors.foreground};
    }
  }

  .navbar__toggle span {
    display: block;
    width: 100%;
    height: 1.5px;
    background: currentColor;
    transition:
      transform 0.2s ease,
      opacity 0.15s linear;
  }

  .navbar__toggle--open span:nth-child(1) {
    transform: translateY(5.5px) rotate(45deg);
  }

  .navbar__toggle--open span:nth-child(2) {
    opacity: 0;
  }

  .navbar__toggle--open span:nth-child(3) {
    transform: translateY(-5.5px) rotate(-45deg);
  }

  .navbar__mobile {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 16px 16px;
  }

  .navbar__mobile .navbar__link {
    justify-content: flex-start;
    width: 100%;
    font-size: \${fontSize.lg};
  }

  @media (min-width: 421px) and (max-width: 600px) {
    .navbar__inner {
      gap: 8px;
      padding-left: 12px;
      padding-right: 12px;
    }

    .navbar__link {
      padding-left: 8px;
      padding-right: 8px;
    }
  }

  @media (min-width: 421px) {
    .navbar__mobile {
      display: none;
    }
  }

  @media (max-width: 700px) {
    &.navbar {
      display: none;
    }
  }

  .navbar__toggle-pane {
    display: none;
    width: 40px;
    height: 40px;
    flex: none;
    padding: 0;
  }

  .navbar__toggle-pane > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .navbar__toggle-pane .navbar__toggle {
    display: flex;
    width: 100%;
    height: 100%;
    background: transparent;

    &:hover {
      background: transparent;
    }
  }

  @media (max-width: 900px) {
    &.navbar--external-menu .navbar__toggle-pane,
    &.navbar--preview .navbar__toggle-pane {
      display: block;
    }

    &.navbar--external-menu .navbar__links,
    &.navbar--preview .navbar__links {
      display: none;
    }
  }

  @media (max-width: 420px) {
    .navbar__links {
      display: none;
    }

    .navbar__toggle {
      display: flex;
    }
  }

  &.navbar--preview {
    position: relative;
    top: auto;
    left: auto;
    right: auto;
    z-index: auto;
    display: flex;
    width: 100%;
    max-width: 100%;
    margin-inline: 0;
  }
\`

const pages = [
  { id: 'showcase', href: '/', label: 'Showcase' },
  { id: 'components', href: '/components', label: 'Components' },
] as const

export type NavbarPage = 'showcase' | 'demo' | 'scroll-edge' | 'components'

interface NavbarProps {
  current: NavbarPage
  settings?: GlassStudioProps
  convexity?: number
  glareAngleMode?: 'manual' | 'interactive'
  lensProfile?: 'studio' | 'ios'
  lensMaterial?: 'regular' | 'clear'
  standaloneBorderRadius?: number
  onMenuOpenChange?: (open: boolean) => void
  /** Controlled menu state shared by the top toggle and the bottom menu button. */
  menuOpen?: boolean
  /** Swap the bottom bar GitHub button for a hamburger menu button. */
  bottomMenuButton?: boolean
  /** Keep the mobile bottom bar at full width instead of minimizing on scroll. */
  disableBottomMinimize?: boolean
  /** Render the bar inline without the fixed layout or compact bottom tabs. */
  preview?: boolean
}

/** Render inside the page's LiquidGlassScene so navigation shares its renderer. */
const BottomNavStyled = styled.div\`
  display: none;

  @media (max-width: 700px) {
    display: flex;
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    bottom: max(21px, env(safe-area-inset-bottom));
    z-index: 100;
    gap: 8px;
    align-items: center;
    justify-content: center;
    max-width: calc(100vw - 42px);
  }

  .bottom-tab__bar {
    width: min(274px, calc(100vw - 112px));
    touch-action: none;

    &[data-minimized] {
      width: 62px;
    }
  }

  .bottom-tab__scale {
    position: relative;
  }

  .bottom-tab__search {
    width: 62px;
    height: 62px;
    padding: 0;
    flex: none;
  }

  .bottom-tab__search > .liquid-glass__content {
    display: block;
    height: 100%;
  }

  .bottom-tab__search-link {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    color: \${colors.foreground};
    -webkit-tap-highlight-color: transparent;

  }

  .bottom-tab__menu-button {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 5px;
    width: 100%;
    height: 100%;
    padding: 0 21px;
    border: 0;
    background: transparent;
    color: \${colors.foreground};
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .bottom-tab__menu-button span {
    display: block;
    width: 100%;
    height: 1.5px;
    background: currentColor;
    transition:
      transform 0.2s ease,
      opacity 0.15s linear;
  }

  .bottom-tab__menu-button--open span:nth-child(1) {
    transform: translateY(6.5px) rotate(45deg);
  }

  .bottom-tab__menu-button--open span:nth-child(2) {
    opacity: 0;
  }

  .bottom-tab__menu-button--open span:nth-child(3) {
    transform: translateY(-6.5px) rotate(-45deg);
  }
\`

const bottomTabs = [
  { id: 'showcase', href: '/', label: 'Showcase', Icon: Eye },
  { id: 'components', href: '/components', label: 'Components', Icon: LayoutGrid },
] as const

function BottomTabBar({
  current,
  settings,
  glareAngleMode,
  lensProfile,
  lensMaterial,
  standaloneBorderRadius,
  menuOpen,
  onMenuToggle,
  disableMinimize,
}: {
  current: NavbarPage
  settings: GlassStudioProps
  glareAngleMode: 'manual' | 'interactive'
  lensProfile: 'studio' | 'ios'
  lensMaterial: 'regular' | 'clear'
  standaloneBorderRadius?: number
  menuOpen?: boolean
  onMenuToggle?: () => void
  disableMinimize?: boolean
}) {
  const router = useRouter()
  const [minimized, setMinimized] = useState(false)
  const [pendingTab, setPendingTab] = useState<(typeof bottomTabs)[number]['id'] | null>(null)
  const [routeTab, setRouteTab] = useState<NavbarPage>(current)
  const lastScrollYRef = useRef(0)
  const lastNavigationRef = useRef<{ value: string; at: number } | null>(null)
  const selectedTab = bottomTabs.some((tab) => tab.id === current) ? current : 'showcase'
  const activeTab = pendingTab ?? selectedTab
  const items: TabBarItem[] = bottomTabs.map((page) => ({
    value: page.id,
    label: page.label,
    icon: <page.Icon size={26} strokeWidth={2} />,
  }))

  if (routeTab !== current) {
    setRouteTab(current)
    if (pendingTab !== null) setPendingTab(null)
  }

  useEffect(() => {
    if (disableMinimize) return
    const onScroll = () => {
      const y = window.scrollY
      const lastY = lastScrollYRef.current
      if (y === 0) setMinimized(false)
      else if (y > lastY + 24) setMinimized(true)
      else if (y < lastY - 24) setMinimized(false)
      lastScrollYRef.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [disableMinimize])

  return (
    <BottomNavStyled>
      <div className="bottom-tab__scale">
        <TabBar
          items={items}
          value={activeTab}
          onValueChange={(value) => {
            const tab = bottomTabs.find((item) => item.id === value)
            if (!tab) return
            const now = performance.now()
            const last = lastNavigationRef.current
            if (last && last.value === value && now - last.at < 500) return
            lastNavigationRef.current = { value, at: now }
            setPendingTab(tab.id)
            router.push(tab.href)
          }}
          minimized={disableMinimize ? false : minimized}
          glassProps={{
            ...settings,
            lensProfile,
            lensMaterial,
            glareAngleMode,
            ...(standaloneBorderRadius ? { borderRadius: standaloneBorderRadius } : {}),
          }}
          className="bottom-tab__bar"
          aria-label="Main navigation"
        />
      </div>
      <LiquidGlass
        {...settings}
        lensProfile={lensProfile}
        lensMaterial={lensMaterial}
        shapeRadius={100}
        shapeRoundness={2}
        glareAngleMode={glareAngleMode}
        borderRadius={standaloneBorderRadius}
        {...(onMenuToggle ? { tint: { r: 92, g: 170, b: 255, a: 0.5 } } : {})}
        className="bottom-tab__search"
      >
        {onMenuToggle ? (
          <button
            type="button"
            className={
              'bottom-tab__menu-button' + (menuOpen ? ' bottom-tab__menu-button--open' : '')
            }
            aria-label={menuOpen ? 'Close menu' : 'Menu'}
            aria-expanded={menuOpen}
            aria-controls="kit-menu-panel"
            onClick={onMenuToggle}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        ) : (
          <a
            className="bottom-tab__search-link"
            href="https://github.com/SAHAJOHN/react-liquid-glass-component"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
          >
            <CodeXml size={26} strokeWidth={2} />
          </a>
        )}
      </LiquidGlass>
    </BottomNavStyled>
  )
}

export default function Navbar({
  current,
  settings = GLASS_STUDIO_DEFAULTS,
  convexity = 0,
  glareAngleMode = 'manual',
  lensProfile = 'studio',
  lensMaterial = 'regular',
  standaloneBorderRadius,
  onMenuOpenChange,
  menuOpen: controlledMenuOpen,
  bottomMenuButton = false,
  disableBottomMinimize = false,
  preview = false,
}: NavbarProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const [internalMenuOpen, setInternalMenuOpen] = useState(false)
  const menuOpen = controlledMenuOpen ?? internalMenuOpen
  const closeMenu = useCallback(() => {
    setInternalMenuOpen(false)
    onMenuOpenChange?.(false)
  }, [onMenuOpenChange])
  const toggleMenu = useCallback(() => {
    const next = !menuOpen
    if (controlledMenuOpen === undefined) setInternalMenuOpen(next)
    onMenuOpenChange?.(next)
  }, [controlledMenuOpen, menuOpen, onMenuOpenChange])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 421px)')
    const onChange = () => {
      if (desktop.matches) closeMenu()
    }
    desktop.addEventListener('change', onChange)
    return () => desktop.removeEventListener('change', onChange)
  }, [closeMenu])

  useEffect(() => {
    if (!menuOpen || controlledMenuOpen !== undefined) return
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) closeMenu()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      closeMenu()
      menuButtonRef.current?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', closeMenu, { capture: true, passive: true })
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', closeMenu, true)
    }
  }, [menuOpen, controlledMenuOpen, closeMenu])

  const links = () =>
    preview ? (
      <>
        {pages.map((page) => (
          <span
            key={page.id}
            className="navbar__link"
            aria-current={page.id === current ? 'page' : undefined}
          >
            {page.label}
          </span>
        ))}
        <span className="navbar__link">GitHub</span>
      </>
    ) : (
      <>
        {pages.map((page) => (
          <Link
            key={page.id}
            href={page.href}
            className="navbar__link"
            aria-current={page.id === current ? 'page' : undefined}
            onClick={closeMenu}
          >
            {page.label}
          </Link>
        ))}
        <a
          className="navbar__link"
          href="https://github.com/SAHAJOHN/react-liquid-glass-component"
          target="_blank"
          rel="noopener noreferrer"
          onClick={closeMenu}
        >
          GitHub
        </a>
      </>
    )

  return (
    <>
    <NavbarStyled
      {...settings}
      lensProfile={lensProfile}
      lensMaterial={lensMaterial}
      shapeRadius={100}
      shapeRoundness={2}
      convexity={convexity}
      glareAngleMode={glareAngleMode}
      borderRadius={standaloneBorderRadius}
      ref={rootRef}
      className={
        preview
          ? 'navbar navbar--preview'
          : 'navbar' + (bottomMenuButton ? ' navbar--external-menu' : '')
      }
      role="navigation"
      aria-label={preview ? 'Main navigation preview' : 'Main navigation'}
      style={preview ? undefined : { position: 'fixed' }}
    >
      <div className="navbar__inner">
        <span className="navbar__logo">Liquid Glass</span>
        <div className="navbar__links">{links()}</div>
        {bottomMenuButton || preview ? (
          <LiquidGlass
            {...settings}
            lensProfile={lensProfile}
            lensMaterial={lensMaterial}
            shapeRadius={100}
            shapeRoundness={2}
            glareAngleMode={glareAngleMode}
            tint={{ r: 92, g: 170, b: 255, a: 0.5 }}
            className="navbar__toggle-pane"
          >
            {preview ? (
              <span className="navbar__toggle" aria-hidden="true">
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span aria-hidden="true" />
              </span>
            ) : (
              <button
                ref={menuButtonRef}
                type="button"
                className={'navbar__toggle' + (menuOpen ? ' navbar__toggle--open' : '')}
                aria-expanded={menuOpen}
                aria-controls={bottomMenuButton ? 'kit-menu-panel' : menuId}
                aria-label={menuOpen ? 'Close menu' : 'Menu'}
                onClick={toggleMenu}
              >
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span aria-hidden="true" />
              </button>
            )}
          </LiquidGlass>
        ) : (
          <button
            ref={menuButtonRef}
            type="button"
            className={'navbar__toggle' + (menuOpen ? ' navbar__toggle--open' : '')}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={toggleMenu}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        )}
      </div>
      {menuOpen && (
        <div className="navbar__mobile" id={menuId}>
          {links()}
        </div>
      )}
    </NavbarStyled>
    {preview ? null : (
      <BottomTabBar
        current={current}
        settings={settings}
        glareAngleMode={glareAngleMode}
        lensProfile={lensProfile}
        lensMaterial={lensMaterial}
        standaloneBorderRadius={standaloneBorderRadius}
        menuOpen={menuOpen}
        onMenuToggle={bottomMenuButton ? toggleMenu : undefined}
        disableMinimize={disableBottomMinimize}
      />
    )}
    </>
  )
}

export function NavbarDemo() {
${glassStudioCode}
  return (
    <div className="kit-demo-navbar">
      <Navbar
        current="{{current}}"
        preview
        glareAngleMode="{{glareAngleMode}}"
        lensProfile="{{lensProfile}}"
        lensMaterial="{{lensMaterial}}"
        convexity={{{convexity}}}
        settings={{ ...GLASS_STUDIO_DEFAULTS, ...studioProps, refThickness: {{refThickness}}, tint: {{tint}} }}
      />
    </div>
  )
}`,
    css: `  .kit-demo-navbar {
    display: flex;
    justify-content: center;
    width: 100%;
    max-width: 640px;
    min-width: 0;
  }

@media (max-width: 900px) {
  .kit-demo-navbar .navbar__inner {
    padding-left: 12px;
    padding-right: 12px;
  }
}`,
  },
  {
    slug: 'tab-bar',
    name: 'TabBar',
    description: 'The compact glass tab bar used for bottom navigation.',
    category: 'navigation',
    props: [
      {
        name: 'items',
        type: 'TabBarItem[]',
        description:
          'Each item is { value, label, icon?, href? }. If every item has href the row becomes a navigation landmark of links, otherwise it is a tablist. Required.',
      },
      {
        name: 'value / defaultValue',
        type: 'string | null',
        description: 'Controlled selection, or the starting value when uncontrolled.',
      },
      {
        name: 'onValueChange',
        type: '(value: string) => void',
        description: 'Called when click, scrub or keyboard selection changes the tab.',
      },
      {
        name: 'minimized',
        type: 'boolean',
        defaultValue: 'false',
        description: 'Collapse to the selected tab at 62px width.',
      },
      {
        name: 'glassProps',
        type: 'Partial<LiquidGlassProps>',
        description: 'Forwarded to the bar and lens panes.',
      },
      {
        name: 'link',
        type: 'ElementType',
        defaultValue: "'a'",
        description: 'Link component for href items, for example next/link.',
      },
      {
        name: 'className, style, aria-label',
        type: 'HTMLAttributes<HTMLDivElement>',
        description: 'aria-label names the tablist or navigation landmark.',
      },
    ],
    controls: [
      {
        kind: 'select',
        id: 'value',
        label: 'Active tab',
        defaultValue: 'showcase',
        options: [
          { value: 'showcase', label: 'Showcase' },
          { value: 'demo', label: 'Demo' },
          { value: 'scroll-edge', label: 'ScrollEdge' },
        ],
      },
      {
        kind: 'select',
        id: 'glareAngleMode',
        label: 'Glare',
        defaultValue: 'interactive',
        options: [
          { value: 'manual', label: 'Manual' },
          { value: 'interactive', label: 'Interactive' },
        ],
      },
      {
        kind: 'color',
        id: 'accent',
        label: 'Accent',
        defaultValue: '#5ac8fa',
        format: 'css',
      },
      {
        kind: 'slider',
        id: 'refThickness',
        label: 'Edge thickness',
        defaultValue: 15,
        min: 1,
        max: 15,
        step: 1,
        unit: 'px',
      },
      {
        kind: 'toggle',
        id: 'minimized',
        label: 'Minimized',
        defaultValue: false,
      },
      {
        kind: 'color',
        id: 'lensTint',
        label: 'Lens tint',
        defaultValue: '#ffffff',
        format: 'rgba',
        alphaControlId: 'lensTintOpacity',
      },
      {
        kind: 'slider',
        id: 'lensTintOpacity',
        label: 'Lens opacity',
        defaultValue: 0.35,
        min: 0,
        max: 1,
        step: 0.05,
        unit: '%',
        displayScale: 100,
      },
      ...glassStudioControls(),
    ],
    code: `import { useState, type CSSProperties } from 'react'
import { ArrowUpDown, Eye, Play } from 'lucide-react'
import { TabBar, type TabBarItem } from 'react-liquid-glass-component'

const kitTabItems: TabBarItem[] = [
  { value: 'showcase', label: 'Showcase', icon: <Eye size={26} strokeWidth={2} /> },
  { value: 'demo', label: 'Demo', icon: <Play size={26} strokeWidth={2} /> },
  { value: 'scroll-edge', label: 'ScrollEdge', icon: <ArrowUpDown size={26} strokeWidth={2} /> },
]

export function TabBarDemo() {
  const [active, setActive] = useState('{{value}}')
${glassStudioCode}
  const tabBarStyle: CSSProperties & {
    '--liquid-glass-accent': string
    '--liquid-glass-lens-tint': string
  } = {
    '--liquid-glass-accent': '{{accent}}',
    '--liquid-glass-lens-tint': '{{lensTint}}',
  }

  return (
    <div className="kit-demo-tabbar">
      <TabBar
        items={kitTabItems}
        value={active}
        onValueChange={setActive}
        minimized={{{minimized}}}
        aria-label="Kit preview tabs"
        glassProps={{ ...studioProps, glareAngleMode: '{{glareAngleMode}}', refThickness: {{refThickness}} }}
        style={tabBarStyle}
        className="kit-demo-tabbar__bar"
      />
    </div>
  )
}`,
    css: `  .kit-demo-tabbar {
    display: flex;
    justify-content: center;
    width: 100%;
    min-width: 0;
  }

  .kit-demo-tabbar__bar {
    width: min(274px, 100%);
  }

  .kit-demo-tabbar__bar[data-minimized] {
    width: 62px;
  }`,
  },
]
