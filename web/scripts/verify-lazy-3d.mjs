// Run from web/: node scripts/verify-lazy-3d.mjs [--engine chromium|webkit|firefox] [--json]
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ENGINES, contextOptions, launchBrowser } from './browser-probe-runner.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const requireFromRoot = createRequire(new URL('../../package.json', import.meta.url))
const { build } = requireFromRoot('esbuild')

const args = process.argv.slice(2)
const engineIndex = args.indexOf('--engine')
const engine = engineIndex >= 0 ? args[engineIndex + 1] : 'chromium'
const jsonOutput = args.includes('--json')
assert.ok(ENGINES.includes(engine), `unsupported engine ${engine}`)

const threeDInputs = [
  'src/scene/matrix4.ts',
  'src/scene/transform3d.ts',
  'src/scene/projected-plane-plan.ts',
  'src/scene/projected-plane-cache.ts',
  'src/scene/projected-plane-pass.ts',
  'src/scene/plane-intersection.ts',
  'src/scene/containing-block-3d.ts',
  'src/scene/scene-3d-runtime.ts',
]
const isThreeDChunk = (output) => {
  const inputs = Object.keys(output.inputs ?? {})
  return inputs.some((input) => threeDInputs.some((name) => input.endsWith(name)))
}

const srcDir = mkdtempSync(join(tmpdir(), 'liquid-lazy-3d-src-'))
const siteDir = mkdtempSync(join(tmpdir(), 'liquid-lazy-3d-site-'))
mkdirSync(join(siteDir, 'chunks'), { recursive: true })
const importPath = (relative) => JSON.stringify(join(root, relative))

const mainSource = `
const probe = {
  done: false,
  errors: [],
  result: null,
  error: null,
  resources: [],
}
window.__probe = probe
const originalGetContext = HTMLCanvasElement.prototype.getContext
const webglContexts = []
HTMLCanvasElement.prototype.getContext = function (type, ...args) {
  const context = originalGetContext.call(this, type, ...args)
  if (context && /webgl/i.test(String(type)) && !webglContexts.includes(context))
    webglContexts.push(context)
  return context
}
probe.webglContexts = webglContexts
window.addEventListener('error', (event) => probe.errors.push(String(event.message)))
window.addEventListener('unhandledrejection', (event) => probe.errors.push(String(event.reason)))
const originalError = console.error
console.error = (...values) => {
  probe.errors.push(values.map((value) => String(value)).join(' '))
  originalError(...values)
}
const scenarios = {
  'scene-2d': () => import('./scene-fixture'),
  'scene-3d': () => import('./scene-fixture'),
  'scene-shared': () => import('./scene-fixture'),
  'container-2d': () => import('./container-fixture'),
  'container-3d': () => import('./container-fixture'),
  'container-shared': () => import('./container-fixture'),
  'loader-failure': () => import('./compiler-fixture'),
  'standalone-plain': () => import('./standalone-fixture'),
  'standalone-media': () => import('./standalone-fixture'),
}
const scenario = new URLSearchParams(location.search).get('scenario') || 'scene-2d'
;(async () => {
  try {
    const module = await scenarios[scenario]()
    probe.result = await module.run(scenario)
  } catch (error) {
    probe.error = String(error?.stack || error)
  } finally {
    probe.resources = performance.getEntriesByType('resource').map((entry) => {
      try {
        const url = new URL(entry.name, location.href)
        return url.pathname
      } catch {
        return entry.name
      }
    })
    probe.done = true
  }
})()
`

