#!/usr/bin/env node
// Parity measurement lever. See docs/plans/01-parity-push/phase-0-baseline.md.
// Data shapes:
//   ParitySample { generatedAt, commit, viewport, package, idle, interaction }
//   viewport     { label, width, height, dpr }
//   package      { jsGzipBytes, cssGzipBytes, tarballBytes, fileCount, runtimeDependencies }
//   idle         { rafCount, mutations, heapMB }
//   interaction  { bottomTab: InteractionSample, segmented: InteractionSample }
//   InteractionSample { mutations, longTasks, slowFrames }

import { execSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const viewports = [
  { label: 'mobile', width: 390, height: 844, dpr: 3 },
  { label: 'desktop', width: 1920, height: 1200, dpr: 1 },
]

function parseArgs(argv) {
  const args = { _: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token.startsWith('--')) {
      const eq = token.indexOf('=')
      if (eq > 2) {
        args[token.slice(2, eq)] = token.slice(eq + 1)
        continue
      }
      const key = token.slice(2)
      const next = argv[i + 1]
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next
        i += 1
      } else args[key] = true
    } else args._.push(token)
  }
  return args
}

function gzipSize(path) {
  return gzipSync(readFileSync(path), { level: 9 }).length
}

function packageMetrics() {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const distDir = join(root, 'dist')
  if (!existsSync(join(distDir, 'index.js'))) {
    throw new Error('dist/index.js missing. Run npm run build first.')
  }
  let jsGzipBytes = 0
  for (const name of readdirSync(distDir).filter((entry) => entry.endsWith('.js'))) {
    jsGzipBytes += gzipSize(join(distDir, name))
  }
  const cssPath = join(distDir, 'styles.css')
  const cssGzipBytes = existsSync(cssPath) ? gzipSize(cssPath) : 0
  let tarballBytes = 0
  let fileCount = 0
  try {
    const output = execSync('npm pack --dry-run --json --silent', {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    const parsed = JSON.parse(output.slice(output.search(/[[{]/)))
    const entry = Array.isArray(parsed)
      ? parsed[0]
      : (parsed?.[pkg.name] ?? Object.values(parsed ?? {})[0] ?? parsed)
    tarballBytes = entry?.size ?? 0
    fileCount = Array.isArray(entry?.files) ? entry.files.length : 0
  } catch {
    tarballBytes = 0
    fileCount = 0
  }
  return {
    jsGzipBytes,
    cssGzipBytes,
    tarballBytes,
    fileCount,
    runtimeDependencies: Object.keys(pkg.dependencies ?? {}),
  }
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function agentBrowser(session, args) {
  const result = spawnSync('agent-browser', ['--session', session, ...args], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  if (result.error) throw new Error(`agent-browser failed to start: ${result.error.message}`)
  return result
}

function evalJs(session, js) {
  const result = agentBrowser(session, ['eval', js])
  const lines = (result.stdout || '').trim().split('\n').filter(Boolean)
  const last = lines[lines.length - 1] || ''
  try {
    const first = JSON.parse(last)
    if (typeof first === 'string') {
      try {
        return JSON.parse(first)
      } catch {
        return first
      }
    }
    return first
  } catch {
    return last
  }
}

async function pollResult(session, ms = 30000) {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    await sleepMs(400)
    const value = evalJs(session, "window.__parityDone ? JSON.stringify(window.__parityResult) : 'pending'")
    if (value && typeof value === 'object') return value
  }
  throw new Error('Timed out waiting for browser measurement')
}

const IDLE_JS = `
(() => {
  window.__parityDone = false;
  window.__parityResult = null;
  (async () => {
    const scene = document.querySelector('[data-liquid-glass-scene]') || document.body;
    let mutations = 0;
    const observer = new MutationObserver((records) => { mutations += records.length; });
    observer.observe(scene, { subtree: true, childList: true, characterData: true, attributes: true });
    const originalRaf = window.requestAnimationFrame.bind(window);
    let rafCount = 0;
    let counting = true;
    window.requestAnimationFrame = (callback) => originalRaf((time) => {
      if (counting) rafCount += 1;
      callback(time);
    });
    await new Promise((resolve) => setTimeout(resolve, 5000));
    counting = false;
    window.requestAnimationFrame = originalRaf;
    observer.disconnect();
    const heapMB = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0;
    window.__parityResult = { rafCount, mutations, heapMB };
    window.__parityDone = true;
  })();
  return 'started';
})()
`

const dragJs = (selector, fallbackSelector) => `
(() => {
  window.__parityDone = false;
  window.__parityResult = null;
  (async () => {
    const element =
      document.querySelector(${JSON.stringify(selector)}) ||
      (${JSON.stringify(fallbackSelector ?? '')} ? document.querySelector(${JSON.stringify(fallbackSelector ?? '')}) : null);
    if (!element) {
      window.__parityResult = { mutations: 0, longTasks: 0, slowFrames: 0 };
      window.__parityDone = true;
      return;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      window.__parityResult = { mutations: 0, longTasks: 0, slowFrames: 0 };
      window.__parityDone = true;
      return;
    }
    const scene = document.querySelector('[data-liquid-glass-scene]') || document.body;
    let mutations = 0;
    const observer = new MutationObserver((records) => { mutations += records.length; });
    observer.observe(scene, { subtree: true, childList: true, characterData: true, attributes: true });
    let longTasks = 0;
    try {
      const taskObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) longTasks += 1;
      });
      taskObserver.observe({ entryTypes: ['longtask'] });
      window.__parityTaskObserver = taskObserver;
    } catch {}
    const frames = [];
    let running = true;
    let last = performance.now();
    const loop = (time) => {
      if (!running) return;
      frames.push(time - last);
      last = time;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    const y = rect.top + rect.height / 2;
    const startX = rect.left + rect.width * 0.15;
    const endX = rect.left + rect.width * 0.85;
    const dispatch = (type, x) => {
      element.dispatchEvent(new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        isPrimary: true,
      }));
    };
    dispatch('pointerdown', startX);
    for (let step = 1; step <= 10; step += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      dispatch('pointermove', startX + ((endX - startX) * step) / 10);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    dispatch('pointerup', endX);
    await new Promise((resolve) => setTimeout(resolve, 700));
    running = false;
    observer.disconnect();
    window.__parityTaskObserver?.disconnect();
    window.__parityResult = {
      mutations,
      longTasks,
      slowFrames: frames.filter((delta) => delta > 32).length,
    };
    window.__parityDone = true;
  })();
  return 'started';
})()
`

async function browserSample(url) {
  const session = `measure-parity-${Date.now()}`.replace(/[^a-z0-9-]/gi, '-')
  const samples = []
  try {
    for (const viewport of viewports) {
      agentBrowser(session, ['set', 'viewport', String(viewport.width), String(viewport.height), String(viewport.dpr)])
      agentBrowser(session, ['open', url])
      await sleepMs(8000)
      const startedIdle = evalJs(session, IDLE_JS)
      if (startedIdle !== 'started') throw new Error(`Idle workload did not start: ${JSON.stringify(startedIdle)}`)
      const idle = await pollResult(session, 20000)
      const interactions = {}
      for (const [name, selector, fallbackSelector] of [
        ['bottomTab', '.bottom-tab__bar .liquid-glass-tab-bar__row', '.bottom-tab__bar .bottom-tab__row'],
        [
          'segmented',
          '.canvas-showcase__segmented .liquid-glass-segmented__options',
          '.canvas-showcase__segmented',
        ],
      ]) {
        agentBrowser(session, ['open', url])
        await sleepMs(3500)
        const started = evalJs(session, dragJs(selector, fallbackSelector))
        if (started !== 'started') throw new Error(`Drag workload ${name} did not start: ${JSON.stringify(started)}`)
        interactions[name] = await pollResult(session, 15000)
      }
      samples.push({
        generatedAt: new Date().toISOString(),
        commit: commitId(),
        viewport,
        package: packageMetrics(),
        idle: {
          rafCount: Number(idle.rafCount) || 0,
          mutations: Number(idle.mutations) || 0,
          heapMB: Number(Number(idle.heapMB).toFixed(3)) || 0,
        },
        interaction: {
          bottomTab: interactions.bottomTab,
          segmented: interactions.segmented,
        },
      })
    }
  } finally {
    agentBrowser(session, ['close'])
  }
  return samples
}

function commitId() {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: root, encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
}

function flatten(sample) {
  return {
    'package.jsGzipBytes': sample.package.jsGzipBytes,
    'package.cssGzipBytes': sample.package.cssGzipBytes,
    'package.tarballBytes': sample.package.tarballBytes,
    'package.fileCount': sample.package.fileCount,
    'idle.rafCount': sample.idle.rafCount,
    'idle.mutations': sample.idle.mutations,
    'idle.heapMB': sample.idle.heapMB,
    'interaction.bottomTab.mutations': sample.interaction.bottomTab.mutations,
    'interaction.bottomTab.longTasks': sample.interaction.bottomTab.longTasks,
    'interaction.bottomTab.slowFrames': sample.interaction.bottomTab.slowFrames,
    'interaction.segmented.mutations': sample.interaction.segmented.mutations,
    'interaction.segmented.longTasks': sample.interaction.segmented.longTasks,
    'interaction.segmented.slowFrames': sample.interaction.segmented.slowFrames,
  }
}

function compareCommand(args) {
  if (!args.baseline || !args.current) {
    console.error('compare needs --baseline <sample.json> --current <sample.json>')
    process.exit(2)
  }
  const baseline = JSON.parse(readFileSync(args.baseline, 'utf8'))
  const current = JSON.parse(readFileSync(args.current, 'utf8'))
  const baseSamples = baseline.samples ?? []
  const currentSamples = current.samples ?? []
  for (const viewport of viewports) {
    const base = baseSamples.find((sample) => sample.viewport?.label === viewport.label)
    const next = currentSamples.find((sample) => sample.viewport?.label === viewport.label)
    if (!base || !next) continue
    console.log(`\n[${viewport.label}] ${viewport.width}x${viewport.height} dpr ${viewport.dpr}`)
    const baseFlat = flatten(base)
    const nextFlat = flatten(next)
    for (const key of Object.keys(nextFlat)) {
      const a = baseFlat[key]
      const b = nextFlat[key]
      if (typeof a !== 'number' || typeof b !== 'number') continue
      const delta = b - a
      const pct = a === 0 ? 'n/a' : `${delta >= 0 ? '+' : ''}${((delta / a) * 100).toFixed(2)}%`
      console.log(`  ${key}: ${a} -> ${b} (${delta >= 0 ? '+' : ''}${delta.toFixed(3)}, ${pct})`)
    }
  }
}

const args = parseArgs(process.argv.slice(2))
if (args._[0] === 'compare') {
  compareCommand(args)
} else {
  const url = typeof args.url === 'string' ? args.url : 'http://127.0.0.1:3100/'
  const samples = await browserSample(url)
  const output = { generatedAt: new Date().toISOString(), commit: commitId(), url, samples }
  if (args.out) {
    writeFileSync(args.out, `${JSON.stringify(output, null, 2)}\n`)
    console.log(`wrote ${args.out}`)
  } else {
    console.log(JSON.stringify(output, null, 2))
  }
}
