#!/usr/bin/env node
// Splitting-aware bundle measurement for Plan 09. Report-only. No thresholds or gates.
// Data shapes:
//   MeasureResult { generatedAt, reportOnly, esbuildVersion, options, measurements }
//   Measurement   { entryDescription, entryChunks, reachableChunks, reachableGzip,
//                   reachableRaw, dynamicChunks, dynamicGzip, threeDModulesInReachable,
//                   threeDChunksInReachable, allChunks, totalGzip }
// Static reachability walks metafile imports with kind import-statement only.
// Dynamic chunks are every output outside the static reachable set. That set holds
// dynamic-import targets plus their entry wrappers, so reachable plus dynamic equals total.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const THREE_D_BASENAMES = new Set([
  'matrix4.ts',
  'transform3d.ts',
  'projected-plane-plan.ts',
  'projected-plane-cache.ts',
  'projected-plane-pass.ts',
  'plane-intersection.ts',
  'plane-slicing.ts',
  'containing-block-3d.ts',
])

function isThreeDModule(inputPath) {
  const base = inputPath.split('/').pop()
  return THREE_D_BASENAMES.has(base) || /^projected-plane-.*\.ts$/.test(base)
}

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

const inlineCssPlugin = {
  name: 'inline-css',
  setup(build) {
    build.onResolve({ filter: /\.css\?inline$/ }, (args) => {
      const clean = args.path.replace(/\?inline$/, '')
      return {
        path: isAbsolute(clean) ? clean : join(args.resolveDir, clean),
        namespace: 'inline-css',
      }
    })
    build.onLoad({ filter: /.*/, namespace: 'inline-css' }, (args) => ({
      contents: `export default ${JSON.stringify(readFileSync(args.path, 'utf8'))}`,
      loader: 'js',
    }))
  },
}

function srcImport(relPath) {
  return JSON.stringify(join(root, relPath))
}

const MEASUREMENTS = [
  {
    name: 'liquid-glass-eager',
    sourcefile: 'liquid-glass-eager.js',
    description:
      'Entry imports LiquidGlass from src/index.ts and re-exports it. Only statically reachable chunks count as eager.',
    contents: `import { LiquidGlass } from ${srcImport('src/index.ts')}\nexport { LiquidGlass }\n`,
  },
  {
    name: 'scene-2d-eager',
    sourcefile: 'scene-2d-eager.js',
    description:
      'Entry statically imports createSceneRuntimeLoader from src/scene/scene-runtime-loader.ts plus createSceneCompiler from src/scene/dom-scene.ts and createSceneRenderer from src/scene/renderer.ts. The static set represents loader plus runtime chunks a managed scene holds once its lazy scene runtime has loaded. The 3D-only modules are reported separately when they land in that set.',
    contents:
      `import { createSceneRuntimeLoader } from ${srcImport('src/scene/scene-runtime-loader.ts')}\n` +
      `import { createSceneCompiler } from ${srcImport('src/scene/dom-scene.ts')}\n` +
      `import { createSceneRenderer } from ${srcImport('src/scene/renderer.ts')}\n` +
      'export { createSceneRuntimeLoader, createSceneCompiler, createSceneRenderer }\n',
  },
  {
    name: 'container-2d-eager',
    sourcefile: 'container-2d-eager.js',
    description:
      'Entry statically imports createSceneCompiler from src/scene/dom-scene.ts, createSceneRenderer from src/scene/renderer.ts and createContainerCapture from src/container-capture.ts. The static set represents the dynamic container chunk group a container snapshot needs.',
    contents:
      `import { createSceneCompiler } from ${srcImport('src/scene/dom-scene.ts')}\n` +
      `import { createSceneRenderer } from ${srcImport('src/scene/renderer.ts')}\n` +
      `import { createContainerCapture } from ${srcImport('src/container-capture.ts')}\n` +
      'export { createSceneCompiler, createSceneRenderer, createContainerCapture }\n',
  },
  {
    name: 'standalone-optics-runtime',
    sourcefile: 'standalone-optics-runtime.js',
    description:
      'Entry statically imports the standalone media optics runtime namespace. It reports the lazy runtime chunk gzip that is no longer reachable from the LiquidGlass eager entry.',
    contents:
      `import * as runtime from ${srcImport('src/standalone-optics-runtime.ts')}\nexport { runtime }\n`,
  },
  {
    name: 'scene-3d-module',
    sourcefile: 'scene-3d-module.js',
    description:
      'Entry imports the namespace of each 3D-only module and re-exports those namespaces. It reports which output chunks the 3D modules land in and the gzip bytes of the statically reachable set.',
    contents:
      `import * as matrix4 from ${srcImport('src/scene/matrix4.ts')}\n` +
      `import * as transform3d from ${srcImport('src/scene/transform3d.ts')}\n` +
      `import * as projectedPlanePlan from ${srcImport('src/scene/projected-plane-plan.ts')}\n` +
      `import * as projectedPlaneCache from ${srcImport('src/scene/projected-plane-cache.ts')}\n` +
      `import * as projectedPlanePass from ${srcImport('src/scene/projected-plane-pass.ts')}\n` +
      `import * as planeIntersection from ${srcImport('src/scene/plane-intersection.ts')}\n` +
      `import * as containingBlock3d from ${srcImport('src/scene/containing-block-3d.ts')}\n` +
      'export { matrix4, transform3d, projectedPlanePlan, projectedPlaneCache, projectedPlanePass, planeIntersection, containingBlock3d }\n',
  },
]