const sceneFixture = `
import { createElement, Fragment } from 'react'
import { createRoot } from 'react-dom/client'
import { LiquidGlass, LiquidGlassScene } from ${importPath('src/index.ts')}

function scene(kind, key) {
  const is3d = kind !== 'scene-2d'
  const stage = createElement(
    'div',
    {
      style: {
        position: 'relative',
        width: '640px',
        height: '480px',
        background: '#223344',
      },
    },
    createElement(
      'div',
      { key: 'layer', style: { position: 'absolute', inset: 0, perspective: '600px' } },
      createElement('div', {
        style: {
          position: 'absolute',
          left: '80px',
          top: '80px',
          width: '160px',
          height: '120px',
          background: '#3366ff',
          transform: is3d ? 'rotateY(24deg)' : 'translateX(8px)',
        },
      })
    ),
    createElement(
      LiquidGlass,
      { key: 'glass', style: { position: 'absolute', left: '40px', top: '40px' } },
      'Pane'
    )
  )
  return createElement(
    LiquidGlassScene,
    {
      key,
      style: { position: 'relative', width: '640px' },
      background: '#101820',
      onStatusChange: (status) => window.__probe.result?.statuses?.push?.(status),
    },
    stage
  )
}

async function sampleFrames(count = 30) {
  const deltas = []
  let last = performance.now()
  for (let index = 0; index < count; index += 1) {
    const now = await new Promise((resolve) => requestAnimationFrame(resolve))
    deltas.push(now - last)
    last = now
  }
  deltas.sort((a, b) => a - b)
  const at = (ratio) => Math.round((deltas[Math.min(deltas.length - 1, Math.floor(ratio * deltas.length))] ?? 0) * 10) / 10
  return { p50: at(0.5), p95: at(0.95) }
}

export async function run(kind) {
  const startedAt = performance.now()
  const statuses = []
  window.__probe.result = { statuses }
  const root = createRoot(document.getElementById('root'))
  root.render(
    kind === 'scene-shared'
      ? createElement(Fragment, null, scene('scene-3d', 'first'), scene('scene-3d', 'second'))
      : scene(kind, 'only')
  )
  const hostCount = kind === 'scene-shared' ? 2 : 1
  const deadline = performance.now() + 10000
  let sawPendingAttr = false
  let sawReady = false
  while (performance.now() < deadline) {
    const hosts = [...document.querySelectorAll('[data-liquid-glass-scene]')]
    if (hosts.some((host) => host.hasAttribute('data-liquid-glass-scene-pending')))
      sawPendingAttr = true
    if (
      hosts.length === hostCount &&
      hosts.every((host) => host.getAttribute('data-liquid-glass-scene-ready') === 'true')
    ) {
      sawReady = true
      break
    }
    await new Promise((resolve) => requestAnimationFrame(() => resolve()))
  }
  await new Promise((resolve) => setTimeout(resolve, 120))
  const readyMs = Math.round((performance.now() - startedAt) * 10) / 10
  const frame = await sampleFrames()
  return {
    ready: sawReady,
    readyMs,
    frameP50Ms: frame.p50,
    frameP95Ms: frame.p95,
    hostCount: document.querySelectorAll('[data-liquid-glass-scene]').length,
    canvasCount: document.querySelectorAll('[data-liquid-glass-scene-canvas]').length,
    sawPendingAttr,
    statuses: [...statuses],
  }
}
`

const containerFixture = `
import { createContainerCapture } from ${importPath('src/container-capture.ts')}

function setup(left, is3d) {
  const element = document.createElement('div')
  element.style.cssText =
    'position:absolute;top:40px;width:160px;height:160px;background:#ff0000;' +
    'left:' +
    left +
    'px;' +
    (is3d
      ? 'transform:perspective(600px) rotateY(24deg)'
      : 'transform:translateX(4px)')
  document.body.append(element)
  const canvas = document.createElement('canvas')
  canvas.width = 340
  canvas.height = 240
  const context = canvas.getContext('2d')
  const region = { x: 20, y: 20, width: 340, height: 240 }
  let pendingSeen = false
  let updates = 0
  const capture = createContainerCapture(element, () => {
    updates += 1
  })
  return {
    element,
    canvas,
    context,
    capture,
    region,
    step() {
      const result = capture.draw(context, region)
      if (result.status === 'loading') pendingSeen = true
      return result
    },
    finish() {
      const sample = (x, y) => Array.from(context.getImageData(x, y, 1, 1).data)
      const result = {
        pendingSeen,
        updates,
        pixels: {
          center: sample(100, 100),
          edge: sample(30, 100),
          outside: sample(5, 5),
        },
      }
      capture.dispose()
      canvas.width = 0
      canvas.height = 0
      element.remove()
      return result
    },
  }
}

async function sampleFrames(count = 30) {
  const deltas = []
  let last = performance.now()
  for (let index = 0; index < count; index += 1) {
    const now = await new Promise((resolve) => requestAnimationFrame(resolve))
    deltas.push(now - last)
    last = now
  }
  deltas.sort((a, b) => a - b)
  const at = (ratio) => Math.round((deltas[Math.min(deltas.length - 1, Math.floor(ratio * deltas.length))] ?? 0) * 10) / 10
  return { p50: at(0.5), p95: at(0.95) }
}

export async function run(kind) {
  const startedAt = performance.now()
  document.body.innerHTML = ''
  const shared = kind === 'container-shared'
  const is3d = kind !== 'container-2d'
  const states = shared ? [setup(40, true), setup(260, true)] : [setup(40, is3d)]
  const deadline = performance.now() + 10000
  let results = states.map(() => null)
  while (performance.now() < deadline) {
    results = states.map((state) => state.step())
    if (results.every((result) => result.status === 'ready')) break
    if (results.some((result) => result.status === 'unsupported')) break
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  const readyMs = Math.round((performance.now() - startedAt) * 10) / 10
  const frame = await sampleFrames()
  return {
    readyMs,
    frameP50Ms: frame.p50,
    frameP95Ms: frame.p95,
    statuses: results.map((result) => result.status),
    routes: results.map((result) => result.route),
    issues: results.flatMap((result) => result.issues ?? []),
    states: states.map((state) => state.finish()),
  }
}
`

