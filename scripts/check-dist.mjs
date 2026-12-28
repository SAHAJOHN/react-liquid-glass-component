#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const files = ['dist/index.js', 'dist/index.cjs', 'dist/scroll-edge.js', 'dist/scroll-edge.cjs']
const requiredExports = [
  'LiquidGlass',
  'LiquidGlassScene',
  'ScrollEdge',
  'GLASS_STUDIO_DEFAULTS',
  'GLASS_STUDIO_RANGES',
  'SegmentedControl',
  'TabBar',
]
const scrollEdgeExports = ['ScrollEdge']

function listSourceFiles(dir) {
  const entries = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) entries.push(...listSourceFiles(path))
    else if (/[.](ts|tsx|css)$/.test(entry.name)) entries.push(path)
  }
  return entries
}

function directivePrologueHasUseClient(source) {
  let index = 0
  const directives = []
  while (index < source.length) {
    while (index < source.length && /\s/.test(source[index])) index += 1
    if (source.startsWith('//', index)) {
      const end = source.indexOf('\n', index)
      index = end === -1 ? source.length : end + 1
      continue
    }
    if (source.startsWith('/*', index)) {
      const end = source.indexOf('*/', index + 2)
      index = end === -1 ? source.length : end + 2
      continue
    }
    const match = /^(['"])([^'"]+)\1\s*;?/.exec(source.slice(index))
    if (!match) break
    directives.push(match[2])
    index += match[0].length
  }
  return directives.includes('use client')
}

let failed = false
function fail(message) {
  failed = true
  console.error(`FAIL ${message}`)
}

for (const file of files) {
  const path = join(root, file)
  if (!existsSync(path)) {
    fail(`${file} is missing`)
    continue
  }
  const source = readFileSync(path, 'utf8')
  if (!directivePrologueHasUseClient(source)) {
    fail(`${file} lacks the "use client" directive in its prologue`)
  }
}

try {
  const esm = await import(pathToFileURL(join(root, 'dist/index.js')).href)
  const require = createRequire(import.meta.url)
  const cjs = require(join(root, 'dist/index.cjs'))
  const scrollEsm = await import(pathToFileURL(join(root, 'dist/scroll-edge.js')).href)
  const scrollCjs = require(join(root, 'dist/scroll-edge.cjs'))
  for (const name of requiredExports) {
    if (!(name in esm)) fail(`dist/index.js lacks export ${name}`)
    if (!(name in cjs)) fail(`dist/index.cjs lacks export ${name}`)
  }
  for (const name of scrollEdgeExports) {
    if (!(name in scrollEsm)) fail(`dist/scroll-edge.js lacks export ${name}`)
    if (!(name in scrollCjs)) fail(`dist/scroll-edge.cjs lacks export ${name}`)
  }
} catch (error) {
  fail(`could not import built entries: ${error instanceof Error ? error.message : String(error)}`)
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
  fail(`package.json has runtime dependencies: ${Object.keys(pkg.dependencies).join(', ')}`)
}
for (const path of listSourceFiles(join(root, 'src'))) {
  if (path.includes(`${join('src', '__tests__')}`)) continue
  if (/html2canvas/i.test(readFileSync(path, 'utf8'))) fail(`${path} mentions html2canvas`)
}
for (const file of [...files, 'dist/styles.css']) {
  const path = join(root, file)
  if (existsSync(path) && /html2canvas/i.test(readFileSync(path, 'utf8'))) {
    fail(`${file} mentions html2canvas`)
  }
}

if (failed) process.exit(1)
console.log(`OK ${files.length} entries expose "use client" and expected exports`)
