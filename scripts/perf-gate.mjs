#!/usr/bin/env node
// Performance gate for react-liquid-glass-component. See docs/knowledge/performance.md.
// Data shapes:
//   RunStats     { rafCount, rafP50, rafP95, frameWorkP50, frameWorkP95, frameIntervalP95,
//                  scrollToSubmitP95, longtaskMs, longtasks, heapUsedMB, heapDeltaMB,
//                  heapStartMB, heapSamplesMB, heapSpreadMB, reports, frames, fallbackFrames }
//   LabelResult  { label, buildId, url, viewport, generatedAt, runs: RunStats[], median: RunStats }
//   BundleResult { baselineVersion, generatedAt, current: { totalGzip, files }, baseline: { totalGzip, files },
//                  deltaPct, consumer: { exports, baselineGzip, currentGzip, deltaPct } }
//   GateResult   printed table plus PASS/FAIL exit code, rules in GATE_RULES.

import { spawnSync, execSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const GATE_RULES = {
  primaryField: 'frameWorkP95',
  primaryImprovementPct: 5,
  guards: [
    { field: 'rafP95', maxRegressionPct: 5 },
    { field: 'heapUsedMB', maxRegressionPct: 10 },
  ],
  // Gated on a tree-shaken consumer import of the pre-existing core exports.
  // Raw dist totals stay reported for transparency but do not fail the gate.
  consumerExports: ['LiquidGlass', 'LiquidGlassScene', 'ScrollEdge'],
  bundleMaxGrowthPct: 2,
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const viewport = { width: 1920, height: 1200 }

function parseArgs(argv) {
  const args = { _: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token.startsWith('--')) {
      const eqIndex = token.indexOf('=')
      if (eqIndex > 2) {
        args[token.slice(2, eqIndex)] = token.slice(eqIndex + 1)
        continue
      }
      const key = token.slice(2)
      const next = argv[i + 1]
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next
        i += 1
      } else {
        args[key] = true
      }
    } else {
      args._.push(token)
    }
  }
  return args
}

function writeOut(args, data) {
  if (args.out) {
    writeFileSync(args.out, `${JSON.stringify(data, null, 2)}\n`)
    console.log(`wrote ${args.out}`)
  }
}