const compilerFixture = `
import { createSceneRuntimeLoader } from ${importPath('src/scene/scene-runtime-loader.ts')}
import { createSceneCompiler } from ${importPath('src/scene/dom-scene.ts')}
import { FAILED_3D_RUNTIME_ISSUE, PENDING_3D_RUNTIME_ISSUE } from ${importPath('src/scene/scene-3d-host.ts')}

export async function run() {
  document.body.innerHTML = ''
  const root = document.createElement('div')
  root.style.cssText = 'position:relative;width:360px;height:240px;background:#101820'
  root.innerHTML =
    '<div style="position:absolute;inset:0;perspective:600px">' +
    '<div style="position:absolute;left:40px;top:40px;width:160px;height:120px;background:#3366ff;transform:rotateY(24deg)"></div>' +
    '</div>'
  document.body.append(root)
  let fail = true
  let requests = 0
  let runtime3d = null
  const loader = createSceneRuntimeLoader(
    () => Promise.reject(new Error('2D runtime not used')),
    {
      load: () => {
        requests += 1
        return fail || !runtime3d
          ? Promise.reject(new Error('forced 3D failure'))
          : Promise.resolve(runtime3d)
      },
      current: () => null,
    }
  )
  const host = {
    current: null,
    failureReason: null,
    request() {
      if (host.current) return
      host.failureReason = null
      loader.load3D().then(
        (runtime) => {
          host.current = runtime
        },
        () => {
          host.failureReason = FAILED_3D_RUNTIME_ISSUE
        }
      )
    },
  }
  const compiler = createSceneCompiler(
    () => {},
    undefined,
    false,
    false,
    undefined,
    undefined,
    undefined,
    host
  )
  const frame = { scrollX: 0, scrollY: 0, width: 360, height: 240, pixelRatio: 1 }
  const isProjected = (compiled) =>
    compiled.scene.items.some(
      (item) => (item.kind === 'sprite' && item.projected) || (item.kind === 'filtered-group' && item.transform3d)
    )
  const first = compiler.compile(root, new Map(), frame, '#101820')
  const firstHasPending = first.issues.includes(PENDING_3D_RUNTIME_ISSUE)
  const firstHasProjected = isProjected(first)
  const deadline = performance.now() + 5000
  while (!host.failureReason && performance.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 5))
  const failureReason = host.failureReason
  const failed = compiler.compile(root, new Map(), frame, '#101820')
  const failedHasIssue = failed.issues.includes(FAILED_3D_RUNTIME_ISSUE)
  const failedHasPending = failed.issues.includes(PENDING_3D_RUNTIME_ISSUE)
  const failedProjected = isProjected(failed)
  fail = false
  runtime3d = (await import(${importPath('src/scene/scene-3d-runtime.ts')})).scene3DRuntime
  host.request()
  while (!host.current && performance.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 5))
  const retried = compiler.compile(root, new Map(), frame, '#101820')
  const result = {
    requests,
    firstHasPending,
    firstHasProjected,
    failureReason,
    failedHasIssue,
    failedHasPending,
    failedProjected,
    retryLoaded: host.current === runtime3d,
    retryIssues: retried.issues,
    retryProjected: isProjected(retried),
  }
  compiler.dispose()
  loader.cancel()
  return result
}
`


