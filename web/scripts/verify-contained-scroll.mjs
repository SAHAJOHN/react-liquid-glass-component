// Run from web/: node scripts/verify-contained-scroll.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../package.json', import.meta.url))
const { buildSync } = require('esbuild')
const bundle = buildSync({
  stdin: {
    contents:
      "import { createElement, Fragment } from 'react'; import { createRoot } from 'react-dom/client'; export { createElement, Fragment, createRoot }; export { LiquidGlassScene } from './src/LiquidGlassScene';",
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'ContainedScrollFixture',
  target: 'es2020',
  loader: { '.css': 'text' },
}).outputFiles[0].text
const session = `liquid-contained-scroll-${process.pid}`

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
  const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()))
  const nearRect = (a, b) =>
    Math.abs(a.left - b.left) < 0.75 &&
    Math.abs(a.top - b.top) < 0.75 &&
    Math.abs(a.width - b.width) < 0.75 &&
    Math.abs(a.height - b.height) < 0.75
  document.head.querySelectorAll('style[data-contained-scroll-probe]').forEach((node) => node.remove())
  const style = document.createElement('style')
  style.setAttribute('data-contained-scroll-probe', '')
  style.textContent = `
    .probe-scene {
      position: relative;
      box-sizing: border-box;
      width: 320px;
      height: 160px;
      min-height: 0;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.28);
      border-radius: 12px;
      background: #0f172a;
    }
    .probe-scene .liquid-glass-scene__content { height: 100%; }
    .probe-content {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #f59e0b 0%, #7c3aed 55%, #0ea5e9 100%);
      color: #fff;
      font-weight: 700;
    }
    .probe-stage { position: absolute; inset: 0; perspective: 400px; }
    .probe-box {
      position: absolute;
      left: 60px;
      top: 40px;
      width: 80px;
      height: 80px;
      background: #2563eb;
      transform: rotateY(24deg);
    }
  `
  document.head.append(style)
  document.body.style.cssText = 'margin:0;background:#101c2b'
  document.body.replaceChildren()
  const app = document.createElement('div')
  app.style.cssText = 'padding:24px;display:flex;flex-direction:column;gap:24px'
  document.body.append(app)
  const { createElement: e, Fragment, createRoot, LiquidGlassScene } = api
  const render = createRoot(app)
  render.render(
    e(
      Fragment,
      null,
      e(
        LiquidGlassScene,
        { key: '2d', className: 'probe-scene', background: '#0f172a' },
        e('div', { className: 'probe-content' }, '2D content')
      ),
      e(
        LiquidGlassScene,
        { key: '3d-a', className: 'probe-scene', background: '#0f172a' },
        e('div', { className: 'probe-stage' }, e('div', { className: 'probe-box' }))
      ),
      e(
        LiquidGlassScene,
        { key: '3d-b', className: 'probe-scene', background: '#0f172a' },
        e('div', { className: 'probe-stage' }, e('div', { className: 'probe-box' }))
      ),
      e('div', { key: 'spacer', style: { height: '1400px' } })
    )
  )
  let frameEvents = 0
  const onFrame = () => {
    frameEvents += 1
  }
  document.addEventListener('liquid-glass:scene-frame', onFrame, true)
  try {
    const deadline = performance.now() + 12_000
    while (performance.now() < deadline) {
      const hosts = [...document.querySelectorAll('.probe-scene[data-liquid-glass-scene]')]
      if (
        hosts.length === 3 &&
        hosts.every((host) => host.getAttribute('data-liquid-glass-scene-ready') === 'true')
      )
        break
      await wait(20)
    }
    const hosts = [...document.querySelectorAll('.probe-scene[data-liquid-glass-scene]')]
    check(hosts.length === 3, `contained scroll mounts three scenes (${hosts.length})`)
    check(
      hosts.every((host) => host.getAttribute('data-liquid-glass-scene-ready') === 'true'),
      'contained scroll scenes reach ready'
    )
    check(
      hosts.every((host) => host.getAttribute('data-liquid-glass-scene-pending') === null),
      'contained scroll scenes clear pending'
    )
    await nextFrame()
    await wait(80)
    const read = () =>
      hosts.map((host) => {
        const canvas = host.querySelector('[data-liquid-glass-scene-canvas]')
        const content = host.querySelector('.liquid-glass-scene__content')
        if (!canvas || !content) throw new Error('missing scene canvas or content')
        const hostRect = host.getBoundingClientRect()
        const canvasRect = canvas.getBoundingClientRect()
        const contentRect = content.getBoundingClientRect()
        return {
          height: hostRect.height,
          minHeight: getComputedStyle(host).minHeight,
          hostPosition: getComputedStyle(host).position,
          hostBorder: getComputedStyle(host).borderLeftWidth,
          offsetLeft: canvas.offsetLeft,
          offsetTop: canvas.offsetTop,
          inset: getComputedStyle(canvas).inset,
          position: getComputedStyle(canvas).position,
          clip: canvas.style.clipPath,
          scrollWidth: host.scrollWidth,
          clientWidth: host.clientWidth,
          scrollHeight: host.scrollHeight,
          clientHeight: host.clientHeight,
          content: {
            left: contentRect.left,
            top: contentRect.top,
            width: contentRect.width,
            height: contentRect.height,
          },
          canvas: {
            left: canvasRect.left,
            top: canvasRect.top,
            width: canvasRect.width,
            height: canvasRect.height,
          },
        }
      })
    const before = read()
    check(
      before.every((item) => Math.abs(item.height - 160) < 0.75 && item.minHeight === '0px'),
      'contained scroll hosts stay 160px tall with min-height zero'
    )
    check(
      before.every((item) => item.position === 'absolute' && item.clip === ''),
      'contained scroll canvases are host-local absolute without clip'
    )
    check(
      before.every((item) => nearRect(item.canvas, item.content)),
      `contained scroll canvases fill the host content box inside its border ${JSON.stringify(before.map((item) => ({ content: item.content, canvas: item.canvas, hostPosition: item.hostPosition, hostBorder: item.hostBorder, offsetLeft: item.offsetLeft, offsetTop: item.offsetTop, inset: item.inset })))}`
    )
    check(
      before.every(
        (item) =>
          item.scrollWidth <= item.clientWidth + 1 && item.scrollHeight <= item.clientHeight + 1
      ),
      'contained scroll canvases do not overflow the host scroll area'
    )
    frameEvents = 0
    window.scrollTo(0, 240)
    await nextFrame()
    await nextFrame()
    await wait(120)
    check(
      frameEvents === 0,
      `contained scroll schedules no scene frame during page scroll (${frameEvents})`
    )
    const after = read()
    check(
      after.every(
        (item) =>
          item.position === 'absolute' &&
          item.clip === '' &&
          nearRect(item.canvas, item.content)
      ),
      'contained scroll canvases track the host content box after scroll'
    )
    const text = hosts[0]?.querySelector('.probe-content')
    if (!text) throw new Error('missing 2D content for recompile probe')
    text.textContent = '2D content updated'
    await nextFrame()
    await nextFrame()
    await wait(120)
    frameEvents = 0
    const mutated = read()
    check(
      mutated.every((item) => item.position === 'absolute' && item.clip === ''),
      'contained canvases stay absolute after a non-scroll recompile'
    )
    window.scrollTo(0, 320)
    await nextFrame()
    await nextFrame()
    await wait(120)
    check(
      frameEvents === 0,
      `contained scroll schedules no scene frame after recompile (${frameEvents})`
    )
    const final = read()
    check(
      final.every((item) => nearRect(item.canvas, item.content)),
      'contained canvases track the host content box after recompile and scroll'
    )
    return { checks: checks.length, messages: checks }
  } finally {
    document.removeEventListener('liquid-glass:scene-frame', onFrame, true)
    render.unmount()
    document.body.replaceChildren()
    style.remove()
    window.scrollTo(0, 0)
  }
}

let opened = false
try {
  browser(['open', 'about:blank'])
  opened = true
  browser(['set', 'viewport', '1280', '900'])
  const result = browser(
    ['eval', '--stdin'],
    `${bundle}\n(${verify.toString()})(ContainedScrollFixture)`
  ).result
  assert.equal(result.error, undefined, result.error)
  assert.ok(result.checks >= 10, `expected at least 10 checks, got ${result.checks}`)
  console.log(`PASS contained scroll: ${JSON.stringify({ checks: result.checks })}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  if (opened) browser(['close'])
}