async function measure(esbuild, definition) {
  const result = await esbuild.build({
    stdin: {
      contents: definition.contents,
      resolveDir: root,
      loader: 'js',
      sourcefile: definition.sourcefile,
    },
    bundle: true,
    splitting: true,
    format: 'esm',
    write: false,
    metafile: true,
    minify: true,
    target: 'es2020',
    outdir: 'out',
    absWorkingDir: root,
    external: ['react', 'react-dom'],
    plugins: [inlineCssPlugin],
    logLevel: 'error',
  })

  const outputs = result.metafile.outputs
  const allChunks = Object.keys(outputs).sort()
  const entryChunk = allChunks.find((chunk) => outputs[chunk].entryPoint === definition.sourcefile)
  if (!entryChunk) {
    throw new Error(`no entry output found for ${definition.name} (${definition.sourcefile})`)
  }

  const contentsByChunk = new Map()
  for (const file of result.outputFiles) {
    const rel = file.path.startsWith(root + '/') ? file.path.slice(root.length + 1) : file.path
    contentsByChunk.set(rel, Buffer.from(file.contents))
    contentsByChunk.set(rel.split('/').pop(), Buffer.from(file.contents))
  }
  const gzipCache = new Map()
  const gzipOf = (chunk) => {
    if (!gzipCache.has(chunk)) {
      const bytes = contentsByChunk.get(chunk) ?? contentsByChunk.get(chunk.split('/').pop())
      if (!bytes) throw new Error(`missing output contents for ${chunk}`)
      gzipCache.set(chunk, gzipSync(bytes, { level: 9 }).length)
    }
    return gzipCache.get(chunk)
  }

  const reachable = new Set([entryChunk])
  const queue = [entryChunk]
  while (queue.length) {
    const chunk = queue.shift()
    for (const entryImport of outputs[chunk].imports) {
      if (entryImport.kind !== 'import-statement') continue
      if (!Object.hasOwn(outputs, entryImport.path)) continue
      if (!reachable.has(entryImport.path)) {
        reachable.add(entryImport.path)
        queue.push(entryImport.path)
      }
    }
  }

  const dynamic = new Set(allChunks.filter((chunk) => !reachable.has(chunk)))

  const threeDChunksInReachable = []
  const threeDModules = new Set()
  for (const chunk of [...reachable].sort()) {
    const modules = Object.keys(outputs[chunk].inputs).filter(isThreeDModule).sort()
    if (modules.length) {
      threeDChunksInReachable.push({ chunk, modules })
      for (const modulePath of modules) threeDModules.add(modulePath)
    }
  }

  const reachableChunks = [...reachable].sort()
  const dynamicChunks = [...dynamic].sort()
  const sumGzip = (chunks) => chunks.reduce((total, chunk) => total + gzipOf(chunk), 0)
  const reachableRaw = reachableChunks.reduce(
    (total, chunk) => total + contentsByChunk.get(chunk).length,
    0
  )

  return {
    entryDescription: definition.description,
    entryChunks: [entryChunk],
    reachableChunks,
    reachableGzip: sumGzip(reachableChunks),
    reachableRaw,
    dynamicChunks,
    dynamicGzip: sumGzip(dynamicChunks),
    threeDModulesInReachable: [...threeDModules].sort(),
    threeDChunksInReachable,
    allChunks,
    totalGzip: sumGzip(allChunks),
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log('Usage: measure-lazy-split.mjs [--out <path>]')
    console.log('Report-only splitting-aware bundle measurement. Exits 0 when measurement succeeds.')
    return
  }
  const esbuild = await import('esbuild')
  const measurements = {}
  for (const definition of MEASUREMENTS) {
    measurements[definition.name] = await measure(esbuild, definition)
  }
  const data = {
    generatedAt: new Date().toISOString(),
    reportOnly: true,
    esbuildVersion: esbuild.version,
    options: {
      bundle: true,
      splitting: true,
      format: 'esm',
      write: false,
      metafile: true,
      minify: true,
      target: 'es2020',
      outdir: 'out',
      absWorkingDir: root,
      external: ['react', 'react-dom'],
    },
    measurements,
  }
  for (const definition of MEASUREMENTS) {
    const record = measurements[definition.name]
    console.log(
      `${definition.name} reachableGzip=${record.reachableGzip} reachableRaw=${record.reachableRaw} dynamicGzip=${record.dynamicGzip} totalGzip=${record.totalGzip} threeDModules=${record.threeDModulesInReachable.length}`
    )
    if (record.threeDModulesInReachable.length) {
      console.log(`  threeD ${record.threeDModulesInReachable.join(', ')}`)
    }
  }
  if (args.out) {
    writeFileSync(args.out, `${JSON.stringify(data, null, 2)}\n`)
    console.log(`wrote ${args.out}`)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(2)
})