const standaloneFixture = `
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { LiquidGlass } from ${importPath('src/index.ts')}

const image = (color) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="100"><rect width="140" height="100" fill="' +
      color +
      '"/></svg>'
  )

export async function run(kind) {
  document.body.style.cssText = 'margin:0;background:#0f172a'
  const host = document.createElement('div')
  host.style.cssText = 'position:relative;width:420px;height:180px'
  document.body.append(host)
  const root = createRoot(host)
  const marked = kind === 'standalone-media'
  const panes = marked
    ? [
        { left: 20, top: 20, color: '#ff0000' },
        { left: 180, top: 20, color: '#00ff00' },
      ]
    : [{ left: 20, top: 20, color: null }]
  root.render(
    createElement(
      'div',
      { style: { position: 'relative', width: '420px', height: '180px' } },
      panes.map((pane, index) =>
        pane.color
          ? createElement('img', {
              key: 'backdrop-' + index,
              src: image(pane.color),
              alt: '',
              'data-liquid-glass-backdrop': '',
              style: {
                position: 'absolute',
                left: pane.left + 'px',
                top: pane.top + 'px',
                width: '140px',
                height: '100px',
              },
            })
          : null
      ),
      panes.map((pane, index) =>
        createElement(
          LiquidGlass,
          {
            key: 'pane-' + index,
            borderRadius: 24,
            distortionScale: -150,
            style: {
              position: 'absolute',
              left: pane.left + 'px',
              top: pane.top + 'px',
              width: '140px',
              height: '100px',
            },
          },
          'Pane'
        )
      )
    )
  )
  const deadline = performance.now() + 8000
  let mode = null
  while (performance.now() < deadline) {
    const svg = host.querySelectorAll('.liquid-glass--svg').length
    const media = host.querySelectorAll('.liquid-glass--media').length
    const webgl = host.querySelectorAll('.liquid-glass--webgl').length
    const fallback = host.querySelectorAll('.liquid-glass--fallback').length
    const imagesReady = Array.from(host.querySelectorAll('img')).every(
      (img) => img.complete && img.naturalWidth > 0
    )
    if (host.querySelectorAll('.liquid-glass').length === panes.length && imagesReady) {
      if (svg === panes.length) {
        mode = 'svg'
        break
      }
      if (media === panes.length && webgl === panes.length) {
        mode = 'media'
        break
      }
      if (!marked && fallback === panes.length) {
        mode = 'fallback'
        break
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  const canvases = Array.from(host.querySelectorAll('canvas.liquid-glass__webgl'))
  const pixels = canvases.map((canvas) => {
    const context = canvas.getContext('2d')
    if (!context || canvas.width <= 0 || canvas.height <= 0) return [0, 0, 0, 0]
    return Array.from(
      context.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data
    )
  })
  const webglContexts = window.__probe.webglContexts.length
  root.unmount()
  await new Promise((resolve) => setTimeout(resolve, 40))
  return { mode, paneCount: panes.length, webglContexts, pixels }
}
`

writeFileSync(join(srcDir, 'main.tsx'), mainSource)
writeFileSync(join(srcDir, 'scene-fixture.tsx'), sceneFixture)
writeFileSync(join(srcDir, 'container-fixture.tsx'), containerFixture)
writeFileSync(join(srcDir, 'compiler-fixture.tsx'), compilerFixture)
writeFileSync(join(srcDir, 'standalone-fixture.tsx'), standaloneFixture)

const buildResult = await build({
  absWorkingDir: root,
  entryPoints: [join(srcDir, 'main.tsx')],
  outdir: siteDir,
  bundle: true,
  splitting: true,
  format: 'esm',
  target: 'es2020',
  entryNames: '[name]',
  chunkNames: 'chunks/[name]-[hash]',
  assetNames: 'assets/[name]-[hash]',
  minify: true,
  metafile: true,
  loader: { '.css': 'text' },
  nodePaths: [join(root, 'node_modules')],
  logLevel: 'silent',
})
const meta = buildResult.metafile
const threeDChunks = new Set(
  Object.entries(meta.outputs)
    .filter(([, output]) => isThreeDChunk(output))
    .map(([name]) => name.split('/').pop())
)
assert.ok(threeDChunks.size > 0, 'expected the 3D runtime chunk to be identifiable')
const standaloneChunks = new Set(
  Object.entries(meta.outputs)
    .filter(([, output]) =>
      Object.keys(output.inputs).some((input) => /standalone-optics-runtime\.ts$/.test(input))
    )
    .map(([name]) => name.split('/').pop())
)
assert.ok(standaloneChunks.size > 0, 'expected the standalone optics runtime chunk to be identifiable')

writeFileSync(
  join(siteDir, 'index.html'),
  '<!doctype html><html><body style="margin:0"><div id="root"></div><script type="module" src="/main.js"></script></body></html>'
)

