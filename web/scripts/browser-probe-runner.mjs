import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const webDir = fileURLToPath(new URL('../', import.meta.url))
const scriptsDir = fileURLToPath(new URL('./', import.meta.url))
const requireFromRoot = createRequire(new URL('../../package.json', import.meta.url))
const { buildSync } = requireFromRoot('esbuild')

export const ENGINES = ['chromium', 'webkit', 'firefox']

export const PROBES = [
  {
    name: '3d-coverage',
    scriptFile: 'verify-3d-coverage.mjs',
    verifyName: 'verify',
    globalName: 'ThreeDCoverageFixture',
    exports:
      "export { createContainerCapture } from './src/container-capture'; export { createSceneCompiler } from './src/scene/dom-scene'; export { createSceneRenderer } from './src/scene/renderer'; export { scene3DRuntime } from './src/scene/scene-3d-runtime';",
    viewport: { width: 1280, height: 900 },
  },
  {
    name: 'css-coverage',
    scriptFile: 'verify-css-coverage.mjs',
    verifyName: 'verify',
    globalName: 'CssCoverageFixture',
    exports: "export { createContainerCapture } from './src/container-capture';",
    viewport: { width: 1280, height: 900 },
  },
  {
    name: 'container-backdrop',
    scriptFile: 'verify-container-backdrop.mjs',
    verifyName: 'verify',
    globalName: 'ContainerCaptureFixture',
    exports:
      "export { createContainerCapture } from './src/container-capture'; export { CONTAINER_SNAPSHOT_BUDGET } from './src/container-snapshot';",
    viewport: { width: 1280, height: 900 },
  },
  {
    name: 'managed-scene',
    scriptFile: 'verify-managed-scene.mjs',
    verifyName: 'verifyScene',
    globalName: 'ManagedScene',
    exports:
      "export { createSceneCompiler } from './src/scene/dom-scene'; export { createSceneRenderer } from './src/scene/renderer';",
    viewport: { width: 400, height: 400 },
  },
  {
    name: 'contained-scroll',
    scriptFile: 'verify-contained-scroll.mjs',
    verifyName: 'verify',
    globalName: 'ContainedScrollFixture',
    exports:
      "import { createElement, Fragment } from 'react'; import { createRoot } from 'react-dom/client'; export { createElement, Fragment, createRoot }; export { LiquidGlassScene } from './src/LiquidGlassScene';",
    viewport: { width: 1280, height: 900 },
  },
  {
    name: 'media-optics-sharing',
    scriptFile: 'verify-media-optics-sharing.mjs',
    verifyName: 'verify',
    globalName: 'MediaOpticsSharingFixture',
    exports:
      "import { createElement, Fragment } from 'react'; import { createRoot } from 'react-dom/client'; export { createElement, Fragment, createRoot }; export { LiquidGlass } from './src/LiquidGlass';",
    viewport: { width: 800, height: 640 },
  },
  {
    name: 'lazy-3d',
    scriptFile: 'verify-lazy-3d.mjs',
    script: true,
  },
]

export const PROBE_NAMES = PROBES.map((probe) => probe.name)

export function contextOptions(viewport) {
  return {
    viewport,
    deviceScaleFactor: 1,
    colorScheme: 'light',
    reducedMotion: 'no-preference',
  }
}