function median(values) {
  const cleaned = values.filter((value) => typeof value === 'number' && Number.isFinite(value))
  if (!cleaned.length) return null
  const sorted = [...cleaned].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function gzipSize(filePath) {
  return gzipSync(readFileSync(filePath), { level: 9 }).length
}

function distJsSizes(distDir) {
  const files = {}
  let totalRaw = 0
  let totalGzip = 0
  for (const name of readdirSync(distDir).filter((entry) => entry.endsWith('.js')).sort()) {
    const filePath = join(distDir, name)
    const raw = statSync(filePath).size
    const gzip = gzipSize(filePath)
    files[name] = { raw, gzip }
    totalRaw += raw
    totalGzip += gzip
  }
  return { totalRaw, totalGzip, files }
}

async function consumerBundleGzip(esbuild, indexPath, exports) {
  const result = await esbuild.build({
    stdin: {
      contents: `import { ${exports.join(', ')} } from ${JSON.stringify(indexPath)}; console.log(${exports.join(', ')});`,
      resolveDir: root,
      loader: 'js',
    },
    bundle: true,
    write: false,
    format: 'esm',
    minify: true,
    target: 'es2020',
    external: ['react', 'react-dom', 'html2canvas'],
    legalComments: 'none',
    treeShaking: true,
  })
  return gzipSync(Buffer.from(result.outputFiles[0].contents), { level: 9 }).length
}

async function bundleCommand(args) {
  const baselineVersion = args.baseline || '0.4.25'
  const currentDist = join(root, 'dist')
  if (!existsSync(join(currentDist, 'index.js'))) {
    console.error('dist/index.js missing. Run npm run build first.')
    process.exit(2)
  }
  const tempDir = mkdtempSync(join(tmpdir(), 'perf-gate-'))
  execSync(`npm pack react-liquid-glass-component@${baselineVersion}`, {
    cwd: tempDir,
    stdio: 'pipe',
  })
  const tarball = readdirSync(tempDir).find((entry) => entry.endsWith('.tgz'))
  if (!tarball) {
    console.error('npm pack produced no tarball.')
    process.exit(2)
  }
  execSync(`tar -xzf ${tarball}`, { cwd: tempDir, stdio: 'pipe' })
  const current = distJsSizes(currentDist)
  const baselineDir = join(tempDir, 'package', 'dist')
  const baseline = distJsSizes(baselineDir)
  const deltaPct = ((current.totalGzip - baseline.totalGzip) / baseline.totalGzip) * 100
  const esbuild = await import('esbuild')
  const consumerBaselineGzip = await consumerBundleGzip(
    esbuild,
    join(baselineDir, 'index.js'),
    GATE_RULES.consumerExports
  )
  const consumerCurrentGzip = await consumerBundleGzip(
    esbuild,
    join(currentDist, 'index.js'),
    GATE_RULES.consumerExports
  )
  const consumerDeltaPct =
    ((consumerCurrentGzip - consumerBaselineGzip) / consumerBaselineGzip) * 100
  const result = {
    baselineVersion,
    generatedAt: new Date().toISOString(),
    current,
    baseline,
    deltaPct: Math.round(deltaPct * 100) / 100,
    consumer: {
      exports: GATE_RULES.consumerExports,
      baselineGzip: consumerBaselineGzip,
      currentGzip: consumerCurrentGzip,
      deltaPct: Math.round(consumerDeltaPct * 100) / 100,
    },
  }
  console.log(`baseline ${baselineVersion} ESM gzip total ${baseline.totalGzip}`)
  console.log(`current          ESM gzip total ${current.totalGzip}`)
  console.log(`dist delta ${result.deltaPct}% (reported, not gated)`)
  console.log(
    `consumer ${GATE_RULES.consumerExports.join('+')} gzip baseline=${consumerBaselineGzip} current=${consumerCurrentGzip} delta=${result.consumer.deltaPct}% (guard: no more than +${GATE_RULES.bundleMaxGrowthPct}%)`
  )
  writeOut(args, result)
  return result
}

const WORKLOAD_JS = `
(() => {
  window.__perfDone = false
  window.__perfResult = null
  window.__perfReports = []
  window.addEventListener('liquid-glass:performance', (event) => {
    window.__perfReports.push(event.detail)
  })
  const spacer = document.createElement('div')
  spacer.style.height = '4000px'
  document.body.appendChild(spacer)
  const rafDeltas = []
  let lastT = performance.now()
  let rafOn = true
  const loop = (t) => {
    if (!rafOn) return
    rafDeltas.push(t - lastT)
    lastT = t
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  let longtaskMs = 0
  let longtasks = 0
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        longtaskMs += entry.duration
        longtasks += 1
      }
    }).observe({ entryTypes: ['longtask'] })
  } catch (error) {}
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const heapNowMB = () =>
    performance.memory && typeof performance.memory.usedJSHeapSize === 'number'
      ? performance.memory.usedJSHeapSize / 1048576
      : null
  const median = (values) => {
    const cleaned = values.filter((value) => typeof value === 'number' && Number.isFinite(value))
    if (!cleaned.length) return null
    const sorted = [...cleaned].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  }
  const round3 = (value) => (value == null ? null : Math.round(value * 1000) / 1000)
  const sampleHeap = async (count, gap) => {
    const values = []
    for (let index = 0; index < count; index += 1) {
      const value = heapNowMB()
      if (value != null) values.push(value)
      if (index < count - 1) await sleep(gap)
    }
    return values
  }
  const pct = (sorted, p) =>
    sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null
  const agg = (key, field) => {
    const vals = window.__perfReports
      .map((report) => (report[key] ? report[key][field] : null))
      .filter((value) => value != null)
    return vals.length ? Math.max(...vals) : null
  }
  ;(async () => {
    await sleep(1500)
    const heapStartSamples = await sampleHeap(3, 120)
    for (let i = 0; i <= 40; i++) {
      window.dispatchEvent(
        new PointerEvent('pointermove', {
          clientX: 200 + i * 35,
          clientY: 300 + Math.sin(i / 5) * 150,
          bubbles: true,
        })
      )
      await sleep(50)
    }
    for (let i = 1; i <= 20; i++) {
      window.scrollTo({ top: i * 150, left: 0, behavior: 'instant' })
      await sleep(70)
    }
    await sleep(1200)
    for (let i = 19; i >= 0; i--) {
      window.scrollTo({ top: i * 150, left: 0, behavior: 'instant' })
      await sleep(70)
    }
    await sleep(1600)
    const heapEndSamples = await sampleHeap(5, 150)
    rafOn = false
    const sorted = rafDeltas.slice().sort((a, b) => a - b)
    const sumField = (field) =>
      window.__perfReports.reduce((acc, report) => acc + (report[field] || 0), 0)
    const heapStart = median(heapStartSamples)
    const heapEnd = median(heapEndSamples)
    window.__perfResult = {
      rafCount: rafDeltas.length,
      rafP50: pct(sorted, 0.5),
      rafP95: pct(sorted, 0.95),
      frameWorkP50: agg('frameWorkMs', 'p50'),
      frameWorkP95: agg('frameWorkMs', 'p95'),
      compileP95: agg('compileMs', 'p95'),
      viewportCompileP95: agg('viewportCompileMs', 'p95'),
      animationCheckP95: agg('animationCheckMs', 'p95'),
      styleEpochP50: agg('styleEpochMs', 'p50'),
      styleEpochP95: agg('styleEpochMs', 'p95'),
      setSceneP50: agg('setSceneMs', 'p50'),
      setSceneP95: agg('setSceneMs', 'p95'),
      renderSubmitP50: agg('renderSubmitMs', 'p50'),
      renderSubmitP95: agg('renderSubmitMs', 'p95'),
      frameIntervalP95: agg('frameIntervalMs', 'p95'),
      scrollToSubmitP95: agg('matchedScrollToSubmitMs', 'p95'),
      longtaskMs,
      longtasks,
      heapUsedMB: round3(heapEnd),
      heapDeltaMB: round3(
        heapStart != null && heapEnd != null ? heapEnd - heapStart : null
      ),
      heapStartMB: round3(heapStart),
      heapSamplesMB: heapEndSamples.map(round3),
      heapSpreadMB: round3(
        heapEndSamples.length ? Math.max(...heapEndSamples) - Math.min(...heapEndSamples) : null
      ),
      reports: window.__perfReports.length,
      frames: sumField('frames'),
      fallbackFrames: sumField('fallbackFrames'),
    }
    window.__perfDone = true
  })()
  return 'started'
})()
`

const POLL_JS = `window.__perfDone ? JSON.stringify(window.__perfResult) : 'pending'`

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function agentBrowser(session, args) {
  const result = spawnSync('agent-browser', ['--session', session, ...args], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  if (result.error) {
    console.error(`agent-browser failed to start. ${result.error.message}`)
    process.exit(2)
  }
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

async function browserCommand(args) {
  const label = args.label || 'current'
  const url = args.url || 'http://127.0.0.1:3000/?glassPerf=1'
  const runsWanted = Number.parseInt(args.runs || '3', 10)
  const session = `perf-gate-${label}`.replace(/[^a-z0-9-]/gi, '-')
  const runs = []
  try {
    agentBrowser(session, ['set', 'viewport', String(viewport.width), String(viewport.height)])
    for (let runIndex = 0; runIndex < runsWanted; runIndex += 1) {
      agentBrowser(session, ['open', url])
      await sleepMs(4000)
      const started = evalJs(session, WORKLOAD_JS)
      if (started !== 'started') {
        console.error(`run ${runIndex + 1} did not start. Got ${JSON.stringify(started)}`)
        process.exit(2)
      }
      let stats = null
      const deadline = Date.now() + 120000
      while (Date.now() < deadline) {
        await sleepMs(2000)
        const polled = evalJs(session, POLL_JS)
        if (polled && typeof polled === 'object' && typeof polled.rafCount === 'number') {
          stats = polled
          break
        }
      }
      if (!stats) {
        console.error(`run ${runIndex + 1} timed out waiting for the workload.`)
        process.exit(2)
      }
      runs.push(stats)
      console.log(
        `run ${runIndex + 1}/${runsWanted} rafP95=${stats.rafP95} frameWorkP95=${stats.frameWorkP95} reports=${stats.reports} frames=${stats.frames} fallback=${stats.fallbackFrames}`
      )
    }
  } finally {
    agentBrowser(session, ['close'])
  }
  const fields = Object.keys(runs[0] || {})
  const medianResult = {}
  for (const field of fields) {
    medianResult[field] = median(runs.map((run) => run[field]))
  }
  const result = {
    label,
    buildId: args['build-id'] || null,
    url,
    viewport,
    generatedAt: new Date().toISOString(),
    runs,
    median: medianResult,
  }
  writeOut(args, result)
  return result
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

function deltaPct(current, baseline) {
  if (typeof current !== 'number' || typeof baseline !== 'number' || baseline === 0) return null
  return ((current - baseline) / baseline) * 100
}

function formatDelta(value) {
  return value === null ? 'n/a' : `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`
}

function compareCommand(args) {
  if (!args.baseline || !args.current) {
    console.error('compare needs --baseline <browser.json> --current <browser.json>. --bundle is optional.')
    process.exit(2)
  }
  const baseline = readJson(args.baseline)
  const current = readJson(args.current)
  const bundle = args.bundle ? readJson(args.bundle) : null
  const lines = []
  let pass = true

  const primaryDelta = deltaPct(
    current.median?.[GATE_RULES.primaryField],
    baseline.median?.[GATE_RULES.primaryField]
  )
  const primaryPass =
    primaryDelta !== null && primaryDelta <= -GATE_RULES.primaryImprovementPct
  pass = pass && primaryPass
  lines.push(
    `PRIMARY ${GATE_RULES.primaryField} baseline=${baseline.median?.[GATE_RULES.primaryField]} current=${current.median?.[GATE_RULES.primaryField]} delta=${formatDelta(primaryDelta)} need at most ${-GATE_RULES.primaryImprovementPct}% -> ${primaryPass ? 'PASS' : 'FAIL'}`
  )

  for (const guard of GATE_RULES.guards) {
    const delta = deltaPct(current.median?.[guard.field], baseline.median?.[guard.field])
    const guardPass = delta !== null && delta <= guard.maxRegressionPct
    pass = pass && guardPass
    lines.push(
      `GUARD ${guard.field} baseline=${baseline.median?.[guard.field]} current=${current.median?.[guard.field]} delta=${formatDelta(delta)} need at most +${guard.maxRegressionPct}% -> ${guardPass ? 'PASS' : 'FAIL'}`
    )
  }

  const fallbackPass =
    typeof current.median?.fallbackFrames === 'number' &&
    typeof baseline.median?.fallbackFrames === 'number' &&
    current.median.fallbackFrames <= baseline.median.fallbackFrames
  pass = pass && fallbackPass
  lines.push(
    `GUARD fallbackFrames baseline=${baseline.median?.fallbackFrames} current=${current.median?.fallbackFrames} need not higher -> ${fallbackPass ? 'PASS' : 'FAIL'}`
  )

  if (bundle) {
    const consumer = bundle.consumer
    if (consumer && typeof consumer.deltaPct === 'number') {
      const bundlePass = consumer.deltaPct <= GATE_RULES.bundleMaxGrowthPct
      pass = pass && bundlePass
      lines.push(
        `GUARD consumerCoreGzip baseline=${consumer.baselineGzip} current=${consumer.currentGzip} delta=${formatDelta(consumer.deltaPct)} need at most +${GATE_RULES.bundleMaxGrowthPct}% -> ${bundlePass ? 'PASS' : 'FAIL'}`
      )
      lines.push(
        `INFO distGzip baseline=${bundle.baseline?.totalGzip} current=${bundle.current?.totalGzip} delta=${formatDelta(bundle.deltaPct)} (reported, not gated)`
      )
    } else {
      const bundlePass = bundle.deltaPct <= GATE_RULES.bundleMaxGrowthPct
      pass = pass && bundlePass
      lines.push(
        `GUARD bundleGzip baseline=${bundle.baseline.totalGzip} current=${bundle.current.totalGzip} delta=${formatDelta(bundle.deltaPct)} need at most +${GATE_RULES.bundleMaxGrowthPct}% -> ${bundlePass ? 'PASS' : 'FAIL'}`
      )
    }
  } else {
    lines.push('GUARD bundleGzip skipped. Pass --bundle to enforce it.')
  }

  console.log(lines.join('\n'))
  console.log(`VERDICT ${pass ? 'PASS' : 'FAIL'}`)
  process.exit(pass ? 0 : 1)
}

const args = parseArgs(process.argv.slice(2))
const command = args._[0]
if (command === 'bundle') {
  bundleCommand(args).catch((error) => {
    console.error(error)
    process.exit(2)
  })
} else if (command === 'browser') {
  browserCommand(args).catch((error) => {
    console.error(error)
    process.exit(2)
  })
} else if (command === 'compare') {
  compareCommand(args)
} else {
  console.error('Usage: perf-gate.mjs <bundle|browser|compare> [options]')
  console.error('  bundle   --baseline 0.4.25 --out perf-bundle.json')
  console.error('  browser  --label current --build-id <id> --runs 3 --out perf-current.json')
  console.error('  compare  --bundle perf-bundle.json --baseline perf-baseline.json --current perf-current.json')
  process.exit(2)
}
