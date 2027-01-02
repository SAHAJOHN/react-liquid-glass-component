// node scripts/verify-component-kit.mjs http://127.0.0.1:3101
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:3101')

async function loadKitModules() {
  const dir = new URL('../components/component-kit/', import.meta.url)
  const load = async (name) => {
    const source = readFileSync(new URL(name, dir), 'utf8')
    const js = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText
    return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
  }
  return { controls: await load('controls.ts'), registry: await load('registry.ts') }
}

function alternateControlValue(control) {
  if (control.kind === 'slider') {
    const span = control.max - control.min
    for (const raw of [control.max, control.min, control.min + span * 0.5, control.min + span * 0.73]) {
      const clamped = Math.min(control.max, Math.max(control.min, raw))
      const stepped = Math.round((clamped - control.min) / control.step) * control.step + control.min
      const decimals = Math.min(
        4,
        Math.max(
          (String(control.step).split('.')[1]?.length ?? 0),
          (String(control.min).split('.')[1]?.length ?? 0)
        )
      )
      const value = Number(stepped.toFixed(decimals))
      if (value !== control.defaultValue) return value
    }
    throw new Error(`no alternate value for slider ${control.id}`)
  }
  if (control.kind === 'toggle') return !control.defaultValue
  if (control.kind === 'select') {
    return control.options.find((option) => option.value !== control.defaultValue).value
  }
  if (control.kind === 'text') return `${control.defaultValue} 7`
  if (control.kind === 'color') {
    return control.defaultValue.toLowerCase() === '#ff0000' ? '#00ff00' : '#ff0000'
  }
  throw new Error(`unknown control kind for ${control.id}`)
}

function snippetSyntaxErrors(code) {
  const result = ts.transpileModule(code, {
    fileName: 'kit-snippet.tsx',
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
    reportDiagnostics: true,
  })
  return (result.diagnostics ?? [])
    .filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error)
    .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, ' '))
}

async function verifyCodeSync() {
  const { controls, registry } = await loadKitModules()
  for (const entry of registry.KIT_ENTRIES) {
    const defaults = controls.getKitControlDefaults(entry.controls)
    const baseCode = controls.renderKitCode(entry.code, entry.controls, defaults)
    assert.equal(
      /\{\{[A-Za-z0-9_]+\}\}/.test(baseCode),
      false,
      `${entry.slug} usage code has no unresolved prop tokens`
    )
    assert.deepEqual(snippetSyntaxErrors(baseCode), [], `${entry.slug} usage code parses as TSX`)
    const directTokens = new Set(
      [...entry.code.matchAll(/\{\{([A-Za-z0-9_]+)\}\}/g)].map((match) => match[1])
    )
    const alphaIds = new Set(
      entry.controls
        .filter((control) => control.kind === 'color' && control.alphaControlId)
        .map((control) => control.alphaControlId)
    )
    for (const control of entry.controls) {
      assert.ok(
        directTokens.has(control.id) || alphaIds.has(control.id),
        `${entry.slug} ${control.id} is referenced by the usage code`
      )
      const alternate = alternateControlValue(control)
      const changed = {
        ...defaults,
        [control.id]: alternate,
      }
      const changedCode = controls.renderKitCode(entry.code, entry.controls, changed)
      assert.notEqual(
        changedCode,
        baseCode,
        `${entry.slug} ${control.id} updates the usage code`
      )
      if (control.kind === 'select') {
        const rendered = new Set()
        for (const option of control.options) {
          const optionCode = controls.renderKitCode(entry.code, entry.controls, {
            ...defaults,
            [control.id]: option.value,
          })
          assert.equal(
            rendered.has(optionCode),
            false,
            `${entry.slug} ${control.id} option ${option.value} has distinct usage code`
          )
          rendered.add(optionCode)
        }
      }
      if (control.kind === 'text') {
        const escaped = controls.renderKitCode(entry.code, entry.controls, {
          ...defaults,
          [control.id]: `A <B> & "C" 'D' {E}`,
        })
        assert.deepEqual(
          snippetSyntaxErrors(escaped),
          [],
          `${entry.slug} ${control.id} escapes JSX characters in usage code`
        )
      }
    }
  }
  const switchEntry = registry.KIT_ENTRIES.find((entry) => entry.slug === 'switch')
  const switchDefaults = controls.getKitControlDefaults(switchEntry.controls)
  const switchOff = controls.renderKitCode(switchEntry.code, switchEntry.controls, {
    ...switchDefaults,
    checked: false,
  })
  assert.ok(
    switchOff.includes('const [checked, setChecked] = useState(false)'),
    'switch usage code initialises checked state from its control'
  )
  assert.ok(
    switchOff.includes('onCheckedChange={setChecked}'),
    'switch usage code wires the Switch component callback'
  )
  assert.ok(
    switchEntry.code.includes("import { Switch } from 'react-liquid-glass-component'"),
    'switch usage code imports the packaged Switch component'
  )
  const iconEntry = registry.KIT_ENTRIES.find((entry) => entry.slug === 'icon-button')
  assert.ok(
    iconEntry.code.includes("import { useEffect, useRef, useState } from 'react'"),
    'icon button usage code imports useEffect for its spring hook'
  )
}
const session = `liquid-component-kit-${process.pid}`
const init = join(tmpdir(), `${session}.js`)
writeFileSync(
  init,
  `window.__pageErrors=[];window.__sceneStatuses=[];const originalError=console.error;console.error=(...args)=>{window.__pageErrors.push(args.map(String).join(' '));originalError.apply(console,args)};addEventListener('error',e=>window.__pageErrors.push(e.message));addEventListener('unhandledrejection',e=>window.__pageErrors.push(String(e.reason)));document.addEventListener('liquid-glass:scene-status',e=>window.__sceneStatuses.push(e.detail),true);`
)