export async function launchBrowser(engine) {
  assert.ok(ENGINES.includes(engine), `unsupported engine ${engine}`)
  const playwright = requireFromRoot('playwright')
  const options = { headless: true }
  let firefoxHome
  if (engine === 'firefox' && process.platform === 'darwin') {
    firefoxHome = join(tmpdir(), `liquid-glass-firefox-home-${process.pid}-${Date.now()}`)
    mkdirSync(firefoxHome, { recursive: true })
    options.env = { ...process.env, CFFIXED_USER_HOME: firefoxHome }
  }
  let browser
  try {
    browser = await playwright[engine].launch(options)
  } catch (error) {
    if (firefoxHome) rmSync(firefoxHome, { recursive: true, force: true })
    throw error
  }
  if (firefoxHome) {
    browser.on('disconnected', () => {
      setTimeout(() => {
        try {
          rmSync(firefoxHome, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
        } catch {}
      }, 250).unref()
    })
  }
  return browser
}

function extractVerifySource(spec) {
  const source = readFileSync(join(scriptsDir, spec.scriptFile), 'utf8')
  const start = source.indexOf(`async function ${spec.verifyName}(api) {`)
  assert.ok(start >= 0, `verify function not found in ${spec.scriptFile}`)
  const end = source.indexOf('\nlet opened = false', start)
  assert.ok(end > start, `verify function end not found in ${spec.scriptFile}`)
  return source.slice(start, end)
}

function buildBundle(spec) {
  return buildSync({
    stdin: {
      contents: spec.exports,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: spec.globalName,
    target: 'es2020',
    loader: { '.css': 'text' },
  }).outputFiles[0].text
}

async function runInlineProbe(engine, spec, browser, bundle) {
  const started = Date.now()
  const context = await browser.newContext(contextOptions(spec.viewport))
  const page = await context.newPage()
  const errors = []
  const requests = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => {
    errors.push(error instanceof Error ? error.message : String(error))
  })
  page.on('request', (request) => {
    requests.push(request.url())
  })
  let result
  let failure
  try {
    await page.setContent('<!doctype html><html><body></body></html>')
    const verifySource = extractVerifySource(spec)
    try {
      result = await page.evaluate(
        `(() => { ${bundle}\n${verifySource}\nreturn ${spec.verifyName}(${spec.globalName}) })()`
      )
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error)
    }
  } finally {
    await context.close()
  }
  if (failure) errors.push(failure)
  if (result && result.error) errors.push(String(result.error))
  const checks = typeof result?.checks === 'number' ? result.checks : 0
  if (!failure && !result) errors.push('probe returned no result')
  if (!failure && checks <= 0) errors.push('probe reported no checks')
  return {
    engine,
    name: spec.name,
    checks,
    messages: Array.isArray(result?.messages) ? result.messages : undefined,
    errors,
    requests: [...new Set(requests.filter((url) => url !== 'about:blank'))],
    output: result,
    durationMs: Date.now() - started,
  }
}

function runScriptProbe(engine, spec) {
  const started = Date.now()
  const child = spawnSync(
    process.execPath,
    [join(scriptsDir, spec.scriptFile), '--engine', engine, '--json'],
    {
      cwd: webDir,
      encoding: 'utf8',
      timeout: 180_000,
      maxBuffer: 32 * 1024 * 1024,
    }
  )
  const errors = []
  let parsed
  if (child.error) errors.push(child.error.message)
  if (child.status !== 0) errors.push(child.stderr || child.stdout || `exit ${child.status}`)
  const stdout = (child.stdout ?? '').trim()
  if (stdout) {
    try {
      parsed = JSON.parse(stdout)
    } catch {
      errors.push(`invalid ${spec.name} JSON output`)
    }
  }
  if (parsed && Array.isArray(parsed.errors)) errors.push(...parsed.errors.map(String))
  const checks = typeof parsed?.checks === 'number' ? parsed.checks : 0
  if (parsed && checks <= 0 && child.status === 0) errors.push('probe reported no checks')
  const requests = parsed?.requests ?? []
  return {
    engine,
    name: spec.name,
    checks,
    messages: Array.isArray(parsed?.messages) ? parsed.messages : undefined,
    errors,
    requests,
    output: parsed,
    durationMs: Date.now() - started,
  }
}

export async function runProbeMatrix({ engine, only } = {}) {
  assert.ok(ENGINES.includes(engine), `unsupported engine ${engine}`)
  const selected = only ? new Set(only) : null
  const probes = PROBES.filter((probe) => !selected || selected.has(probe.name))
  assert.ok(probes.length > 0, 'no probes selected')
  const results = []
  const inline = probes.filter((probe) => !probe.script)
  const scripts = probes.filter((probe) => probe.script)
  if (inline.length > 0) {
    const browser = await launchBrowser(engine)
    try {
      for (const spec of inline) {
        const bundle = buildBundle(spec)
        results.push(await runInlineProbe(engine, spec, browser, bundle))
      }
    } finally {
      await browser.close()
    }
  }
  for (const spec of scripts) results.push(runScriptProbe(engine, spec))
  const totalChecks = results.reduce((sum, result) => sum + result.checks, 0)
  return {
    generatedAt: new Date().toISOString(),
    engine,
    results,
    totalChecks,
  }
}

export function matrixHasFailures(matrix) {
  return matrix.results.some((result) => result.errors.length > 0 || result.checks <= 0)
}
