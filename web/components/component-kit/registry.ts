/**
 * Serializable documentation data for the component kit page.
 *
 * No React elements and no client-only code live here, so the server page can
 * read entries directly. Live previews are mapped by slug in `./examples.tsx`.
 */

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
  code: string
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
          'Exported studio defaults. Spread them before overrides so every material value stays in sync.',
      },
      {
        name: 'className, style, aria-*, ref',
        type: 'HTMLAttributes<HTMLDivElement>',
        description: 'Merged onto the glass root. The ref points at the root element.',
      },
    ],
    code: `import { GLASS_STUDIO_DEFAULTS, LiquidGlass } from 'react-liquid-glass-component'

export function HeroPanel() {
  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      refThickness={20}
      glareAngleMode="interactive"
      className="hero-panel"
    >
      <h1>Liquid Glass</h1>
    </LiquidGlass>
  )
}`,
  },
  {
    slug: 'button',
    name: 'Glass button',
    description: 'A capsule glass button that copies the install command with a soft press spring.',
    category: 'actions',
    props: [
      {
        name: 'text',
        type: 'string',
        description: 'Command written to the clipboard with navigator.clipboard.writeText.',
      },
      {
        name: 'label',
        type: 'string',
        description:
          'Accessible name of the copied thing, used in aria-label, for example "install command".',
      },
      {
        name: 'glareAngleMode',
        type: "'manual' | 'interactive'",
        description: 'Forwarded to the glass pane.',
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
        name: 'onClick, aria-label, aria-live',
        type: 'native button attributes',
        description: 'The inner button keeps its native semantics and announces status changes.',
      },
    ],
    code: `import { GLASS_STUDIO_DEFAULTS, LiquidGlass } from 'react-liquid-glass-component'

export function CopyCommandButton({ command }: { command: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      tint={{ r: 92, g: 170, b: 255, a: 0.5 }}
      shapeRadius={100}
      shapeRoundness={2}
      glareAngleMode="interactive"
    >
      <button type="button" onClick={copy}>
        Button
      </button>
    </LiquidGlass>
  )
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
        name: 'shapeRadius, shapeRoundness',
        type: 'number',
        defaultValue: '100, 2',
        description: 'Circle geometry.',
      },
    ],
    code: `import { useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { GLASS_STUDIO_DEFAULTS, LiquidGlass } from 'react-liquid-glass-component'

export function MotionButton() {
  const [paused, setPaused] = useState(false)

  return (
    <LiquidGlass
      {...GLASS_STUDIO_DEFAULTS}
      refThickness={6}
      shapeRadius={100}
      shapeRoundness={2}
      glareAngleMode="interactive"
      className="motion-pane"
    >
      <button
        type="button"
        aria-label="Background motion"
        aria-pressed={paused}
        onClick={() => setPaused((value) => !value)}
      >
        {paused ? <Play size={18} /> : <Pause size={18} />}
      </button>
    </LiquidGlass>
  )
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
    code: `import { useState } from 'react'
import { GLASS_STUDIO_DEFAULTS, LiquidGlass } from 'react-liquid-glass-component'

export function GlareSwitch() {
  const [on, setOn] = useState(true)

  return (
    <span className="glare-switch" data-on={on}>
      <LiquidGlass
        {...GLASS_STUDIO_DEFAULTS}
        refThickness={6}
        shapeRadius={100}
        shapeRoundness={2}
        className="glare-switch__track"
      >
        <span className="glare-switch__fill" aria-hidden="true" />
      </LiquidGlass>
      <LiquidGlass
        {...GLASS_STUDIO_DEFAULTS}
        tint={{ r: 255, g: 255, b: 255, a: 0.92 }}
        shapeRadius={100}
        shapeRoundness={2}
        className="glare-switch__knob"
      >
        <span aria-hidden="true" />
      </LiquidGlass>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Toggle"
        onClick={() => setOn((value) => !value)}
      />
    </span>
  )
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
    code: `import { useState } from 'react'
import { SegmentedControl } from 'react-liquid-glass-component'

const tabs = [
  { value: 'light', label: 'Light' },
  { value: 'bold', label: 'Bold' },
  { value: 'max', label: 'Max' },
]

export function TabsExample() {
  const [tab, setTab] = useState('bold')

  return (
    <SegmentedControl
      items={tabs}
      value={tab}
      onValueChange={setTab}
      aria-label=""
      glassProps={{ glareAngleMode: 'interactive' }}
    />
  )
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
    code: `import { LiquidGlassScene } from 'react-liquid-glass-component'
import Navbar from '@/components/navbar'

export function Page() {
  return (
    <LiquidGlassScene background="#101c2b">
      <Navbar current="showcase" />
      <main>Page content</main>
    </LiquidGlassScene>
  )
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
    code: `import { ArrowUpDown, Eye, Play } from 'lucide-react'
import { TabBar } from 'react-liquid-glass-component'

const items = [
  { value: 'showcase', label: 'Showcase', icon: <Eye size={26} strokeWidth={2} /> },
  { value: 'demo', label: 'Demo', icon: <Play size={26} strokeWidth={2} /> },
  {
    value: 'scroll-edge',
    label: 'ScrollEdge',
    icon: <ArrowUpDown size={26} strokeWidth={2} />,
  },
]

export function BottomNavigation() {
  return <TabBar items={items} defaultValue="showcase" aria-label="Main navigation" />
}`,
  },
]