const mime = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
}
const server = createServer((request, response) => {
  try {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    const pathname = url.pathname === '/' ? '/index.html' : url.pathname
    const filePath = normalize(join(siteDir, pathname))
    if (!filePath.startsWith(siteDir) || !existsSync(filePath)) {
      response.statusCode = 404
      response.end('not found')
      return
    }
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Content-Type', mime[extname(filePath)] ?? 'application/octet-stream')
    response.end(readFileSync(filePath))
  } catch (error) {
    response.statusCode = 500
    response.end(String(error))
  }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port
const scenarioUrl = (scenario) => `http://127.0.0.1:${port}/?scenario=${scenario}`

function countThreeD(resources) {
  return resources.filter((resource) => threeDChunks.has(resource.split('/').pop())).length
}

function countStandalone(resources) {
  return resources.filter((resource) => standaloneChunks.has(resource.split('/').pop())).length
}

const scenarios = [
  'scene-2d',
  'scene-3d',
  'scene-shared',
  'container-2d',
  'container-3d',
  'container-shared',
  'loader-failure',
  'standalone-plain',
  'standalone-media',
]
const results = {}
const browserErrors = {}
const checks = []
function check(condition, message) {
  if (!condition) throw new Error(`${engine}: ${message}`)
  checks.push(message)
}

async function runWithPlaywright() {
  const browser = await launchBrowser(engine)
  try {
    for (const scenario of scenarios) {
      const context = await browser.newContext(contextOptions({ width: 1280, height: 900 }))
      const page = await context.newPage()
      const errors = []
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      page.on('pageerror', (error) => {
        errors.push(error instanceof Error ? error.message : String(error))
      })
      try {
        await page.goto(scenarioUrl(scenario), { waitUntil: 'domcontentloaded' })
        await page.waitForFunction(() => window.__probe?.done === true, { timeout: 20_000 })
        results[scenario] = await page.evaluate(() => window.__probe)
      } finally {
        browserErrors[scenario] = errors
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}

try {
  await runWithPlaywright()

  for (const scenario of scenarios) {
    const result = results[scenario]
    const errors = [...(result.errors ?? []), ...(browserErrors[scenario] ?? [])]
    result.errors = errors
    if (errors.length > 0 && !result.error) result.error = errors.join(' | ')
    check(!result.error, `${scenario} has no probe error (${result.error})`)
    check(result.resources.length > 0, `${scenario} records resources`)
  }

  const scene2d = results['scene-2d']
  check(scene2d.result.ready, 'scene-2d becomes ready')
  check(countThreeD(scene2d.resources) === 0, 'scene-2d requests no 3D chunk')
  check(
    scene2d.result.statuses.every((status) => status.status !== 'fallback'),
    'scene-2d has no fallback'
  )

  const scene3d = results['scene-3d']
  check(scene3d.result.ready, 'scene-3d becomes ready')
  check(countThreeD(scene3d.resources) === 1, 'scene-3d requests one 3D chunk')
  check(scene3d.result.sawPendingAttr, 'scene-3d exposes a pending state before ready')
  check(
    scene3d.result.statuses.some((status) => status.status === 'pending'),
    'scene-3d reports pending status before ready'
  )
  check(
    scene3d.result.statuses.at(-1)?.status === 'ready',
    'scene-3d ends ready after the 3D chunk resolves'
  )

  const sceneShared = results['scene-shared']
  check(sceneShared.result.ready, 'scene-shared becomes ready')
  check(sceneShared.result.hostCount === 2, 'scene-shared mounts two scenes')
  check(countThreeD(sceneShared.resources) === 1, 'two 3D scenes share one 3D chunk request')

  const container2d = results['container-2d']
  check(
    container2d.result.statuses.every((status) => status === 'ready'),
    'container-2d becomes ready'
  )
  check(countThreeD(container2d.resources) === 0, 'container-2d requests no 3D chunk')
  for (const state of container2d.result.states) {
    check(
      state.pixels.center[0] > 200 && state.pixels.center[3] > 200,
      'container-2d center is red'
    )
  }

  const container3d = results['container-3d']
  check(container3d.result.statuses[0] === 'ready', 'container-3d becomes ready')
  check(container3d.result.routes[0] === 'snapshot', 'container-3d uses the snapshot route')
  check(countThreeD(container3d.resources) === 1, 'container-3d requests one 3D chunk')
  check(container3d.result.states[0].pendingSeen, 'container-3d sees a loading draw before ready')
  const state3d = container3d.result.states[0]
  check(
    state3d.pixels.center[0] > 200 && state3d.pixels.center[3] > 200,
    'container-3d center is red'
  )
  check(state3d.pixels.outside[3] < 30, 'container-3d outside stays transparent')
  check(state3d.pixels.edge[0] > 120, 'container-3d edge keeps plane color')

  const containerShared = results['container-shared']
  check(
    containerShared.result.statuses.every((status) => status === 'ready'),
    'container-shared becomes ready'
  )
  check(
    countThreeD(containerShared.resources) === 1,
    'two 3D containers share one 3D chunk request'
  )

  const failure = results['loader-failure'].result
  check(failure.firstHasPending, 'failed loader compiler first reports pending')
  check(!failure.firstHasProjected, 'failed loader compiler emits no projected item while pending')
  check(
    failure.failureReason === '3D runtime failed to load; native HTML rendering remains active',
    'forced failure sets the explicit reason'
  )
  check(failure.failedHasIssue, 'compiler reports the explicit failure reason')
  check(!failure.failedHasPending, 'compiler stops reporting pending after failure')
  check(!failure.failedProjected, 'compiler emits no projected item after failure')
  check(failure.retryLoaded, 'retry loads the 3D runtime')
  check(failure.retryIssues.length === 0, 'retry compiles without issues')
  check(failure.retryProjected, 'retry emits the projected item')
  check(failure.requests === 2, 'retry performs one fresh 3D load')

  const standalonePlain = results['standalone-plain']
  check(standalonePlain.result.mode !== null, 'standalone-plain resolves a fallback or SVG mode')
  check(
    countStandalone(standalonePlain.resources) === 0,
    'standalone-plain requests no standalone optics runtime chunk'
  )
  check(
    standalonePlain.result.webglContexts === 0,
    'standalone-plain creates no WebGL context'
  )

  const standaloneMedia = results['standalone-media']
  if (standaloneMedia.result.mode === 'media') {
    check(
      countStandalone(standaloneMedia.resources) === 1,
      'standalone-media panes share one standalone optics runtime chunk request'
    )
    check(
      standaloneMedia.result.webglContexts === 1,
      'standalone-media panes share one WebGL context'
    )
    check(
      standaloneMedia.result.pixels[0]?.[0] > standaloneMedia.result.pixels[0]?.[1],
      'standalone-media first pane paints red pixels'
    )
    check(
      standaloneMedia.result.pixels[1]?.[1] > standaloneMedia.result.pixels[1]?.[0],
      'standalone-media second pane paints green pixels'
    )
  } else {
    check(standaloneMedia.result.mode === 'svg', 'standalone-media resolves SVG mode or media mode')
    check(
      countStandalone(standaloneMedia.resources) === 0,
      'standalone-media SVG path requests no standalone optics runtime chunk'
    )
    check(
      standaloneMedia.result.webglContexts === 0,
      'standalone-media SVG path creates no WebGL context'
    )
  }

  const payload = {
    engine,
    checks: checks.length,
    messages: checks,
    errors: scenarios.flatMap((scenario) => results[scenario].errors ?? []),
    requests: scenarios.flatMap((scenario) => results[scenario].resources ?? []),
    threeDChunks: [...threeDChunks],
    standaloneChunks: [...standaloneChunks],
    scenarios: Object.fromEntries(
      scenarios.map((scenario) => [
        scenario,
        {
          resources: results[scenario].resources.filter((resource) =>
            resource.startsWith('/chunks/')
          ),
          threeDRequests: countThreeD(results[scenario].resources),
          result: results[scenario].result,
        },
      ])
    ),
  }
  if (jsonOutput) console.log(JSON.stringify(payload))
  else {
    console.log(JSON.stringify(payload, null, 2))
    console.log(`PASS lazy 3D runtime: ${checks.length} checks (${engine})`)
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  if (jsonOutput) {
    console.log(
      JSON.stringify({
        engine,
        error: message,
        checks: checks.length,
        messages: checks,
        errors: [...Object.values(browserErrors).flat(), message],
        requests: [],
      })
    )
  } else {
    console.error(message)
    console.error(JSON.stringify(results, null, 2))
  }
  process.exitCode = 1
} finally {
  server.close()
  rmSync(srcDir, { recursive: true, force: true })
  rmSync(siteDir, { recursive: true, force: true })
}
