// Run from web/: node scripts/verify-container-backdrop.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../package.json', import.meta.url))
const { buildSync } = require('esbuild')
const bundle = buildSync({
  stdin: {
    contents:
      "export { createContainerCapture } from './src/container-capture'; export { CONTAINER_SNAPSHOT_BUDGET } from './src/container-snapshot';",
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'ContainerCaptureFixture',
  target: 'es2020',
}).outputFiles[0].text
const session = `liquid-container-check-${process.pid}`

function browser(args, input) {
  const result = spawnSync('agent-browser', ['--session', session, '--json', ...args], {
    input,
    encoding: 'utf8',
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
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
  const wait = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms))
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))
  const near = (actual, expected, tolerance = 12) =>
    expected.every((value, index) => Math.abs(actual[index] - value) <= tolerance)
  const clearBody = () => document.body.replaceChildren()
  const context = () => {
    const sample = document.createElement('canvas')
    sample.width = 340
    sample.height = 240
    return { sample, ctx: sample.getContext('2d') }
  }
  const readPixel = (sample, x, y) => {
    const data = sample.getContext('2d').getImageData(x, y, 1, 1).data
    return Array.from(data)
  }
  const drawReady = async (capture, ctx, region) => {
    let result = capture.draw(ctx, region)
    for (let attempt = 0; result.status === 'loading' && attempt < 120; attempt += 1) {
      await wait(10)
      result = capture.draw(ctx, region)
    }
    return result
  }
  const region = { x: 20, y: 20, width: 340, height: 240 }
  const makeContainer = ({ children = true, background = 'linear-gradient(135deg, #0ea5e9, #7c3aed)', left = 40, top = 40, width = 240, height = 140 } = {}) => {
    const element = document.createElement('div')
    element.setAttribute('data-liquid-glass-backdrop', '')
    element.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;border-radius:18px;border:1px solid rgba(255,255,255,0.45);background:${background};overflow:hidden`
    if (children) {
      const child = document.createElement('div')
      child.style.cssText = 'position:absolute;left:100px;top:70px;width:60px;height:40px;border-radius:8px;background:#e11d48'
      element.appendChild(child)
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      icon.setAttribute('viewBox', '0 0 30 30')
      icon.style.cssText = 'position:absolute;left:20px;top:90px;width:30px;height:30px'
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
      rect.setAttribute('width', '30')
      rect.setAttribute('height', '30')
      rect.setAttribute('fill', '#22c55e')
      icon.appendChild(rect)
      element.appendChild(icon)
    }
    document.body.appendChild(element)
    return element
  }

  try {
    document.body.style.cssText = 'margin:0;background:#0f172a'
    const { sample, ctx } = context()
    const container = makeContainer()
    const updates = []
    const capture = api.createContainerCapture(container, () => updates.push(Date.now()))
    const first = await drawReady(capture, ctx, region)
    check(first.status === 'ready' && first.route === 'snapshot', `Complex container uses snapshot route (${first.status}/${first.route})`)
    const childPixel = readPixel(sample, 150, 110)
    check(near(childPixel, [225, 29, 72]), `Child DOM paints into the snapshot (${childPixel.join(',')})`)
    const iconPixel = readPixel(sample, 55, 115)
    check(near(iconPixel, [34, 197, 94]), `Inline SVG paints into the snapshot (${iconPixel.join(',')})`)
    check(readPixel(sample, 60, 60)[3] > 240, 'Container background paints into the snapshot')
    check(capture.isLive() === false, 'Static container reports not live')
    const rAF = window.requestAnimationFrame.bind(window)
    let rafCalls = 0
    window.requestAnimationFrame = (...args) => {
      rafCalls += 1
      return rAF(...args)
    }
    capture.draw(ctx, region)
    check(rafCalls === 0, 'Static redraw schedules no animation frames')
    window.requestAnimationFrame = rAF

    container.firstElementChild.style.background = '#22c55e'
    await wait()
    check(updates.length > 0, 'Child style mutation notifies the capture')
    const recolored = capture.draw(ctx, region)
    check(recolored.route === 'snapshot' && recolored.status === 'ready', 'Recolored container stays on snapshot route')
    check(near(readPixel(sample, 150, 110), [34, 197, 94]), 'Snapshot refreshes after child mutation')

    const secondCapture = api.createContainerCapture(container, () => {})
    const second = context()
    check(secondCapture.draw(second.ctx, region).status === 'ready', 'Second pane shares the container snapshot')
    check(near(readPixel(second.sample, 150, 110), [34, 197, 94]), 'Second pane crops the shared snapshot')
    secondCapture.dispose()
    capture.dispose()
    clearBody()

    const simple = makeContainer({ children: false })
    const simpleCapture = api.createContainerCapture(simple, () => {})
    const simpleSample = context()
    const simpleResult = simpleCapture.draw(simpleSample.ctx, region)
    check(simpleResult.status === 'ready' && simpleResult.route === 'css-background', 'Simple background keeps CSS painter fast path')
    check(simpleSample.sample.getContext('2d').getImageData(100, 80, 1, 1).data[3] > 240, 'Simple background sample is painted')
    simpleCapture.dispose()
    clearBody()

    const unsupported = makeContainer({ background: 'radial-gradient(circle, #f97316, #1d4ed8)' })
    unsupported.firstElementChild.style.filter = 'blur(2px)'
    const unsupportedCapture = api.createContainerCapture(unsupported, () => {})
    const unsupportedSample = context()
    const unsupportedResult = unsupportedCapture.draw(unsupportedSample.ctx, region)
    check(unsupportedResult.status === 'unsupported' && unsupportedResult.route === 'unsupported', 'Unsupported content falls back to CSS frost')
    unsupportedCapture.dispose()
    clearBody()

    const filtered = makeContainer()
    filtered.firstElementChild.style.filter = 'blur(2px)'
    const filteredCapture = api.createContainerCapture(filtered, () => {})
    const filteredSample = context()
    const filteredResult = filteredCapture.draw(filteredSample.ctx, region)
    check(filteredResult.status === 'ready' && filteredResult.route === 'css-background', 'Unsupported snapshot falls back to own CSS background')
    filteredCapture.dispose()
    clearBody()

    const oversized = makeContainer({ width: api.CONTAINER_SNAPSHOT_BUDGET.maxWidth + 1, height: 80 })
    const oversizedCapture = api.createContainerCapture(oversized, () => {})
    const oversizedSample = context()
    const oversizedResult = oversizedCapture.draw(oversizedSample.ctx, region)
    check(oversizedResult.status === 'ready' && oversizedResult.route === 'css-background', 'Oversized container falls back to CSS background')
    oversizedCapture.dispose()
    clearBody()

    const overflowing = makeContainer({ children: false })
    overflowing.style.overflow = 'visible'
    const badge = document.createElement('div')
    badge.style.cssText =
      'position:absolute;left:205px;top:-14px;width:70px;height:44px;border-radius:10px;background:#f59e0b;box-shadow:12px 8px 0px rgb(168, 85, 247)'
    overflowing.appendChild(badge)
    const overflowingCapture = api.createContainerCapture(overflowing, () => {})
    const overflowingSample = context()
    const overflowingResult = overflowingCapture.draw(overflowingSample.ctx, region)
    check(
      overflowingResult.status === 'ready' && overflowingResult.route === 'snapshot',
      `Overflowing badge uses the expanded snapshot (${overflowingResult.status}/${overflowingResult.route})`
    )
    check(
      near(readPixel(overflowingSample.sample, 260, 28), [245, 158, 11]),
      `Overflowing badge center paints into the snapshot (${readPixel(overflowingSample.sample, 260, 28).join(',')})`
    )
    check(
      near(readPixel(overflowingSample.sample, 245, 12), [245, 158, 11]),
      'Badge paint above the container border box paints into the snapshot'
    )
    check(
      near(readPixel(overflowingSample.sample, 302, 52), [168, 85, 247]),
      `Badge shadow outside the badge paints into the snapshot (${readPixel(overflowingSample.sample, 302, 52).join(',')})`
    )
    overflowingCapture.dispose()
    clearBody()

    const huge = makeContainer({ children: false })
    huge.style.overflow = 'visible'
    const hugeBadge = document.createElement('div')
    hugeBadge.style.cssText =
      'position:absolute;left:2050px;top:20px;width:120px;height:40px;border-radius:8px;background:#f59e0b'
    huge.appendChild(hugeBadge)
    const hugeCapture = api.createContainerCapture(huge, () => {})
    const hugeSample = context()
    const hugeResult = hugeCapture.draw(hugeSample.ctx, region)
    check(
      hugeResult.status === 'ready' && hugeResult.route === 'css-background',
      `Expanded over-budget container falls back to the CSS background (${hugeResult.status}/${hugeResult.route})`
    )
    check(hugeSample.sample.getContext('2d').getImageData(100, 80, 1, 1).data[3] > 240, 'Over-budget fallback still paints the container background')
    check(readPixel(hugeSample.sample, 280, 90)[3] === 0, 'Over-budget badge leaves no partial snapshot pixels')
    hugeCapture.dispose()
    clearBody()

    const live = makeContainer({ children: false })
    const liveCanvas = document.createElement('canvas')
    liveCanvas.width = 80
    liveCanvas.height = 50
    liveCanvas.style.cssText = 'position:absolute;left:90px;top:60px;width:80px;height:50px'
    live.appendChild(liveCanvas)
    let paint = liveCanvas.getContext('2d')
    paint.fillStyle = '#f59e0b'
    paint.fillRect(0, 0, 80, 50)
    const liveCapture = api.createContainerCapture(live, () => {})
    const liveSample = context()
    const liveResult = liveCapture.draw(liveSample.ctx, region)
    check(liveResult.status === 'ready' && liveResult.route === 'snapshot', 'Container with live child canvas uses snapshot route')
    check(liveCapture.isLive() === true, 'Live child canvas reports live')
    check(near(readPixel(liveSample.sample, 150, 105), [245, 158, 11]), 'Live canvas pixels paint into the snapshot')
    paint.fillStyle = '#38bdf8'
    paint.fillRect(0, 0, 80, 50)
    liveCapture.draw(liveSample.ctx, region)
    check(near(readPixel(liveSample.sample, 150, 105), [56, 189, 248]), 'Live canvas refreshes without a DOM mutation')

    live.setAttribute('data-liquid-glass-static', '')
    await wait()
    liveCapture.draw(liveSample.ctx, region)
    check(liveCapture.isLive() === false, 'Static marker freezes live child sampling')
    paint.fillStyle = '#a855f7'
    paint.fillRect(0, 0, 80, 50)
    liveCapture.draw(liveSample.ctx, region)
    check(near(readPixel(liveSample.sample, 150, 105), [56, 189, 248]), 'Static container keeps the frozen sample')

    live.removeAttribute('data-liquid-glass-static')
    await wait()
    liveCapture.draw(liveSample.ctx, region)
    check(liveCapture.isLive() === true, 'Removing static marker resumes live sampling')
    check(near(readPixel(liveSample.sample, 150, 105), [168, 85, 247]), 'Resumed live container refreshes its sample')
    await nextFrame()
    liveCapture.dispose()
    clearBody()
    check(rafCalls === 0, 'Capture checks did not leave animation work behind')
    return { checks: checks.length, messages: checks }
  } catch (error) {
    return { checks: checks.length, error: error instanceof Error ? error.message : String(error), messages: checks }
  }
}

let opened = false
try {
  browser(['open', 'about:blank'])
  opened = true
  browser(['set', 'viewport', '1280', '900'])
  const result = browser(['eval', '--stdin'], `${bundle}\n(${verify.toString()})(ContainerCaptureFixture)`).result
  assert.equal(result.error, undefined, result.error)
  assert.ok(result.checks >= 25)
  console.log(`PASS container backdrop: ${JSON.stringify({ checks: result.checks })}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  if (opened) browser(['close'])
}