function browser(args, input) {
  const result = spawnSync('agent-browser', ['--session', session, '--json', ...args], {
    encoding: 'utf8',
    input,
    timeout: 60_000,
    maxBuffer: 4 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  const response = JSON.parse(result.stdout)
  if (!response.success) throw new Error(JSON.stringify(response.error))
  return response.data
}
const evaluate = (script) => browser(['eval', '--stdin'], script).result
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const settle = async (ms) => {
  await wait(ms)
  evaluate(
    `(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return true})()`
  )
}

async function waitForSceneReady(label, timeoutMs = 9000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const ready = evaluate(
      `document.querySelectorAll('.kit-stage[data-liquid-glass-scene-ready="true"]').length`
    )
    if (ready === 1) return
    await wait(250)
  }
  throw new Error(`scene did not become ready for ${label}`)
}

const KIT_ENTRIES = [
  ['liquid-glass', 'Liquid Glass'],
  ['button', 'Glass button'],
  ['icon-button', 'Icon button'],
  ['switch', 'Switch'],
  ['segmented-control', 'Tabs'],
  ['navbar', 'Navbar'],
  ['tab-bar', 'TabBar'],
]

const KIT_CONTROL_COUNTS = {
  'liquid-glass': 28,
  button: 25,
  'icon-button': 26,
  switch: 24,
  'segmented-control': 24,
  navbar: 26,
  'tab-bar': 25,
}

const KIT_SELECT_COUNTS = {
  'liquid-glass': 3,
  button: 1,
  'icon-button': 1,
  switch: 1,
  'segmented-control': 2,
  navbar: 4,
  'tab-bar': 2,
}

const selectDesktop = (slug, name) =>
  evaluate(`(() => {
    const item = [...document.querySelectorAll('.kit-sidebar__item')].find(
      (el) => el.textContent.trim() === ${JSON.stringify(name)}
    )
    if (!item) throw new Error('missing sidebar item ${name}')
    item.click()
    return true
  })()`)

const readDetail = () =>
  evaluate(`(() => {
    const stage = document.querySelector('.kit-stage')
    const canvas = stage?.querySelector('.liquid-glass-scene__canvas')
    const rect = stage?.getBoundingClientRect()
    const tokens = document.querySelectorAll('.kit-sidebar__item--active')
    return {
      title: document.querySelector('.kit-detail__title')?.textContent,
      hash: location.hash,
      activeItems: tokens.length,
      active: tokens[0]?.textContent?.trim() ?? null,
      stages: document.querySelectorAll('.kit-stage').length,
      ready: stage?.dataset.liquidGlassSceneReady === 'true',
      position: canvas ? getComputedStyle(canvas).position : null,
      canvasWidth: canvas?.style.width ?? null,
      canvasHeight: canvas?.style.height ?? null,
      hostWidth: rect?.width ?? 0,
      hostHeight: rect?.height ?? 0,
      errors: window.__pageErrors,
      fallbacks: window.__sceneStatuses.filter((status) => status.status === 'fallback'),
    }
  })()`)

let opened = false
try {
  await verifyCodeSync()
  browser(['--init-script', init, 'open', 'about:blank'])
  opened = true
  browser(['set', 'viewport', '1440', '900'])
  browser(['open', new URL('/components', base).href])
  await settle(2400)
  await waitForSceneReady('initial load')

  const top = evaluate(`(() => {
    const stage = document.querySelector('.kit-stage')
    const titleStyle = getComputedStyle(document.querySelector('.kit-detail__title'))
    const shell = document.querySelector('.kit-shell')
    const root = shell?.parentElement
    const sidebarStyle = getComputedStyle(document.querySelector('.kit-sidebar'))
    const tabs = [...document.querySelectorAll('.kit-tabs__control .liquid-glass-segmented__option')]
    return {
      route: location.pathname,
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      title: document.querySelector('.kit-detail__title')?.textContent,
      subtitle: document.querySelector('.kit-detail__subtitle')?.textContent,
      subtitleStyle: (() => { const el = document.querySelector('.kit-detail__subtitle'); if (!el) return null; const s = getComputedStyle(el); return { fontSize: s.fontSize, fontWeight: s.fontWeight, color: s.color, lineHeight: s.lineHeight } })(),
      titleFontSize: titleStyle.fontSize,
      titleFontWeight: titleStyle.fontWeight,
      titleLetterSpacing: titleStyle.letterSpacing,
      titleMarginBottom: titleStyle.marginBottom,
      rootBg: root ? getComputedStyle(root).backgroundColor : null,
      sidebarDisplay: sidebarStyle.display,
      sidebarPosition: sidebarStyle.position,
      sidebarTop: sidebarStyle.top,
      mobileIndexDisplay: document.querySelector('.kit-mobile-index') ? 'present' : 'none',
      sidebarItems: [...document.querySelectorAll('.kit-sidebar__item')].map((el) => el.textContent.trim()),
      sidebarGroupLabels: document.querySelectorAll('.kit-sidebar__group-label, .kit-sidebar__group').length,
      pickerPill: document.querySelectorAll('.kit-sidebar__picker-control .liquid-glass-segmented__lens').length,
      active: [...document.querySelectorAll('.kit-sidebar__item--active')].map((el) => el.textContent.trim()),
      picker: [...document.querySelectorAll('.kit-sidebar__picker-control .liquid-glass-segmented__option')].map((el) => el.textContent.trim()),
      filterPlaceholder: document.querySelector('.kit-sidebar__filter-input')?.getAttribute('placeholder'),
      tabs: tabs.map((el) => ({ text: el.textContent.trim(), selected: el.getAttribute('aria-checked') })),
      tabsPill: document.querySelectorAll('.kit-tabs__control .liquid-glass-segmented__lens').length,
      toolbarGlassPanes: document.querySelectorAll('.kit-sidebar__picker-control .liquid-glass-segmented__track.liquid-glass--managed,.kit-sidebar__picker-control .liquid-glass-segmented__lens.liquid-glass--managed,.kit-tabs__control .liquid-glass-segmented__track.liquid-glass--managed,.kit-tabs__control .liquid-glass-segmented__lens.liquid-glass--managed,.kit-copy-pane.liquid-glass--managed,.kit-preview__reset-pane.liquid-glass--managed').length,
      stages: document.querySelectorAll('.kit-stage').length,
      ready: stage?.dataset.liquidGlassSceneReady === 'true',
      previewHeight: Math.round(document.querySelector('.kit-preview')?.getBoundingClientRect().height ?? 0),
      previewStyle: (() => { const el = document.querySelector('.kit-preview'); if (!el) return null; const s = getComputedStyle(el); return { borderRadius: s.borderRadius, borderTopWidth: s.borderTopWidth } })(),
      resetButton: (() => { const el = document.querySelector('.kit-preview__reset'); if (!el) return null; const r = el.getBoundingClientRect(); return { width: Math.round(r.width), height: Math.round(r.height), aria: el.getAttribute('aria-label') } })(),
      gridSize: (() => { const s = getComputedStyle(document.querySelector('.kit-stage__grid')); return { size: s.backgroundSize, image: s.backgroundImage, animation: s.animationName, duration: s.animationDuration } })(),
      propsRows: document.querySelectorAll('.kit-props__table tbody tr').length,
      propsCount: document.querySelector('.kit-props__count')?.textContent,
      propsNames: document.querySelectorAll('.kit-props__name').length,
      propsNameWeight: (() => { const el = document.querySelector('.kit-props__name'); return el ? getComputedStyle(el).fontWeight : null })(),
      propsDefaultBg: (() => { const el = document.querySelector('.kit-props__default'); return el ? getComputedStyle(el).backgroundColor : null })(),
      relatedTitle: document.querySelector('.kit-related__title')?.textContent,
      relatedCards: document.querySelectorAll('.kit-related__card').length,
      layoutBoxes: (() => {
        const box = (sel) => {
          const el = document.querySelector(sel)
          if (!el) return null
          const r = el.getBoundingClientRect()
          return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) }
        }
        return {
          navbar: box('.navbar:not(.navbar--preview)'),
          sidebar: box('.kit-sidebar'),
          detail: box('.kit-detail'),
        }
      })(),
      sidebarScrollEdge: document.querySelectorAll('.kit-sidebar__scroll.scroll-edge').length,
      propsScrollEdge: document.querySelectorAll('.kit-props__scroll.scroll-edge').length,
      mobileIndexScrollEdge: document.querySelectorAll('.kit-mobile-index.scroll-edge').length,
      pageEdges: [...document.querySelectorAll('.page-scroll-edge')].map((el) => ({
        edge: el.dataset.edge,
        opacity: Number(getComputedStyle(el).opacity),
        overlays: el.querySelectorAll('.scroll-edge__overlay--shadow').length,
        z: getComputedStyle(el).zIndex,
        pe: getComputedStyle(el).pointerEvents,
      })),
      bottomNavEdge: (() => {
        const el = document.querySelector('.kit-bottom-nav-edge')
        if (!el) return null
        return {
          scrollEdge: el.classList.contains('scroll-edge'),
          overlays: el.querySelectorAll('.scroll-edge__overlay--shadow').length,
          display: getComputedStyle(el).display,
        }
      })(),
      topNavEdge: (() => {
        const el = document.querySelector('.kit-top-nav-edge')
        if (!el) return null
        const overlay = el.querySelector('.scroll-edge__overlay--shadow')
        const overlayStyle = overlay ? getComputedStyle(overlay) : null
        return {
          scrollEdge: el.classList.contains('scroll-edge'),
          overlays: el.querySelectorAll('.scroll-edge__overlay--shadow').length,
          display: getComputedStyle(el).display,
          opacity: Number(getComputedStyle(el).opacity),
          position: overlayStyle?.position,
          top: overlayStyle?.top,
          height: overlayStyle?.height,
          z: overlayStyle?.zIndex,
        }
      })(),
      pagerLinks: document.querySelectorAll('.kit-pager__link').length,
      pagerKeys: document.querySelectorAll('.kit-pager__key').length,
      pagerBg: (() => { const el = document.querySelector('.kit-pager'); return el ? getComputedStyle(el).backgroundColor : null })(),
      copyLabel: document.querySelector('.kit-copy')?.textContent.trim(),
      navActive: [...document.querySelectorAll('.navbar:not(.navbar--preview) [aria-current="page"]')].map((a) => a.getAttribute('href')),
      navLinks: [...document.querySelectorAll('.navbar:not(.navbar--preview) .navbar__links .navbar__link')].map((a) => a.textContent),
      navSceneReady: document.querySelector('.kit-nav-scene')?.getAttribute('data-liquid-glass-scene-ready'),
      navPanes: [...document.querySelectorAll('.kit-nav-scene .liquid-glass')].map((pane) => ({
        managed: pane.classList.contains('liquid-glass--managed'),
        standalone: pane.classList.contains('liquid-glass--svg') || !pane.classList.contains('liquid-glass--managed'),
      })),
      errors: window.__pageErrors,
      fallbacks: window.__sceneStatuses.filter((status) => status.status === 'fallback'),
    }
  })()`)
  assert.equal(top.route, '/components', 'component kit route')
  assert.equal(top.title, 'Liquid Glass', 'default component title')
  assert.equal(
    top.subtitle,
    'A glass surface with refracted edges, specular glare and pointer-following light.',
    'component subtitle'
  )
  assert.deepEqual(
    top.subtitleStyle,
    { fontSize: '14px', fontWeight: '400', color: 'rgb(164, 164, 171)', lineHeight: '21px' },
    'subtitle typography matches reactbits'
  )
  assert.equal(top.titleFontSize, '46px', 'detail title uses the reactbits scale')
  assert.equal(top.titleFontWeight, '500', 'detail title weight')
  assert.equal(top.titleLetterSpacing, '-1.932px', 'detail title tracking')
  assert.equal(top.titleMarginBottom, '8px', 'title spacing before subtitle')
  assert.equal(top.rootBg, 'rgb(11, 11, 12)', 'page uses the reactbits neutral canvas')
  assert.equal(top.sidebarDisplay, 'flex', 'sidebar visible on desktop')
  assert.equal(top.sidebarPosition, 'fixed', 'sidebar stays fixed like reactbits')
  assert.equal(top.sidebarTop, '110px', 'sidebar sits under the glass navbar')
  assert.equal(top.mobileIndexDisplay, 'none', 'mobile index hidden on desktop')
  assert.deepEqual(
    top.sidebarItems,
    KIT_ENTRIES.map(([, name]) => name),
    'sidebar lists all seven components'
  )
  assert.equal(top.sidebarGroupLabels, 0, 'sidebar stays a flat reactbits list')
  assert.equal(top.pickerPill, 1, 'category picker has a sliding segmented lens')
  assert.deepEqual(top.active, ['Liquid Glass'], 'default active sidebar item')
  assert.deepEqual(
    top.picker,
    ['All components', 'Surface', 'Actions', 'Controls', 'Navigation'],
    'category picker buttons'
  )
  assert.equal(top.filterPlaceholder, 'Filter 7 components…', 'filter placeholder')
  assert.deepEqual(
    top.tabs,
    [
      { text: 'Preview', selected: 'true' },
      { text: 'Code', selected: 'false' },
    ],
    'preview/code tabs'
  )
  assert.equal(top.tabsPill, 1, 'segmented tabs have a sliding lens')
  assert.equal(top.toolbarGlassPanes, 6, 'sidebar picker, tabs, copy and reset render as managed 3D liquid glass panes')
  assert.equal(top.stages, 1, 'one contained scene preview stage')
  assert.equal(top.ready, true, 'scene ready at load')
  assert.ok(top.previewHeight >= 580 && top.previewHeight <= 620, 'large preview stage height')
  assert.deepEqual(
    top.previewStyle,
    { borderRadius: '16px', borderTopWidth: '0px' },
    'preview surface is frameless inside the 6px panel'
  )
  assert.deepEqual(
    top.resetButton,
    { width: 36, height: 36, aria: 'Reset Liquid Glass preview' },
    'preview reset control matches reactbits refresh button'
  )
  assert.ok(top.gridSize.size.includes('44px'), 'grid backdrop keeps 44px cells')
  assert.ok(top.gridSize.image.includes('2px'), 'grid backdrop keeps 2px lines')
  assert.equal(top.gridSize.animation, 'kit-grid-drift', 'grid backdrop stays animated')
  assert.equal(top.gridSize.duration, '7s', 'grid drift duration')
  assert.equal(top.propsRows, 11, 'props table visible with Liquid Glass rows')
  assert.equal(top.propsCount, '11 properties', 'props count in panel header')
  assert.equal(top.propsNames, 11, 'prop names render as code labels')
  assert.equal(top.propsNameWeight, '500', 'prop name weight')
  assert.equal(top.propsDefaultBg, 'rgba(255, 255, 255, 0.055)', 'default chip background')
  assert.equal(top.relatedTitle, 'Related components', 'related panel heading')
  assert.equal(top.relatedCards, 3, 'related components show three cards')
  assert.ok(
    top.layoutBoxes && top.layoutBoxes.navbar && top.layoutBoxes.sidebar && top.layoutBoxes.detail,
    'layout boxes available'
  )
  assert.equal(
    top.layoutBoxes.navbar.left,
    top.layoutBoxes.sidebar.left,
    'navbar starts at the sidebar edge'
  )
  assert.equal(
    top.layoutBoxes.navbar.right,
    top.layoutBoxes.detail.right,
    'navbar ends at the content edge'
  )
  assert.equal(
    top.layoutBoxes.navbar.width,
    top.layoutBoxes.sidebar.width + 32 + top.layoutBoxes.detail.width,
    'navbar spans the full content width'
  )
  assert.ok(
    Math.abs(top.layoutBoxes.sidebar.left - (top.width - top.layoutBoxes.detail.right)) <= 1,
    `content block is centered: ${JSON.stringify(top.layoutBoxes)}`
  )
  assert.equal(top.sidebarScrollEdge, 1, 'sidebar list is wrapped in ScrollEdge')
  assert.equal(top.propsScrollEdge, 1, 'props table is wrapped in ScrollEdge')
  assert.equal(top.mobileIndexScrollEdge, 0, 'mobile index carries no ScrollEdge')
  assert.deepEqual(
    top.pageEdges,
    [
      { edge: 'top', opacity: 0, overlays: 1, z: '15', pe: 'none' },
      { edge: 'bottom', opacity: 1, overlays: 1, z: '15', pe: 'none' },
    ],
    'body scroll edges track the document scroll position'
  )
  assert.deepEqual(
    top.bottomNavEdge,
    { scrollEdge: true, overlays: 1, display: 'none' },
    'bottom nav scroll edge stays hidden above the mobile breakpoint'
  )
  assert.deepEqual(
    top.topNavEdge,
    {
      scrollEdge: true,
      overlays: 1,
      display: 'block',
      opacity: 0,
      position: 'fixed',
      top: '0px',
      height: '160px',
      z: '90',
    },
    'top nav scroll edge sits under the navigation bar and starts hidden'
  )
  assert.equal(top.pagerLinks, 2, 'previous/next pager links')
  assert.equal(top.pagerKeys, 0, 'pager omits the key hints')
  assert.equal(top.pagerBg, 'rgb(21, 21, 23)', 'pager sits in a framed surface')
  assert.equal(top.copyLabel, 'Copy code', 'copy button label')
  assert.deepEqual(top.navActive, ['/components'], 'navbar marks Components current')
  assert.deepEqual(top.navLinks, ['Showcase', 'Components', 'GitHub'], 'navbar links include Components')
  assert.equal(top.navSceneReady, 'true', 'page navbar renders in a ready glass-only scene')
  assert.ok(top.navPanes.length >= 4, 'navbar renders its glass panes')
  assert.ok(
    top.navPanes.every((pane) => pane.managed && !pane.standalone),
    'every page navbar pane is scene managed, not standalone fallback'
  )
  assert.ok(top.scrollWidth <= top.width + 1, 'no horizontal overflow at 1440px')
  assert.deepEqual(top.errors, [], 'no page errors at load')
  assert.deepEqual(top.fallbacks, [], 'no scene fallback at load')

  const extras = evaluate(`({
    command: document.querySelectorAll('.kit-demo-copy__command').length,
    captions: document.querySelectorAll('.kit-demo-caption').length,
    summaries: document.querySelectorAll('.kit-card__summary, .kit-card__notes').length,
    stats: document.querySelectorAll('.kit-stat, .kit-footer, .kit-group__description').length,
    badges: document.querySelectorAll('.kit-card__badge, .kit-card__usage, .kit-header__eyebrow').length,
  })`)
  assert.deepEqual(
    extras,
    { command: 0, captions: 0, summaries: 0, stats: 0, badges: 0 },
    'prose, stats, readouts and demo-only labels stay off the component page'
  )

  // Preview reset remounts the live scene.
  evaluate(`document.querySelector('.kit-preview__reset').click()`)
  await wait(350)
  await waitForSceneReady('preview reset')
  assert.equal(
    evaluate(`document.querySelector('.kit-stage')?.dataset.liquidGlassSceneReady`),
    'true',
    'reset revives the preview scene'
  )

  let height = evaluate('document.documentElement.scrollHeight')
  for (let y = 0; y <= height; y += 500) {
    evaluate(`scrollTo(0, ${y})`)
    await wait(180)
    const state = evaluate(`({
      stages: document.querySelectorAll('.kit-stage').length,
      ready: document.querySelectorAll('.kit-stage[data-liquid-glass-scene-ready="true"]').length,
      errors: window.__pageErrors,
      fallbacks: window.__sceneStatuses.filter((status) => status.status === 'fallback'),
    })`)
    assert.equal(state.stages, 1, `single stage at scrollY=${y}`)
    assert.ok(state.ready <= 5, `active scene cap at scrollY=${y}: ${state.ready}`)
    assert.deepEqual(state.errors, [], `page errors at scrollY=${y}`)
    assert.deepEqual(state.fallbacks, [], `scene fallback at scrollY=${y}`)
  }
  evaluate('scrollTo(0, document.documentElement.scrollHeight)')
  await wait(350)
  const pinned = evaluate(`(() => {
    const sidebar = document.querySelector('.kit-sidebar').getBoundingClientRect()
    const brand = document.querySelector('.kit-sidebar__brand').getBoundingClientRect()
    return { top: Math.round(sidebar.top), left: Math.round(sidebar.left), brandTop: Math.round(brand.top) }
  })()`)
  assert.deepEqual(
    pinned,
    { top: 110, left: top.layoutBoxes.sidebar.left, brandTop: 120 },
    'fixed sidebar stays pinned at the bottom of the page'
  )
  const pageEdgesAtBottom = evaluate(
    `[...document.querySelectorAll('.page-scroll-edge')].map((el) => ({ edge: el.dataset.edge, opacity: Number(getComputedStyle(el).opacity) }))`
  )
  assert.deepEqual(
    pageEdgesAtBottom,
    [
      { edge: 'top', opacity: 1 },
      { edge: 'bottom', opacity: 0 },
    ],
    'body scroll edge flips at the bottom of the page'
  )
  assert.equal(
    evaluate(`Number(getComputedStyle(document.querySelector('.kit-top-nav-edge')).opacity)`),
    1,
    'top nav scroll edge shows after scrolling down'
  )
  evaluate('scrollTo(0, 0)')
  await wait(300)

  for (const [slug, name] of KIT_ENTRIES) {
    await selectDesktop(slug, name)
    await wait(350)
    await waitForSceneReady(name)
    const detail = await readDetail()
    assert.equal(detail.title, name, `title switches to ${name}`)
    assert.equal(detail.hash, '#' + slug, `hash reflects ${slug}`)
    assert.equal(detail.active, name, `sidebar marks ${name} active`)
    assert.equal(detail.activeItems, 1, `single active item for ${name}`)
    assert.equal(detail.stages, 1, `one stage for ${name}`)
    assert.equal(detail.ready, true, `scene ready for ${name}`)
    assert.equal(detail.position, 'absolute', `contained canvas for ${name}`)
    assert.ok(
      Math.abs(parseFloat(detail.canvasWidth) - (detail.hostWidth - 2)) <= 1.5 ||
        Math.abs(parseFloat(detail.canvasWidth) - detail.hostWidth) <= 1.5,
      `contained canvas width for ${name}: ${JSON.stringify(detail)}`
    )
    assert.ok(
      Math.abs(parseFloat(detail.canvasHeight) - (detail.hostHeight - 2)) <= 1.5 ||
        Math.abs(parseFloat(detail.canvasHeight) - detail.hostHeight) <= 1.5,
      `contained canvas height for ${name}: ${JSON.stringify(detail)}`
    )

    const customize = evaluate(`(() => {
      const root = document.querySelector('.kit-customize')
      if (!root) return null
      const heading = root.querySelector('.kit-customize__title')
      const reset = root.querySelector('.kit-customize__reset')
      const cards = [...root.querySelectorAll('.kit-control')]
      return {
        title: heading?.textContent,
        labelled: root.getAttribute('aria-labelledby') === heading?.id,
        cards: cards.length,
        maxHeight: Math.max(...cards.map((card) => card.getBoundingClientRect().height)),
        minHeight: Math.min(...cards.map((card) => card.getBoundingClientRect().height)),
        labelledControls: cards.every((card) => {
          const role = card.getAttribute('role')
          if (role === 'slider') return Boolean(card.getAttribute('aria-label'))
          if (role === 'switch') return Boolean(card.textContent.trim())
          if (role === 'combobox') {
            return (
              card.getAttribute('aria-haspopup') === 'listbox' &&
              card.getAttribute('aria-expanded') === 'false' &&
              Boolean(card.getAttribute('aria-labelledby')) &&
              Boolean(card.textContent.trim())
            )
          }
          const control = card.querySelector('input')
          const label = card.querySelector('label')
          if (control && label && label.getAttribute('for') === control.id && label.textContent.trim()) {
            return true
          }
          const toggle = card.querySelector('[role="switch"]')
          if (!toggle) return false
          const labelledBy = toggle.getAttribute('aria-labelledby')
          return Boolean(
            toggle.getAttribute('aria-label') ||
              (labelledBy && labelledBy.split(' ').every((id) => document.getElementById(id)?.textContent.trim()))
          )
        }),
        nativeSelects: root.querySelectorAll('select').length,
        comboboxes: root.querySelectorAll('[role="combobox"]').length,
        insidePreview: Boolean(document.querySelector('.kit-preview .kit-customize')),
        resetDisabled: reset?.disabled,
        resetHidden: reset?.getAttribute('aria-hidden'),
        resetOpacity: Number(getComputedStyle(reset).opacity),
        resetHeight: Math.round(reset.getBoundingClientRect().height),
      }
    })()`)
    assert.ok(customize, `customize controls exist for ${name}`)
    assert.equal(customize.title, 'Customize', `customize heading for ${name}`)
    assert.equal(customize.labelled, true, `customize section is labelled for ${name}`)
    assert.equal(customize.cards, KIT_CONTROL_COUNTS[slug], `customize control count for ${name}`)
    assert.ok(customize.minHeight >= 39.5 && customize.maxHeight <= 40.5, `controls stay 40px tall for ${name}: ${JSON.stringify(customize)}`)
    assert.equal(customize.labelledControls, true, `every control has an accessible name for ${name}`)
    assert.equal(customize.nativeSelects, 0, `customize uses no native selects for ${name}`)
    assert.equal(customize.comboboxes, KIT_SELECT_COUNTS[slug], `custom combobox count for ${name}`)
    assert.equal(customize.insidePreview, false, `customize sits outside the live preview stage for ${name}`)
    assert.equal(customize.resetDisabled, true, `reset starts disabled for ${name}`)
    assert.equal(customize.resetHidden, 'true', `reset starts hidden for ${name}`)
    assert.ok(customize.resetOpacity < 0.05, `reset starts invisible for ${name}`)
    assert.ok(customize.resetHeight <= 40, `reset stays within 40px for ${name}`)

    if (slug === 'liquid-glass') {
      const demo = evaluate(`({
        text: document.querySelector('.kit-demo-panel__title')?.textContent,
        color: getComputedStyle(document.querySelector('.kit-demo-panel__title')).color,
      })`)
      assert.equal(demo.text, 'Liquid Glass', 'liquid glass preview text')
      assert.equal(demo.color, 'rgb(255, 255, 255)', 'liquid glass preview text is white')
    }
    if (slug === 'button') {
      const color = evaluate(`getComputedStyle(document.querySelector('.kit-demo-copy__hit')).color`)
      assert.equal(color, 'rgb(255, 255, 255)', 'glass button preview text is white')
      assert.equal(
        evaluate(`document.querySelector('.kit-demo-copy__label')?.textContent`),
        'Button',
        'glass button preview is labelled Button'
      )
      browser(['click', '.kit-demo-copy__hit'])
      await wait(350)
      const copy = evaluate(`({
        label: document.querySelector('.kit-demo-copy__label')?.textContent,
        aria: document.querySelector('.kit-demo-copy__hit')?.getAttribute('aria-label'),
      })`)
      assert.equal(copy.label, 'Button', 'glass button label stays Button after a click')
      assert.equal(copy.aria, null, 'glass button carries no copy announcement')
    }
    if (slug === 'icon-button') {
      assert.equal(
        evaluate(`document.querySelector('.kit-demo-icon__button')?.getAttribute('aria-pressed')`),
        'false'
      )
      evaluate(`document.querySelector('.kit-demo-icon__button').click()`)
      await wait(250)
      assert.equal(
        evaluate(`document.querySelector('.kit-demo-icon__button')?.getAttribute('aria-pressed')`),
        'true',
        'icon button toggles aria-pressed'
      )
    }
    if (slug === 'switch') {
      assert.equal(
        evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__hit')?.getAttribute('aria-checked')`),
        'true'
      )
      assert.equal(
        evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__hit')?.getAttribute('aria-label')`),
        'Toggle',
        'switch exposes the Toggle label'
      )
      evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__hit').click()`)
      await wait(250)
      assert.equal(
        evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__hit')?.getAttribute('aria-checked')`),
        'false',
        'switch turns off on click'
      )
      evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__hit').click()`)
      await wait(250)
      assert.equal(
        evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__hit')?.getAttribute('aria-checked')`),
        'true',
        'switch turns back on'
      )
    }
    if (slug === 'segmented-control') {
      assert.equal(
        evaluate(
          `document.querySelector('.kit-demo-segmented__control [role="radiogroup"]')?.getAttribute('aria-label')`
        ),
        '',
        'tabs preview carries an empty aria-label'
      )
      evaluate(
        `document.querySelector('.kit-demo-segmented__control [data-segment-value="max"]').click()`
      )
      await wait(350)
      assert.equal(
        evaluate(
          `document.querySelector('.kit-demo-segmented__control [data-segment-value="max"]')?.getAttribute('aria-checked')`
        ),
        'true',
        'segmented control selects Max'
      )
    }
    if (slug === 'navbar') {
      const navbarPreview = evaluate(`(() => {
        const preview = document.querySelector('.kit-demo-navbar .navbar')
        if (!preview) return null
        const toggle = preview.querySelector('.navbar__toggle')
        const links = [...preview.querySelectorAll('.navbar__links .navbar__link')]
        return {
          position: getComputedStyle(preview).position,
          bottomBars: preview.parentElement.querySelectorAll('.bottom-tab__bar').length,
          links: links.map((a) => a.textContent),
          linksVisible: links.every((a) => Boolean(a.getClientRects().length)),
          toggle: toggle ? (toggle.getClientRects().length > 0 ? 'flex' : 'none') : null,
          linkAnchors: preview.querySelectorAll('.navbar__links a').length,
          toggleTag: toggle?.tagName,
          ariaLabel: preview.getAttribute('aria-label'),
        }
      })()`)
      assert.ok(navbarPreview, 'navbar preview present')
      assert.equal(navbarPreview.position, 'relative', 'navbar preview is inline')
      assert.equal(navbarPreview.bottomBars, 0, 'navbar preview skips the compact bottom bar')
      assert.deepEqual(navbarPreview.links, ['Showcase', 'Components', 'GitHub'], 'navbar preview links')
      assert.equal(navbarPreview.linksVisible, true, 'navbar preview links visible at desktop width')
      assert.equal(navbarPreview.toggle, 'none', 'navbar preview hides the menu button at desktop width')
      assert.equal(navbarPreview.linkAnchors, 0, 'navbar preview links carry no navigation action')
      assert.equal(navbarPreview.toggleTag, 'SPAN', 'navbar preview menu button is inert')
      assert.equal(
        navbarPreview.ariaLabel,
        'Main navigation preview',
        'navbar preview landmark is distinct'
      )
    }
    if (slug === 'tab-bar') {
      evaluate(`document.querySelector('.kit-demo-tabbar [data-segment-value="demo"]').click()`)
      await wait(350)
      assert.equal(
        evaluate(
          `document.querySelector('.kit-demo-tabbar [data-segment-value="demo"]')?.getAttribute('aria-selected')`
        ),
        'true',
        'tab bar selects Demo'
      )
    }
  }

  assert.deepEqual(evaluate('window.__pageErrors'), [], 'no page errors after component interactions')

  const setControlSelect = async (controlId, value) => {
    evaluate(`document.querySelector('.kit-customize [data-kit-select="${controlId}"]').click()`)
    await wait(150)
    evaluate(`(() => {
      const option = document.querySelector('.kit-customize [data-kit-listbox="${controlId}"] [data-kit-option="${value}"]')
      if (!option) throw new Error('missing dropdown option ${value}')
      option.click()
      return true
    })()`)
    await wait(150)
    return evaluate(`document.querySelector('.kit-customize [data-kit-select="${controlId}"]').getAttribute('data-value')`)
  }
  const scrubControl = (label, ratio) =>
    evaluate(`(() => {
      const el = document.querySelector('.kit-customize [role="slider"][aria-label=${JSON.stringify(label)}]')
      const rect = el.getBoundingClientRect()
      const clientX = rect.left + rect.width * ${ratio}
      const init = { bubbles: true, pointerId: 7, pointerType: 'mouse', button: 0, clientX, clientY: rect.top + rect.height / 2 }
      el.dispatchEvent(new PointerEvent('pointerdown', init))
      el.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: rect.left + rect.width * ${ratio} }))
      return true
    })()`)
  const readSlider = (label) =>
    evaluate(`(() => {
      const el = document.querySelector('.kit-customize [role="slider"][aria-label=${JSON.stringify(label)}]')
      return {
        now: el.getAttribute('aria-valuenow'),
        dragging: el.getAttribute('data-dragging'),
      }
    })()`)
  const readCodeText = () =>
    evaluate(`document.querySelector('.kit-code__pre')?.textContent ?? ''`)
  const openCodeTab = async () => {
    evaluate(`document.querySelector('.kit-tabs__control [data-segment-value="code"]').click()`)
    await wait(300)
  }
  const openPreviewTab = async (label) => {
    evaluate(`document.querySelector('.kit-tabs__control [data-segment-value="preview"]').click()`)
    await wait(300)
    await waitForSceneReady(label)
  }

  await selectDesktop('liquid-glass', 'Liquid Glass')
  await wait(350)
  await waitForSceneReady('customize liquid glass')
  const customDefaults = evaluate(`(() => {
    const root = document.querySelector('.kit-customize')
    return {
      sliders: [...root.querySelectorAll('[role="slider"]')].map((el) => el.getAttribute('aria-valuetext')),
      selects: [...root.querySelectorAll('[data-kit-select]')].map((el) => ({ id: el.getAttribute('data-kit-select'), value: el.getAttribute('data-value'), disabled: el.disabled })),
      materialDisabled: root.querySelector('[data-kit-select="lensMaterial"]').disabled,
      tintDisabled: root.querySelector('input[name="tint"]').disabled,
    }
  })()`)
  assert.deepEqual(
    customDefaults.sliders,
    [
      '0%',
      '0',
      '20px',
      '100%',
      '2',
      '0.05',
      '1.4',
      '0',
      '30',
      '20',
      '20',
      '30',
      '20',
      '90',
      '50',
      '80',
      '-45°',
      '1',
      '25',
      '15',
      '0px',
      '-10px',
    ],
    'liquid glass customize sliders start at defaults'
  )
  assert.deepEqual(
    customDefaults.selects.map(({ id, value }) => ({ id, value })),
    [
      { id: 'glareAngleMode', value: 'interactive' },
      { id: 'lensProfile', value: 'studio' },
      { id: 'lensMaterial', value: 'regular' },
    ],
    'liquid glass customize comboboxes start at defaults'
  )
  assert.equal(customDefaults.materialDisabled, true, 'material is disabled while profile is studio')
  assert.equal(customDefaults.tintDisabled, true, 'tint color is disabled while tint opacity is 0')

  evaluate(`(() => {
    const trigger = document.querySelector('.kit-customize [data-kit-select="glareAngleMode"]')
    trigger.focus()
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    return true
  })()`)
  await wait(180)
  const dropdownState = evaluate(`(() => {
    const trigger = document.querySelector('.kit-customize [data-kit-select="glareAngleMode"]')
    const listbox = document.querySelector('.kit-customize [data-kit-listbox="glareAngleMode"]')
    const active = listbox?.querySelector('[data-active="true"]')
    return {
      expanded: trigger.getAttribute('aria-expanded'),
      haspopup: trigger.getAttribute('aria-haspopup'),
      controls: trigger.getAttribute('aria-controls') === listbox?.id,
      role: listbox?.getAttribute('role'),
      options: [...(listbox?.querySelectorAll('[role="option"]') ?? [])].map((option) => option.getAttribute('aria-selected')),
      activeDescendant: trigger.getAttribute('aria-activedescendant') === active?.id,
    }
  })()`)
  assert.deepEqual(
    dropdownState,
    {
      expanded: 'true',
      haspopup: 'listbox',
      controls: true,
      role: 'listbox',
      options: ['false', 'true'],
      activeDescendant: true,
    },
    'custom select opens an accessible listbox'
  )
  evaluate(`document.querySelector('.kit-customize [data-kit-select="glareAngleMode"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await wait(150)
  assert.equal(evaluate(`document.querySelector('.kit-customize [data-kit-select="glareAngleMode"]').getAttribute('aria-expanded')`), 'false', 'Escape closes the custom select')
  assert.equal(evaluate(`Boolean(document.querySelector('.kit-customize [data-kit-listbox="glareAngleMode"]'))`), false, 'custom select listbox unmounts when closed')
  assert.equal(evaluate(`document.activeElement?.getAttribute('data-kit-select')`), 'glareAngleMode', 'Escape returns focus to the select trigger')

  evaluate(`(() => {
    const el = document.querySelector('.kit-customize [role="slider"][aria-label="Edge thickness"]')
    el.focus()
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    return true
  })()`)
  await wait(250)
  assert.equal(
    evaluate(`document.querySelector('.kit-customize [role="slider"][aria-label="Edge thickness"]').getAttribute('aria-valuetext')`),
    '21px',
    'slider arrow key steps the value'
  )
  assert.equal(
    evaluate(`document.querySelector('.kit-customize [role="slider"][aria-label="Edge thickness"]').getAttribute('aria-valuenow')`),
    '21',
    'slider reports aria-valuenow'
  )
  const dirtyReset = evaluate(`(() => {
    const reset = document.querySelector('.kit-customize__reset')
    return { disabled: reset.disabled, hidden: reset.getAttribute('aria-hidden'), opacity: Number(getComputedStyle(reset).opacity), text: reset.textContent.trim() }
  })()`)
  assert.equal(dirtyReset.disabled, false, 'reset enables after a prop change')
  assert.equal(dirtyReset.hidden, null, 'reset is exposed after a prop change')
  assert.ok(dirtyReset.opacity > 0.9, `reset becomes visible: ${JSON.stringify(dirtyReset)}`)
  assert.equal(dirtyReset.text, 'Reset', 'reset carries its label')

  assert.equal(await setControlSelect('lensProfile', 'ios'), 'ios')
  await wait(200)
  assert.equal(
    evaluate(`document.querySelector('.kit-customize [data-kit-select="lensMaterial"]').disabled`),
    false,
    'material enables for the iOS profile'
  )
  await setControlSelect('lensMaterial', 'clear')
  await scrubControl('Corner radius', 0.5)
  await wait(180)
  const scrub = await readSlider('Corner radius')
  assert.equal(scrub.dragging, 'true', 'slider enters dragging state while scrubbing')
  assert.ok(Math.abs(Number(scrub.now) - 51) <= 1, `slider pointer scrub updates value: ${JSON.stringify(scrub)}`)
  evaluate(`document.querySelector('.kit-customize [role="slider"][aria-label="Corner radius"]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'mouse', clientX: 0, clientY: 0 }))`)
  await wait(200)

  await openCodeTab()
  const liquidCode = await readCodeText()
  assert.ok(liquidCode.includes('refThickness={21}'), 'usage code reflects slider value')
  assert.ok(liquidCode.includes('shapeRadius={51}'), 'usage code reflects scrubbed value')
  assert.ok(liquidCode.includes('lensProfile="ios"'), 'usage code reflects select value')
  assert.ok(liquidCode.includes('lensMaterial="clear"'), 'usage code reflects enabled dependent select')
  assert.equal(/\{\{[A-Za-z0-9_]+\}\}/.test(liquidCode), false, 'usage code has no unresolved prop tokens')
  await openPreviewTab('customize code round trip')
  assert.equal(
    evaluate(`document.querySelector('.kit-customize [role="slider"][aria-label="Edge thickness"]').getAttribute('aria-valuenow')`),
    '21',
    'prop edits survive switching to Code and back'
  )
  evaluate(`document.querySelector('.kit-customize__reset').click()`)
  await wait(250)
  const resetValues = evaluate(`(() => {
    const root = document.querySelector('.kit-customize')
    const reset = root.querySelector('.kit-customize__reset')
    return {
      sliders: [...root.querySelectorAll('[role="slider"]')].map((el) => el.getAttribute('aria-valuetext')),
      selects: [...root.querySelectorAll('[data-kit-select]')].map((el) => el.getAttribute('data-value')),
      materialDisabled: root.querySelector('[data-kit-select="lensMaterial"]').disabled,
      resetDisabled: reset.disabled,
      resetHidden: reset.getAttribute('aria-hidden'),
    }
  })()`)
  assert.deepEqual(
    resetValues.sliders,
    [
      '0%',
      '0',
      '20px',
      '100%',
      '2',
      '0.05',
      '1.4',
      '0',
      '30',
      '20',
      '20',
      '30',
      '20',
      '90',
      '50',
      '80',
      '-45°',
      '1',
      '25',
      '15',
      '0px',
      '-10px',
    ],
    'reset restores slider defaults'
  )
  assert.deepEqual(resetValues.selects, ['interactive', 'studio', 'regular'], 'reset restores combobox defaults')
  assert.equal(resetValues.materialDisabled, true, 'reset disables dependent material again')
  assert.equal(resetValues.resetDisabled, true, 'reset disables itself after restoring defaults')
  assert.equal(resetValues.resetHidden, 'true', 'reset hides itself after restoring defaults')

  await selectDesktop('button', 'Glass button')
  await wait(350)
  await waitForSceneReady('customize glass button')
  evaluate(`(() => {
    const input = document.querySelector('.kit-customize input[type="text"]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, 'Copy me')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  evaluate(`(() => {
    const input = document.querySelector('.kit-customize input[type="color"][name="tint"]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '#ff3b30')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await wait(250)
  assert.equal(
    evaluate(`document.querySelector('.kit-demo-copy__label')?.textContent`),
    'Copy me',
    'text control updates the live preview label'
  )
  await openCodeTab()
  const buttonCode = await readCodeText()
  assert.ok(buttonCode.includes('>Copy me<'), 'usage code reflects text control')
  assert.ok(buttonCode.includes('{ r: 255, g: 59, b: 48, a: 0.5 }'), 'usage code reflects tint color control')
  assert.equal(/\{\{[A-Za-z0-9_]+\}\}/.test(buttonCode), false, 'button usage code has no tokens')
  await openPreviewTab('customize button round trip')

  await selectDesktop('icon-button', 'Icon button')
  await wait(350)
  await waitForSceneReady('customize icon button')
  await openCodeTab()
  const iconCode = await readCodeText()
  assert.ok(iconCode.includes('aria-label="Background motion"'), 'icon button code carries its label')
  assert.ok(iconCode.includes('tint={{ r: 255, g: 255, b: 255, a: 0 }}'), 'icon button code carries tint')
  assert.equal(/\{\{[A-Za-z0-9_]+\}\}/.test(iconCode), false, 'icon button usage code has no tokens')
  await openPreviewTab('customize icon code round trip')

  await selectDesktop('switch', 'Switch')
  await wait(350)
  await waitForSceneReady('customize switch')
  assert.equal(evaluate(`document.querySelector('.kit-customize input[name="offColor"]').disabled`), true, 'off color is disabled while switch is on')
  evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__hit').click()`)
  await wait(400)
  assert.equal(evaluate(`document.querySelector('.kit-customize [role="switch"]').getAttribute('aria-checked')`), 'false', 'preview interaction updates the On control')
  assert.equal(evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__hit').getAttribute('aria-checked')`), 'false', 'switch preview follows its control')
  assert.equal(evaluate(`document.querySelector('.kit-customize input[name="offColor"]').disabled`), false, 'off color enables while switch is off')
  assert.equal(evaluate(`document.querySelector('.kit-customize input[name="onColor"]').disabled`), true, 'on color disables while switch is off')
  evaluate(`document.querySelector('.kit-customize [role="switch"]').click()`)
  await wait(400)
  assert.equal(evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__hit').getAttribute('aria-checked')`), 'true', 'toggle control drives the switch preview')
  assert.equal(evaluate(`document.querySelector('.kit-customize input[name="offColor"]').disabled`), true, 'off color disables again when switch is on')
  evaluate(`(() => {
    const input = document.querySelector('.kit-customize input[type="color"][name="tint"]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '#ff3b30')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await wait(300)
  assert.ok(
    evaluate(`document.querySelector('.kit-demo-switch .liquid-glass-switch__knob')?.getAttribute('style') ?? ''`).includes('rgba(255, 59, 48'),
    'tint control changes the knob glass tint'
  )
  await openCodeTab()
  const switchCode = await readCodeText()
  assert.ok(switchCode.includes('{ r: 255, g: 59, b: 48 }'), 'switch usage code reflects knob tint')
  assert.ok(switchCode.includes('onColor="#30d158"'), 'switch usage code reflects onColor')
  assert.ok(switchCode.includes('offColor="#5a5a5e"'), 'switch usage code reflects offColor')
  assert.equal(/\{\{[A-Za-z0-9_]+\}\}/.test(switchCode), false, 'switch usage code has no tokens')
  await openPreviewTab('customize switch code round trip')

  await selectDesktop('segmented-control', 'Tabs')
  await wait(350)
  await waitForSceneReady('customize tabs')
  await setControlSelect('value', 'max')
  await wait(400)
  assert.equal(evaluate(`document.querySelector('.kit-demo-segmented__control [data-segment-value="max"]').getAttribute('aria-checked')`), 'true', 'select control drives the segmented preview')
  evaluate(`document.querySelector('.kit-demo-segmented__control [data-segment-value="light"]').click()`)
  await wait(350)
  assert.equal(evaluate(`document.querySelector('.kit-customize [data-kit-select="value"]').getAttribute('data-value')`), 'light', 'segmented preview updates its combobox control')
  await openCodeTab()
  const tabsCode = await readCodeText()
  assert.ok(tabsCode.includes("'--liquid-glass-accent': '#5ac8fa'"), 'tabs usage code reflects accent')
  assert.ok(tabsCode.includes("'--liquid-glass-lens-tint': 'rgba(255, 255, 255, 0.35)'"), 'tabs usage code reflects lens tint')
  assert.equal(/\{\{[A-Za-z0-9_]+\}\}/.test(tabsCode), false, 'tabs usage code has no tokens')
  await openPreviewTab('customize tabs code round trip')

  await selectDesktop('navbar', 'Navbar')
  await wait(350)
  await waitForSceneReady('customize navbar')
  await setControlSelect('current', 'components')
  await setControlSelect('lensProfile', 'ios')
  await wait(250)
  assert.deepEqual(
    evaluate(`[...document.querySelectorAll('.kit-demo-navbar .navbar__link')].map((el) => ({ label: el.textContent, current: el.getAttribute('aria-current') }))`),
    [
      { label: 'Showcase', current: null },
      { label: 'Components', current: 'page' },
      { label: 'GitHub', current: null },
    ],
    'current page control marks the matching navbar link'
  )
  assert.equal(evaluate(`document.querySelector('.kit-customize [data-kit-select="lensMaterial"]').disabled`), false, 'navbar material enables for iOS')
  await openCodeTab()
  const navbarCode = await readCodeText()
  assert.ok(navbarCode.includes('convexity={0}'), 'navbar usage code carries convexity')
  assert.ok(navbarCode.includes("const studioProps = {"), 'navbar usage code defines studio props')
  assert.ok(navbarCode.includes('settings={{ ...GLASS_STUDIO_DEFAULTS, ...studioProps, refThickness: 15, tint: { r: 255, g: 255, b: 255, a: 0 } }}'), 'navbar usage code carries settings')
  assert.equal(/\{\{[A-Za-z0-9_]+\}\}/.test(navbarCode), false, 'navbar usage code has no tokens')
  await openPreviewTab('customize navbar code round trip')

  await selectDesktop('tab-bar', 'TabBar')
  await wait(350)
  await waitForSceneReady('customize tab bar')
  await setControlSelect('value', 'demo')
  await wait(450)
  assert.equal(evaluate(`document.querySelector('.kit-demo-tabbar [data-segment-value="demo"]').getAttribute('aria-selected')`), 'true', 'active tab control drives the tab bar preview')
  evaluate(`document.querySelector('.kit-demo-tabbar [data-segment-value="scroll-edge"]').click()`)
  await wait(450)
  assert.equal(evaluate(`document.querySelector('.kit-customize [data-kit-select="value"]').getAttribute('data-value')`), 'scroll-edge', 'tab bar preview updates its active tab control')
  evaluate(`document.querySelector('.kit-customize [role="switch"]').click()`)
  await wait(550)
  assert.equal(evaluate(`document.querySelector('.kit-demo-tabbar .liquid-glass-tab-bar').hasAttribute('data-minimized')`), true, 'minimized toggle collapses the tab bar preview')
  assert.ok(evaluate(`document.querySelector('.kit-demo-tabbar .liquid-glass-tab-bar').getBoundingClientRect().width`) <= 63, 'minimized tab bar preview is 62px wide')
  await openCodeTab()
  const tabBarCode = await readCodeText()
  assert.ok(tabBarCode.includes("useState('scroll-edge')"), 'tab bar usage code reflects active tab control')
  assert.ok(tabBarCode.includes('minimized={true}'), 'tab bar usage code reflects minimized toggle')
  assert.equal(/\{\{[A-Za-z0-9_]+\}\}/.test(tabBarCode), false, 'tab bar usage code has no tokens')
  await selectDesktop('liquid-glass', 'Liquid Glass')
  await wait(350)
  await waitForSceneReady('customize reset on switch')
  assert.equal(evaluate(`document.querySelector('.kit-customize [role="slider"][aria-label="Edge thickness"]').getAttribute('aria-valuenow')`), '20', 'switching components resets prop controls')
  await selectDesktop('tab-bar', 'TabBar')
  await wait(350)
  await waitForSceneReady('pager base')

  // Pager wraps from TabBar back to Liquid Glass.
  evaluate(`document.querySelector('.kit-pager__link--next').click()`)
  await wait(400)
  await waitForSceneReady('pager')
  assert.equal(evaluate(`document.querySelector('.kit-detail__title').textContent`), 'Liquid Glass')
  assert.equal(evaluate('location.hash'), '#liquid-glass', 'pager updates the hash')

  // Related cards and keyboard shortcuts navigate the kit.
  assert.deepEqual(
    evaluate(`[...document.querySelectorAll('.kit-related__card')].map((el) => el.textContent.trim())`),
    ['Glass button', 'Icon button', 'Switch'],
    'related cards follow the current component'
  )
  evaluate(`document.querySelector('.kit-related__card').click()`)
  await wait(400)
  await waitForSceneReady('related card')
  assert.equal(
    evaluate(`document.querySelector('.kit-detail__title').textContent`),
    'Glass button',
    'related card selects the next component'
  )
  evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ']', bubbles: true }))`)
  await wait(400)
  await waitForSceneReady('shortcut next')
  assert.equal(
    evaluate(`document.querySelector('.kit-detail__title').textContent`),
    'Icon button',
    '] key moves to the next component'
  )
  evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '[', bubbles: true }))`)
  await wait(400)
  await waitForSceneReady('shortcut previous')
  assert.equal(
    evaluate(`document.querySelector('.kit-detail__title').textContent`),
    'Glass button',
    '[ key moves to the previous component'
  )

  // Code view on the Glass button entry.
  await selectDesktop('button', 'Glass button')
  await wait(400)
  await waitForSceneReady('button code prep')
  evaluate(`document.querySelector('.kit-tabs__control [data-segment-value="code"]').click()`)
  await wait(500)
  const codeState = evaluate(`(() => {
    const pre = document.querySelector('.kit-code__pre')
    const style = getComputedStyle(pre)
    const baseColor = style.color
    const coloredTokens = [...pre.querySelectorAll('span')].filter((span) => {
      const color = getComputedStyle(span).color
      return color && color !== baseColor && color !== 'rgba(0, 0, 0, 0)'
    }).length
    const edge = document.querySelector('.kit-code__edge')
    const scroller = edge?.querySelector('.scroll-edge__scrollable')
    const scrollerStyle = scroller ? getComputedStyle(scroller) : null
    const verticalMask = edge?.querySelector('.scroll-edge__mask-vertical')
    const pill = document.querySelector('.kit-tabs__control .liquid-glass-segmented__lens')
    const pillRect = pill?.getBoundingClientRect()
    const codeTab = document.querySelector('.kit-tabs__control [data-segment-value="code"]')
    const codeRect = codeTab?.getBoundingClientRect()
    const iconCopy = document.querySelector('.kit-copy--icon')
    const iconCopyRect = iconCopy?.getBoundingClientRect()
    return {
      codeTabSelected: codeTab?.getAttribute('aria-checked'),
      pillCenter: pillRect ? pillRect.left + pillRect.width / 2 : 0,
      codeCenter: codeRect ? codeRect.left + codeRect.width / 2 : 0,
      previewPanels: [...document.querySelectorAll('.kit-panel--preview')].filter((el) => !el.hasAttribute('data-view-hidden')).length,
      stages: document.querySelectorAll('.kit-stage').length,
      panelRole: document.getElementById('kit-panel-code')?.getAttribute('role'),
      panelLabel: document.getElementById('kit-panel-code')?.getAttribute('aria-label'),
      codeTitle: document.querySelector('.kit-code__title')?.textContent,
      isScrollEdge: Boolean(edge && edge.classList.contains('scroll-edge')),
      maskBefore: verticalMask ? getComputedStyle(verticalMask).maskImage : null,
      maxHeight: scrollerStyle?.maxHeight,
      overflowY: scrollerStyle?.overflowY,
      overscroll: scrollerStyle?.overscrollBehavior,
      scrollClientHeight: scroller ? Math.round(scroller.clientHeight) : 0,
      scrollHeight: scroller ? Math.round(scroller.scrollHeight) : 0,
      preOverflowY: style.overflowY,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      scrollable: scroller ? scroller.scrollHeight > scroller.clientHeight + 1 : false,
      coloredTokens,
      lines: pre.querySelectorAll('.kit-code__line').length,
      lineNumbers: pre.querySelectorAll('.kit-code__line-number').length,
      copyButtons: document.querySelectorAll('.kit-copy').length,
      iconCopy: iconCopy ? { aria: iconCopy.getAttribute('aria-label'), title: iconCopy.getAttribute('title'), width: Math.round(iconCopyRect.width), height: Math.round(iconCopyRect.height) } : null,
    }
  })()`)
  assert.equal(codeState.codeTabSelected, 'true', 'code tab selected')
  assert.ok(
    Math.abs(codeState.pillCenter - codeState.codeCenter) <= 6,
    `segmented lens tracks the selected option: ${JSON.stringify(codeState)}`
  )
  assert.equal(codeState.panelRole, 'region', 'code panel role')
  assert.equal(codeState.panelLabel, 'Code', 'code panel labelled')
  assert.equal(codeState.previewPanels, 0, 'preview panel hidden while viewing code')
  assert.equal(codeState.stages, 1, 'preview stage stays mounted while viewing code')
  assert.equal(codeState.codeTitle, 'Usage', 'code panel title')
  assert.equal(codeState.isScrollEdge, true, 'code block is wrapped in ScrollEdge')
  assert.equal(codeState.maxHeight, '320px', 'ScrollEdge caps the code viewport height')
  assert.ok(codeState.scrollClientHeight <= 321, 'code viewport stays within the max height')
  assert.equal(codeState.overflowY, 'auto', 'ScrollEdge scrollable scrolls vertically')
  assert.equal(codeState.overscroll, 'auto', 'code block lets page scroll chain past its edges')
  assert.equal(codeState.preOverflowY, 'visible', 'code pre delegates scrolling to ScrollEdge')
  assert.ok(codeState.scrollable, 'long code blocks scroll inside the cap')
  assert.ok(
    codeState.maskBefore && codeState.maskBefore.includes('gradient'),
    `ScrollEdge fades the overflowing edge: ${codeState.maskBefore}`
  )
  assert.ok(
    codeState.fontFamily.includes('Google_Sans_Code') || codeState.fontFamily.includes('Google Sans Code'),
    `code block uses Google Sans Code: ${codeState.fontFamily}`
  )
  assert.equal(codeState.fontSize, '14px', 'code block font size')
  assert.ok(Math.abs(parseFloat(codeState.lineHeight) - 21.7) <= 0.3, 'code block line height')
  assert.ok(codeState.coloredTokens > 0, 'code block applies syntax colors')
  assert.ok(codeState.lines > 5, 'code block renders lines')
  assert.equal(codeState.lineNumbers, codeState.lines, 'code block numbers every line')
  assert.equal(codeState.copyButtons, 3, 'toolbar, code and css header copy buttons')
  assert.deepEqual(
    codeState.iconCopy,
    { aria: 'Copy code to clipboard', title: 'Copy to clipboard', width: 36, height: 36 },
    'code header copy icon matches reactbits'
  )

  // ScrollEdge mask flips to the top edge after scrolling the code to the bottom.
  evaluate(`(() => {
    const scroller = document.querySelector('.kit-code__edge .scroll-edge__scrollable')
    scroller.scrollTop = scroller.scrollHeight
    scroller.dispatchEvent(new Event('scroll'))
    return true
  })()`)
  await wait(300)
  const maskAfter = evaluate(
    `getComputedStyle(document.querySelector('.kit-code__edge .scroll-edge__mask-vertical')).maskImage`
  )
  assert.notEqual(maskAfter, codeState.maskBefore, 'ScrollEdge mask updates while scrolling')
  assert.ok(
    maskAfter &&
      maskAfter.includes('gradient') &&
      (maskAfter.includes('rgba(0, 0, 0, 0) 0px') || maskAfter.includes('transparent 0px')),
    `ScrollEdge fades the top edge after scrolling: ${maskAfter}`
  )

  browser(['click', '.kit-copy'])
  await wait(350)
  assert.equal(evaluate(`document.querySelector('.kit-copy')?.textContent`), 'Copied', 'copy code button answers a click')
  assert.equal(
    evaluate(`document.querySelector('.kit-copy__status')?.textContent`),
    'Code copied to clipboard',
    'copy code button announces the copy'
  )

  // Keyboard tabs: ArrowLeft on the Code tab returns to Preview and the stage wakes up.
  evaluate(`(() => {
    const codeTab = document.querySelector('.kit-tabs__control [data-segment-value="code"]')
    codeTab.focus()
    codeTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
  })()`)
  await wait(400)
  await waitForSceneReady('keyboard back to preview')
  assert.equal(
    evaluate(`document.querySelector('.kit-tabs__control [data-segment-value="preview"]')?.getAttribute('aria-checked')`),
    'true',
    'arrow keys move between preview and code tabs'
  )
  assert.equal(evaluate('document.activeElement?.dataset?.segmentValue'), 'preview', 'tab focus follows selection')

  // Sidebar filter + category picker.
  await selectDesktop('switch', 'Switch')
  await wait(350)
  assert.equal(evaluate(`document.querySelectorAll('.kit-props__table tbody tr').length`), 10, 'switch props rows')
  evaluate(`(() => {
    const input = document.querySelector('.kit-sidebar__filter-input')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, 'switch')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await wait(200)
  assert.deepEqual(
    evaluate(`[...document.querySelectorAll('.kit-sidebar__item')].map((el) => el.textContent.trim())`),
    ['Switch'],
    'sidebar filter narrows the list'
  )
  evaluate(`(() => {
    const input = document.querySelector('.kit-sidebar__filter-input')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, 'zzz')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await wait(200)
  assert.equal(evaluate(`document.querySelectorAll('.kit-sidebar__item').length`), 0, 'filter can empty the list')
  assert.equal(
    evaluate(`document.querySelector('.kit-sidebar__empty')?.textContent`),
    'No matching components.',
    'empty filter state'
  )
  evaluate(`(() => {
    const input = document.querySelector('.kit-sidebar__filter-input')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await wait(200)
  assert.equal(evaluate(`document.querySelectorAll('.kit-sidebar__item').length`), 7, 'clearing the filter restores seven items')
  evaluate(`document.querySelector('.kit-sidebar__picker-control [data-segment-value="controls"]').click()`)
  await wait(200)
  assert.deepEqual(
    evaluate(`[...document.querySelectorAll('.kit-sidebar__item')].map((el) => el.textContent.trim())`),
    ['Switch', 'Tabs'],
    'category picker filters to Controls'
  )
  assert.equal(
    evaluate(`document.querySelector('.kit-sidebar__picker-control [data-segment-value="controls"]')?.getAttribute('aria-checked')`),
    'true',
    'category picker exposes checked state'
  )
  evaluate(`document.querySelector('.kit-sidebar__picker-control [data-segment-value="all"]').click()`)
  await wait(200)
  assert.equal(evaluate(`document.querySelectorAll('.kit-sidebar__item').length`), 7, 'category picker restores all items')

  // Deep link selects the component on load.
  browser(['open', new URL('/components#tab-bar', base).href])
  await settle(2200)
  await waitForSceneReady('deep link')
  const deep = evaluate(`({
    title: document.querySelector('.kit-detail__title')?.textContent,
    active: document.querySelector('.kit-sidebar__item--active')?.textContent?.trim(),
    hash: location.hash,
    ready: document.querySelector('.kit-stage')?.dataset.liquidGlassSceneReady,
  })`)
  assert.equal(deep.title, 'TabBar', 'deep link selects TabBar')
  assert.equal(deep.active, 'TabBar', 'deep link marks the sidebar item active')
  assert.equal(deep.hash, '#tab-bar', 'deep link hash stays')
  assert.equal(deep.ready, 'true', 'deep-linked scene ready')

  // Responsive widths.
  for (const [width, heightPx] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1024, 768],
  ]) {
    browser(['set', 'viewport', String(width), String(heightPx)])
    browser(['open', new URL('/components', base).href])
    await settle(2000)
    await waitForSceneReady(`responsive ${width}`)
    evaluate(`document.querySelector('.kit-stage').scrollIntoView({ block: 'center' })`)
    await wait(900)
    const state = evaluate(`(() => {
      const navbar = document.querySelector('.navbar:not(.navbar--preview)')
      const bar = document.querySelector('.bottom-tab__bar')
      const barRect = bar?.getBoundingClientRect()
      const stage = document.querySelector('.kit-stage')
      const preview = document.querySelector('.kit-preview')?.getBoundingClientRect()
      const canvas = stage?.querySelector('.liquid-glass-scene__canvas')
      const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right) } }
      return {
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        navbarBox: navbar && navbar.getClientRects().length > 0 ? box('.navbar:not(.navbar--preview)') : null,
        sidebarBox: getComputedStyle(document.querySelector('.kit-sidebar')).display !== 'none' ? box('.kit-sidebar') : null,
        detailBox: box('.kit-detail'),
        stages: document.querySelectorAll('.kit-stage').length,
        ready: stage?.dataset.liquidGlassSceneReady === 'true',
        sidebar: getComputedStyle(document.querySelector('.kit-sidebar')).display,
        mobileIndex: document.querySelector('.kit-mobile-index') ? 'present' : 'none',
        topToggleVisible: (() => {
          const el = document.querySelector('.kit-nav-scene .navbar__toggle')
          return el ? el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none' : false
        })(),
        bottomMenuVisible: (() => {
          const el = document.querySelector('.bottom-tab__menu-button')
          return el ? el.getClientRects().length > 0 : false
        })(),
        previewHeight: preview ? Math.round(preview.height) : 0,
        canvasWidth: canvas?.style.width ?? null,
        previewWidth: preview?.width ?? 0,
        navVisible: Boolean(navbar && navbar.getClientRects().length > 0 && getComputedStyle(navbar).display !== 'none'),
        bottomVisible: Boolean(bar && bar.getClientRects().length > 0),
        bottomFits: barRect ? barRect.left >= 0 && barRect.right <= innerWidth + 1 && barRect.bottom <= innerHeight + 1 : null,
        bottomNavEdgeDisplay: getComputedStyle(document.querySelector('.kit-bottom-nav-edge')).display,
        topNavEdgeDisplay: getComputedStyle(document.querySelector('.kit-top-nav-edge')).display,
        navSceneReady: document.querySelector('.kit-nav-scene')?.getAttribute('data-liquid-glass-scene-ready'),
        navStandalonePanes: [...document.querySelectorAll('.kit-nav-scene .liquid-glass')].filter((pane) => !pane.classList.contains('liquid-glass--managed') || pane.classList.contains('liquid-glass--svg')).length,
        errors: window.__pageErrors,
      }
    })()`)
    assert.ok(state.scrollWidth <= state.width + 1, `no horizontal overflow at ${width}px`)
    assert.deepEqual(state.errors, [], `no page errors at ${width}px`)
    assert.equal(state.stages, 1, `one stage at ${width}px`)
    assert.equal(state.ready, true, `scene ready at ${width}px`)
    assert.equal(state.navSceneReady, 'true', `page navbar scene ready at ${width}px`)
    assert.equal(state.navStandalonePanes, 0, `page navbar has no standalone panes at ${width}px`)
    assert.ok(
      Math.abs(parseFloat(state.canvasWidth) - state.previewWidth) <= 1.5 ||
        Math.abs(parseFloat(state.canvasWidth) - (state.previewWidth - 2)) <= 2.5,
      `contained canvas at ${width}px: ${JSON.stringify(state)}`
    )
    if (width <= 900) {
      assert.equal(state.sidebar, 'none', `sidebar hidden at ${width}px`)
      assert.equal(state.mobileIndex, 'none', `mobile index removed at ${width}px`)
    } else {
      assert.notEqual(state.sidebar, 'none', `sidebar shown at ${width}px`)
      assert.equal(state.mobileIndex, 'none', `mobile index hidden at ${width}px`)
      assert.deepEqual(
        [state.navbarBox?.left, state.navbarBox?.right],
        [state.sidebarBox?.left, state.detailBox?.right],
        `navbar matches the content block at ${width}px`
      )
    }
    assert.equal(
      state.topToggleVisible,
      width > 700 && width <= 900,
      `hamburger sits in the top nav bar on tablet widths at ${width}px`
    )
    assert.equal(
      state.bottomMenuVisible,
      width <= 700,
      `hamburger sits in the bottom nav bar on phone widths at ${width}px`
    )
    if (width > 700 && width <= 900) {
      assert.deepEqual(
        state.navbarBox,
        state.detailBox,
        `navbar matches the single-column content at ${width}px`
      )
    }
    if (width <= 560) {
      const edgeMasks = evaluate(`(() => {
        const propsScroller = document.querySelector('.kit-props__scroll .scroll-edge__scrollable')
        const propsMask = document.querySelector('.kit-props__scroll .scroll-edge__mask-horizontal')
        return {
          propsScrollable: propsScroller.scrollWidth > propsScroller.clientWidth + 4,
          propsMask: propsMask ? getComputedStyle(propsMask).maskImage : null,
          propsOverflowX: getComputedStyle(propsScroller).overflowX,
        }
      })()`)
      assert.equal(edgeMasks.propsScrollable, true, `props table scrolls horizontally at ${width}px`)
      assert.equal(edgeMasks.propsOverflowX, 'auto', `props table scroll container at ${width}px`)
      assert.ok(
        edgeMasks.propsMask && edgeMasks.propsMask.includes('gradient'),
        `props table ScrollEdge mask at ${width}px: ${edgeMasks.propsMask}`
      )
    }
    if (width <= 700) {
      assert.equal(state.navVisible, false, `top navbar hidden at ${width}px`)
      assert.equal(state.bottomVisible, true, `bottom tab bar visible at ${width}px`)
      assert.equal(state.bottomFits, true, `bottom tab bar fits at ${width}px`)
    } else {
      assert.equal(state.navVisible, true, `top navbar visible at ${width}px`)
    }
    assert.equal(
      state.bottomNavEdgeDisplay,
      width > 700 ? 'none' : 'block',
      `bottom nav scroll edge display at ${width}px`
    )
    assert.equal(
      state.topNavEdgeDisplay,
      width > 700 ? 'block' : 'none',
      `top nav scroll edge display at ${width}px`
    )
    if (width === 390) {
      evaluate('scrollTo(0, 0)')
      await wait(400)
      assert.equal(
        evaluate(`Number(getComputedStyle(document.querySelector('.kit-bottom-nav-edge')).opacity)`),
        1,
        'bottom nav scroll edge stays visible at the top of the page'
      )
      evaluate('scrollTo(0, 420)')
      await wait(400)
      const navEdge = evaluate(`(() => {
        const el = document.querySelector('.kit-bottom-nav-edge')
        const overlay = el?.querySelector('.scroll-edge__overlay--shadow')
        const shadow = overlay?.querySelector('.scroll-edge__shadow')
        const style = overlay ? getComputedStyle(overlay) : null
        return {
          opacity: el ? Number(getComputedStyle(el).opacity) : null,
          overlays: el ? el.querySelectorAll('.scroll-edge__overlay--shadow').length : 0,
          position: style?.position,
          height: style?.height,
          bottom: style?.bottom,
          z: style?.zIndex,
          bg: shadow ? getComputedStyle(shadow).backgroundImage : null,
        }
      })()`)
      assert.equal(navEdge.opacity, 1, 'bottom nav scroll edge shows once content scrolls down')
      assert.equal(navEdge.overlays, 1, 'bottom nav scroll edge renders a ScrollEdge overlay')
      assert.equal(navEdge.position, 'fixed', 'bottom nav scroll edge is fixed to the viewport')
      assert.equal(navEdge.height, '160px', 'bottom nav scroll edge height')
      assert.equal(navEdge.bottom, '0px', 'bottom nav scroll edge sits at the bottom')
      assert.equal(navEdge.z, '90', 'bottom nav scroll edge stays under the tab bar')
      assert.ok(
        navEdge.bg && navEdge.bg.includes('gradient'),
        `bottom nav scroll edge gradient: ${navEdge.bg}`
      )
      evaluate('scrollTo(0, 0)')
      await wait(400)
      assert.equal(
        evaluate(`Number(getComputedStyle(document.querySelector('.kit-bottom-nav-edge')).opacity)`),
        1,
        'bottom nav scroll edge stays visible again at the top'
      )
      evaluate(`document.querySelector('.bottom-tab__menu-button').click()`)
      await wait(400)
      const menu = evaluate(`(() => {
        const panel = document.querySelector('.kit-menu-panel')
        const rect = panel?.getBoundingClientRect()
        return {
          rect: rect ? [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)] : null,
          expanded: document.querySelector('.bottom-tab__menu-button')?.getAttribute('aria-expanded'),
          labels: panel ? [...panel.querySelectorAll('.kit-menu__label')].map((el) => el.textContent.trim()) : [],
          items: panel ? [...panel.querySelectorAll('.kit-menu__item')].map((el) => el.textContent.trim()) : [],
          placeholder: panel ? panel.querySelector('.kit-menu__filter-input')?.placeholder : null,
          overflow: document.body.style.overflow,
        }
      })()`)
      assert.equal(menu.rect[0], 16, 'hamburger menu sheet matches the content inset on a phone')
      assert.equal(menu.rect[2], 358, 'hamburger menu sheet matches the content width on a phone')
      assert.ok(menu.rect[1] > 0 && menu.rect[1] + menu.rect[3] === 828, 'hamburger menu sheet floats above the bottom edge on a phone')
      assert.equal(menu.expanded, 'true', 'hamburger button reports the open menu')
      assert.deepEqual(menu.labels, ['Surface', 'Actions', 'Controls', 'Navigation', 'More'], 'hamburger menu groups components by category')
      assert.deepEqual(
        menu.items,
        ['Liquid Glass', 'Glass button', 'Icon button', 'Switch', 'Tabs', 'Navbar', 'TabBar', 'GitHub'],
        'hamburger menu lists every component'
      )
      assert.equal(menu.placeholder, 'Filter 7 components...', 'hamburger menu carries the component filter')
      assert.equal(menu.overflow, 'hidden', 'hamburger menu locks page scroll while open')
      evaluate(`[...document.querySelectorAll('.kit-menu__item')].find((el) => el.textContent.trim() === 'Tabs').click()`)
      await wait(500)
      assert.equal(evaluate(`document.querySelector('.kit-detail__title')?.textContent`), 'Tabs', 'hamburger menu selects a component')
      assert.equal(evaluate(`Boolean(document.querySelector('.kit-menu-panel'))`), false, 'hamburger menu closes after selecting')
      assert.equal(evaluate(`document.body.style.overflow`), '', 'hamburger menu restores page scroll after selecting')
      evaluate(`document.querySelector('.bottom-tab__menu-button').click()`)
      await wait(300)
      evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
      await wait(300)
      assert.equal(evaluate(`Boolean(document.querySelector('.kit-menu-panel'))`), false, 'Escape closes the hamburger menu')
    }

    if (width === 800) {
      evaluate(`document.querySelector('.kit-nav-scene .navbar__toggle').click()`)
      await wait(400)
      const tabletMenu = evaluate(`(() => {
        const panel = document.querySelector('.kit-menu-panel')
        const rect = panel?.getBoundingClientRect()
        return {
          rect: rect ? [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width)] : null,
          expanded: document.querySelector('.kit-nav-scene .navbar__toggle')?.getAttribute('aria-expanded'),
          items: panel ? panel.querySelectorAll('.kit-menu__item').length : 0,
        }
      })()`)
      assert.deepEqual(tabletMenu.rect, [460, 94, 340], 'top nav hamburger opens the side panel on a tablet')
      assert.equal(tabletMenu.expanded, 'true', 'top nav hamburger reports the open menu')
      assert.equal(tabletMenu.items, 8, 'top nav hamburger lists every component')
      evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
      await wait(300)
      assert.equal(evaluate(`Boolean(document.querySelector('.kit-menu-panel'))`), false, 'Escape closes the tablet hamburger menu')
    }

    // Switch to the Navbar preview at mobile widths through the hamburger menu.
    if (width <= 900) {
      evaluate(
        `document.querySelector(${width <= 700 ? "'.bottom-tab__menu-button'" : "'.kit-nav-scene .navbar__toggle'"})?.click()`
      )
      await wait(350)
      evaluate(`[...document.querySelectorAll('.kit-menu__item')].find((el) => el.textContent.trim() === 'Navbar')?.click()`)
      await wait(350)
      await waitForSceneReady(`navbar preview ${width}`)
    }
    const previewState = evaluate(`(() => {
      const preview = document.querySelector('.kit-demo-navbar .navbar')
      const previewToggle = preview?.querySelector('.navbar__toggle')
      const previewLinks = preview?.querySelector('.navbar__links')
      return {
        title: document.querySelector('.kit-detail__title')?.textContent,
        previewToggle: previewToggle ? (previewToggle.getClientRects().length > 0 ? 'flex' : 'none') : null,
        previewLinks: previewLinks ? getComputedStyle(previewLinks).display : null,
      }
    })()`)
    if (width <= 900) {
      assert.equal(previewState.title, 'Navbar', `hamburger selects Navbar at ${width}px`)
    } else {
      await selectDesktop('navbar', 'Navbar')
      await wait(350)
      await waitForSceneReady(`navbar preview ${width}`)
      const desktopPreview = evaluate(`(() => {
        const preview = document.querySelector('.kit-demo-navbar .navbar')
        return {
          title: document.querySelector('.kit-detail__title')?.textContent,
          previewToggle: (() => { const t = preview?.querySelector('.navbar__toggle'); return t ? (t.getClientRects().length > 0 ? 'flex' : 'none') : null })(),
          previewLinks: (() => { const l = preview?.querySelector('.navbar__links'); return l ? getComputedStyle(l).display : null })(),
        }
      })()`)
      assert.equal(desktopPreview.title, 'Navbar', `sidebar selects Navbar at ${width}px`)
      assert.equal(desktopPreview.previewToggle, 'none', `preview menu hidden at ${width}px`)
      assert.equal(desktopPreview.previewLinks, 'flex', `preview links visible at ${width}px`)
      continue
    }
    if (width <= 700) {
      assert.notEqual(previewState.previewToggle, 'none', `preview menu button shown at ${width}px`)
      assert.equal(previewState.previewLinks, 'none', `preview links hidden at ${width}px`)
    } else {
      assert.equal(previewState.previewToggle, 'flex', `preview menu shown on tablet at ${width}px`)
      assert.equal(previewState.previewLinks, 'none', `preview links hidden on tablet at ${width}px`)
    }
  }

  console.log(
    'PASS component kit: code sync, reactbits layout, sidebar filter, tabs, code scroll, props, interactions and responsive widths'
  )
} catch (error) {
  try {
    console.error(
      JSON.stringify({
        url: browser(['get', 'url']),
        state: evaluate(`({ statuses: window.__sceneStatuses, errors: window.__pageErrors })`),
      })
    )
  } catch {}
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  if (opened)
    try {
      browser(['close'])
    } catch {}
  unlinkSync(init)
}
