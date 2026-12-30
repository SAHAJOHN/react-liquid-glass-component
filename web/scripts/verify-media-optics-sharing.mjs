// Run from web/: node scripts/verify-media-optics-sharing.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../package.json', import.meta.url))
const { buildSync } = require('esbuild')
const bundle = buildSync({
  stdin: {
    contents:
      "import { createElement, Fragment } from 'react'; import { createRoot } from 'react-dom/client'; export { createElement, Fragment, createRoot }; export { LiquidGlass } from './src/LiquidGlass';",
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'MediaOpticsSharingFixture',
  target: 'es2020',
  loader: { '.css': 'text' },
}).outputFiles[0].text
const session = `liquid-media-optics-sharing-${process.pid}`

function browser(args, input) {
  const result = spawnSync('agent-browser', ['--session', session, '--json', ...args], {
    input,
    encoding: 'utf8',
    timeout: 60_000,
    maxBuffer: 16 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
  const response = JSON.parse(result.stdout)
  if (!response.success) throw new Error(JSON.stringify(response.error))
  return response.data
}

async function verify(api) {
  const checks = []
  const check = (condition, message) => {
    if (!condition) throw new Error(message)
    checks.push(message)
  }
  const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms))
  const originalGetContext = HTMLCanvasElement.prototype.getContext
  const webglContexts = []
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const context = originalGetContext.call(this, type, ...args)
    if (context && /webgl/i.test(String(type)) && !webglContexts.includes(context))
      webglContexts.push(context)
    return context
  }
  const roots = []
  const image = (color) =>
    `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="100"><rect width="140" height="100" fill="${color}"/></svg>`
    )}`
  const mount = async (host) => {
    const root = api.createRoot(host)
    roots.push(root)
    return root
  }
  try {
    document.body.style.cssText = 'margin:0;background:#0f172a'
    const stage = document.createElement('div')
    stage.style.cssText = 'position:relative;width:620px;height:360px'
    const host = document.createElement('div')
    stage.append(host)
    document.body.append(stage)
    const panes = [
      { left: 20, top: 20, color: 'red' },
      { left: 180, top: 20, color: 'green' },
      { left: 340, top: 20, color: 'blue' },
      { left: 20, top: 150, color: 'orange', container: true },
      { left: 180, top: 150, color: 'teal', container: true },
    ]
    const backdrop = (spec) =>
      spec.container
        ? api.createElement('div', {
            key: `backdrop-${spec.color}`,
            'data-liquid-glass-backdrop': '',
            style: {
              position: 'absolute',
              left: `${spec.left}px`,
              top: `${spec.top}px`,
              width: '140px',
              height: '100px',
              background: spec.color === 'orange' ? '#ff8800' : '#00aa88',
            },
          })
        : api.createElement('img', {
            key: `backdrop-${spec.color}`,
            src: image(spec.color),
            alt: '',
            'data-liquid-glass-backdrop': '',
            style: {
              position: 'absolute',
              left: `${spec.left}px`,
              top: `${spec.top}px`,
              width: '140px',
              height: '100px',
            },
          })
    const element = api.createElement(
      'div',
      { style: { position: 'relative', width: '620px', height: '360px' } },
      panes.map(backdrop),
      panes.map((spec, index) =>
        api.createElement(
          api.LiquidGlass,
          {
            key: `pane-${index}`,
            borderRadius: 24,
            distortionScale: -150,
            style: {
              position: 'absolute',
              left: `${spec.left}px`,
              top: `${spec.top}px`,
              width: '140px',
              height: '100px',
            },
          },
          'Pane'
        )
      )
    )
    const root = await mount(host)
    root.render(element)
    const deadline = performance.now() + 8000
    let mode = null
    while (performance.now() < deadline) {
      const all = stage.querySelectorAll('.liquid-glass')
      const media = stage.querySelectorAll('.liquid-glass--media').length
      const svg = stage.querySelectorAll('.liquid-glass--svg').length
      const imagesReady = Array.from(stage.querySelectorAll('img')).every(
        (img) => img.complete && img.naturalWidth > 0
      )
      if (all.length === 5 && imagesReady) {
        if (svg === 5) {
          mode = 'svg'
          break
        }
        if (
          media === 5 &&
          stage.querySelectorAll('.liquid-glass--webgl').length === 5
        ) {
          mode = 'media'
          break
        }
      }
      await wait(20)
    }
    check(mode !== null, 'five standalone panes resolve a rendering mode')
    const svgPanes = stage.querySelectorAll('.liquid-glass--svg').length
    const mediaPanes = stage.querySelectorAll('.liquid-glass--media').length
    if (mode === 'svg') {
      check(svgPanes === 5, `SVG filter path renders all five panes (${svgPanes})`)
      check(
        webglContexts.length === 0,
        `SVG filter path creates no WebGL context (${webglContexts.length})`
      )
    } else {
      check(mediaPanes === 5, `media optics path renders all five panes (${mediaPanes})`)
      check(
        webglContexts.length === 1,
        `five media optics panes share one WebGL context (${webglContexts.length})`
      )
      const canvases = Array.from(stage.querySelectorAll('canvas.liquid-glass__webgl'))
      check(canvases.length === 5, `each media optics pane has a presentation canvas (${canvases.length})`)
      const samples = canvases.map((canvas) => {
        const context = originalGetContext.call(canvas, '2d')
        if (!context || canvas.width <= 0 || canvas.height <= 0) return [0, 0, 0, 0]
        const x = Math.floor(canvas.width / 2)
        const y = Math.floor(canvas.height / 2)
        return Array.from(context.getImageData(x, y, 1, 1).data)
      })
      check(
        samples.every((pixel) => pixel[3] > 80),
        `every media optics pane paints an opaque center (${samples.map((pixel) => pixel.join(',')).join(' | ')})`
      )
      check(
        samples[0][0] > samples[0][1] && samples[0][0] > samples[0][2],
        `red marked image pane paints red pixels (${samples[0].join(',')})`
      )
      check(
        samples[1][1] > samples[1][0] && samples[1][1] > samples[1][2],
        `green marked image pane paints green pixels (${samples[1].join(',')})`
      )
      check(
        samples[2][2] > samples[2][0] && samples[2][2] > samples[2][1],
        `blue marked image pane paints blue pixels (${samples[2].join(',')})`
      )
      check(
        samples[3][0] > 120 && samples[3][1] > 60 && samples[3][2] < 120,
        `orange marked container pane paints orange pixels (${samples[3].join(',')})`
      )
      check(
        samples[4][1] > samples[4][0] && samples[4][2] > samples[4][0],
        `teal marked container pane paints teal pixels (${samples[4].join(',')})`
      )
    }
    root.unmount()
    await wait(60)
    check(
      stage.querySelectorAll('.liquid-glass').length === 0,
      'unmount removes every standalone pane element'
    )
    if (mode === 'media') {
      const before = webglContexts.length
      const remountHost = document.createElement('div')
      stage.append(remountHost)
      const remount = await mount(remountHost)
      remount.render(
        api.createElement(
          'div',
          { style: { position: 'relative', width: '180px', height: '140px' } },
          api.createElement('img', {
            src: image('red'),
            alt: '',
            'data-liquid-glass-backdrop': '',
            style: { position: 'absolute', left: '20px', top: '20px', width: '140px', height: '100px' },
          }),
          api.createElement(
            api.LiquidGlass,
            {
              borderRadius: 24,
              distortionScale: -150,
              style: { position: 'absolute', left: '20px', top: '20px', width: '140px', height: '100px' },
            },
            'Pane'
          )
        )
      )
      const remountDeadline = performance.now() + 5000
      let ready = false
      while (performance.now() < remountDeadline) {
        if (remountHost.querySelectorAll('.liquid-glass--webgl').length === 1) {
          ready = true
          break
        }
        await wait(20)
      }
      check(ready, 'remounted media optics pane becomes ready after the last pane left')
      check(
        webglContexts.length === before + 1,
        `remount creates one fresh shared WebGL context (${before} -> ${webglContexts.length})`
      )
      remount.unmount()
      await wait(40)
    }
    const fallbackHost = document.createElement('div')
    stage.append(fallbackHost)
    const fallback = await mount(fallbackHost)
    fallback.render(
      api.createElement(
        'div',
        { style: { position: 'relative', width: '180px', height: '140px', background: '#223344' } },
        api.createElement(
          api.LiquidGlass,
          {
            borderRadius: 24,
            distortionScale: -150,
            style: { position: 'absolute', left: '20px', top: '20px', width: '140px', height: '100px' },
          },
          'Fallback'
        )
      )
    )
    await wait(80)
    check(
      fallbackHost.querySelectorAll('.liquid-glass').length === 1,
      'unmarked standalone pane stays mounted without a backdrop marker'
    )
    fallback.unmount()
    await wait(40)
    return { checks: checks.length, messages: checks }
  } finally {
    for (const root of roots) {
      try {
        root.unmount()
      } catch {}
    }
    HTMLCanvasElement.prototype.getContext = originalGetContext
    document.body.replaceChildren()
  }
}

let opened = false
try {
  browser(['open', 'about:blank'])
  opened = true
  browser(['set', 'viewport', '800', '640'])
  const result = browser(
    ['eval', '--stdin'],
    `${bundle}\\n(${verify.toString()})(MediaOpticsSharingFixture)`
  ).result
  assert.equal(result.error, undefined, result.error)
  assert.ok(result.checks >= 5, `expected at least 5 checks, got ${result.checks}`)
  console.log(`PASS media optics sharing: ${JSON.stringify({ checks: result.checks })}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  if (opened) browser(['close'])
}
